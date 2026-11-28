// Applied automatically on first DB use (CREATE ... IF NOT EXISTS).
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS events (
  id           BIGSERIAL PRIMARY KEY,
  admin_token  TEXT NOT NULL UNIQUE,
  name         TEXT NOT NULL,
  min_price    INTEGER NOT NULL,
  max_price    INTEGER NOT NULL,
  exchange_date TEXT,
  kind         TEXT NOT NULL DEFAULT 'secret_santa',
  status       TEXT NOT NULL DEFAULT 'collecting', -- collecting | drawn
  draw_round   INTEGER NOT NULL DEFAULT 0,
  drawn_at     TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS participants (
  id           BIGSERIAL PRIMARY KEY,
  event_id     BIGINT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  code         TEXT NOT NULL UNIQUE,
  device_token TEXT,
  accepted_at  TIMESTAMPTZ,
  wishes       JSONB NOT NULL DEFAULT '[]'::jsonb,
  ready_at     TIMESTAMPTZ,
  viewed_at    TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS participants_event_idx ON participants(event_id);
CREATE INDEX IF NOT EXISTS participants_device_idx ON participants(device_token);

-- Who gives to whom. Never exposed to the admin API.
CREATE TABLE IF NOT EXISTS assignments (
  event_id    BIGINT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  giver_id    BIGINT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  receiver_id BIGINT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  PRIMARY KEY (event_id, giver_id)
);

-- ---- v2: accounts, shared invite link, address, requests ----
CREATE TABLE IF NOT EXISTS users (
  id            BIGSERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT,
  password_hash TEXT,
  google_sub    TEXT UNIQUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL
);

ALTER TABLE events ADD COLUMN IF NOT EXISTS owner_id BIGINT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS join_code TEXT UNIQUE;
CREATE INDEX IF NOT EXISTS events_owner_idx ON events(owner_id);

ALTER TABLE participants ADD COLUMN IF NOT EXISTS postal_code TEXT;
ALTER TABLE participants ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE participants ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE participants ADD COLUMN IF NOT EXISTS phone TEXT;

-- "My name is missing" / "someone took my name" messages to the admin.
CREATE TABLE IF NOT EXISTS requests (
  id             BIGSERIAL PRIMARY KEY,
  event_id       BIGINT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL,              -- missing | taken
  participant_id BIGINT REFERENCES participants(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  contact        TEXT,
  note           TEXT,
  status         TEXT NOT NULL DEFAULT 'open', -- open | done
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS requests_event_idx ON requests(event_id, status);

-- ---- v3: email verification + password reset ----
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ DEFAULT now();
CREATE TABLE IF NOT EXISTS auth_codes (
  email      TEXT NOT NULL,
  purpose    TEXT NOT NULL,           -- verify | reset
  code_hash  TEXT NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (email, purpose)
);
`;
