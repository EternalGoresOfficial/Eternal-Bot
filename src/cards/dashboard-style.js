export const dashboardCss = `
#card.dashPage{grid-template:8.7cqw minmax(0,1fr) / minmax(0,1fr);background:#191919;--dash-accent:#a8e9ff;--dash-divider:#ffffff3a;--dash-list-rows:6}
#card.dashPage .pane{background:linear-gradient(145deg,#0002,#0004);text-shadow:0 .13cqw .38cqw #000b}
#card.dashPage .dashHead{grid-column:1/-1;gap:1.55cqw;padding:0 2cqw;background:radial-gradient(ellipse at 2% 15%,#ffffff22,transparent 58%),linear-gradient(105deg,#0002,#0004)}
.dashHead>div{min-width:0}
.dashEmblem{display:grid;place-items:center;flex:none;width:5.5cqw;height:5.5cqw;border:1px solid #ffffff72;border-radius:1.45cqw;color:#f5f5f5;background:linear-gradient(135deg,#ffffff46,#0003 65%,#ffffff25);box-shadow:inset 0 0 .45cqw #fff4,0 .3cqw .7cqw #0008}
.dashEmblem svg{width:3.1cqw;height:3.1cqw;stroke:url(#chrome)}
.dashHead h1{margin:.12cqw 0 0;font-size:3.85cqw;line-height:1.08;letter-spacing:-.13cqw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dashHead .brand{font-size:1.15cqw;color:#dbe8ff}
.dashContext{margin-left:auto;text-align:right;max-width:41%}
.dashContext strong,.dashContext small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dashContext strong{font-size:2.55cqw;color:var(--dash-accent)}
.dashContext small{font-size:1.66cqw;color:#e0e7f7;margin-top:.18cqw}
.dashContext small:empty{display:none}
#card .dashPanel{display:flex;flex-direction:column;align-items:stretch;padding:1.35cqw 2cqw;gap:.8cqw}
.dashPanel h2{margin:0;line-height:1.1}
.dashPanel h2 .over{font-size:2.12cqw;font-weight:750;color:#e8f0ff;gap:.65cqw}
.dashPanel h2 .over svg{width:2.1cqw;height:2.1cqw;flex:none;stroke:var(--dash-accent)}
.dashEmpty{display:grid;place-content:center;flex:1;min-height:0;color:#d6dff0;font-size:1.95cqw;text-align:center;padding:.5cqw}
.dashRows{list-style:none;padding:0;margin:0;min-height:0;display:grid;grid-template-rows:repeat(var(--dash-list-rows),minmax(0,1fr));flex:1}
.dashRows li{min-width:0;display:flex;justify-content:space-between;align-items:center;gap:1.2cqw;border-top:1px solid var(--dash-divider);line-height:1.2}
.dashRows li>div,.dashRows li strong,.dashRows li small,.dashStory strong,.dashDaily div :is(strong,span),.dashRecord :is(span,.mono){display:block;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dashRows li strong{font-size:2.04cqw}
.dashRows li span,.dashRows li small,.dashStory span,.dashDaily div span{color:#d5e0f6;font-size:1.7cqw}
.dashRows li>span{flex:none;max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dashRows li small{margin-top:.22cqw}
.dashNumbers{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.75cqw;min-height:0}
.dashNumbers>div{border:1px solid #ffffff37;border-radius:1cqw;background:#0004;padding:.65cqw 1cqw;display:flex;flex-direction:column;justify-content:center;min-height:0}
.dashNumbers span{font-size:1.72cqw;color:#e1e9fa}
.dashNumbers strong{font-size:3.2cqw;color:var(--dash-accent);margin-top:.26cqw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.1}
#card.homeDash{grid-template:8.7cqw repeat(3,minmax(0,1fr)) / repeat(2,minmax(0,1fr));--dash-list-rows:2}
.dashDaily{display:grid;grid-template:minmax(0,1fr) / 13cqw minmax(0,1fr);align-items:center;gap:1.25cqw;min-height:0;flex:1}
.dashMapArt{width:100%;height:100%;min-height:0;object-fit:cover;border:1px solid #ffffff55;border-radius:.9cqw}
.dashMapArt.photoFallback{font-size:2.55cqw;background:linear-gradient(140deg,#ffffff1a,#0005)}
.dashDaily strong,.dashStory strong{font-size:2.55cqw}
.dashDaily div span,.dashStory span{display:block;margin-top:.25cqw}
.homeLive .dashNumbers{flex:1}
.homeLive .dashNumbers>div{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:.5cqw}
.homeLive .dashNumbers strong{margin:0}
.dashStory{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;border-top:1px solid var(--dash-divider)}
#card.statsDash{grid-template-columns:minmax(0,1.53fr) minmax(0,1fr);--dash-list-rows:5}
.statsPlot .dashNumbers>div{padding:.75cqw 1cqw}
.dashPlot{display:grid;grid-template:minmax(0,1fr) auto / max-content minmax(0,1fr);gap:.35cqw .65cqw;min-height:0;flex:1;margin-top:.5cqw}
.dashPlot svg{width:100%;height:100%;min-height:0;overflow:visible}
.dashPoint{stroke-width:.8cqw}
.dashScale{
  display:grid;grid-template-rows:minmax(0,12fr) minmax(0,75fr) minmax(0,75fr) minmax(0,12fr);
  font:600 1.45cqw/1 Jet,monospace;color:#d5e0f6;text-align:right;
}
.dashScale span{grid-row:2;align-self:start;transform:translateY(-50%)}
.dashScale span+span{grid-row:4}
.dashScaleFlat span{grid-row:3}
.dashDates{grid-column:2;display:flex;justify-content:space-between;padding-inline:2.3333%;font:600 1.55cqw/1.2 Jet,monospace;color:#d5e0f6}
.dashDatesSingle{justify-content:center}
#card.clanDash{--dash-accent:#ffd9ac;--dash-list-rows:6}
.clanNumbers .dashNumbers{grid-template-rows:repeat(3,minmax(0,1fr));flex:1}
.clanNumbers .dashNumbers>div{padding:.55cqw 1cqw}
#card .dashTable{flex-direction:column;align-items:stretch;padding:.65cqw 2cqw 1.35cqw}
.dashRecordRows{display:grid;grid-template-rows:repeat(var(--dash-record-rows),minmax(0,1fr));min-height:0;flex:1}
.dashRecord{display:grid;grid-template-columns:13% minmax(0,1fr) 20% 21%;gap:1.15cqw;min-height:0;align-items:center;font-size:2.15cqw}
.dashRecordRows .dashRecord{border-top:1px solid var(--dash-divider)}
.dashRecord> :nth-child(n+3){text-align:right}
.dashRecordName{display:flex;align-items:baseline;gap:.48cqw;min-width:0}
.dashRecordName small{flex:none;color:#d5e0f6;font-size:1.7cqw}
.dashRecord .mono{font-size:2.2cqw;color:var(--dash-accent)}
.dashRecordLabels{flex:none;min-height:4.15cqw;font-size:1.85cqw;color:#dfe9ff}
#card.timelineDash{--dash-accent:#ffd9ac}
.timelineDash .dashRows li strong{font-size:2.22cqw}
`;
