CREATE TABLE accessibility_preferences(user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,settings jsonb NOT NULL,updated_at timestamptz NOT NULL DEFAULT now());

