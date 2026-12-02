/*
# Razorpay memberships and payments

1. Summary
Adds the membership and payment system used by the pricing page, the Razorpay checkout flow and the admin payments dashboard.

2. New Tables
- `membership_plans`: the three packages (Silver, Gold, Platinum) with USD list price, INR charge price, billing type and feature list.
- `memberships`: one row per customer with their current package, status and expiry.
- `payments`: one row per Razorpay order or subscription charge, with status (created, paid, failed).
- `fx_rates`: cached USD to INR exchange rate, refreshed automatically when stale.
- `app_admins`: list of admin accounts that can see the admin dashboard.
- `webhook_events`: log of processed Razorpay webhook event ids, used to ignore duplicate deliveries.

3. Functions
- `is_admin()`: returns true when the signed-in user is listed in `app_admins`.

4. Security
- RLS enabled on every new table.
- Customers can read only their own memberships and payments. Admins can read all of them.
- Plans are readable by signed-in users only when active. Razorpay plan ids are not exposed to clients.
- Writes to memberships, payments and rates happen only from the payments server function using the service role.
- `webhook_events` and `app_admins` have no client access.

5. Important Notes
- Seed data uses fixed ids (plan keys), so this migration can be replayed safely.
- Monthly INR prices: Silver 999, Gold 1555. Lifetime INR price: Platinum 6999.
*/

CREATE TABLE IF NOT EXISTS membership_plans (
  key text PRIMARY KEY,
  name text NOT NULL,
  billing_type text NOT NULL CHECK (billing_type IN ('monthly', 'lifetime')),
  price_usd_cents integer NOT NULL CHECK (price_usd_cents > 0),
  price_inr_paise integer NOT NULL CHECK (price_inr_paise > 0),
  features text[] NOT NULL DEFAULT '{}',
  razorpay_plan_id text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true
);

ALTER TABLE membership_plans ENABLE ROW LEVEL SECURITY;

GRANT SELECT (key, name, billing_type, price_usd_cents, price_inr_paise, features, sort_order, is_active)
  ON membership_plans TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON membership_plans TO service_role;

DROP POLICY IF EXISTS "select_active_plans" ON membership_plans;
CREATE POLICY "select_active_plans" ON membership_plans FOR SELECT
  TO authenticated USING (is_active);

INSERT INTO membership_plans (key, name, billing_type, price_usd_cents, price_inr_paise, features, sort_order)
VALUES
  ('silver', 'Silver', 'monthly', 1000, 99900,
   ARRAY['Daily trading strategies', 'Community posts and discussion', 'Admin indicator and level updates'], 1),
  ('gold', 'Gold', 'monthly', 1600, 155500,
   ARRAY['Everything in Silver', 'High-win-rate indicators (coming soon)', 'Priority community access'], 2),
  ('platinum', 'Platinum', 'lifetime', 7000, 699900,
   ARRAY['Everything in Gold', 'Lifetime access, pay once', 'Exclusive admin updates'], 3)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS memberships (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  customer_email text,
  plan_key text NOT NULL REFERENCES membership_plans(key),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled', 'expired')),
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  razorpay_subscription_id text UNIQUE,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON memberships TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON memberships TO service_role;

DROP POLICY IF EXISTS "select_own_membership" ON memberships;
CREATE POLICY "select_own_membership" ON memberships FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  customer_email text,
  plan_key text NOT NULL REFERENCES membership_plans(key),
  billing_type text NOT NULL CHECK (billing_type IN ('monthly', 'lifetime')),
  gateway text NOT NULL DEFAULT 'razorpay',
  amount_paise integer NOT NULL CHECK (amount_paise > 0),
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed')),
  razorpay_order_id text UNIQUE,
  razorpay_subscription_id text,
  razorpay_payment_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE INDEX IF NOT EXISTS payments_user_id_idx ON payments (user_id);
CREATE INDEX IF NOT EXISTS payments_subscription_idx ON payments (razorpay_subscription_id);

ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON payments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON payments TO service_role;

DROP POLICY IF EXISTS "select_own_payments" ON payments;
CREATE POLICY "select_own_payments" ON payments FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS fx_rates (
  pair text PRIMARY KEY,
  rate numeric NOT NULL CHECK (rate > 0),
  fetched_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE fx_rates ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON fx_rates TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON fx_rates TO service_role;

DROP POLICY IF EXISTS "select_fx_rates" ON fx_rates;
CREATE POLICY "select_fx_rates" ON fx_rates FOR SELECT
  TO authenticated USING (true);

CREATE TABLE IF NOT EXISTS app_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);

ALTER TABLE app_admins ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS webhook_events (
  event_id text PRIMARY KEY,
  event text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE webhook_events ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON webhook_events TO service_role;

CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM app_admins WHERE user_id = auth.uid());
$$;

REVOKE EXECUTE ON FUNCTION is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION is_admin() TO authenticated;

DROP POLICY IF EXISTS "admins_select_all_memberships" ON memberships;
CREATE POLICY "admins_select_all_memberships" ON memberships FOR SELECT
  TO authenticated USING (is_admin());

DROP POLICY IF EXISTS "admins_select_all_payments" ON payments;
CREATE POLICY "admins_select_all_payments" ON payments FOR SELECT
  TO authenticated USING (is_admin());
