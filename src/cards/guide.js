const sections = [
  { title: 'Игроки', symbol: 'UserRound', commands: ['/set', '/profile', '/progress', '/stats', '/finishes', '/compare'] },
  { title: 'Кланы', symbol: 'Shield', commands: ['/clan info', '/clan members', '/clan stats', '/clan history', '/clan activity', '/top clans'] },
  { title: 'Игровой мир', symbol: 'Compass', commands: ['/home', '/map', '/daily', '/records', '/servers', '/top players'] },
  { title: 'Подписки', symbol: 'Radio', commands: ['/subscribe', '/subscriptions', '/unsubscribe'] },
];

export function guide(model, esc, icon) {
  const entries = Array.isArray(model.commands) ? model.commands.filter(Boolean) : [];
  const commands = new Map(entries.map(({ usage, description }) => [usage, description]));
  const help = commands.has('/help')
    ? `<div class="helpShortcut"><code>/help</code><span>${esc(commands.get('/help'))}</span></div>` : '';
  const groups = sections.map(({ title, symbol, commands: usages }) => `<section class="pane helpGroup">
    <h2>${icon(symbol)}${title}</h2><dl>${usages.filter((usage) => commands.has(usage)).map((usage) => {
    const alias = usage === '/profile' && commands.has('/player') ? '<small>/player</small>' : '';
    return `<div><dt><code>${usage}</code>${alias}</dt><dd>${esc(commands.get(usage))}</dd></div>`;
  }).join('')}</dl>${usages.includes('/subscribe') && commands.has('/subscribe')
    ? '<p class="helpPermission">Требуется право «Управление сервером»</p>' : ''}</section>`).join('');
  return `<header class="pane helpHeader">
    <span class="helpEmblem" aria-hidden="true">${icon('BookOpen')}</span>
    <div><div class="brand">ETERNAL-GORES</div><h1>Команды</h1></div>
    ${help}
  </header>
  ${groups}
  <footer class="pane helpFooter">
    <div><span>Сохраните ник для команд о своём игроке</span>
      <div><code>${esc(model.nicknameExample ?? '/set nickname:RoflikBEST')}</code>${icon('ArrowRight')}<code>/profile</code></div>
      <small><code>/progress</code> · <code>/finishes</code> · <code>/compare opponent:ник</code></small>
    </div>
    <div><span>Поиск игрока по точному нику или <code>#ID</code></span>
      <div><code>${esc(model.example ?? '/profile player:RoflikBEST')}</code></div>
      <small>Свой клан <code>/clan info</code> · <code>/clan members</code></small>
    </div>
  </footer>`;
}

export const guideCss = `
#card.helpPage{grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:8.7cqw minmax(0,1fr) 8.6cqw;background:#191919}
#card .helpHeader,#card .helpFooter{grid-column:1/-1}
#card .helpHeader{
  gap:1.55cqw;padding:0 2cqw;
  background:radial-gradient(ellipse at 2% 15%,#ffffff22,transparent 58%),linear-gradient(105deg,#0002,#0004);
}
.helpEmblem{
  display:grid;place-items:center;width:5.5cqw;height:5.5cqw;flex:none;border-radius:1.45cqw;color:#f5f5f5;
  border:1px solid #ffffff72;background:linear-gradient(135deg,#ffffff46,#0003 65%,#ffffff25);
  box-shadow:inset 0 0 .45cqw #fff4,0 .3cqw .7cqw #0008;
}
.helpEmblem svg{width:3.1cqw;height:3.1cqw;stroke:url(#chrome)}
.helpHeader h1{font-size:3.85cqw;line-height:1.08;letter-spacing:-.13cqw;margin:.12cqw 0 0}
.helpHeader .brand{font-size:1.15cqw;color:#dbe8ff}
.helpShortcut{margin-left:auto;display:flex;align-items:center;gap:.8cqw;max-width:41%;color:#e3e7f2;font-size:1.5cqw}
.helpShortcut span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#card .helpGroup{display:flex;flex-direction:column;align-items:stretch;padding:1.25cqw 1.35cqw;background:#0002}
.helpGroup:nth-of-type(4){--help-accent:#c9f3ea}
.helpGroup:nth-of-type(3){--help-accent:#dcd0ff}
.helpGroup:nth-of-type(2){--help-accent:#ffe0b6}
.helpGroup h2{display:flex;align-items:center;gap:.7cqw;margin:0;color:var(--help-accent,#cfe4ff);font-size:1.73cqw;line-height:1.3}
.helpGroup h2 svg,.helpFooter svg{width:1.8cqw;height:1.8cqw;flex:none}
.helpGroup dl{display:grid;grid-template-rows:repeat(6,minmax(0,1fr));min-height:0;flex:1;margin:.68cqw 0 0}
.helpGroup dl>div{border-top:.1cqw solid #ffffff36;display:grid;grid-template-rows:1.8cqw auto;align-content:center;gap:.2cqw}
.helpGroup dt{display:flex;gap:.65cqw;align-items:center}
.helpGroup code,.helpFooter code,.helpShortcut code{font-family:Jet,monospace;font-weight:650;font-size:1.6cqw;white-space:nowrap}
.helpGroup code{line-height:1.06}
.helpGroup small{font:500 1.16cqw/1.2 Jet,monospace;padding:.05cqw .45cqw;border:.1cqw solid #ffffff45;border-radius:.42cqw;color:#dde7ff;background:#0004}
.helpGroup dd{margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#e3e7f2;font-size:1.45cqw;font-weight:550;line-height:1.12}
.helpPermission{position:absolute;inset:auto 1.35cqw 1.25cqw;margin:0;color:#c9f3ea;font-size:1.42cqw;line-height:1.2}
#card.helpPage .helpFooter{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);padding:0 1.45cqw;gap:1.3cqw;background:#0003;font-size:1.65cqw}
.helpFooter>div>span{color:#e1e9fa}
.helpFooter small,.helpFooter small code{font-size:1.43cqw;color:#d9e3f7}
.helpFooter>div{display:grid;grid-template-columns:minmax(0,1fr);gap:.43cqw;min-width:0}
.helpFooter>div+div{padding-left:1.3cqw;border-left:1px solid #ffffff36}
.helpFooter>div>div{display:flex;align-items:center;gap:.55cqw}
.helpFooter>div>div code{min-width:0;overflow:hidden;text-overflow:ellipsis}
.helpFooter>div>div code+svg+code{flex:none}
.helpFooter svg{color:#cfe4ff}
.helpFooter>div>div code,.helpShortcut code{color:#edf3ff;background:#0005;border:1px solid #ffffff40;border-radius:.65cqw;padding:.42cqw .65cqw}
`;
