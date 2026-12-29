-- Additive Campus maintenance migration. Existing passwords, IDs and records are unchanged.
CREATE TABLE google_identities (
 subject varchar(255) PRIMARY KEY,
 user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE google_oauth_attempts (
 state_hash varchar(64) PRIMARY KEY,
 verifier varchar(128) NOT NULL,
 nonce varchar(128) NOT NULL,
 return_to varchar(250) NOT NULL,
 link_user_id uuid REFERENCES users(id) ON DELETE CASCADE,
 link_session_hash varchar(64),
 expires_at timestamptz NOT NULL
);
CREATE INDEX google_oauth_expiry ON google_oauth_attempts(expires_at);
