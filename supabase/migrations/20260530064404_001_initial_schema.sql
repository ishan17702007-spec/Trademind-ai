/*
  # TradeMind AI - Initial Database Schema

  1. New Tables
    - `accounts` - Stores uploaded CSV files as trading accounts
      - `id` (uuid, primary key)
      - `user_id` (uuid, references auth.users)
      - `name` (text, account name)
      - `broker` (text, broker name like MT5, Exness)
      - `created_at` (timestamp)
    
    - `trades` - Core trade data
      - `id` (uuid, primary key)
      - `user_id` (uuid, references auth.users)
      - `account_id` (uuid, references accounts)
      - `symbol` (text, trading pair)
      - `direction` (text, BUY/SELL)
      - `entry_price` (decimal)
      - `exit_price` (decimal)
      - `profit` (decimal)
      - `lot_size` (decimal)
      - `open_time` (timestamp)
      - `close_time` (timestamp)
      - `duration_minutes` (integer)
      - `commission` (decimal, default 0)
      - `created_at` (timestamp)
    
    - `trade_notes` - User journal notes
      - `id` (uuid, primary key)
      - `trade_id` (uuid, references trades)
      - `user_id` (uuid, references auth.users)
      - `setup` (text, trade setup description)
      - `notes` (text, general notes)
      - `mistakes` (text, what went wrong)
      - `lessons` (text, what was learned)
      - `created_at` (timestamp)
      - `updated_at` (timestamp)
    
    - `trade_tags` - Tag associations
      - `id` (uuid, primary key)
      - `trade_id` (uuid, references trades)
      - `tag` (text, tag name)
    
    - `insights` - AI-discovered patterns
      - `id` (uuid, primary key)
      - `user_id` (uuid, references auth.users)
      - `insight_type` (text, pattern category)
      - `insight_text` (text, the actual insight)
      - `confidence` (decimal, 0-1)
      - `metadata` (jsonb, additional data)
      - `created_at` (timestamp)
    
    - `coaching_reports` - AI coaching reports
      - `id` (uuid, primary key)
      - `user_id` (uuid, references auth.users)
      - `report_type` (text, daily/weekly/monthly)
      - `report_date` (date)
      - `content` (jsonb, full report data)
      - `created_at` (timestamp)
    
    - `ai_memory` - Long-term AI learning
      - `id` (uuid, primary key)
      - `user_id` (uuid, references auth.users)
      - `memory_type` (text, strength/weakness/pattern/goal)
      - `memory_key` (text, identifier)
      - `memory_value` (text, the memory content)
      - `importance` (integer, 1-10)
      - `created_at` (timestamp)
      - `updated_at` (timestamp)
    
    - `user_badges` - Gamification badges
      - `id` (uuid, primary key)
      - `user_id` (uuid, references auth.users)
      - `badge_type` (text, badge identifier)
      - `earned_at` (timestamp)
      - `metadata` (jsonb, additional badge data)
    
    - `user_scores` - Gamification scores (discipline, risk, consistency)
      - `id` (uuid, primary key)
      - `user_id` (uuid, references auth.users)
      - `score_date` (date)
      - `discipline_score` (decimal)
      - `risk_score` (decimal)
      - `consistency_score` (decimal)
      - `created_at` (timestamp)

  2. Security
    - Enable RLS on all tables
    - All policies restrict access to authenticated users only
    - Users can only access their own data

  3. Performance
    - Indexes on user_id, account_id, trade dates for fast queries
*/

-- Accounts table
CREATE TABLE IF NOT EXISTS accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  broker text DEFAULT 'Unknown',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own accounts"
  ON accounts FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own accounts"
  ON accounts FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own accounts"
  ON accounts FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Trades table
CREATE TABLE IF NOT EXISTS trades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  symbol text NOT NULL,
  direction text NOT NULL CHECK (direction IN ('BUY', 'SELL')),
  entry_price decimal(18,6) NOT NULL,
  exit_price decimal(18,6),
  profit decimal(18,6) DEFAULT 0,
  lot_size decimal(18,6) NOT NULL,
  open_time timestamptz NOT NULL,
  close_time timestamptz,
  duration_minutes integer DEFAULT 0,
  commission decimal(18,6) DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE trades ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own trades"
  ON trades FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own trades"
  ON trades FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own trades"
  ON trades FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own trades"
  ON trades FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Trade notes table
CREATE TABLE IF NOT EXISTS trade_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trade_id uuid NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  setup text DEFAULT '',
  notes text DEFAULT '',
  mistakes text DEFAULT '',
  lessons text DEFAULT '',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE trade_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own trade notes"
  ON trade_notes FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own trade notes"
  ON trade_notes FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own trade notes"
  ON trade_notes FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Trade tags table
CREATE TABLE IF NOT EXISTS trade_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trade_id uuid NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
  tag text NOT NULL
);

ALTER TABLE trade_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own trade tags"
  ON trade_tags FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM trades
      WHERE trades.id = trade_tags.trade_id
      AND trades.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create own trade tags"
  ON trade_tags FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM trades
      WHERE trades.id = trade_tags.trade_id
      AND trades.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete own trade tags"
  ON trade_tags FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM trades
      WHERE trades.id = trade_tags.trade_id
      AND trades.user_id = auth.uid()
    )
  );

-- Insights table
CREATE TABLE IF NOT EXISTS insights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  insight_type text NOT NULL,
  insight_text text NOT NULL,
  confidence decimal(5,4) DEFAULT 0.5,
  metadata jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE insights ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own insights"
  ON insights FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own insights"
  ON insights FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own insights"
  ON insights FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Coaching reports table
CREATE TABLE IF NOT EXISTS coaching_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  report_type text NOT NULL CHECK (report_type IN ('daily', 'weekly', 'monthly')),
  report_date date NOT NULL,
  content jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE coaching_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own coaching reports"
  ON coaching_reports FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own coaching reports"
  ON coaching_reports FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- AI memory table
CREATE TABLE IF NOT EXISTS ai_memory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  memory_type text NOT NULL,
  memory_key text NOT NULL,
  memory_value text NOT NULL,
  importance integer DEFAULT 5 CHECK (importance >= 1 AND importance <= 10),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE ai_memory ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own AI memory"
  ON ai_memory FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own AI memory"
  ON ai_memory FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own AI memory"
  ON ai_memory FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- User badges table
CREATE TABLE IF NOT EXISTS user_badges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  badge_type text NOT NULL,
  earned_at timestamptz DEFAULT now(),
  metadata jsonb DEFAULT '{}'
);

ALTER TABLE user_badges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own badges"
  ON user_badges FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own badges"
  ON user_badges FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- User scores table
CREATE TABLE IF NOT EXISTS user_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  score_date date NOT NULL,
  discipline_score decimal(5,2) DEFAULT 50 CHECK (discipline_score >= 0 AND discipline_score <= 100),
  risk_score decimal(5,2) DEFAULT 50 CHECK (risk_score >= 0 AND risk_score <= 100),
  consistency_score decimal(5,2) DEFAULT 50 CHECK (consistency_score >= 0 AND consistency_score <= 100),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE user_scores ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own scores"
  ON user_scores FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own scores"
  ON user_scores FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own scores"
  ON user_scores FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_trades_user_id ON trades(user_id);
CREATE INDEX IF NOT EXISTS idx_trades_account_id ON trades(account_id);
CREATE INDEX IF NOT EXISTS idx_trades_open_time ON trades(open_time);
CREATE INDEX IF NOT EXISTS idx_trades_close_time ON trades(close_time);
CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_insights_user_id ON insights(user_id);
CREATE INDEX IF NOT EXISTS idx_coaching_reports_user_date ON coaching_reports(user_id, report_date);
CREATE INDEX IF NOT EXISTS idx_ai_memory_user_type ON ai_memory(user_id, memory_type);
CREATE INDEX IF NOT EXISTS idx_user_scores_user_date ON user_scores(user_id, score_date);