ALTER TABLE product_variants ADD COLUMN image_type TEXT CHECK (image_type IS NULL OR image_type IN ('builtin', 'custom'));
ALTER TABLE product_variants ADD COLUMN image_data TEXT;
