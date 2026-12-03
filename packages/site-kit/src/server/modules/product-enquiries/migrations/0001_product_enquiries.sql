-- Questions about products sent through the website. Nothing is ordered, reserved or paid here.
CREATE TABLE product_enquiries (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  product_id TEXT NOT NULL DEFAULT '',
  product_name TEXT NOT NULL DEFAULT '',
  wanted_option TEXT NOT NULL DEFAULT '',
  quantity TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  staff_note TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'replied', 'waiting', 'completed', 'closed'))
);
CREATE INDEX product_enquiries_status ON product_enquiries (status, id);
CREATE INDEX product_enquiries_product ON product_enquiries (product_id, id);
