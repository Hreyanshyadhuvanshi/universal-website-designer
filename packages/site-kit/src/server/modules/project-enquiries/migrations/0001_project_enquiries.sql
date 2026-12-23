-- Project enquiries from the "get your website" form. No documents, identity numbers or payment data.
CREATE TABLE project_enquiries (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  business TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  whatsapp TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  location TEXT NOT NULL,
  website TEXT NOT NULL DEFAULT '',
  site_type TEXT NOT NULL,
  pages TEXT NOT NULL,
  features TEXT NOT NULL DEFAULT '',
  demo_id TEXT NOT NULL DEFAULT '',
  demo_name TEXT NOT NULL DEFAULT '',
  palette TEXT NOT NULL DEFAULT '',
  idea TEXT NOT NULL DEFAULT '',
  budget TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  staff_note TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'discussion', 'quoted', 'progress', 'completed', 'rejected'))
);
CREATE INDEX project_enquiries_status ON project_enquiries (status, id);
