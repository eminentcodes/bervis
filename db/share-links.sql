CREATE TABLE IF NOT EXISTS bervis_shares (
  token TEXT PRIMARY KEY,
  issuance TEXT NOT NULL UNIQUE,
  invoice JSONB NOT NULL,
  payment TEXT
);
