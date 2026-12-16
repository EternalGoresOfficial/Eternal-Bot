export const presentationCss = `
#card:is(.profile,.progressPage,.comparePage,.finishPage,.topPage,.clanPage,.membersPage,.mapPage,.serversPage) .pane {
  background:linear-gradient(140deg,#11192b68,#0b10218f);
  text-shadow:0 .12cqw .38cqw #040610cc;
}
#card .pane:is(.person,.gauge,.live) {
  background:linear-gradient(145deg,#17223c57,#0b1021a6);
}
#card .pane:is(.headband,.serverList,.runList,.lower,.memberList) {
  background:linear-gradient(145deg,#131d31a1,#0a1020b8);
}
#card .pane:is(.last,.winner.w1) {
  background:linear-gradient(140deg,#35436562,#12192d9c);
}
#card .headband strong{font-size:3.05cqw}
#card .headband .minor{font-size:1.9cqw;color:#edf0fb}
.person .portrait{width:12.5cqw;height:12.5cqw;margin:1.9cqw 0 1.1cqw}
.person .nickname{
  display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;
  white-space:normal;overflow-wrap:anywhere;line-height:1.07;font-size:3.3cqw;text-align:center;
}
.person .status{font-size:1.78cqw}
.person .wallet{padding:0 1.25cqw}
.person .wallet>div{justify-content:space-between;padding:1.05cqw .1cqw;gap:.5cqw}
.person .wallet span{font-size:1.83cqw;text-align:left;color:#e3e9f8}
.person .wallet b{font-size:2.9cqw}
.profile .tall{justify-content:center;gap:.72cqw;text-align:center;padding:1.3cqw .75cqw}
.profile .tall .art{width:5.7cqw;height:5.2cqw;opacity:.86}
.profile .tall b{font-size:4.2cqw}
.profile .tall .caption{font-size:1.7cqw}
.profile .lane i svg{width:3.5cqw;height:3.5cqw}
#card.profileSolo .best i svg{width:5.8cqw;height:5.8cqw}
.profile .hours{grid-row:4}
.profile .last{grid-row:3;gap:1.25cqw;padding:0 1.8cqw}
.profile .last b{font-size:2.75cqw;margin-top:.25cqw}
.profile .last .sub{font-size:1.85cqw;margin-top:.2cqw}
.profile .progress .level{font-size:1.84cqw}
.gauge .muted,.gauge .who,.skill span{color:#e1e8f9}
.skill strong{font-size:2.5cqw}
.duelRow strong{font-size:2.35cqw}
.duelRow span{color:#edf0fa;font-size:1.75cqw}
#card.finishPage{grid-template-rows:8cqw 1fr}
#card.finishPage .empty{grid-row:2}
#card .runList{flex-direction:column;align-items:stretch;padding:0 2cqw .5cqw}
#card .run{
  flex:1;min-height:0;align-items:center;padding:0;
  grid-template-columns:5% minmax(0,1fr) 17% 17% 11%;gap:1.5%;
}
#card .run+.run{border-top:1px solid #dfe9ff42}
.runMap{display:grid;grid-template-columns:10cqw minmax(0,1fr);align-items:center;gap:1cqw}
.runMap .thumb{height:5.7cqw}
.runName strong{font-size:2.28cqw}
.runName small{font-size:1.73cqw;margin-top:.32cqw}
.run .mono{font-size:2.18cqw;letter-spacing:-.08cqw}
.run .date,.run .ranktag{font-size:2cqw}
.runNumber{color:#d7e7ff;font-size:1.85cqw}
#card .runLabels,#card .rankLabels{flex:none;min-height:3.9cqw;color:#e4eafb;font-size:1.82cqw;font-weight:650}
.runLabels span:last-child,.rankLabels span:last-child{text-align:right}
.lower .rankLabels span{font-size:1.78cqw;color:#e4eafb}
.lower>div,.lower>div>span{font-size:2cqw}
.lower>div+div,.member+.member,.server+.server{border-top-color:#dfe9ff42}
.score{font-size:2.32cqw}
.member.cols span,.serverHeading span{color:#d4def2;font-size:1.78cqw}
.member>strong,.server strong{font-size:2.16cqw}
.server small,.livefoot span{font-size:1.78cqw}
.live>svg{width:5.6cqw;height:5.6cqw}
.mapTitle{text-shadow:0 .18cqw .75cqw #09070e,0 0 2.5cqw #080811}
.mapTitle .auth,.mapTitle .over{font-size:2cqw}
.clanFacts strong{font-size:2.5cqw}
`;
