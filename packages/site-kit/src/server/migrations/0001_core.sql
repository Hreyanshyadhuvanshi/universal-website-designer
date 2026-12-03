-- Core tables used by every dynamic website. Times are milliseconds since 1970 (UTC).
CREATE TABLE rate_limits (
  bucket TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  hits INTEGER NOT NULL
);
