import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openPreferences(directory = 'data') {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(directory, 'preferences.sqlite'));
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS player_preferences (
        user_id TEXT PRIMARY KEY NOT NULL,
        player_id INTEGER NOT NULL CHECK (player_id BETWEEN 1 AND 2147483647)
      ) STRICT;
    `);
    const read = db.prepare('SELECT player_id FROM player_preferences WHERE user_id = ?');
    const write = db.prepare(`
      INSERT INTO player_preferences (user_id, player_id) VALUES (?, ?)
      ON CONFLICT (user_id) DO UPDATE SET player_id = excluded.player_id
    `);
    const remove = db.prepare('DELETE FROM player_preferences WHERE user_id = ?');
    return {
      get(userId) {
        return read.get(userId)?.player_id;
      },
      set(userId, playerId) {
        if (typeof userId !== 'string' || !userId || !Number.isInteger(playerId)) {
          throw new TypeError('Expected a Discord user ID string and an integer player ID.');
        }
        write.run(userId, playerId);
      },
      delete(userId) {
        remove.run(userId);
      },
      close() {
        db.close();
      },
    };
  } catch (error) {
    db.close();
    throw error;
  }
}
