import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync, mkdirSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const defaultDataDir = join(__dirname, '..', 'data');
const dbPath = process.env.DATABASE_PATH || join(defaultDataDir, 'sompo.db');
const dbDir = dirname(dbPath);

if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });

const db = new Database(dbPath);

db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    employee_id TEXT,
    plan_ip TEXT DEFAULT 'IP-750',
    plan_op TEXT DEFAULT 'OP-250',
    plan_dental TEXT DEFAULT 'DT-4000',
    plan_glasses TEXT DEFAULT 'GL-2000',
    plan_maternity TEXT DEFAULT 'MA-4000',
    relationship TEXT DEFAULT 'employee',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS claims (
    id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL,
    category TEXT NOT NULL,
    benefit_no INTEGER,
    benefit_name TEXT NOT NULL,
    provider_name TEXT,
    claim_date TEXT NOT NULL,
    amount REAL NOT NULL,
    status TEXT DEFAULT 'approved',
    claim_type TEXT DEFAULT 'cashless',
    notes TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (member_id) REFERENCES members(id)
  );

  CREATE INDEX IF NOT EXISTS idx_claims_member ON claims(member_id);
  CREATE INDEX IF NOT EXISTS idx_claims_category ON claims(category);
  CREATE INDEX IF NOT EXISTS idx_claims_date ON claims(claim_date);
`);

export default db;
