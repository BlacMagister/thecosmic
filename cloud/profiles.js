export const listSQL = 'SELECT id,name,avatar FROM profiles ORDER BY id'

export function schema(db) {
  return [
    db.prepare('CREATE TABLE IF NOT EXISTS room(id INTEGER PRIMARY KEY CHECK(id=1),message TEXT NOT NULL)'),
    db.prepare('INSERT OR IGNORE INTO room VALUES(1,?)').bind('Selamat datang di semestamu.'),
    db.prepare('CREATE TABLE IF NOT EXISTS sessions(id BLOB PRIMARY KEY,expires INTEGER NOT NULL)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS profiles(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      avatar INTEGER NOT NULL,
      message TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '{}',
      version INTEGER NOT NULL DEFAULT 0
    )`),
    db.prepare(`INSERT OR IGNORE INTO profiles(id,name,avatar,message)
      SELECT 1,'Utama',0,message FROM room WHERE id=1`),
    db.prepare(`CREATE TABLE IF NOT EXISTS profile_sessions(
      parent BLOB NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      tab TEXT NOT NULL, profile INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      ticket TEXT NOT NULL, PRIMARY KEY(parent,tab)
    )`)
  ]
}
