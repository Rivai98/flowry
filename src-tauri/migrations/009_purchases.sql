CREATE TABLE suppliers (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) > 0),
    phone TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE purchase_invoices (
    id INTEGER PRIMARY KEY,
    supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
    operator_id INTEGER NOT NULL REFERENCES operators(id),
    invoice_ref TEXT NOT NULL CHECK (length(trim(invoice_ref)) > 0),
    request_id TEXT NOT NULL UNIQUE CHECK (length(trim(request_id)) > 0),
    received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE purchase_invoice_lines (
    id INTEGER PRIMARY KEY,
    invoice_id INTEGER NOT NULL REFERENCES purchase_invoices(id),
    variant_id INTEGER NOT NULL REFERENCES product_variants(id),
    quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 999999999),
    cost_minor INTEGER NOT NULL CHECK (cost_minor BETWEEN 0 AND 999999999),
    UNIQUE (invoice_id, variant_id)
) STRICT;

CREATE INDEX purchase_invoices_supplier_id ON purchase_invoices (supplier_id);
CREATE INDEX purchase_invoices_operator_id ON purchase_invoices (operator_id);
CREATE INDEX purchase_invoice_lines_invoice_id ON purchase_invoice_lines (invoice_id);
CREATE INDEX purchase_invoice_lines_variant_id ON purchase_invoice_lines (variant_id);
