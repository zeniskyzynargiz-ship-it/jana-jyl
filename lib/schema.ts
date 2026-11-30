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
-- v5: Жомарт Санта (open money Secret Santa, Kaspi card transfers between members)
CREATE TABLE IF NOT EXISTS jm_events (
  id          BIGSERIAL PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,
  owner_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  about       TEXT,
  min_amount  INTEGER NOT NULL,
  max_amount  INTEGER NOT NULL,
  max_people  INTEGER NOT NULL,
  join_until  TIMESTAMPTZ NOT NULL,
  pay_until   TIMESTAMPTZ NOT NULL,
  listed      BOOLEAN NOT NULL DEFAULT true,
  status      TEXT NOT NULL DEFAULT 'open',   -- open | drawn | closed | cancelled
  drawn_at    TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS jm_members (
  id          BIGSERIAL PRIMARY KEY,
  event_id    BIGINT NOT NULL REFERENCES jm_events(id) ON DELETE CASCADE,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  threads     TEXT,
  phone       TEXT NOT NULL,                  -- digits only
  card_enc    TEXT,                           -- AES-GCM, wiped after the event
  card_hash   TEXT NOT NULL,                  -- HMAC, used for bans and duplicates
  card_last4  TEXT NOT NULL,
  device      TEXT,
  status      TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected | left
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS jm_members_phone_uniq ON jm_members(event_id, phone) WHERE status IN ('pending', 'approved');
CREATE UNIQUE INDEX IF NOT EXISTS jm_members_card_uniq ON jm_members(event_id, card_hash) WHERE status IN ('pending', 'approved');
CREATE TABLE IF NOT EXISTS jm_pairs (
  id           BIGSERIAL PRIMARY KEY,
  event_id     BIGINT NOT NULL REFERENCES jm_events(id) ON DELETE CASCADE,
  giver_id     BIGINT NOT NULL REFERENCES jm_members(id) ON DELETE CASCADE,
  receiver_id  BIGINT NOT NULL REFERENCES jm_members(id) ON DELETE CASCADE,
  amount       INTEGER,
  receipt      TEXT,                          -- optional screenshot, small JPEG data URL
  sent_at      TIMESTAMPTZ,
  confirmed_at TIMESTAMPTZ,
  disputed_at  TIMESTAMPTZ,
  resolved     TEXT,                          -- paid | unpaid (organizer decision)
  UNIQUE (event_id, giver_id),
  UNIQUE (event_id, receiver_id)
);
CREATE TABLE IF NOT EXISTS jm_messages (
  id          BIGSERIAL PRIMARY KEY,
  pair_id     BIGINT NOT NULL REFERENCES jm_pairs(id) ON DELETE CASCADE,
  from_giver  BOOLEAN NOT NULL,
  text        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS jm_messages_pair_idx ON jm_messages(pair_id, id);
CREATE TABLE IF NOT EXISTS jm_bans (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT,
  phone       TEXT,
  card_hash   TEXT,
  device      TEXT,
  event_id    BIGINT,
  reason      TEXT NOT NULL,
  until       TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS jm_bans_user_idx ON jm_bans(user_id);
CREATE INDEX IF NOT EXISTS jm_bans_phone_idx ON jm_bans(phone);
CREATE INDEX IF NOT EXISTS jm_bans_card_idx ON jm_bans(card_hash);
CREATE INDEX IF NOT EXISTS jm_bans_device_idx ON jm_bans(device);
-- v6: tariffs, WhatsApp orders, receipt images in chat
ALTER TABLE users ADD COLUMN IF NOT EXISTS jm_credits INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS unlimited_until TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS games_paid BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE jm_members ADD COLUMN IF NOT EXISTS paid_with TEXT;        -- free | credit | unlimited
ALTER TABLE jm_messages ADD COLUMN IF NOT EXISTS image TEXT;
CREATE TABLE IF NOT EXISTS orders (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product     TEXT NOT NULL,
  amount      INTEGER NOT NULL,
  code        TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending',  -- pending | paid | cancelled
  expires_at  TIMESTAMPTZ NOT NULL,
  paid_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders(user_id, id DESC);
CREATE UNIQUE INDEX IF NOT EXISTS orders_pending_code_uniq ON orders(code) WHERE status = 'pending';
-- v7: in-site notifications (optionally mailed) and trust-star rewards
CREATE TABLE IF NOT EXISTS notifications (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL,
  ref         TEXT,                 -- e.g. Жомарт Санта code
  title       TEXT,                 -- e.g. event title
  mail        BOOLEAN NOT NULL DEFAULT false,
  mailed_at   TIMESTAMPTZ,
  read_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications(user_id, id DESC);
CREATE INDEX IF NOT EXISTS notifications_mail_idx ON notifications(id) WHERE mail AND mailed_at IS NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS trust_rewarded INTEGER NOT NULL DEFAULT 0;
-- v8: a Жомарт Санта where everyone transferred
ALTER TABLE jm_events ADD COLUMN IF NOT EXISTS completed BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE jm_events ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;
-- v9: party game rooms; players join by code from their phones (device cookie, no account needed)
CREATE TABLE IF NOT EXISTS game_rooms (
  id          BIGSERIAL PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,
  host_user   BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  host_device TEXT NOT NULL,
  game        TEXT,                 -- null while in the lobby
  state       JSONB,
  ver         INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS game_rooms_host_idx ON game_rooms(host_user, id DESC);
CREATE TABLE IF NOT EXISTS game_players (
  id          BIGSERIAL PRIMARY KEY,
  room_id     BIGINT NOT NULL REFERENCES game_rooms(id) ON DELETE CASCADE,
  device      TEXT NOT NULL,
  name        TEXT NOT NULL,
  joined_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (room_id, device)
);
CREATE UNIQUE INDEX IF NOT EXISTS game_players_name_uniq ON game_players(room_id, lower(name));
-- v10: paid Secret Santa / Жомарт opening credits, organizer's own entry fee, "any gift is fine"
ALTER TABLE users ADD COLUMN IF NOT EXISTS santa_credits INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS jm_open_credits INTEGER NOT NULL DEFAULT 0;
ALTER TABLE jm_events ADD COLUMN IF NOT EXISTS entry_fee INTEGER NOT NULL DEFAULT 0;
ALTER TABLE jm_events ADD COLUMN IF NOT EXISTS entry_whatsapp TEXT;
ALTER TABLE participants ADD COLUMN IF NOT EXISTS any_gift BOOLEAN NOT NULL DEFAULT false;
`;
