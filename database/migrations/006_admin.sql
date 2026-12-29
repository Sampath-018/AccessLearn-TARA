CREATE TABLE audit_history(id bigserial PRIMARY KEY,actor_id uuid REFERENCES users(id) ON DELETE SET NULL,action varchar(100) NOT NULL,entity_id text,detail jsonb NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX audit_history_time ON audit_history(created_at DESC);

