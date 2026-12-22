-- Quotations written by staff, with the same money rules as invoices: whole numbers in the smallest unit,
-- quantities in hundredths, tax rates in hundredths of a percent. An issued quotation keeps its number,
-- lines and seller details as they were; it is only accepted or declined. Nothing is sent by the website.
CREATE TABLE quotations (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'accepted', 'declined')),
  -- the running number, given when the quotation is issued and never given twice
  seq INTEGER UNIQUE,
  prefix TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  currency TEXT NOT NULL,
  inclusive INTEGER NOT NULL DEFAULT 0 CHECK (inclusive IN (0, 1)),
  customer_name TEXT NOT NULL,
  customer_address TEXT NOT NULL DEFAULT '',
  customer_email TEXT NOT NULL DEFAULT '',
  customer_tax_number TEXT NOT NULL DEFAULT '',
  issue_date TEXT NOT NULL,
  valid_until TEXT NOT NULL,
  -- printed on the quotation
  note TEXT NOT NULL DEFAULT '',
  -- the seller's name, address and tax number at the time of issuing (JSON)
  seller TEXT NOT NULL DEFAULT '',
  net INTEGER NOT NULL DEFAULT 0,
  tax INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  -- the draft invoice made from it, if any
  invoice_id INTEGER
);
CREATE INDEX quotations_status ON quotations (status, id);

CREATE TABLE quotation_lines (
  quotation_id INTEGER NOT NULL REFERENCES quotations (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  description TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  -- negative for a discount
  unit INTEGER NOT NULL,
  rate INTEGER NOT NULL CHECK (rate BETWEEN 0 AND 10000),
  PRIMARY KEY (quotation_id, position)
);
