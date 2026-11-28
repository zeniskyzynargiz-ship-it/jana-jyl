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
`;
