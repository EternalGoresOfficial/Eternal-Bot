import { limit, safe } from '../discord/components.js';

export const topics = ['daily', 'releases', 'news', 'finishes'];
const titles = { daily: 'Карта дня', releases: 'Новые карты', news: 'Новости Eternal Gores', finishes: 'Новые финиши' };
const maxFeedId = 9_223_372_036_854_775_807n;
const site = 'https://eternal-gores.com';

export function feedId(value) {
  if (typeof value !== 'string' && !Number.isSafeInteger(value)) return undefined;
  const text = String(value);
  if (!/^\d{1,19}$/.test(text)) return undefined;
  const id = BigInt(text);
  return id <= maxFeedId ? id : undefined;
}

const label = (value, length = 65) => safe(limit(value, length));
const mapLink = ({ id }) => Number.isInteger(id) && id > 0 ? ` · [Карта](${site}/maps/${id}/preview)` : '';

function newsLink(value) {
  if (typeof value !== 'string' || value.length > 200 || /[\s\\()<>]/.test(value)) return '';
  try {
    const url = new URL(value, site);
    if (url.origin === site && !url.username && !url.password) return ` · [Читать](${url.href})`;
  } catch {
    // The title is still available.
  }
  return '';
}

export function snapshotEvents(topic, home) {
  if (topic === 'daily') {
    if (home.map_of_day === null) return [];
    const daily = home.map_of_day;
    if (!daily?.map || !/^\d{4}-\d{2}-\d{2}$/.test(daily.date)) return undefined;
    return [{ key: daily.date, line: `${daily.date} · **${label(daily.map.name)}**${mapLink(daily.map)}` }];
  }
  if (topic === 'releases' && Array.isArray(home.new_maps)) {
    return home.new_maps.filter(map => Number.isInteger(map?.id) && map.id > 0)
      .map(map => ({
        key: String(map.id),
        line: `**${label(map.name)}** · ${label(map.difficulty, 25)}${mapLink(map)}`,
      })).reverse();
  }
  if (topic === 'news' && Array.isArray(home.news)) {
    return home.news
      .filter(item => typeof item?.title === 'string' && item.title.trim())
      .map(item => ({
        key: ['number', 'string'].includes(typeof item.id) ? `id:${item.id}`
          : JSON.stringify([item.date ?? item.published_at, item.url, item.title]),
        line: `**${label(item.title, 100)}**${newsLink(item.url)}`,
      })).reverse();
  }
  return undefined;
}

export function finishLine(event) {
  const names = (Array.isArray(event.team) && event.team.length ? event.team : [event.player])
    .map(player => label(player?.username, 24)).slice(0, 3).join(' + ');
  const timeMs = event.time_ms;
  const time = Number.isSafeInteger(timeMs) && timeMs >= 0
    ? ` · ${Math.floor(timeMs / 60_000)}:${String(Math.floor(timeMs / 1000) % 60).padStart(2, '0')}.${String(timeMs % 1000).padStart(3, '0')}`
    : '';
  return `${names} — **${label(event.map?.name, 45)}**${time}`;
}

const lineCount = 8;

export function appendSummary(previous, lines) {
  const summary = previous ? JSON.parse(previous) : { count: 0, lines: [] };
  summary.count += lines.length;
  summary.lines.push(...lines.slice(0, lineCount - summary.lines.length));
  return JSON.stringify(summary);
}

export function summaryContent(topic, pending) {
  const { count, lines } = JSON.parse(pending);
  let content = `**${titles[topic]}**`;
  let shown = 0;
  for (const line of lines) {
    if (content.length + line.length > 1860) break;
    content += `\n• ${line}`;
    shown++;
  }
  if (shown < count) content += `\nЕщё событий: ${count - shown}`;
  return content;
}
