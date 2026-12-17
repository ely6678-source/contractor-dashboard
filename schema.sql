-- Cloudflare D1 Schema for SSA Weekly Contractor Report Dashboard
-- Run via: npx wrangler d1 execute contractor-db --remote --file=./schema.sql

CREATE TABLE IF NOT EXISTS contract_key (
    contract_number TEXT PRIMARY KEY,
    raw_contract_number TEXT,
    chief TEXT,
    short_description TEXT,
    vendor TEXT,
    fy25_obligation REAL DEFAULT 0,
    fy26_obligation REAL DEFAULT 0,
    fy27_obligation REAL DEFAULT 0,
    updated_at TEXT
);

CREATE TABLE IF NOT EXISTS active_roster (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_name TEXT,
    last_name TEXT,
    first_name TEXT,
    concat_key TEXT,
    dc TEXT,
    ssa_or_other TEXT,
    affiliation TEXT,
    contract_number TEXT,
    raw_contract_number TEXT,
    pricing_structure TEXT,
    fy25_data REAL DEFAULT 0,
    fy25_spend REAL DEFAULT 0,
    fy26_data REAL DEFAULT 0,
    fy26_spend REAL DEFAULT 0,
    fy27_data REAL DEFAULT 0,
    fy27_spend REAL DEFAULT 0,
    description TEXT,
    helper INTEGER DEFAULT 0,
    report_date TEXT
);

CREATE INDEX IF NOT EXISTS idx_active_roster_dc ON active_roster(dc);
CREATE INDEX IF NOT EXISTS idx_active_roster_ssa ON active_roster(ssa_or_other);
CREATE INDEX IF NOT EXISTS idx_active_roster_concat ON active_roster(concat_key);

CREATE TABLE IF NOT EXISTS weekly_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_date TEXT NOT NULL,
    published_at TEXT NOT NULL,
    source_filename TEXT,
    total_contractors INTEGER NOT NULL,
    ssa_funded_count INTEGER NOT NULL,
    ssa_delta INTEGER DEFAULT 0,
    total_delta INTEGER DEFAULT 0,
    fy25_total REAL DEFAULT 0,
    fy26_total REAL DEFAULT 0,
    fy27_total REAL DEFAULT 0,
    exact_matches INTEGER DEFAULT 0,
    contract_updates INTEGER DEFAULT 0,
    added_count INTEGER DEFAULT 0,
    removed_count INTEGER DEFAULT 0,
    review_count INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS roster_churn (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_date TEXT NOT NULL,
    published_at TEXT NOT NULL,
    action_type TEXT NOT NULL, -- 'ADDED', 'UPDATED', 'REMOVED'
    company_name TEXT,
    last_name TEXT,
    first_name TEXT,
    dc TEXT,
    affiliation TEXT,
    contract_number TEXT,
    previous_contract TEXT
);

CREATE INDEX IF NOT EXISTS idx_roster_churn_date ON roster_churn(report_date);
