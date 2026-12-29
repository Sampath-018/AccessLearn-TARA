CREATE TABLE users(
 id uuid PRIMARY KEY,
 name varchar(100) NOT NULL,
 email varchar(254) NOT NULL UNIQUE,
 password_hash text NOT NULL,
 role varchar(10) NOT NULL CHECK(role IN ('student','admin')) DEFAULT 'student',
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessions(
 token_hash varchar(64) PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE INDEX sessions_expiry ON sessions(expires_at);

