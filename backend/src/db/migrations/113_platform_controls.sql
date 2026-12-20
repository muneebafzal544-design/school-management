-- Migration 113: super-admin controls (public schema).
-- public.-qualified so it is safe to replay inside a tenant's migration set.
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS disabled_features TEXT[] NOT NULL DEFAULT '{}';

-- One row per school + IP + user, refreshed while the school uses the system
CREATE TABLE IF NOT EXISTS public.school_activity (
  school_id   INTEGER      NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  ip          VARCHAR(64)  NOT NULL,
  username    VARCHAR(100) NOT NULL,
  role        VARCHAR(30),
  user_agent  VARCHAR(255),
  first_seen  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  last_seen   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  PRIMARY KEY (school_id, ip, username)
);

CREATE TABLE IF NOT EXISTS public.blocked_ips (
  ip          VARCHAR(64)  PRIMARY KEY,
  reason      VARCHAR(255),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
