CREATE TABLE shifts (
    id INTEGER PRIMARY KEY,
    opened_by INTEGER NOT NULL,
    opened_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    opening_float_minor INTEGER NOT NULL CHECK (opening_float_minor >= 0),
    closed_by INTEGER,
    closed_at TEXT,
    counted_cash_minor INTEGER CHECK (counted_cash_minor >= 0),
    expected_cash_minor INTEGER CHECK (expected_cash_minor >= 0)
) STRICT;

CREATE UNIQUE INDEX single_open_shift ON shifts ((1)) WHERE closed_at IS NULL;

CREATE TABLE sales (
    id INTEGER PRIMARY KEY,
    shift_id INTEGER NOT NULL REFERENCES shifts(id),
    operator_id INTEGER NOT NULL,
    request_id TEXT NOT NULL UNIQUE,
    total_minor INTEGER NOT NULL CHECK (total_minor >= 0),
    tender_minor INTEGER NOT NULL CHECK (tender_minor >= total_minor),
    sold_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX sales_shift_id ON sales (shift_id);

CREATE TABLE sale_lines (
    sale_id INTEGER NOT NULL REFERENCES sales(id),
    variant_id INTEGER NOT NULL REFERENCES product_variants(id),
    description TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price_minor INTEGER NOT NULL CHECK (unit_price_minor >= 0),
    PRIMARY KEY (sale_id, variant_id)
) STRICT;

CREATE TABLE sale_voids (
    sale_id INTEGER PRIMARY KEY REFERENCES sales(id),
    operator_id INTEGER NOT NULL,
    reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
    voided_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

ALTER TABLE stock_movements ADD COLUMN sale_id INTEGER REFERENCES sales(id);
ALTER TABLE stock_movements ADD COLUMN operator_id INTEGER;
