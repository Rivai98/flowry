CREATE TABLE store_settings (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL
) STRICT;

INSERT INTO store_settings (setting_key, setting_value) VALUES ('shop_name', 'Flowery');
