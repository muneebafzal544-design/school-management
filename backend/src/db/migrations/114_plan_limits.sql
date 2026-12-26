-- Migration 114: plan limits (public schema).
-- 1) per-school teacher cap next to the existing max_students
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS max_teachers INTEGER NOT NULL DEFAULT 50;

-- 2) subscription_plans was seeded again for every tenant (no unique key): keep one row per name
UPDATE public.school_subscriptions ss SET plan_id = k.keep_id
  FROM (SELECT p.id AS dup_id, m.keep_id FROM public.subscription_plans p
        JOIN (SELECT name, MIN(id) AS keep_id FROM public.subscription_plans GROUP BY name) m ON m.name = p.name
        WHERE p.id <> m.keep_id) k
 WHERE ss.plan_id = k.dup_id;
UPDATE public.subscription_payments sp SET plan_id = k.keep_id
  FROM (SELECT p.id AS dup_id, m.keep_id FROM public.subscription_plans p
        JOIN (SELECT name, MIN(id) AS keep_id FROM public.subscription_plans GROUP BY name) m ON m.name = p.name
        WHERE p.id <> m.keep_id) k
 WHERE sp.plan_id = k.dup_id;
DELETE FROM public.subscription_plans p
 USING (SELECT name, MIN(id) AS keep_id FROM public.subscription_plans GROUP BY name) m
 WHERE p.name = m.name AND p.id <> m.keep_id;
CREATE UNIQUE INDEX IF NOT EXISTS ux_subscription_plans_name ON public.subscription_plans (name);
