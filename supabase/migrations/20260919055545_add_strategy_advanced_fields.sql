/*
  # Strategy Centre - Advanced Fields & Backtest Runs

  1. Modified Tables
    - `strategies` - Added new columns for advanced strategy management:
      - `risk_per_trade` (numeric, default 0) - Risk percentage per trade
      - `market_session` (text, default '') - Preferred trading session(s) e.g. 'london,new_york'
      - `confluence_factors` (text[], default '{}') - List of confluence factors
      - `max_daily_trades` (integer, default 0) - Max trades allowed per day
      - `checklist` (text[], default '{}') - Pre-trade checklist items
      - `color` (text, default '#3B82F6') - Custom color for the strategy card

  2. New Tables
    - `strategy_backtest_runs` - Track backtest results per strategy
      - `id` (uuid, primary key)
      - `strategy_id` (uuid, FK to strategies, ON DELETE CASCADE)
      - `user_id` (uuid, FK to auth.users, ON DELETE CASCADE)
      - `period` (text) - e.g. 'Jan 2026' or 'Q1 2026'
      - `total_trades` (integer)
      - `win_rate` (numeric) - Win rate percentage
      - `profit_factor` (numeric)
      - `net_profit` (numeric)
      - `max_drawdown` (numeric) - Max drawdown percentage
      - `avg_rr` (numeric) - Average risk:reward achieved
      - `notes` (text)
      - `created_at` (timestamp)

  3. Security
    - RLS enabled on `strategy_backtest_runs`
    - Owner-scoped CRUD via `auth.uid()` checks
    - Existing strategies policies unchanged (new columns inherit existing UPDATE policy)
*/

-- Add advanced columns to strategies table
DO $$ BEGIN
  ALTER TABLE strategies ADD COLUMN IF NOT EXISTS risk_per_trade numeric NOT NULL DEFAULT 0;
  ALTER TABLE strategies ADD COLUMN IF NOT EXISTS market_session text NOT NULL DEFAULT '';
  ALTER TABLE strategies ADD COLUMN IF NOT EXISTS confluence_factors text[] NOT NULL DEFAULT '{}';
  ALTER TABLE strategies ADD COLUMN IF NOT EXISTS max_daily_trades integer NOT NULL DEFAULT 0;
  ALTER TABLE strategies ADD COLUMN IF NOT EXISTS checklist text[] NOT NULL DEFAULT '{}';
  ALTER TABLE strategies ADD COLUMN IF NOT EXISTS color text NOT NULL DEFAULT '#3B82F6';
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Strategy backtest runs table
CREATE TABLE IF NOT EXISTS strategy_backtest_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  strategy_id uuid NOT NULL REFERENCES strategies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  period text NOT NULL DEFAULT '',
  total_trades integer NOT NULL DEFAULT 0,
  win_rate numeric NOT NULL DEFAULT 0,
  profit_factor numeric NOT NULL DEFAULT 0,
  net_profit numeric NOT NULL DEFAULT 0,
  max_drawdown numeric NOT NULL DEFAULT 0,
  avg_rr numeric NOT NULL DEFAULT 0,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE strategy_backtest_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_backtest_runs" ON strategy_backtest_runs;
CREATE POLICY "select_own_backtest_runs"
  ON strategy_backtest_runs FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_backtest_runs" ON strategy_backtest_runs;
CREATE POLICY "insert_own_backtest_runs"
  ON strategy_backtest_runs FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_backtest_runs" ON strategy_backtest_runs;
CREATE POLICY "update_own_backtest_runs"
  ON strategy_backtest_runs FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_backtest_runs" ON strategy_backtest_runs;
CREATE POLICY "delete_own_backtest_runs"
  ON strategy_backtest_runs FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_backtest_runs_strategy_id ON strategy_backtest_runs(strategy_id);
CREATE INDEX IF NOT EXISTS idx_backtest_runs_user_id ON strategy_backtest_runs(user_id);
