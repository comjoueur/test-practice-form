-- Reports now store the answers to the dynamic question list as JSON.
DROP TABLE IF EXISTS reports;
CREATE TABLE reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_type TEXT NOT NULL,
  anonymous INTEGER NOT NULL,
  first_name TEXT,
  last_name TEXT,
  email TEXT,
  phone TEXT,
  extension TEXT,
  address TEXT NOT NULL,
  latitude REAL,
  longitude REAL,
  answers TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
