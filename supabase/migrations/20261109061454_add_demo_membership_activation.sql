/*
# Demo membership activation

1. Summary
Replaces Razorpay checkout with a demo activation. A signed-in user who confirms a package gets that membership immediately, and a paid record is written to the payments list so the admin sales view stays accurate.

2. New Functions
- `activate_membership(p_plan_key)`: grants the chosen active package to the signed-in user. Monthly packages run for one month, lifetime packages never expire.

3. Security
- Only signed-in users can call the function. Each call acts only on the caller's own membership.
- Unknown or inactive plan keys are rejected.
*/

CREATE OR REPLACE FUNCTION activate_membership(p_plan_key text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_email text := auth.jwt() ->> 'email';
  v_plan membership_plans%ROWTYPE;
  v_expires timestamptz;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Sign in to choose a membership';
  END IF;

  SELECT * INTO v_plan FROM membership_plans WHERE key = p_plan_key AND is_active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That membership is not available';
  END IF;

  v_expires := CASE WHEN v_plan.billing_type = 'monthly' THEN now() + interval '1 month' ELSE NULL END;

  INSERT INTO memberships (user_id, customer_email, plan_key, status, started_at, expires_at, updated_at)
  VALUES (v_user, v_email, v_plan.key, 'active', now(), v_expires, now())
  ON CONFLICT (user_id) DO UPDATE SET
    customer_email = EXCLUDED.customer_email,
    plan_key = EXCLUDED.plan_key,
    status = 'active',
    started_at = EXCLUDED.started_at,
    expires_at = EXCLUDED.expires_at,
    updated_at = now();

  INSERT INTO payments (user_id, customer_email, plan_key, billing_type, gateway, amount_paise, currency, status, paid_at)
  VALUES (v_user, v_email, v_plan.key, v_plan.billing_type, 'demo', v_plan.price_inr_paise, 'INR', 'paid', now());
END;
$$;

REVOKE EXECUTE ON FUNCTION activate_membership(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION activate_membership(text) TO authenticated;
