const $=s=>document.querySelector(s), site='https://eternal-gores.com';
const card=$('#card'),{one,two,finishes}=data.players, {himalaya,daily,solo}=data.maps, {clan,members}=data.clan;
const esc=v=>String(v??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const num=n=>n==null?'—':Number(n).toLocaleString('ru-RU'), date=d=>d?.slice(0,10).split('-').reverse().join('.')||'—';
const duration=ms=>Math.floor(ms/3600000)+' ч '+Math.floor(ms/60000%60)+' мин';
const timer=ms=>[String(Math.floor(ms/60000)).padStart(2,'0'),String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')].join(':');
const img=(k,cl='')=>`<img class="${cl}" src="${assets[k]}" alt="">`;
const tag=(i,text)=>`<span class="over">${svg[i]||''}${text}</span>`;
const go=(id,label,icon='')=>`<button data-to="${id}">${svg[icon]||''}${label}</button>`;
const ext=(path,title)=>`<a href="${site+path}" target="_blank" rel="noopener noreferrer">${title}${svg.ExternalLink}</a>`;
const bar=(n,total,color='#eceefd')=>`<div class="meter"><div style="width:${100*n/total}%;--c:${color}"></div></div>`;
const metric=(icon,label,value)=>`<div class="pane tile">${tag(icon,label)}<b>${value}</b></div>`;
const head=(icon,title,sub)=>`<div class="pane headband"><div>${svg[icon]}<strong>${title}</strong></div><div class="minor">${sub}</div></div>`;
const photo=img('avatar','tiny')+one.username;
const profileLink=ext('/profile/id/11','На сайте');
const pp=go('profile','Профиль','UserRound'),cl=go('clan','Клан','Shield'), pr=go('progress','Прогресс','ChartNoAxesColumn'),fi=go('finishes','Финиши','Flag'),co=go('compare','Сравнить','Swords'),mp=go('map','Himalaya','Map');
const tops=[go('points','Топ игроков','Trophy'),go('clans','Топ кланов','Shield')];
const groups=[['profile','Профиль','UserRound'],['progress','Прогресс','ChartNoAxesColumn'],['compare','Сравнение','Swords'],['finishes','Финиши','Flag'],['points','Топы','Trophy'],['map','Карты','Map'],['clan','Клан','Shield'],['servers','Серверы','Server']];
const screens={};
function add(id,group,title,style,bg,mode,body,actions){
 const rows=actions.map(row=>row.filter(Boolean));
 screens[id]={id,group,title,style,bg,mode,body,actions:rows.filter(row=>row.length).map(row=>'<div class="actionRow">'+row.join('')+'</div>').join('')};
}
add('profile','profile','RoflikBEST','profile','banner','player',data.profile,[[pr,co,fi,cl],[profileLink]]);
const soloProfile=document.createElement('template');
soloProfile.innerHTML=data.profile;
soloProfile.content.querySelector('[data-clan-membership]').remove();
add('profile-solo','profile','RoflikBEST · Без клана','profile profileSolo','banner','player',soloProfile.innerHTML,[[pr,co,fi],[profileLink]]);
const total=one.difficulties.reduce((a,r)=>a+r.total,0),ratio=one.maps_completed/total*100;
const hue=['#99eac0','#8fc6ff','#ffbf83','#ff898e','#d89aff','#9ae3ff','#fd99cd','#d2d3ff'];
add('progress','progress','Прогресс','progressPage','banner','player',
 `<div class="pane gauge">${tag('Target','Прогресс')}<div class="ring" style="--pct:${ratio}%"><div><b>${Math.round(ratio)}%</b><span>пройдено</span></div></div><strong>56 <em>/ ${num(total)}</em></strong><div class="muted">карт всех сложностей</div><div class="who">${photo}</div></div>`+
 one.difficulties.map((r,i)=>`<div class="pane skill" style="--c:${hue[i]}"><div><strong><i></i>${r.difficulty}</strong><span>${r.completed}<em> / ${r.total}</em></span></div>${bar(r.completed,r.total,hue[i])}</div>`).join(''),[[pp,fi,co,cl],[profileLink]]);
function duelist(p,key,accent){
 return `<div class="pane duelist" style="--accent:${accent}"><div class="brand">ETERNAL-GORES</div>${img(key,'cmpAvatar')}<b>${esc(p.username)}</b><div class="muted">${esc(p.clan?.tag)}</div><div class="rankmedal">${svg.Trophy} #${p.rank}</div></div>`;
}
const metrics=[['Очки','points',num],['EPoints','epoints',num],['Карты','maps_completed',num],['В игре','playtime_ms',n=>Math.floor(n/3600000)+' ч'],['Серия дней','streak',num]];
const vsRows=metrics.map(([label,key,format])=>{
 const a=key==='streak'?one.streak.current:one[key],b=key==='streak'?two.streak.current:two[key];
 return `<div class="duelRow"><div><strong>${format(a)}</strong><span>${label}</span><strong>${format(b)}</strong></div><div class="halves">${bar(a,Math.max(a,b,1),'#c4deff')}${bar(b,Math.max(a,b,1),'#e1caff')}</div></div>`;
}).join('');
add('compare','compare','Сравнение','comparePage','banner','duel',duelist(one,'avatar','#bfdcff')+`<div class="pane versus"><div class="vs">VS</div>${vsRows}</div>`+duelist(two,'player2','#e1caff'),[[go('profile',esc(one.username),'UserRound'),ext('/profile/id/3',esc(two.username))],[profileLink]]);
function finishPage(offset){
 const subset=finishes.slice(offset,offset+4);
 const body=head('Flag','Финиши по картам',photo)+subset.map(r=>`<a class="pane run" href="${site}/maps/${r.map_id}/preview" target="_blank" rel="noopener noreferrer" aria-label="Карта ${esc(r.name)}">${img('map-'+r.map_id,'thumb')}<div class="runName"><strong>${esc(r.name)}</strong><small>${r.difficulty} · ${r.team?'Команда':'Личный'}</small></div><span class="date">${date(r.finished_at)}</span><strong class="mono">${timer(r.time_ms)}</strong><div class="ranktag">${r.rank?'#'+r.rank:'—'}</div>${svg.ChevronRight}</a>`).join('');
 add(offset?'finishes2':'finishes','finishes','Финиши','finishPage','banner','player',body,[[pp],subset.filter(r=>r.replay_path).map(r=>ext(r.replay_path,'Реплей '+esc(r.name))),[go(offset?'finishes':'finishes2',offset?'Предыдущие':'Ещё 4',offset?'ChevronLeft':'ChevronRight')],[profileLink]]);
}
finishPage(0);finishPage(4);
const topTitles={points:'Очки',clans:'Кланы'};
for(const [id,title] of Object.entries(topTitles)){
 const isClan=id==='clans',list=data.rankings[id],score=r=>num(r.points);
 const name=r=>esc(isClan?r.name:r.username),unit='очков';
 const ending=r=>({one:'очко',few:'очка',many:'очков'}[new Intl.PluralRules('ru').select(r.points)]||unit);
 const place=(r,i)=>{
  const key=id+r.rank;
  const pic=assets[key]?img(key,'winnerPhoto'+(isClan?' wide':'')):`<span class="winnerPhoto">${esc(Array.from(name(r))[0])}</span>`;
  return `<div class="pane winner w${i+1}"><div class="medal">${svg[i?'Medal':'Crown']} #${r.rank}</div>${pic}<b>${name(r)}</b><div class="score">${score(r)} <small>${ending(r)}</small></div></div>`;
 };
 const body=head('Trophy',isClan?'Топ кланов':'Топ игроков',isClan?'Общий зачёт':title)+list.slice(0,3).map(place).join('')+
 `<div class="pane lower">${list.slice(3).map(r=>`<div><span>#${r.rank}</span><strong>${name(r)}</strong><span>${isClan?esc(r.tag):esc(r.clan?.tag)}</span><span>${r[isClan?'members':'maps_completed']} ${svg[isClan?'Users':'Flag']}</span><strong>${score(r)}</strong></div>`).join('')}</div>`;
 add(id,'points','Топ · '+title,'topPage',isClan?'map-607':'map-4308','podium',body,[[tops[isClan?0:1]],[ext(isClan?'/clans':'/leaderboard?tab='+id,'На сайте')]]);
}
const crown=go('daily','Карта дня','Sun');
function mapInfo(m,id,bg){
 const isDaily=id==='daily',stars=Array.from({length:['Mods','Jet','Solo'].includes(m.difficulty)?5:3},(_,i)=>`<i class="${i<m.stars?'lit':''}">${svg.Star}</i>`).join('');
 const my=finishes.find(x=>x.map_id===m.id);
 const end=id==='map'?metric('Timer','Рекорд карты',timer(solo.items[0].time_ms)):my?metric('Timer','RoflikBEST',timer(my.time_ms)):metric('CalendarDays','Дата выхода',date(m.released_at));
 const link='/maps/'+m.id+'/preview';
 const text=`<div class="mapTitle"><div>${tag(isDaily?'Sun':'Map',isDaily?'Карта дня · '+date(daily.date):'Карта #'+m.id)}</div><h1>${esc(m.name)}</h1><div class="auth">Автор · ${esc(m.author)}</div><div class="stars">${stars}</div></div>
 <div class="mapBrand">ETERNAL-GORES</div><div class="strip">${metric('Mountain','Сложность',esc(m.difficulty))}${metric('Star','Награда','+'+m.points)}${metric('Flag','Финиши',num(m.finishes))}${end}</div>`;
 add(id,'map',m.name,'mapPage',bg,'land',text,[[isDaily?mp:crown,my?fi:null],[ext(link,'Превью карты'),ext('/leaderboard?map_id='+m.id,'Рекорды')]]);
}
mapInfo(himalaya,'map','himalaya');mapInfo(daily.map,'daily','daily');
const roster=go('members','Состав','Users'),tc=go('clans','Топ кланов','Trophy'),lc=ext('/clans/16','На сайте');
add('clan','clan',clan.name,'clanPage','clan-banner','clan',
 `<div class="pane clanSummary">
   <div class="clanIdentity">${img('clan','clanEmblem')}<div>${tag('Shield','Клан')}
     <h1>${esc(clan.name)}</h1></div></div>
   <p>Клан для игроков BestClient</p>
   <div class="clanOwner">${img('avatar','tiny')}<div><span>Владелец</span><strong>${esc(clan.owner_username)}</strong></div></div>
   <div class="clanFacts">
     <div><span>Общий рейтинг</span><strong>#${num(clan.rank)}</strong></div>
     <div><span>Участники</span><strong>${clan.member_count} / ${clan.max_members}</strong></div>
     <div><span>Очки</span><strong>${num(clan.total_points)}</strong></div>
     <div><span>Финиши</span><strong>${num(clan.total_finishes)}</strong></div>
   </div>
 </div>
 <div class="pane clanRoster">
   <div class="clanRosterTitle">${tag('Users','Состав клана')}<small>Очки</small></div>
   <ul>${members.map(m=>`<li><strong>${esc(m.username)}</strong>${m.role==='owner'?'<span>Владелец</span>':''}<b>${num(m.points)}</b></li>`).join('')}</ul>
 </div>`,[[roster,tc,pp],[lc]]);
add('members','clan','Состав '+clan.name,'membersPage','clan-banner','clan',head('Users',clan.name,`Состав · ${clan.member_count} / ${clan.max_members}`)+
 `<div class="pane memberList"><div class="member cols"><span>№</span><span>Игрок</span><span>Роль</span><span>Финиши</span><span>Очки ↓</span></div>${members.map((m,i)=>`<div class="member${m.role==='owner'?' ownerRow':''}"><span>${i+1}</span><strong>${esc(m.username)}</strong><span>${m.role==='owner'?'Владелец':'Участник'}</span><span>${num(m.total_finishes)}</span><strong>${num(m.points)}</strong></div>`).join('')}</div>`,[[cl,tc,pp],[lc]]);
const region={'eu:ru':'Россия','eu:de':'Германия','na:us':'США'};
{
 const list=[...data.servers.servers].sort((a,b)=>b.online-a.online),count=list.reduce((a,b)=>a+b.online,0);
 const body=`<div class="pane live"><div class="brand">ETERNAL-GORES</div>${svg.Radio}<h2>${count}</h2><span>Игроков онлайн</span><div class="livefoot"><span>Регион <strong>Все</strong></span><span>Серверов <strong>${list.length}</strong></span></div></div>
 <div class="pane serverList"><div class="serverHeading">${svg.Server}<strong>Серверы</strong><span>По числу игроков</span></div>${list.slice(0,5).map(s=>`<div class="server"><div><strong>${esc(s.map)}</strong><small>${region[s.location]} · ${s.name.match(/#\d+/)?.[0]||''}</small></div><div class="srvbar">${bar(s.online,s.max_players,'#9af2e3')}</div><span>${s.online} <em>/ ${s.max_players}</em></span></div>`).join('')}</div>`;
 add('servers','servers','Серверы','serversPage','map-529','podium',body,[[ext('/game-servers','На сайте')]]);
}
window.exportsList=['profile','profile-solo','progress','compare','finishes','finishes2','points','clans','map','daily','clan','members','servers'];
const order=window.exportsList;
$('#menu').innerHTML=groups.map(([id,label,icon])=>go(id,label,icon)).join('');
const profileModes=document.createElement('nav');
profileModes.id='profileModes';
profileModes.setAttribute('aria-label','Вариант профиля');
profileModes.innerHTML=go('profile','С кланом')+go('profile-solo','Без клана');
$('#preview').before(profileModes);
$('#switcher').innerHTML='<button data-step="-1" aria-label="Назад">'+svg.ChevronLeft+'</button><button data-step="1" aria-label="Далее">'+svg.ChevronRight+'</button>';
let revision=0,current='profile';
window.showView=async function(id){
 const screen=screens[id==='profile'&&!one.clan?'profile-solo':id];if(!screen)return;
 current=id;window.readyView=null;
 const rev=++revision;
 card.className=screen.style;
 card.innerHTML='<canvas id="optics" aria-hidden="true"></canvas>'+defs+screen.body;
 $('#actions').innerHTML=screen.actions;
 profileModes.hidden=screen.group!=='profile'||!one.clan;
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.to===(b.closest('#menu')?screen.group:id))));
 $('.pager').textContent=String(order.indexOf(id)+1).padStart(2,'0')+' / '+order.length;
 document.title=screen.title+' · Eternal Gores';
 await Promise.all([drawGlass(screen.bg,screen.mode,rev),...[...card.querySelectorAll('img')].map(im=>im.decode())]);
 if(rev===revision)window.readyView=id;
};
function step(diff){return order[(order.indexOf(current)+diff+order.length)%order.length]}
function goto(id){if(screens[id]&&id!==current){location.hash=id}}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(b)goto(b.dataset.to||step(+b.dataset.step))});
window.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();goto(step(e.key==='ArrowLeft'?-1:1))}});
const route=()=>window.showView(Object.hasOwn(screens,location.hash.slice(1))?location.hash.slice(1):'profile');
window.addEventListener('hashchange',route);
route();
