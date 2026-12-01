ALTER TABLE products ADD COLUMN image_type TEXT CHECK (image_type IS NULL OR image_type IN ('builtin', 'custom'));
ALTER TABLE products ADD COLUMN image_data TEXT;

CREATE TABLE sku_allocation (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    next_value INTEGER NOT NULL CHECK (next_value > 0)
) STRICT;
INSERT INTO sku_allocation (id, next_value) VALUES (1, 1);

CREATE TABLE catalog_requests (
    request_id TEXT PRIMARY KEY,
    operator_id INTEGER NOT NULL REFERENCES operators(id),
    product_id INTEGER NOT NULL REFERENCES products(id),
    result_variant_id INTEGER REFERENCES product_variants(id),
    request_hash TEXT NOT NULL
) STRICT;
