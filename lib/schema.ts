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

-- ---- v4: Ayaz Ata / Aqshaqar marketplace (platform only connects people) ----
CREATE TABLE IF NOT EXISTS performers (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  role        TEXT NOT NULL DEFAULT 'duo',     -- ayaz | aqshaqar | duo
  city        TEXT NOT NULL,
  phone       TEXT NOT NULL,
  about       TEXT,
  photo       TEXT,                           -- small JPEG data URL
  packages    JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{tier, price, items}]
  dates       JSONB NOT NULL DEFAULT '[]'::jsonb, -- ["2026-12-31", ...]
  time_from   TEXT NOT NULL DEFAULT '10:00',
  time_to     TEXT NOT NULL DEFAULT '23:00',
  active      BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS performers_city_idx ON performers(city) WHERE active;

CREATE TABLE IF NOT EXISTS bookings (
  id            BIGSERIAL PRIMARY KEY,
  token         TEXT NOT NULL UNIQUE,
  performer_id  BIGINT NOT NULL REFERENCES performers(id) ON DELETE CASCADE,
  tier          TEXT NOT NULL,
  price         INTEGER NOT NULL,
  day           TEXT NOT NULL,                 -- YYYY-MM-DD
  slot          TEXT NOT NULL,                 -- HH:MM, 30-minute slots
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  address       TEXT NOT NULL,
  note          TEXT,
  status        TEXT NOT NULL DEFAULT 'new',   -- new | accepted | declined | cancelled
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS bookings_slot_uniq ON bookings(performer_id, day, slot) WHERE status IN ('new', 'accepted');
CREATE INDEX IF NOT EXISTS bookings_performer_idx ON bookings(performer_id, day);
`;
