-- Admission enquiries sent through the website. No date of birth, marks, documents or identity numbers.
CREATE TABLE admission_enquiries (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  student TEXT NOT NULL,
  guardian TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  course TEXT NOT NULL DEFAULT '',
  batch TEXT NOT NULL DEFAULT '',
  level TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  follow_up TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'visit', 'admitted', 'closed'))
);
CREATE INDEX admission_enquiries_status ON admission_enquiries (status, id);
CREATE INDEX admission_enquiries_follow_up ON admission_enquiries (follow_up);
