function compact(name) {
  return name.normalize('NFC').replace(/\s/gu, '');
}

function key(name) {
  return compact(name).toLowerCase();
}

function distance(from, to) {
  const rows = from.length + 2;
  const columns = to.length + 2;
  const limit = from.length + to.length;
  const scores = Array.from({ length: rows }, () => Array(columns).fill(limit));
  const lastRow = new Map();
  for (let i = 0; i <= from.length; i++) scores[i + 1][1] = i;
  for (let j = 0; j <= to.length; j++) scores[1][j + 1] = j;

  for (let i = 1; i <= from.length; i++) {
    let lastColumn = 0;
    for (let j = 1; j <= to.length; j++) {
      const previousRow = lastRow.get(to[j - 1]) ?? 0;
      const previousColumn = lastColumn;
      const cost = Number(from[i - 1] !== to[j - 1]);
      if (cost === 0) lastColumn = j;
      scores[i + 1][j + 1] = Math.min(
        scores[i][j] + cost,
        scores[i][j + 1] + 1,
        scores[i + 1][j] + 1,
        scores[previousRow][previousColumn] + (i - previousRow) + (j - previousColumn) - 1,
      );
    }
    lastRow.set(from[i - 1], i);
  }
  return scores[rows - 1][columns - 1];
}

export async function suggestPlayers(query, search, limit) {
  const characters = Array.from(compact(query));
  if (characters.length < 4 || /^\p{Nd}+$/u.test(characters.join(''))) return [];

  const maxEdits = characters.length >= 7 ? 2 : 1;
  const target = Array.from(key(query));
  const longest = characters.length - maxEdits - 1;
  const shortest = Math.max(2, Math.floor(characters.length / 2));
  const prefixes = new Set([longest, shortest].map((length) => characters.slice(0, length).join('')));
  for (const prefix of prefixes) {
    const items = await search(prefix);
    const matches = [];
    const seen = new Set();
    for (const { id, username } of items) {
      const name = key(username);
      if (seen.has(id) || /^\p{Nd}+$/u.test(name)) continue;
      const edits = distance(target, Array.from(name));
      if (edits > maxEdits) continue;
      seen.add(id);
      matches.push({ id, name: username, suggested: true, edits });
    }
    if (!matches.length) continue;
    // A full result page may hide other equally close matches.
    if (matches.length === 1 && items.length >= limit) return [];
    return matches.sort((a, b) => a.edits - b.edits).map(({ id, name, suggested }) => ({ id, name, suggested }));
  }
  return [];
}
