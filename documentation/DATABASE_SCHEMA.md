# Database schema

No database exists yet: static websites need none and agency records are files per client.

Planned for Phase 3 onwards: each module declares `requiredTables` (see MODULE_REGISTRY.md) and ships its own migration files; one database and credentials per customer; PostgreSQL in production; demo data separate from real data. Column-level design will be written here before Phase 3 code.
