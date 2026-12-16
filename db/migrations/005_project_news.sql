-- No game account, pilot, or membership is associated with this list.
CREATE TABLE project_news (
  email VARCHAR(254) PRIMARY KEY CHECK (email = lower(btrim(email))),
  subscribed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  unsubscribe_token TEXT NOT NULL UNIQUE
);
