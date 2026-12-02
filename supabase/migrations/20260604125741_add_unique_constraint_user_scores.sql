/*
  # Add unique constraint to user_scores

  Adds a unique constraint on (user_id, score_date) so that upsert
  works correctly when recalculating daily scores.
*/

ALTER TABLE user_scores ADD CONSTRAINT user_scores_user_id_score_date_key UNIQUE (user_id, score_date);
