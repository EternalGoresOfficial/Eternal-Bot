import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { appendSummary, feedId, finishLine, snapshotEvents, summaryContent, topics } from './events.js';

const pageSize = 50;
const pagesPerPoll = 3;
const minute = 60_000;

export function openSubscriptions({ get, send, directory = 'data', onError = () => {} }) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(directory, 'subscriptions.sqlite'));
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS subscriptions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        topic TEXT NOT NULL,
        cursor TEXT,
        pending TEXT,
        UNIQUE (guild_id, channel_id, topic)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS subscription_events (
        subscription_id INTEGER NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
        event_key TEXT NOT NULL,
        PRIMARY KEY (subscription_id, event_key)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS subscription_outbox (
        subscription_id INTEGER PRIMARY KEY REFERENCES subscriptions(id) ON DELETE CASCADE,
        delivery_id TEXT NOT NULL,
        content TEXT NOT NULL
      ) STRICT;
    `);
  } catch (error) {
    db.close();
    throw error;
  }

  const add = db.prepare('INSERT OR IGNORE INTO subscriptions (guild_id, channel_id, topic) VALUES (?, ?, ?)');
  const remove = db.prepare('DELETE FROM subscriptions WHERE guild_id = ? AND channel_id = ? AND topic = ?');
  const removeChannel = db.prepare('DELETE FROM subscriptions WHERE guild_id = ? AND channel_id = ?');
  const forGuild = db.prepare('SELECT channel_id AS channelId, topic FROM subscriptions WHERE guild_id = ? ORDER BY channel_id, topic');
  const all = db.prepare('SELECT id, topic, cursor FROM subscriptions ORDER BY id');
  const fetchRow = db.prepare('SELECT * FROM subscriptions WHERE id = ?');
  const update = db.prepare('UPDATE subscriptions SET cursor = ?, pending = ? WHERE id = ?');
  const seen = db.prepare('INSERT OR IGNORE INTO subscription_events VALUES (?, ?)');
  const fetchOutbox = db.prepare('SELECT delivery_id AS deliveryId, content FROM subscription_outbox WHERE subscription_id = ?');
  const addOutbox = db.prepare('INSERT INTO subscription_outbox VALUES (?, ?, ?)');
  const removeOutbox = db.prepare('DELETE FROM subscription_outbox WHERE subscription_id = ? AND delivery_id = ?');
  let running;
  let timer;
  let closing;

  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      work();
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function applySnapshot(rows, home) {
    const ids = Array.isArray(home.feed) ? home.feed.map(entry => feedId(entry?.id)) : undefined;
    const newest = ids?.every(id => id > 0n)
      ? ids.reduce((max, id) => id > max ? id : max, 0n) : undefined;
    const snapshots = new Map(topics.filter(topic => topic !== 'finishes')
      .map(topic => [topic, snapshotEvents(topic, home)]));

    transaction(() => {
      for (const { id } of rows) {
        const row = fetchRow.get(id);
        if (!row) continue;
        if (row.topic === 'finishes') {
          if (row.cursor === null && newest !== undefined) update.run(String(newest), row.pending, id);
          continue;
        }
        const events = snapshots.get(row.topic);
        if (events === undefined) continue;
        const fresh = events.filter(event => seen.run(id, event.key).changes > 0);
        const pending = row.cursor !== null && fresh.length
          ? appendSummary(row.pending, fresh.map(event => event.line)) : row.pending;
        update.run('0', pending, id);
      }
    });
    if (newest === undefined && rows.some(row => row.topic === 'finishes' && row.cursor === null && fetchRow.get(row.id))) {
      throw new Error('Invalid public finish baseline.');
    }
  }

  async function collectFinishes(rows) {
    const active = rows.map(({ id }) => fetchRow.get(id))
      .filter(row => row?.topic === 'finishes' && row.cursor !== null);
    if (!active.length) return;
    let afterId = active.reduce((min, row) => {
      const cursor = BigInt(row.cursor);
      return cursor < min ? cursor : min;
    }, BigInt(active[0].cursor));

    for (let page = 0; page < pagesPerPoll; page++) {
      if (!active.some(({ id }) => fetchRow.get(id))) return;
      const data = await get('/home/feed', { after_id: String(afterId) });
      if (!Array.isArray(data)) throw new Error('Invalid public finish feed.');
      const events = new Map();
      for (const row of data) {
        const id = feedId(row?.id);
        if (id === undefined || id === 0n) throw new Error('Invalid public finish ID.');
        if (id > afterId && !events.has(id)) events.set(id, finishLine(row));
      }
      const ordered = [...events].sort(([a], [b]) => a < b ? -1 : 1);
      if (!ordered.length) return;
      afterId = ordered.at(-1)[0];
      transaction(() => {
        for (const { id } of active) {
          const row = fetchRow.get(id);
          if (!row) continue;
          const cursor = BigInt(row.cursor);
          if (cursor >= afterId) continue;
          const lines = ordered.filter(([eventId]) => eventId > cursor).map(([, line]) => line);
          update.run(String(afterId), appendSummary(row.pending, lines), id);
        }
      });
      if (data.length < pageSize) return;
    }
  }

  async function deliver(rows) {
    const failures = [];
    const blockedChannels = new Set();
    for (const { id } of rows) {
      const row = fetchRow.get(id);
      if (!row || blockedChannels.has(row.channel_id)) continue;
      let delivery = fetchOutbox.get(id);
      if (!delivery && row.pending) {
        delivery = {
          deliveryId: randomBytes(12).toString('hex'),
          content: summaryContent(row.topic, row.pending),
        };
        transaction(() => {
          addOutbox.run(id, delivery.deliveryId, delivery.content);
          update.run(row.cursor, null, id);
        });
      }
      if (!delivery) continue;
      try {
        await send({ guildId: row.guild_id, channelId: row.channel_id, topic: row.topic, ...delivery });
        removeOutbox.run(id, delivery.deliveryId);
      } catch (error) {
        blockedChannels.add(row.channel_id);
        if (error?.permanent) removeChannel.run(row.guild_id, row.channel_id);
        else failures.push(error);
      }
    }
    if (failures.length) throw new AggregateError(failures, 'Could not deliver Eternal Gores notifications.');
  }

  async function run() {
    const rows = all.all();
    if (!rows.length) return;
    const failures = [];
    const attempt = async (work) => {
      try {
        await work();
      } catch (error) {
        failures.push(error);
      }
    };
    if (rows.some(row => row.topic !== 'finishes' || row.cursor === null)) {
      await attempt(async () => applySnapshot(rows, await get('/home', {}, {
        revalidate: rows.some(row => row.cursor === null),
      })));
    }
    if (rows.some(row => row.topic === 'finishes' && row.cursor !== null)) {
      await attempt(() => collectFinishes(rows));
    }
    await attempt(() => deliver(rows));
    if (failures.length) throw new AggregateError(failures, 'Eternal Gores subscriptions poll failed.');
  }

  function poll() {
    if (closing) return closing;
    running ??= run().finally(() => { running = undefined; });
    return running;
  }

  function start() {
    if (timer || closing) return;
    const tick = () => { void poll().catch(onError); };
    timer = setInterval(tick, minute);
    timer.unref();
    tick();
  }

  function close() {
    clearInterval(timer);
    closing ??= Promise.resolve(running).catch(() => {}).then(() => db.close());
    return closing;
  }

  return {
    subscribe(guildId, channelId, topic) {
      if (!topics.includes(topic)) throw new RangeError('Unknown notification topic.');
      return add.run(guildId, channelId, topic).changes > 0;
    },
    unsubscribe(guildId, channelId, topic) {
      return remove.run(guildId, channelId, topic).changes > 0;
    },
    list(guildId) {
      return forGuild.all(guildId).map(({ channelId, topic }) => ({ channelId, topic }));
    },
    poll,
    start,
    close,
  };
}
