export const presentationCss = `
#card:is(.profile,.progressPage,.comparePage,.finishPage,.topPage,.clanPage,.membersPage,.mapPage,.serversPage) .pane {
  background:linear-gradient(140deg,#19191949,#10101077);
  text-shadow:0 .12cqw .38cqw #080808cc;
}
#card .pane:is(.person,.gauge,.live) {
  background:linear-gradient(145deg,#21212142,#10101089);
}
#card .pane:is(.headband,.serverList,.runList,.lower,.memberList) {
  background:linear-gradient(145deg,#1d1d1d85,#1010109c);
}
#card .pane:is(.last,.winner.w1) {
  background:linear-gradient(140deg,#4141414f,#18181882);
}
#card .wallet,#card .clanFacts>div{
  background:linear-gradient(120deg,#09090944,#1010107a);
  box-shadow:inset 0 .12cqw .2cqw #0606065c,0 .11cqw .12cqw #ffffff35
}
#card .ring>div{background:radial-gradient(ellipse at 30% -10%,#4a4a4a,#151515 85%)}
#card .duelist .rankmedal,#card .clanRoster li span{background:#16161670}
#card .member.ownerRow{background:#ffffff22}
#card [data-fit]{min-width:0;max-width:100%;overflow:hidden;white-space:nowrap}
#card [data-fit] em{font-size:.86em}
#card .headband{gap:1.6cqw}
#card .headband>div:first-child{min-width:0}
#card .headband strong{font-size:3.05cqw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#card .headband .minor{font-size:1.9cqw;color:#edf0fb}
.headband .tiny,.who .tiny{flex:none}
#card.profile {
  grid-template-columns:minmax(0,26fr) repeat(2,minmax(0,18fr)) minmax(0,33fr);
  grid-template-rows:minmax(0,10fr) minmax(0,14fr) minmax(0,11.5fr) minmax(0,9.5fr);
  grid-template-areas:'person rank maps progress' 'person best best progress' 'person last last progress' 'person hours hours progress';
}
.profile .person{grid-area:person;padding:2.2cqw 1.65cqw 1.65cqw}
.profileIdentity{display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;width:100%;min-height:0}
.person .portrait{flex:none;width:12.5cqw;height:12.5cqw;margin:0 0 1.1cqw}
.person .nickname{
  display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;
  white-space:normal;overflow-wrap:anywhere;line-height:1.07;font-size:3.3cqw;text-align:center;
}
.person .status{font-size:1.78cqw}
.profileClan{display:flex;align-items:center;gap:.85cqw;width:100%;margin-top:1.2cqw;padding:0 .5cqw}
.profileClan>div:last-child{min-width:0}
.profileClan .caption{font-size:1.55cqw}
.profileClan b{font-size:2cqw}
.profileClan .clan-logo{width:4.6cqw;height:4.1cqw;background:linear-gradient(150deg,#ededed,#ffffff55 55%,#dededeaa)}
.person .wallet{flex:none;padding:0 1.25cqw}
.person .wallet>div{justify-content:space-between;padding:1.05cqw .1cqw;gap:.5cqw}
.person .wallet span{flex:none;font-size:1.83cqw;text-align:left;color:#e3e9f8}
.person .wallet b{font-size:2.9cqw}
.profileMetric{gap:.8cqw;padding:0 1.1cqw}
.profileMetric.rank{grid-area:rank}
.profileMetric.maps{grid-area:maps}
.profileMetric>div,.profile .lane>div{flex:1;min-width:0}
.profileMetric .art{width:4.35cqw;height:4.35cqw;filter:drop-shadow(0 .3cqw .5cqw #09091499)}
.profileMetric .caption{font-size:1.56cqw}
.profileMetric b{font-size:3cqw;line-height:1.24;margin-top:.28cqw}
.profile .lane{gap:1.45cqw;padding:0 1.85cqw}
.profile .lane i svg{width:3.5cqw;height:3.5cqw}
#card.profile .best{grid-area:best;gap:1.15cqw;padding:0 1.85cqw}
#card.profile .best i svg{width:6.7cqw;height:6.7cqw}
.profile .best b{
  display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;
  white-space:normal;overflow-wrap:anywhere;font-size:2.85cqw;margin-top:.32cqw;
}
.profile .last{grid-area:last}
.profile .hours{grid-area:hours}
.profile .hours b{line-height:1.24}
.profile .lane:not(.best) b{margin-top:.25cqw}
.profile .lane .sub{font-size:1.75cqw;margin-top:.25cqw}
.profile .progress{grid-area:progress;justify-content:flex-start;gap:1.2cqw;padding:1.9cqw 2cqw}
.profileLevels{display:flex;flex:1;flex-direction:column;gap:.56cqw;min-height:0}
.profileLevel{display:flex;flex:0 1 4.65cqw;flex-direction:column;justify-content:center;gap:.58cqw;min-height:0}
.profile .level{gap:.7cqw;margin:0;font-size:1.87cqw}
.profile .level .truncate{font-size:inherit}
#card.profile .level [data-fit]{max-width:68%;flex:none;text-align:right;font-size:1.75cqw}
.profile .track{flex:none;height:.55cqw}
.profileNoLevels{display:grid;flex:1;place-items:center}
.gauge .muted,.gauge .who,.skill span{color:#e1e8f9}
#card .gauge strong[data-fit] em{font-size:1em}
.skill>div{gap:.85cqw}
.skill strong{min-width:0;font-size:2.5cqw}
.skill strong .truncate{font:inherit;color:inherit}
.skill i{flex:none}
#card .skillCount{max-width:65%;flex:none;text-align:right}
.duelist .rankmedal{max-width:100%}
.duelRow .duelValues{display:grid;grid-template-columns:minmax(0,1fr) max-content minmax(0,1fr);gap:.85cqw}
.duelRow strong{font-size:2.35cqw}
.duelRow strong:last-child{text-align:right}
.duelRow span{position:static;transform:none;color:#edf0fa;font-size:1.75cqw}
#card.finishPage{grid-template-rows:8cqw 1fr}
#card.finishPage .empty{grid-row:2}
#card.progressPage .pane.empty{grid-row:1/-1}
#card .runList{flex-direction:column;align-items:stretch;padding:0 2.65cqw .5cqw}
#card .run{
  flex:0 1 8.7cqw;min-height:0;align-items:center;padding:0;
  grid-template-columns:5fr minmax(0,48fr) 15fr 17fr 15fr;gap:1.4cqw;
}
#card .run+.run{border-top:1px solid #dfe9ff42}
.runMap{display:grid;grid-template-columns:10cqw minmax(0,1fr);align-items:center;gap:1cqw}
.runMap .thumb{height:5.7cqw}
.runName strong{display:block;font-size:2.16cqw}
.runName small{font-size:1.73cqw;margin-top:.32cqw}
.runName small,.member>span,.livefoot strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.run .mono{font-size:2.18cqw;letter-spacing:-.08cqw}
.run .date,.run .ranktag{font-size:2cqw}
.runNumber{color:#d7e7ff;font-size:1.85cqw}
#card .runLabels,#card .rankLabels,#card .member.cols{
  flex:0 0 3.9cqw;color:#e4eafb;font-size:1.78cqw;font-weight:650
}
.runLabels span:last-child,.rankLabels span:last-child{text-align:right}
#card .rankLabels span,#card .member.cols span,.serverHeading span{color:#e4eafb;font-size:1.78cqw}
.lower,.memberList,.serverList{justify-content:flex-start}
.lower>div,.member,.server{gap:1.25cqw}
.lower>div{flex:0 1 3.6cqw;grid-template-columns:10fr 30fr 23fr 18fr 19fr;font-size:2cqw}
.tableOnly .lower>div{flex-basis:6.25cqw}
.lower>div>span:not(.tableCount){font-size:2cqw}
.lower .tableCount{display:flex;align-items:center;justify-content:flex-end;gap:.35cqw}
.lower .tableCount span{font-size:2cqw}
.lower>div+div,.member+.member,.server+.server{border-top-color:#dfe9ff42}
.winner{padding:0 1.75cqw}
.medal,.score{max-width:100%}
.score{font-size:2.32cqw}
.score small{flex:none}
.member{flex:0 1 5.1cqw;grid-template-columns:8fr 34fr 24fr 17fr 17fr}
.member>strong,.server strong{font-size:2.16cqw}
.server{flex:0 1 8.1cqw;grid-template-columns:44fr 32fr 24fr;min-height:0}
.server>div:first-child{min-width:0;padding:0}
.server strong{display:block}
.server small,.livefoot span{font-size:1.78cqw}
.live>svg{width:5.6cqw;height:5.6cqw}
.livefoot span{gap:1cqw}
.livefoot strong{text-align:right}
.mapTitle{text-shadow:0 .18cqw .75cqw #09070e,0 0 2.5cqw #080811}
.mapTitle .auth,.mapTitle .over{font-size:2cqw}
#card .strip .tile{min-width:0}
.clanRoster ul{grid-template-columns:minmax(0,1fr)}
.clanRoster li>strong{font-size:2.16cqw}
.clanFacts strong{font-size:2.5cqw}
`;
