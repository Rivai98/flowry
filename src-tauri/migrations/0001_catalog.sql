CREATE TABLE products (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    brand TEXT NOT NULL DEFAULT ''
) STRICT;

CREATE TABLE product_variants (
    id INTEGER PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id),
    label TEXT NOT NULL DEFAULT '',
    sku TEXT NOT NULL COLLATE NOCASE UNIQUE,
    barcode TEXT UNIQUE,
    price_minor INTEGER NOT NULL CHECK (price_minor BETWEEN 0 AND 999999999),
    stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity BETWEEN 0 AND 999999999),
    reorder_level INTEGER NOT NULL DEFAULT 0 CHECK (reorder_level BETWEEN 0 AND 999999999)
) STRICT;

CREATE TABLE stock_movements (
    id INTEGER PRIMARY KEY,
    variant_id INTEGER NOT NULL REFERENCES product_variants(id),
    kind TEXT NOT NULL CHECK (kind IN ('receipt', 'adjustment', 'sale', 'void')),
    quantity_delta INTEGER NOT NULL CHECK (quantity_delta <> 0),
    note TEXT NOT NULL DEFAULT '',
    recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX product_variants_product_id ON product_variants(product_id);
CREATE INDEX stock_movements_variant_id ON stock_movements(variant_id);
