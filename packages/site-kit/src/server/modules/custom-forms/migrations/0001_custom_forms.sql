-- Answers to the forms that a business defined itself. The questions are in the website's own configuration; what was asked is kept
-- with each answer (in the website's main language), so a later change of a question never changes an old answer.
CREATE TABLE form_submissions (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  form_id TEXT NOT NULL,
  form_title TEXT NOT NULL,
  -- the person's name (or email or phone), for lists and messages
  who TEXT NOT NULL,
  phone TEXT NOT NULL,
  -- JSON list of { id, label, value }
  answers TEXT NOT NULL,
  locale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'read', 'closed'))
);
CREATE INDEX form_submissions_form ON form_submissions (form_id, id);
