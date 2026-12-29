const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM, VirtualConsole} = require('jsdom');
const html = fs.readFileSync('index.html','utf8');
const data = JSON.parse(fs.readFileSync('news.json','utf8'));
const settle=()=>new Promise(r=>setTimeout(r,20));
const buttons=(doc,txt)=>[...doc.querySelectorAll('button')].find(x=>x.textContent.trim()===txt);
function setup({storage={},failed=false,payload=data}={}){
 let fail=failed,requests=0,interval=null;
 const errors=[];
 const console=new VirtualConsole();
 console.on('jsdomError',e=>errors.push(e.message));
 const dom=new JSDOM(html,{url:'https://example.test/Morgennews/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:console,beforeParse(w){
   for(const [k,v] of Object.entries(storage))w.localStorage.setItem(k,v);
   w.scrollTo=()=>{};
   w.fetch=async()=>{requests++;return {ok:!fail,status:fail?503:200,json:async()=>structuredClone(payload)};};
   w.AbortSignal=AbortSignal;
   w.setInterval=(cb,ms)=>{interval={cb,ms};return 1;};
 }});
 return {dom,doc:dom.window.document,errors,setFail:v=>fail=v,requestCount:()=>requests,interval:()=>interval,storage:()=>Object.fromEntries(Object.keys(dom.window.localStorage).map(k=>[k,dom.window.localStorage.getItem(k)]))};
}
test('Rubrik, Merkliste, Wiederherstellung, Lesestatus, Aktualisierung und Offline-Ausgabe',async()=>{
 const app=setup();
 try{
  await settle();
  const doc=app.doc;
  assert.equal(doc.querySelectorAll('section').length,1);
  assert.equal(doc.querySelector('section h2').textContent,'Schlagzeilen');
  assert.equal(doc.querySelectorAll('article.card').length,30);
  assert.ok(buttons(doc,'Smart Home'));
  const title=doc.querySelector('article h3').textContent;
  doc.querySelector('.toggle-save').click();
  assert.equal(doc.querySelector('.toggle-save').textContent,'★');
  assert.equal(doc.querySelector('.toggle-save').getAttribute('aria-pressed'),'true');
  buttons(doc,'Merkliste').click();
  assert.equal(doc.querySelectorAll('article.card').length,1);
  assert.equal(doc.querySelector('article h3').textContent,title);
  const reopened=setup({storage:app.storage()});
  try{await settle();assert.equal(reopened.doc.querySelector('article h3').textContent,title);}finally{reopened.dom.window.close();}
  buttons(doc,'Lokales').click();
  assert.equal(doc.querySelectorAll('article.card').length,30);
  doc.querySelector('article h3 a').click();
  assert.equal(doc.querySelectorAll('.card.read').length,1);
  buttons(doc,'Nur Ungelesene').click();
  assert.equal(doc.querySelectorAll('article.card').length,29);
  buttons(doc,'Nur Ungelesene').click();
  assert.equal(app.interval().ms,300000);
  app.interval().cb();await settle();
  assert.equal(app.requestCount(),2);
  app.setFail(true);
  buttons(doc,'Aktualisieren').click();await settle();
  assert.match(doc.querySelector('#statusText').textContent,/Abruf fehlgeschlagen/);
  assert.equal(doc.querySelectorAll('article.card').length,30);
  const offline=setup({storage:app.storage(),failed:true});
  try{await settle();assert.equal(offline.doc.querySelectorAll('article.card').length,30);assert.match(offline.doc.querySelector('#statusText').textContent,/Abruf fehlgeschlagen/);}finally{offline.dom.window.close();}
  assert.deepEqual(app.errors,[]);
 }finally{app.dom.window.close();}
});

test('Quellenfehler und undatierter Ninja-Ratgeber sind sichtbar',async()=>{
 const payload={generatedAt:"2026-12-26T10:00:00Z",checkedAt:"2026-12-26T11:00:00Z",topics:["Schlagzeilen","Ninja Küche"],sourceStatus:[{topic:"Ninja Küche",failed:1,feeds:[{name:"Ninja Combi",ok:false,error:"HTTP 429"}]}],articles:[{id:"guide",topic:"Ninja Küche",title:"Ninja Combi Rezept",source:"Ninja Test Kitchen",url:"https://example.test/guide",date:null,evergreen:true}]};
 const app=setup({payload});
 try{
  await settle();
  assert.match(app.doc.querySelector('#statusText').textContent,/1 Quellenfehler/);
  buttons(app.doc,'Ninja Küche').click();
  assert.equal(app.doc.querySelectorAll('article.card').length,1);
  assert.match(app.doc.querySelector('.cached-label').textContent,/ohne Aktualitätsdatum/);
  assert.match(app.doc.querySelector('#sourceErrorsList').textContent,/HTTP 429/);
 }finally{app.dom.window.close();}
});

test('Kompaktkarten: vollständige Überschrift, keine Vorschautexte, Quelle, Datum und Merken bleiben',async()=>{
 const payload={...data,articles:data.articles.map(a=>({...a,summary:'EINDEUTIGER VORSCHAUTEXT'}))};
 const app=setup({payload});
 try{
  await settle();
  const card=app.doc.querySelector('article.card');
  assert.equal(card.querySelector('h3').textContent,payload.articles.find(a=>a.topic==='Schlagzeilen').title);
  assert.equal(card.querySelectorAll('.card-body p').length,0);
  assert.ok(!card.textContent.includes('EINDEUTIGER VORSCHAUTEXT'));
  assert.ok(card.querySelector('.card-meta').textContent.trim());
  assert.equal(card.querySelector('.toggle-save').textContent,'☆');assert.ok(card.querySelector('h3 a'));
  assert.equal(card.querySelectorAll('a').length,1);assert.equal(card.querySelector('.toggle-read'),null);
  assert.equal(card.querySelector('.toggle-save').getAttribute('aria-label'),'Artikel merken');
  assert.equal(app.doc.querySelector('input[type=search], #markAllReadBtn, .toolbar'),null);
  assert.equal(app.doc.querySelectorAll('article.card').length,30);
 }finally{app.dom.window.close();}
});

test('Schlagzeilen mischen gleichzeitige Verlage, ältere Zeitfenster bleiben dahinter',async()=>{
 const payload={...data,articles:[
 ...['A','A','A','B','C','B','D'].map((source,i)=>({id:String(i),topic:'Schlagzeilen',source,title:'Nachricht '+i,url:'https://example.test/'+i,date:new Date(Date.UTC(2026,11,28,10,30-i)).toISOString()})),
 {id:'old',topic:'Schlagzeilen',source:'E',title:'Älter',url:'https://example.test/old',date:'2026-12-28T09:00:00Z'}]};
 const app=setup({payload});
 try{
  await settle();
  const ids=[...app.doc.querySelectorAll('article.card')].map(a=>a.dataset.id);
  assert.equal(ids.length,8);assert.equal(ids[0],'0');assert.equal(ids[1],'3');assert.equal(ids[2],'4');assert.equal(ids[3],'6');assert.equal(ids.at(-1),'old');
  assert.equal(new Set(ids).size,8);
 }finally{app.dom.window.close();}
});

test('Leseliste: Stern speichert ohne Lesestatus, Überschrift öffnet/markiert, relative Zeit und alte Merkliste bleiben',async()=>{
 const stamp=new Date(Date.now()-65*60000).toISOString();
 const entry={id:'a',topic:'Schlagzeilen',title:'Aktuelle Meldung',source:'Quelle',url:'https://example.test/a',date:stamp};
 const second={...entry,id:'b',url:'https://example.test/b',title:'Weitere Meldung'};
 const old={...entry,id:'saved-old',url:'https://example.test/old',title:'Früher gemerkt'};
 const app=setup({payload:{...data,articles:[entry,second]},storage:{morgenblick_bookmarks_v1:JSON.stringify([old])}});
 try{
  await settle();
  const doc=app.doc;
  assert.match(doc.querySelector('time').textContent,/Vor 1 Stunde/);
  const a=doc.querySelector('[data-id="a"]');
  assert.equal(a.querySelector('a').target,'_blank');
  const star=a.querySelector('.toggle-save');
  assert.equal(star.closest('.card-meta').parentElement.className,'card-body');
  assert.equal(star.previousElementSibling.tagName,'TIME');
  assert.equal(star.parentElement.nextElementSibling.className,'read-label');

  a.querySelector('.toggle-save').click();
  assert.equal(doc.querySelector('[data-id="a"] .toggle-save').textContent,'★');
  assert.equal(doc.querySelectorAll('.card.read').length,0);
  buttons(doc,'Nur Ungelesene').click();
  doc.querySelector('[data-id="a"] h3 a').click();
  await settle();
  assert.equal(doc.querySelectorAll('article.card').length,1);
  assert.ok(JSON.parse(app.storage().morgenblick_read_ids_v1).includes('a'));
  buttons(doc,'Nur Ungelesene').click();
  buttons(doc,'Merkliste').click();
  assert.equal(doc.querySelectorAll('article.card').length,2);
  assert.ok(doc.querySelector('[data-id="saved-old"]'));
  doc.querySelector('[data-id="a"] .toggle-save').click();
  assert.equal(doc.querySelectorAll('article.card').length,1);
  assert.ok(doc.querySelector('[data-id="saved-old"]'));
  assert.deepEqual(app.errors,[]);
 }finally{app.dom.window.close();}
});

test('Google-Wartefrist wird getrennt von tatsächlichen Quellenfehlern angezeigt, auch mit alter Serverdatei',async()=>{
 const payload={...data,sourceStatus:[{topic:'Lokales',failed:13,feeds:[
  {name:'Wiesbaden',ok:false,error:'HTTP 429'},
  ...Array.from({length:12},(_,i)=>({name:'Suche '+i,ok:false,error:'Pausiert nach HTTP 429; nächster planmäßiger Abruf',...(i%2?{paused:true}:{})}))
 ]}]};
 const app=setup({payload});
 try{
  await settle();
  assert.match(app.doc.querySelector('#statusText').textContent,/1 Quellenfehler · 12 pausiert/);
  buttons(app.doc,'Lokales').click();
  assert.match(app.doc.querySelector('#sourceErrorsSummary').textContent,/1 Quellenfehler · 12 pausiert/);
  assert.match(app.doc.querySelector('#sourceErrorsList').textContent,/HTTP 429/);
  assert.equal(app.doc.querySelectorAll('#sourceErrorsList li').length,13);
  buttons(app.doc,'Aktualisieren').click();await settle();
  assert.match(app.doc.querySelector('#statusText').textContent,/1 Quellenfehler · 12 pausiert/);
  assert.equal(app.doc.querySelectorAll('article.card').length,30);
 }finally{app.dom.window.close();}
});

test('Merkliste eindeutig gekennzeichnet: Rückkehr zur vorherigen Rubrik, kein zusätzlicher Platz im Nachrichtenmodus',async()=>{
 const app=setup();
 try{
  await settle();
  const doc=app.doc;
  assert.equal(doc.querySelector('#bookmarkHeading').hidden,true);
  buttons(doc,'E-Bike').click();
  const item=doc.querySelector('article.card');
  const id=item.dataset.id;
  item.querySelector('.toggle-save').click();
  doc.querySelector('[data-id="'+id+'"] h3 a').click();
  buttons(doc,'Merkliste').click();
  assert.equal(doc.querySelector('#bookmarkHeading').hidden,false);
  assert.match(doc.querySelector('#bookmarkTitle').textContent,/Merkliste/);
  assert.equal(doc.querySelector('#leaveBookmarksBtn').textContent,'← Zurück zu E-Bike');
  assert.equal(doc.querySelectorAll('article.card').length,1);
  assert.ok(doc.querySelector('.card.read'));
  assert.equal(app.storage().morgenblick_last_normal_topic_v1,'E-Bike');
  const savedBefore=app.storage().morgenblick_bookmarks_v1;
  const readBefore=app.storage().morgenblick_read_ids_v1;
  const reopened=setup({storage:app.storage()});
  try {
   await settle();
   assert.equal(reopened.doc.querySelector('#bookmarkHeading').hidden,false);
   assert.equal(reopened.doc.querySelector('#leaveBookmarksBtn').textContent,'← Zurück zu E-Bike');
   reopened.doc.querySelector('#leaveBookmarksBtn').click();
   assert.equal(reopened.doc.querySelector('#bookmarkHeading').hidden,true);
   assert.equal(reopened.doc.querySelector('section h2').textContent,'E-Bike');
   assert.equal(reopened.doc.querySelectorAll('article.card').length,data.articles.filter(a=>a.topic==='E-Bike').length);
   assert.equal(reopened.doc.activeElement.dataset.topic,'E-Bike');
   assert.equal(reopened.storage().morgenblick_bookmarks_v1,savedBefore);
   assert.equal(reopened.storage().morgenblick_read_ids_v1,readBefore);
   assert.deepEqual(reopened.errors,[]);
  } finally {reopened.dom.window.close();}
 }finally{app.dom.window.close();}
});

test('Alte Merkliste ohne Rückkehr-Rubrik, leere Liste und Nur-Ungelesene bleiben verständlich',async()=>{
 const old={id:'old',topic:'E-Bike',title:'Früher gemerkt',source:'Alte Quelle',url:'https://example.test/old'};
 const app=setup({storage:{morgenblick_active_topic_v1:'Merkliste',morgenblick_bookmarks_v1:JSON.stringify([old]),morgenblick_read_ids_v1:JSON.stringify(['old'])}});
 try {
  await settle();
  const doc=app.doc;
  assert.equal(doc.querySelector('#leaveBookmarksBtn').textContent,'← Zurück zu Schlagzeilen');
  assert.equal(doc.querySelectorAll('article.card').length,1);
  buttons(doc,'Nur Ungelesene').click();
  assert.equal(doc.querySelector('#bookmarkFilterHint').hidden,false);
  assert.equal(doc.querySelector('#countText').textContent,'0 von 1 gemerkt');
  assert.match(doc.querySelector('.empty').textContent,/Schalte „Nur Ungelesene“ aus/);
  buttons(doc,'Nur Ungelesene').click();
  const star=doc.querySelector('.toggle-save');
  star.focus();star.click();
  assert.equal(doc.activeElement.id,'leaveBookmarksBtn');
  assert.equal(doc.querySelector('#bookmarkHeading').hidden,false);
  assert.match(doc.querySelector('.empty').textContent,/Noch keine Artikel gemerkt/);
  assert.deepEqual(JSON.parse(app.storage().morgenblick_bookmarks_v1),[]);
  assert.deepEqual(JSON.parse(app.storage().morgenblick_read_ids_v1),['old']);
  doc.querySelector('#leaveBookmarksBtn').click();
  assert.equal(doc.querySelector('#bookmarkHeading').hidden,true);
  assert.equal(doc.querySelector('section h2').textContent,'Schlagzeilen');
 } finally {app.dom.window.close();}
});

test('Merkliste offline bleibt erreichbar, nicht vorhandene Rückkehr-Rubrik fällt sicher zurück',async()=>{
 const old={id:'old',topic:'E-Bike',title:'Früher gemerkt',source:'Alte Quelle',url:'https://example.test/old'};
 const storage={morgenblick_active_topic_v1:'Merkliste',morgenblick_last_normal_topic_v1:'Nicht mehr vorhandene Rubrik',morgenblick_bookmarks_v1:JSON.stringify([old])};
 const app=setup({storage,failed:true});
 try {
  await settle();
  assert.equal(app.doc.querySelector('#bookmarkHeading').hidden,false);
  assert.equal(app.doc.querySelector('article h3').textContent,old.title);
  assert.equal(app.doc.querySelector('#leaveBookmarksBtn').textContent,'← Zurück zu Schlagzeilen');
  assert.equal(app.storage().morgenblick_bookmarks_v1,storage.morgenblick_bookmarks_v1);
  assert.deepEqual(app.errors,[]);
 }finally{app.dom.window.close();}
});
