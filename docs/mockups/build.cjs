const fs=require('node:fs');
const path=require('node:path');
const local=name=>path.join(__dirname,name);
const read=name=>fs.readFileSync(local(name),'utf8').replace(/^\uFEFF/,'');
const readJSON=key=>JSON.parse(read('data/'+key+'.json'));
const base=read('glass-card.inc');
const init=read('layout.html');
const assets={};
for(const dir of ['assets','data']) for(const f of fs.readdirSync(local(dir)).filter(v=>v.endsWith('.webp'))){
 assets[f.slice(0,-5)]='data:image/webp;base64,'+fs.readFileSync(local(dir+'/'+f)).toString('base64');
}
const svg=JSON.parse(read('assets/icons.json'));
const data=Object.fromEntries(['maps','players','rankings','servers','clan'].map(k=>[k,readJSON(k)]));
data.servers.servers.forEach(x=>delete x.addresses);
data.profile=base.slice(base.indexOf('<div class="pane person">'),base.lastIndexOf('</div>')).replace(/\{\{(\w+)\}\}/g,(_,name)=>svg[name]).replace(/@(\w+)\.webp/g,(_,key)=>assets[key]);
const defs=base.slice(base.indexOf('<svg'),base.indexOf('</defs></svg>')+14);
const optics=read('lens.js');
const html=init.replace(/@(\w+)\.woff2/g,(_,id)=>'data:font/woff2;base64,'+fs.readFileSync(local('assets/'+id+'.woff2')).toString('base64'))+read('glass.css')+read('style.css')+read('crystal.css')+
 '</style></head><body><main><header><div class="mark">ETERNAL-GORES</div><div class="type">Discord / Карточки</div><span class="pager"></span></header><nav id="menu" aria-label="Разделы"></nav><div id="preview"><div id="card"></div><nav id="actions" aria-label="Действия"></nav></div><footer><span>Данные на 16 декабря 2026</span><div id="switcher"></div></footer></main>'+
 '<script>const {assets,data,svg,defs}='+JSON.stringify({assets,data,svg,defs}).replaceAll('<','\\u003c')+';\n'+optics+'\n'+read('screens.js')+'\n</script></body></html>\n<!--\n'+['assets/lucide-license.txt','assets/jakarta-license.txt','assets/jet-license.txt'].map(read).join('\n').replaceAll('--','–')+'\n-->';
fs.writeFileSync(local('index.html'),html);
