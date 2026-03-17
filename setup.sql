-- Run this in Supabase SQL Editor

-- 1. Problem stats (one row per user per problem, updates in place)
CREATE TABLE problem_stats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users NOT NULL,
  problem_key text NOT NULL,
  op text NOT NULL,
  a int4 NOT NULL,
  b int4 NOT NULL,
  avg_ms float8 NOT NULL DEFAULT 0,
  count int4 NOT NULL DEFAULT 0,
  last_seen timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, problem_key)
);

ALTER TABLE problem_stats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users see own stats" ON problem_stats FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own stats" ON problem_stats FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own stats" ON problem_stats FOR UPDATE USING (auth.uid() = user_id);

-- 2. High scores for leaderboard (one row per user per op per digit_size)
CREATE TABLE high_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users NOT NULL,
  display_name text NOT NULL DEFAULT 'anonymous',
  op text NOT NULL,
  digit_size int4 NOT NULL,
  score int4 NOT NULL DEFAULT 0,
  avg_ms float8 NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, op, digit_size)
);

ALTER TABLE high_scores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view high scores" ON high_scores FOR SELECT USING (true);
CREATE POLICY "Users insert own scores" ON high_scores FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own scores" ON high_scores FOR UPDATE USING (auth.uid() = user_id);

-- 3. Cleanup: delete solved_problems older than 5 sessions per user
-- (We'll handle this in app code, not a DB trigger for now)
