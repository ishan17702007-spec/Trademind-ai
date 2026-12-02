/*
  # MT5 Autobots Table
  Stores user-created MT5 Expert Advisor configurations.
  Each bot can be published/shared with the community.
*/

CREATE TABLE IF NOT EXISTS autobots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Identity
  name text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  version text NOT NULL DEFAULT '1.0',

  -- Trading setup
  symbols text[] NOT NULL DEFAULT '{}',
  timeframe text NOT NULL DEFAULT 'H1',
  direction text NOT NULL DEFAULT 'both',       -- 'buy' | 'sell' | 'both'

  -- Entry conditions (stored as JSON array of condition objects)
  entry_conditions jsonb NOT NULL DEFAULT '[]',

  -- Exit / risk
  stop_loss_type text NOT NULL DEFAULT 'pips',  -- 'pips' | 'atr' | 'fixed'
  stop_loss_value numeric NOT NULL DEFAULT 20,
  take_profit_type text NOT NULL DEFAULT 'rr',  -- 'rr' | 'pips' | 'fixed'
  take_profit_value numeric NOT NULL DEFAULT 2,
  lot_type text NOT NULL DEFAULT 'fixed',       -- 'fixed' | 'risk_pct'
  lot_value numeric NOT NULL DEFAULT 0.1,
  max_trades_per_day integer NOT NULL DEFAULT 3,
  max_drawdown_pct numeric NOT NULL DEFAULT 5,

  -- Session filter
  trade_sessions text[] NOT NULL DEFAULT '{}',  -- ['london','new_york','asian']

  -- Advanced filters
  min_atr numeric NOT NULL DEFAULT 0,
  trend_filter text NOT NULL DEFAULT 'none',    -- 'none' | 'ema50' | 'ema200' | 'adx'
  news_filter boolean NOT NULL DEFAULT false,

  -- Sharing
  is_published boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  likes integer NOT NULL DEFAULT 0,
  copies integer NOT NULL DEFAULT 0,
  tags text[] NOT NULL DEFAULT '{}',

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE autobots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_own_autobots" ON autobots FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR is_published = true);

CREATE POLICY "insert_own_autobots" ON autobots FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "update_own_autobots" ON autobots FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "delete_own_autobots" ON autobots FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_autobots_user_id ON autobots(user_id);
CREATE INDEX IF NOT EXISTS idx_autobots_published ON autobots(is_published) WHERE is_published = true;
