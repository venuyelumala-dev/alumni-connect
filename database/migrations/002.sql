LOCK TABLE profiles, skills, user_skills, transitions IN ACCESS EXCLUSIVE MODE;
ALTER TABLE profiles ADD COLUMN skills text[] NOT NULL DEFAULT '{}';
ALTER TABLE profiles ADD COLUMN transition_status text CHECK (transition_status IN ('pending','approved','rejected'));
UPDATE profiles p SET skills = grouped.skills FROM
  (SELECT user_id, array_agg(skill ORDER BY skill) AS skills FROM user_skills GROUP BY user_id) grouped
  WHERE grouped.user_id = p.user_id;
UPDATE profiles p SET transition_status=t.status FROM transitions t WHERE t.user_id=p.user_id;
DROP TABLE user_skills;
DROP TABLE skills;
DROP TABLE transitions;
