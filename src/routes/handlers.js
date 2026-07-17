import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { v4 as uuidv4 } from 'uuid';
import db from '../db.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, '..', '..', 'data');

function loadJson(filename) {
  return JSON.parse(readFileSync(join(dataDir, filename), 'utf-8'));
}

function getBenefitLimit(category, benefitNo, planCode) {
  const benefits = loadJson('benefits.json');
  const cat = benefits.categories.find(c => c.id === category);
  if (!cat) return null;

  if (cat.annualLimit && cat.annualLimit[planCode] !== undefined) {
    return cat.annualLimit[planCode];
  }

  const benefit = cat.benefits?.find(b => b.no === benefitNo);
  if (benefit?.limits) return benefit.limits[planCode] ?? null;
  return null;
}

function getPlanCode(member, category) {
  const map = {
    inpatient: member.plan_ip,
    outpatient: member.plan_op,
    dental: member.plan_dental,
    glasses: member.plan_glasses,
    maternity: member.plan_maternity,
  };
  return map[category] || member.plan_op;
}

export function getBenefits(req, res) {
  try {
    const data = loadJson('benefits.json');
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export function getMembers(req, res) {
  const members = db.prepare('SELECT * FROM members ORDER BY relationship').all();
  res.json(members);
}

export function getMember(req, res) {
  const member = db.prepare('SELECT * FROM members WHERE id = ?').get(req.params.id);
  if (!member) return res.status(404).json({ error: 'Member not found' });
  res.json(member);
}

export function getClaims(req, res) {
  const { member_id, category, year } = req.query;
  let sql = 'SELECT c.*, m.name as member_name FROM claims c JOIN members m ON c.member_id = m.id WHERE 1=1';
  const params = [];

  if (member_id) { sql += ' AND c.member_id = ?'; params.push(member_id); }
  if (category) { sql += ' AND c.category = ?'; params.push(category); }
  if (year) { sql += " AND c.claim_date LIKE ?"; params.push(`${year}%`); }

  sql += ' ORDER BY c.claim_date DESC';
  const claims = db.prepare(sql).all(...params);
  res.json(claims);
}

export function createClaim(req, res) {
  const { member_id, category, benefit_no, benefit_name, provider_name, claim_date, amount, claim_type, notes } = req.body;
  if (!member_id || !category || !benefit_name || !claim_date || !amount) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const member = db.prepare('SELECT * FROM members WHERE id = ?').get(member_id);
  if (!member) return res.status(404).json({ error: 'Member not found' });

  const id = uuidv4();
  db.prepare(`
    INSERT INTO claims (id, member_id, category, benefit_no, benefit_name, provider_name, claim_date, amount, claim_type, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, member_id, category, benefit_no || null, benefit_name, provider_name || null, claim_date, amount, claim_type || 'cashless', notes || null);

  const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(id);
  res.status(201).json(claim);
}

export function deleteClaim(req, res) {
  const result = db.prepare('DELETE FROM claims WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Claim not found' });
  res.json({ success: true });
}

export function getUsageSummary(req, res) {
  const { member_id, year = '2026' } = req.query;
  const benefits = loadJson('benefits.json');
  const members = member_id
    ? [db.prepare('SELECT * FROM members WHERE id = ?').get(member_id)].filter(Boolean)
    : db.prepare('SELECT * FROM members ORDER BY relationship').all();

  if (members.length === 0) return res.status(404).json({ error: 'No members found' });

  const summary = members.map(member => {
    const categories = benefits.categories.map(cat => {
      const planCode = getPlanCode(member, cat.id);
      const annualLimit = cat.annualLimit?.[planCode] ?? null;

      const claims = db.prepare(`
        SELECT * FROM claims WHERE member_id = ? AND category = ? AND claim_date LIKE ? AND status = 'approved'
      `).all(member.id, cat.id, `${year}%`);

      const totalUsed = claims.reduce((sum, c) => sum + c.amount, 0);
      const remaining = annualLimit !== null ? Math.max(0, annualLimit - totalUsed) : null;
      const usagePercent = annualLimit ? Math.min(100, (totalUsed / annualLimit) * 100) : null;

      const benefitUsage = (cat.benefits || []).map(benefit => {
        const limit = benefit.limits?.[planCode] ?? null;
        const benefitClaims = claims.filter(c => c.benefit_no === benefit.no);
        const used = benefitClaims.reduce((sum, c) => sum + c.amount, 0);
        return {
          no: benefit.no,
          name: benefit.name,
          limit: limit ?? benefit.limitLabel ?? 'Sesuai Tagihan',
          used,
          remaining: typeof limit === 'number' ? Math.max(0, limit - used) : null,
          claimCount: benefitClaims.length,
        };
      });

      return {
        id: cat.id,
        name: cat.name,
        planCode,
        annualLimit: annualLimit ?? cat.annualLimitLabel ?? 'Tidak Terbatas',
        totalUsed,
        remaining,
        usagePercent,
        claimCount: claims.length,
        benefits: benefitUsage,
      };
    });

    return { member, categories };
  });

  res.json({ year, summary });
}

export function getProviders(req, res) {
  try {
    const { period = 'juni-2026', search, state, city, type, page = 1, limit = 50 } = req.query;
    const filename = period === 'januari-2026' ? 'providers-jan-2026.json' : 'providers-jun-2026.json';
    const data = loadJson(filename);

    let providers = [...data.providers, ...data.additions.map(a => ({
      ...a,
      providerType: 'PENAMBAHAN',
      allowed: 'NEW',
      ri: 'Y', rj: 'Y',
    }))];

    if (search) {
      const q = search.toLowerCase();
      providers = providers.filter(p =>
        (p.hospitalName || '').toLowerCase().includes(q) ||
        (p.address || '').toLowerCase().includes(q) ||
        (p.city || '').toLowerCase().includes(q)
      );
    }
    if (state) providers = providers.filter(p => (p.state || '').toLowerCase() === state.toLowerCase());
    if (city) providers = providers.filter(p => (p.city || '').toLowerCase().includes(city.toLowerCase()));
    if (type) providers = providers.filter(p => (p.providerType || '').toLowerCase().includes(type.toLowerCase()));

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const start = (pageNum - 1) * limitNum;
    const paginated = providers.slice(start, start + limitNum);

    const states = [...new Set(data.providers.map(p => p.state).filter(Boolean))].sort();

    res.json({
      period: data.period,
      total: providers.length,
      page: pageNum,
      limit: limitNum,
      states,
      closures: data.closures,
      reimbursementOnly: data.reimbursement_only,
      providers: paginated,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export function getDashboard(req, res) {
  const year = req.query.year || '2026';
  const benefits = loadJson('benefits.json');
  const members = db.prepare('SELECT * FROM members').all();
  const allClaims = db.prepare("SELECT * FROM claims WHERE claim_date LIKE ? AND status = 'approved'").all(`${year}%`);

  const totalClaims = allClaims.length;
  const totalAmount = allClaims.reduce((s, c) => s + c.amount, 0);

  const byCategory = benefits.categories.map(cat => {
    const catClaims = allClaims.filter(c => c.category === cat.id);
    return {
      id: cat.id,
      name: cat.name,
      color: cat.color,
      claimCount: catClaims.length,
      totalAmount: catClaims.reduce((s, c) => s + c.amount, 0),
    };
  });

  const recentClaims = db.prepare(`
    SELECT c.*, m.name as member_name FROM claims c
    JOIN members m ON c.member_id = m.id
    WHERE c.claim_date LIKE ?
    ORDER BY c.claim_date DESC LIMIT 10
  `).all(`${year}%`);

  res.json({
    year,
    company: benefits.company,
    insurer: benefits.insurer,
    period: benefits.period,
    stats: { totalClaims, totalAmount, memberCount: members.length },
    byCategory,
    recentClaims,
    generalTerms: benefits.generalTerms,
  });
}
