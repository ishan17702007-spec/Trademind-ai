/*
# Community posts and membership access gate

1. Summary
Adds a member-only community feed where members share trade analysis, and a single database check that decides whether a user has paid access.

2. New Functions
- `has_membership_access()`: true when the signed-in user is an admin, or has an active membership that has not expired.

3. New Tables
- `community_posts`: analysis posts written by members. Each post has an author display name, an optional market symbol, the analysis text and a timestamp.

4. Modified Data
- `membership_plans`: feature lists for Silver, Gold and Platinum are updated to the richer descriptions shown on the pricing page.

5. Security
- RLS enabled on `community_posts`.
- Only users with membership access can read or post. Authors can delete their own posts. Nobody can edit posts.
- `has_membership_access()` is callable by signed-in users only.

6. Important Notes
- Post text is limited to 2000 characters, display names to 40, symbols to 20.
- Seed updates use fixed plan keys, so this migration can be replayed safely.
*/

CREATE OR REPLACE FUNCTION has_membership_access()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT is_admin() OR EXISTS (
    SELECT 1 FROM memberships
    WHERE user_id = auth.uid()
      AND status = 'active'
      AND (expires_at IS NULL OR expires_at > now())
  );
$$;

REVOKE EXECUTE ON FUNCTION has_membership_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION has_membership_access() TO authenticated;

CREATE TABLE IF NOT EXISTS community_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  author_name text NOT NULL CHECK (char_length(author_name) BETWEEN 1 AND 40),
  symbol text CHECK (symbol IS NULL OR char_length(symbol) <= 20),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS community_posts_created_at_idx ON community_posts (created_at DESC);

ALTER TABLE community_posts ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON community_posts TO authenticated;

DROP POLICY IF EXISTS "members_select_community_posts" ON community_posts;
CREATE POLICY "members_select_community_posts" ON community_posts FOR SELECT
  TO authenticated USING (has_membership_access());

DROP POLICY IF EXISTS "members_insert_own_community_posts" ON community_posts;
CREATE POLICY "members_insert_own_community_posts" ON community_posts FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id AND has_membership_access());

DROP POLICY IF EXISTS "delete_own_community_posts" ON community_posts;
CREATE POLICY "delete_own_community_posts" ON community_posts FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

UPDATE membership_plans SET features = ARRAY[
  'Daily trading strategies and setups',
  'Full community: share and read trade analysis',
  'Trading journal and performance analytics',
  'Risk and position sizing calculators',
  'Indicator and level updates from admin'
] WHERE key = 'silver';

UPDATE membership_plans SET features = ARRAY[
  'Everything in Silver',
  'Advanced pattern and strategy backtesting',
  'High-win-rate indicators (rolling out)',
  'Priority community visibility for your analysis',
  'Early access to new tools'
] WHERE key = 'gold';

UPDATE membership_plans SET features = ARRAY[
  'Everything in Gold',
  'Lifetime access, pay once',
  'Exclusive admin updates and strategy reviews',
  'Free future upgrades included'
] WHERE key = 'platinum';
