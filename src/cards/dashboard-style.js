export const dashboardCss = `
#card.dashPage{grid-template:9.4cqw 1fr / 1fr;background:#161d2e;--dash-accent:#a8e9ff}
#card.dashPage .pane{background:linear-gradient(145deg,#17233ca1,#0d1324c4);text-shadow:0 .13cqw .38cqw #040610bb}
#card.dashPage .dashHead{grid-column:1/-1;gap:1.55cqw;padding:0 2cqw;background:linear-gradient(114deg,#263953b0,#151a33b2)}
.dashHead>div{min-width:0}
.dashEmblem{display:grid;place-items:center;flex:none;width:5.5cqw;height:5.5cqw;border:1px solid #dfeeff73;border-radius:1.45cqw;color:#e6f4ff;background:linear-gradient(145deg,#c8e3ff52,#2637566c);box-shadow:inset 0 0 .45cqw #e3efff43,0 .3cqw .7cqw #03091680}
.dashEmblem svg{width:3.1cqw;height:3.1cqw;stroke:url(#chrome)}
.dashHead h1{margin:.12cqw 0 0;font-size:3.85cqw;line-height:1.08;letter-spacing:-.13cqw}
.dashHead .brand{font-size:1.15cqw;color:#dbe8ff}
.dashContext{margin-left:auto;text-align:right;max-width:41%}
.dashContext strong,.dashContext small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dashContext strong{font-size:2.55cqw;color:var(--dash-accent)}
.dashContext small{font-size:1.66cqw;color:#e0e7f7;margin-top:.18cqw}
.dashContext small:empty{display:none}
#card .dashPanel{display:flex;flex-direction:column;align-items:stretch;padding:1.35cqw 1.65cqw;gap:.8cqw}
.dashPanel h2{margin:0;line-height:1.1}
.dashPanel h2 .over{font-size:2.12cqw;font-weight:750;color:#e8f0ff;gap:.65cqw}
.dashPanel h2 .over svg{width:2.1cqw;height:2.1cqw;flex:none;stroke:var(--dash-accent)}
.dashEmpty{display:grid;place-content:center;flex:1;min-height:0;color:#d6dff0;font-size:1.95cqw;text-align:center;padding:.5cqw}
.dashRows{list-style:none;padding:0;margin:0;min-height:0;display:grid;grid-auto-rows:minmax(0,1fr);flex:1}
.dashRows li{min-width:0;display:flex;justify-content:space-between;align-items:center;gap:1.2cqw;border-top:1px solid #cfe3ff3a;line-height:1.2}
.dashRows li>div,.dashRows li strong,.dashRows li small,.dashStory strong,.dashDaily strong,.dashDaily span,.dashRecord strong{display:block;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dashRows li strong{font-size:2.04cqw}
.dashRows li span,.dashRows li small,.dashStory span,.dashDaily span{color:#d5e0f6;font-size:1.7cqw}
.dashRows li span{flex:none}
.dashRows li small{margin-top:.22cqw}
.dashNumbers{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.75cqw;min-height:0}
.dashNumbers>div{border:1px solid #cedfff37;border-radius:1cqw;background:#0b152a62;padding:.65cqw 1cqw;display:flex;flex-direction:column;justify-content:center;min-height:0}
.dashNumbers span{font-size:1.72cqw;color:#e1e9fa}
.dashNumbers strong{font-size:3.2cqw;color:var(--dash-accent);margin-top:.26cqw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.1}
#card.homeDash{grid-template:8.7cqw 1.05fr 1fr 1fr / repeat(2,minmax(0,1fr))}
.dashDaily{display:grid;grid-template-columns:13cqw minmax(0,1fr);align-items:center;gap:1.25cqw;min-height:0;flex:1}
.dashMapArt{width:100%;height:6cqw;object-fit:cover;border:1px solid #d8e6ff55;border-radius:.9cqw}
.dashDaily strong,.dashStory strong{font-size:2.55cqw}
.dashDaily span,.dashStory span{display:block;margin-top:.25cqw}
.homeLive .dashNumbers{flex:1}
.homeLive .dashNumbers>div{flex-direction:row;align-items:center;justify-content:space-between;gap:.4cqw}
.homeLive .dashNumbers strong{margin:0}
.dashStory{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;border-top:1px solid #cfe3ff3a}
#card.statsDash{grid-template-columns:minmax(0,1.53fr) minmax(0,1fr)}
.statsPlot .dashNumbers>div{padding:.75cqw 1cqw}
.statsPeers .dashRows{margin-top:.28cqw}
.dashPlot{display:grid;grid-template-columns:7cqw minmax(0,1fr);min-height:0;flex:1;margin-top:.5cqw}
.dashPlot svg{width:100%;height:100%;min-height:0;overflow:visible}
.dashScale{display:flex;flex-direction:column;justify-content:space-between;align-items:end;padding:.25cqw .5cqw .25cqw 0;font:600 1.45cqw Jet,monospace;color:#d5e0f6}
.dashDates{display:flex;justify-content:space-between;padding:0 1.5cqw 0 7.7cqw;font:600 1.55cqw Jet,monospace;color:#d5e0f6}
#card.clanDash{--dash-accent:#ffd9ac}
.clanNumbers .dashNumbers{grid-template-rows:repeat(3,minmax(0,1fr));flex:1}
.clanNumbers .dashNumbers>div{padding:.55cqw 1cqw}
#card .dashTable{flex-direction:column;align-items:stretch;padding:.65cqw 2cqw 1.1cqw}
#card .dashTableShort{align-self:start}
.dashTableShort .dashRecord:not(.dashRecordLabels){min-height:7.8cqw}
.dashRecord{display:grid;grid-template-columns:12% minmax(0,1fr) 22% 21%;gap:1cqw;min-height:0;align-items:center;flex:1;font-size:2.15cqw}
.dashRecord+.dashRecord{border-top:1px solid #cfe3ff3a}
.dashRecord :last-child{text-align:right}
.dashRecord .mono{font-size:2.2cqw;color:var(--dash-accent)}
.dashRecordLabels{flex:none;min-height:4.15cqw;font-size:1.85cqw;color:#dfe9ff}
#card.timelineDash{--dash-accent:#ffd9ac}
.timelineDash .dashRows li strong{font-size:2.22cqw}
`;
