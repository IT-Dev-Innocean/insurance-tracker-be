import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { v4 as uuidv4 } from 'uuid';
import db from './db.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, '..', 'data');

const existing = db.prepare('SELECT COUNT(*) as count FROM members').get();
if (existing.count > 0) {
  console.log('Database already seeded, skipping...');
  process.exit(0);
}

const members = [
  { name: 'Karyawan Demo', employee_id: 'EMP001', plan_ip: 'IP-750', plan_op: 'OP-250', plan_dental: 'DT-4000', plan_glasses: 'GL-2000', relationship: 'employee' },
  { name: 'Pasangan Demo', employee_id: 'EMP001-S', plan_ip: 'IP-750', plan_op: 'OP-250', plan_dental: 'DT-4000', plan_glasses: 'GL-2000', relationship: 'spouse' },
  { name: 'Anak Demo', employee_id: 'EMP001-C1', plan_ip: 'IP-750', plan_op: 'OP-250', plan_dental: 'DT-4000', plan_glasses: 'GL-2000', relationship: 'child' },
];

const insertMember = db.prepare(`
  INSERT INTO members (id, name, employee_id, plan_ip, plan_op, plan_dental, plan_glasses, plan_maternity, relationship)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const memberIds = [];
for (const m of members) {
  const id = uuidv4();
  memberIds.push(id);
  insertMember.run(id, m.name, m.employee_id, m.plan_ip, m.plan_op, m.plan_dental, m.plan_glasses, 'MA-4000', m.relationship);
}

const demoClaims = [
  { memberIdx: 0, category: 'outpatient', benefit_no: 1, benefit_name: 'Biaya Konsultasi', provider_name: 'KLINIK PRIMA HUSADA', claim_date: '2026-02-15', amount: 250000, claim_type: 'cashless' },
  { memberIdx: 0, category: 'outpatient', benefit_no: 3, benefit_name: 'Biaya Obat-obatan', provider_name: 'APOTEK K24', claim_date: '2026-02-15', amount: 185000, claim_type: 'cashless' },
  { memberIdx: 0, category: 'dental', benefit_no: 1, benefit_name: 'Perawatan Gigi', provider_name: 'SATU DENTAL KEMANG', claim_date: '2026-03-10', amount: 850000, claim_type: 'cashless' },
  { memberIdx: 1, category: 'outpatient', benefit_no: 2, benefit_name: 'Biaya Dokter Spesialis', provider_name: 'RS TEBET', claim_date: '2026-04-05', amount: 500000, claim_type: 'reimbursement' },
  { memberIdx: 0, category: 'glasses', benefit_no: 1, benefit_name: 'Lensa & Bingkai Kacamata', provider_name: 'OPTIK MELAWI', claim_date: '2026-01-20', amount: 1800000, claim_type: 'reimbursement' },
  { memberIdx: 2, category: 'outpatient', benefit_no: 6, benefit_name: 'Paket Imunisasi', provider_name: 'RS HERMINA DEPOK', claim_date: '2026-05-12', amount: 450000, claim_type: 'cashless' },
];

const insertClaim = db.prepare(`
  INSERT INTO claims (id, member_id, category, benefit_no, benefit_name, provider_name, claim_date, amount, status, claim_type)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?)
`);

for (const c of demoClaims) {
  insertClaim.run(uuidv4(), memberIds[c.memberIdx], c.category, c.benefit_no, c.benefit_name, c.provider_name, c.claim_date, c.amount, c.claim_type);
}

console.log(`Seeded ${members.length} members and ${demoClaims.length} claims`);
