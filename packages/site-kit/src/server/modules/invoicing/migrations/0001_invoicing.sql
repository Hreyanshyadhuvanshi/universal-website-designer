-- Invoices written by staff. Money is kept in the smallest unit (cents, paise) as whole numbers,
-- quantities in hundredths and tax rates in hundredths of a percent, so that nothing is ever
-- worked out with fractions. An issued invoice keeps its number, lines and seller details as
-- they were; it is never edited or deleted, only paid or cancelled.

CREATE TABLE invoice_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  legal_name TEXT NOT NULL DEFAULT '',
  tax_label TEXT NOT NULL DEFAULT 'Tax',
  tax_number TEXT NOT NULL DEFAULT '',
  prefix TEXT NOT NULL DEFAULT 'INV-',
  first_number INTEGER NOT NULL DEFAULT 1 CHECK (first_number >= 1),
  default_rate INTEGER NOT NULL DEFAULT 0 CHECK (default_rate BETWEEN 0 AND 10000),
  due_days INTEGER NOT NULL DEFAULT 14 CHECK (due_days BETWEEN 0 AND 365),
  payment_note TEXT NOT NULL DEFAULT '',
  footer_note TEXT NOT NULL DEFAULT '',
  -- 1: the prices typed on a new invoice already include the tax (usual for shops)
  inclusive INTEGER NOT NULL DEFAULT 0 CHECK (inclusive IN (0, 1)),
  updated_at INTEGER NOT NULL DEFAULT 0
);
INSERT INTO invoice_settings (id) VALUES (1);

CREATE TABLE invoices (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'paid', 'void')),
  -- the running number, given when the invoice is issued and never given twice, also not after cancelling
  seq INTEGER UNIQUE,
  prefix TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL,
  currency TEXT NOT NULL,
  -- 1: the price of one already includes the tax, which is then taken out of it
  inclusive INTEGER NOT NULL DEFAULT 0 CHECK (inclusive IN (0, 1)),
  -- the online-store order this invoice was written for, if any
  order_id INTEGER,
  customer_name TEXT NOT NULL,
  customer_address TEXT NOT NULL DEFAULT '',
  customer_email TEXT NOT NULL DEFAULT '',
  customer_tax_number TEXT NOT NULL DEFAULT '',
  issue_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  -- printed on the invoice
  note TEXT NOT NULL DEFAULT '',
  -- the seller's name, address, tax number and payment words at the time of issuing (JSON)
  seller TEXT NOT NULL DEFAULT '',
  net INTEGER NOT NULL DEFAULT 0,
  tax INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  paid_on TEXT NOT NULL DEFAULT '',
  paid_how TEXT NOT NULL DEFAULT '',
  void_reason TEXT NOT NULL DEFAULT ''
);
CREATE INDEX invoices_status ON invoices (status, id);
-- one live invoice for an order; a cancelled one may be written again
CREATE UNIQUE INDEX invoices_order ON invoices (order_id) WHERE order_id IS NOT NULL AND status <> 'void';

CREATE TABLE invoice_lines (
  invoice_id INTEGER NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  description TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  -- negative for a discount
  unit INTEGER NOT NULL,
  rate INTEGER NOT NULL CHECK (rate BETWEEN 0 AND 10000),
  PRIMARY KEY (invoice_id, position)
);
