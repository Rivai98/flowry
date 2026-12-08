-- Preflight: abort without mutating data or inventing operators if any historical
-- row references a missing operator_id.
CREATE TEMP TABLE _v8_preflight (id INTEGER PRIMARY KEY CHECK (id = 1));
CREATE TEMP TRIGGER _v8_preflight_orphans
BEFORE INSERT ON _v8_preflight
BEGIN
    SELECT RAISE(ABORT, 'orphan operator_id in sales')
    WHERE EXISTS (
        SELECT 1 FROM sales s
        WHERE NOT EXISTS (SELECT 1 FROM operators o WHERE o.id = s.operator_id)
    );
    SELECT RAISE(ABORT, 'orphan operator_id in sale_voids')
    WHERE EXISTS (
        SELECT 1 FROM sale_voids v
        WHERE NOT EXISTS (SELECT 1 FROM operators o WHERE o.id = v.operator_id)
    );
    SELECT RAISE(ABORT, 'orphan operator_id in stock_movements')
    WHERE EXISTS (
        SELECT 1 FROM stock_movements m
        WHERE m.operator_id IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM operators o WHERE o.id = m.operator_id)
    );
END;
INSERT INTO _v8_preflight (id) VALUES (1);
DROP TRIGGER _v8_preflight_orphans;
DROP TABLE _v8_preflight;

-- Rebuild sales without shift_id while retaining legacy shifts history.
CREATE TABLE sales_v8 (
    id INTEGER PRIMARY KEY,
    operator_id INTEGER NOT NULL REFERENCES operators(id),
    request_id TEXT NOT NULL UNIQUE,
    total_minor INTEGER NOT NULL CHECK (total_minor >= 0),
    tender_minor INTEGER NOT NULL CHECK (tender_minor >= total_minor),
    sold_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

INSERT INTO sales_v8 (id, operator_id, request_id, total_minor, tender_minor, sold_at)
SELECT id, operator_id, request_id, total_minor, tender_minor, sold_at
FROM sales;

DROP TABLE sales;
ALTER TABLE sales_v8 RENAME TO sales;
CREATE INDEX sales_operator_id ON sales (operator_id);

-- Rebuild sale_voids with operator_id foreign key.
CREATE TABLE sale_voids_v8 (
    sale_id INTEGER PRIMARY KEY REFERENCES sales(id),
    operator_id INTEGER NOT NULL REFERENCES operators(id),
    reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
    voided_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

INSERT INTO sale_voids_v8 (sale_id, operator_id, reason, voided_at)
SELECT sale_id, operator_id, reason, voided_at
FROM sale_voids;

DROP TABLE sale_voids;
ALTER TABLE sale_voids_v8 RENAME TO sale_voids;

-- Rebuild stock_movements with operator_id foreign key.
CREATE TABLE stock_movements_v8 (
    id INTEGER PRIMARY KEY,
    variant_id INTEGER NOT NULL REFERENCES product_variants(id),
    kind TEXT NOT NULL CHECK (kind IN ('receipt', 'adjustment', 'sale', 'void')),
    quantity_delta INTEGER NOT NULL CHECK (quantity_delta <> 0),
    note TEXT NOT NULL DEFAULT '',
    recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sale_id INTEGER REFERENCES sales(id),
    operator_id INTEGER REFERENCES operators(id)
) STRICT;

INSERT INTO stock_movements_v8 (id, variant_id, kind, quantity_delta, note, recorded_at, sale_id, operator_id)
SELECT id, variant_id, kind, quantity_delta, note, recorded_at, sale_id, operator_id
FROM stock_movements;

DROP TABLE stock_movements;
ALTER TABLE stock_movements_v8 RENAME TO stock_movements;
CREATE INDEX stock_movements_variant_id ON stock_movements (variant_id);
CREATE INDEX stock_movements_sale_id ON stock_movements (sale_id);
