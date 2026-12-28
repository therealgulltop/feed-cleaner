-- The database (Cloudflare D1).  Account and install numbers are only ever stored scrambled with settings.salt.
CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL);
-- public totals: one row per site and kind ('seen' and 'plain' included)
CREATE TABLE IF NOT EXISTS counts (fam TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (fam, kind));
CREATE TABLE IF NOT EXISTS days (fam TEXT NOT NULL, day TEXT NOT NULL, seen INTEGER, cleaned INTEGER NOT NULL, PRIMARY KEY (fam, day));
-- the last 10 minutes of reports, so the page can count each one up
CREATE TABLE IF NOT EXISTS recent (id INTEGER PRIMARY KEY, fam TEXT NOT NULL, t INTEGER NOT NULL, plain INTEGER NOT NULL, hidden TEXT NOT NULL);
-- one row per browser; env is its latest report's browser details
CREATE TABLE IF NOT EXISTS installs (idh TEXT PRIMARY KEY, first INTEGER NOT NULL, last INTEGER NOT NULL, reports INTEGER NOT NULL, v INTEGER NOT NULL, env TEXT NOT NULL);
-- when each browser last reported for each site and layout
CREATE TABLE IF NOT EXISTS sites (idh TEXT NOT NULL, tool TEXT NOT NULL, last INTEGER NOT NULL, v INTEGER NOT NULL, PRIMARY KEY (idh, tool));
-- one person's browsers: Facebook and LinkedIn accounts are joined by a browser that uses both
CREATE TABLE IF NOT EXISTS people (person INTEGER PRIMARY KEY AUTOINCREMENT, started TEXT NOT NULL, since INTEGER NOT NULL, early INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS accounts (akey TEXT PRIMARY KEY, fam TEXT NOT NULL, person INTEGER NOT NULL REFERENCES people(person));
CREATE INDEX IF NOT EXISTS accounts_person ON accounts (person);
-- life is that browser's whole running totals as it last sent them: {"all":{kind:n},"days":{"2026-12-28":{kind:n}}}
CREATE TABLE IF NOT EXISTS browsers (idh TEXT NOT NULL, tool TEXT NOT NULL, person INTEGER NOT NULL REFERENCES people(person), browser TEXT NOT NULL, sys TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, life TEXT NOT NULL, PRIMARY KEY (idh, tool));
CREATE INDEX IF NOT EXISTS browsers_person ON browsers (person);
-- requests per network address, hashed, for 5 minutes at a time
CREATE TABLE IF NOT EXISTS rates (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);
-- the page's pictures, as base64
CREATE TABLE IF NOT EXISTS files (name TEXT PRIMARY KEY, type TEXT NOT NULL, data TEXT NOT NULL);
