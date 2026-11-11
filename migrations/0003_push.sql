-- promemoria la sera: per ogni telefono solo l'indirizzo per le notifiche, l'ora scelta e il fuso orario. Nessun dato dei conti
CREATE TABLE IF NOT EXISTS push_subs (
  id TEXT PRIMARY KEY,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  hour INTEGER NOT NULL,
  tz TEXT NOT NULL,
  last_sent TEXT,
  created_at TEXT NOT NULL
);
