CREATE TABLE research_runs(
 id uuid PRIMARY KEY,created_by uuid REFERENCES users(id) ON DELETE SET NULL,
 tool varchar(20) NOT NULL CHECK(tool IN ('lighthouse','axe','manual','webpagetest','profiler','battery')),
 stage varchar(12) NOT NULL CHECK(stage IN ('baseline','optimized')),
 experiment varchar(100) NOT NULL,page varchar(200) NOT NULL,conditions text NOT NULL,
 measured_at timestamptz NOT NULL,metrics jsonb NOT NULL,details jsonb NOT NULL,
 fingerprint varchar(64) NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX research_runs_group ON research_runs(experiment,tool,stage);
CREATE TABLE performance_samples(id bigserial PRIMARY KEY,user_id uuid REFERENCES users(id) ON DELETE SET NULL,metric varchar(10) NOT NULL,value numeric NOT NULL CHECK(value>=0),page varchar(200) NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX performance_samples_time ON performance_samples(created_at DESC);
