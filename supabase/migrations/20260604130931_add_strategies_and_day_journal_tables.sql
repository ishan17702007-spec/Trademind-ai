/*
  # Strategy Centre & Day Journal Tables

  1. New Tables

    - `strategies`
      - `id` (uuid, primary key)
      - `user_id` (uuid, FK to auth.users)
      - `name` (text) – strategy name
      - `description` (text)
      - `rules` (text) – entry/exit rules
      - `timeframes` (text[]) – e.g. ['M15','H1']
      - `symbols` (text[]) – markets it applies to
      - `tags` (text[])
      - `status` (text) – 'active' | 'testing' | 'retired'
      - `win_rate_target` (numeric) – target win rate %
      - `rr_target` (numeric) – target risk:reward
      - `notes` (text)
      - `created_at`, `updated_at`

    - `day_journal_entries`
      - `id` (uuid, primary key)
      - `user_id` (uuid, FK to auth.users)
      - `entry_date` (date, unique per user)
      - `market_conditions` (text) – what the market did
      - `what_happened` (text) – full day recap
      - `what_went_wrong` (text)
      - `what_went_right` (text)
      - `emotions` (text) – emotional state / psychology
      - `mood` (text) – 'great' | 'good' | 'neutral' | 'bad' | 'terrible'
      - `lessons` (text)
      - `tomorrow_plan` (text)
      - `created_at`, `updated_at`

  2. Security
    - RLS enabled on both tables
    - Users can only access their own rows
*/

-- Strategies table
CREATE TABLE IF NOT EXISTS strategies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  rules text NOT NULL DEFAULT '',
  timeframes text[] NOT NULL DEFAULT '{}',
  symbols text[] NOT NULL DEFAULT '{}',
  tags text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'testing',
  win_rate_target numeric NOT NULL DEFAULT 0,
  rr_target numeric NOT NULL DEFAULT 0,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE strategies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can select own strategies"
  ON strategies FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own strategies"
  ON strategies FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own strategies"
  ON strategies FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own strategies"
  ON strategies FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_strategies_user_id ON strategies(user_id);

-- Day journal entries table
CREATE TABLE IF NOT EXISTS day_journal_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entry_date date NOT NULL,
  market_conditions text NOT NULL DEFAULT '',
  what_happened text NOT NULL DEFAULT '',
  what_went_wrong text NOT NULL DEFAULT '',
  what_went_right text NOT NULL DEFAULT '',
  emotions text NOT NULL DEFAULT '',
  mood text NOT NULL DEFAULT 'neutral',
  lessons text NOT NULL DEFAULT '',
  tomorrow_plan text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT day_journal_entries_user_date_key UNIQUE (user_id, entry_date)
);

ALTER TABLE day_journal_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can select own journal entries"
  ON day_journal_entries FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own journal entries"
  ON day_journal_entries FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own journal entries"
  ON day_journal_entries FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own journal entries"
  ON day_journal_entries FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_day_journal_user_id ON day_journal_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_day_journal_entry_date ON day_journal_entries(user_id, entry_date);
