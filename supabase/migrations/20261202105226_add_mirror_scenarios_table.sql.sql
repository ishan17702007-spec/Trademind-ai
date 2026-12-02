/*
# Create mirror_scenarios table for the Trading Mirror (What-If Simulator)

1. New Tables
- `mirror_scenarios`: stores a named set of Trading Mirror simulation rules so users can save, reopen, compare and delete what-if simulations.
  - `id` (uuid, primary key, defaults to gen_random_uuid())
  - `user_id` (uuid, not null, defaults to the authenticated user, references auth.users, cascade delete)
  - `name` (text, not null) - user-chosen scenario name
  - `rules` (jsonb, not null, default '{}') - the simulation rule configuration (consecutive losses, excluded weekdays, excluded sessions, timezone, risk reduction, daily loss limit)
  - `created_at` (timestamptz, default now())
  - `updated_at` (timestamptz, default now())
2. Security
- Enable RLS on `mirror_scenarios`.
- Grant SELECT, INSERT, UPDATE, DELETE to `authenticated` only (app requires sign-in).
- Four owner-scoped policies (select/insert/update/delete) using auth.uid() = user_id, matching the existing `strategies` table pattern.
3. Notes
- Scenario results are never stored; only rule configuration is persisted. Results are always recomputed from the user's actual imported trades so they can never drift out of date.
*/

CREATE TABLE IF NOT EXISTS mirror_scenarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE mirror_scenarios ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON mirror_scenarios TO authenticated;

CREATE INDEX IF NOT EXISTS idx_mirror_scenarios_user_id ON mirror_scenarios(user_id);

DROP POLICY IF EXISTS "Users can view own mirror scenarios" ON mirror_scenarios;
CREATE POLICY "Users can view own mirror scenarios"
ON mirror_scenarios FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can create own mirror scenarios" ON mirror_scenarios;
CREATE POLICY "Users can create own mirror scenarios"
ON mirror_scenarios FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own mirror scenarios" ON mirror_scenarios;
CREATE POLICY "Users can update own mirror scenarios"
ON mirror_scenarios FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own mirror scenarios" ON mirror_scenarios;
CREATE POLICY "Users can delete own mirror scenarios"
ON mirror_scenarios FOR DELETE
TO authenticated
USING (auth.uid() = user_id);
