CREATE TABLE operators (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('owner', 'cashier'))
) STRICT;

CREATE UNIQUE INDEX single_owner ON operators (role) WHERE role = 'owner';
