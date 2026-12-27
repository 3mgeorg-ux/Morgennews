const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM, VirtualConsole} = require('jsdom');
const html = fs.readFileSync('index.html','utf8');
const data = JSON.parse(fs.readFileSync('news.json','utf8'));
const settle=()=>new Promise(r=>setTimeout(r,20));
const buttons=(doc,txt)=>[...doc.querySelectorAll('button')].find(x=>x.textContent.trim()===txt);
function setup({storage={},failed=false,payload=data,dispatcher=null}={}){
 let fail=failed,requests=0,interval=null,currentPayload=payload;
 const posts=[];
 const errors=[];
 const console=new VirtualConsole();
 console.on('jsdomError',e=>errors.push(e.message));
 const dom=new JSDOM(dispatcher ? html.replace('const REFRESH_ENDPOINT = "";','const REFRESH_ENDPOINT = "https://worker.example/refresh";') : html,{url:'https://example.test/Morgennews/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:console,beforeParse(w){
   for(const [k,v] of Object.entries(storage))w.localStorage.setItem(k,v);
   w.scrollTo=()=>{};
   w.fetch=async(url,options)=>{
     if(String(url).includes("worker.example")) {
       posts.push({url,options});
       return dispatcher({setPayload:v=>currentPayload=v});
     }
     requests++;return {ok:!fail,status:fail?503:200,json:async()=>structuredClone(currentPayload)};
   };
   if(dispatcher){const original=w.setTimeout.bind(w);w.setTimeout=(fn,ms,...args)=>original(fn,ms===5000?1:ms,...args);}
   w.AbortSignal=AbortSignal;
   w.setInterval=(cb,ms)=>{interval={cb,ms};return 1;};
 }});
 return {dom,doc:dom.window.document,errors,posts,setFail:v=>fail=v,setPayload:v=>currentPayload=v,requestCount:()=>requests,interval:()=>interval,storage:()=>Object.fromEntries(Object.keys(dom.window.localStorage).map(k=>[k,dom.window.localStorage.getItem(k)]))};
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
  assert.equal(doc.querySelector('.toggle-save').textContent,'Gemerkt');
  buttons(doc,'Merkliste').click();
  assert.equal(doc.querySelectorAll('article.card').length,1);
  assert.equal(doc.querySelector('article h3').textContent,title);
  const reopened=setup({storage:app.storage()});
  try{await settle();assert.equal(reopened.doc.querySelector('article h3').textContent,title);}finally{reopened.dom.window.close();}
  buttons(doc,'Lokales').click();
  assert.equal(doc.querySelectorAll('article.card').length,30);
  doc.querySelector('.toggle-read').click();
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


test('Verspätete oder ältere Serverausgabe wird erkannt und überschreibt keine neueren Artikel',async()=>{
 const old={...data, generatedAt:new Date(Date.now()-60*60*1000).toISOString(), checkedAt:new Date(Date.now()-60*60*1000).toISOString()};
 const newer={...data, generatedAt:new Date().toISOString(), checkedAt:new Date().toISOString()};
 const app=setup({payload:old});
 try{
  await settle();
  assert.match(app.doc.querySelector('#statusText').textContent,/Zentrale Ausgabe verspätet/);
  buttons(app.doc,'Aktualisieren').click();await settle();
  assert.match(app.doc.querySelector('#statusText').textContent,/Keine neuere Ausgabe verfügbar/);
  app.setPayload(newer);
  buttons(app.doc,'Aktualisieren').click();await settle();
  assert.doesNotMatch(app.doc.querySelector('#statusText').textContent,/verspätet|Keine neuere Ausgabe/);
  app.setPayload({...old,articles:[]});
  buttons(app.doc,'Aktualisieren').click();await settle();
  assert.match(app.doc.querySelector('#statusText').textContent,/Ältere Serverausgabe ignoriert/);
  assert.equal(app.doc.querySelectorAll('article.card').length,30);
  assert.equal(JSON.parse(app.storage().morgenblick_last_news_v1).checkedAt,newer.checkedAt);
 }finally{app.dom.window.close();}
});

async function openAndSubmit(app) {
  buttons(app.doc,'Aktualisieren').click();
  assert.ok(app.doc.querySelector('#manualRefreshDialog').hasAttribute('open'));
  app.doc.querySelector('#manualRefreshKey').value='x'.repeat(48);
  app.doc.querySelector('#manualRefreshForm').dispatchEvent(new app.dom.window.Event('submit',{cancelable:true,bubbles:true}));
  await settle();
}
test('Konfigurierter manueller Abruf startet geschützten Auftrag und wartet auf neuere Ausgabe',async()=>{
 const payload={...data,generatedAt:new Date(Date.now()-60000).toISOString(),checkedAt:new Date(Date.now()-60000).toISOString()};
 const newer={...data,generatedAt:new Date().toISOString(),checkedAt:new Date().toISOString()};
 const app=setup({payload,dispatcher:({setPayload})=>{setPayload(newer);return {ok:true,status:202,json:async()=>({state:'accepted'})};}});
 try{
  await settle();await openAndSubmit(app);await settle();
  assert.equal(app.posts.length,1);
  assert.equal(app.posts[0].options.method,'POST');
  assert.equal(app.posts[0].options.redirect,'error');
  assert.equal(app.posts[0].options.headers.Authorization,'Bearer '+'x'.repeat(48));
  assert.match(app.doc.querySelector('#statusText').textContent,/Neue Ausgabe verfügbar/);
  assert.ok(!app.doc.querySelector('#refreshBtn').disabled);
  assert.equal(app.doc.querySelector('#manualRefreshKey').value,'');
  assert.ok(!JSON.stringify(app.storage()).includes('x'.repeat(48)));
 }finally{app.dom.window.close();}
});
test('Manueller Abruf meldet einen Fehler ehrlich und erhält Artikel',async()=>{
 const app=setup({dispatcher:()=>({ok:false,status:401,json:async()=>({error:'unauthorized'})})});
 try{
  await settle();await openAndSubmit(app);
  assert.match(app.doc.querySelector('#statusText').textContent,/Abrufschlüssel nicht korrekt/);
  assert.equal(app.doc.querySelectorAll('article.card').length,30);
  buttons(app.doc,'Aktualisieren').click();
  assert.ok(app.doc.querySelector('#manualRefreshDialog').hasAttribute('open'));
 }finally{app.dom.window.close();}
});

test('Ninja-Videos sind normale beschriftete Links, ohne eingebetteten Player oder Bildanfrage',async()=>{
 const payload={generatedAt:new Date().toISOString(),checkedAt:new Date().toISOString(),topics:['Ninja Küche'],articles:[{id:'combi-video',topic:'Ninja Küche',title:'Ninja Combi Video',source:'Quelle',url:'https://www.youtube.com/watch?v=aQu-SRq5cJA',image:'https://i.ytimg.com/vi/aQu-SRq5cJA/default.jpg',contentType:'video',evergreen:true,date:null}]};
 const app=setup({payload,storage:{morgenblick_active_topic_v1:'Ninja Küche'}});
 try{await settle();const card=app.doc.querySelector('article.card');
 assert.ok(card);assert.match(card.textContent,/Video öffnen/);assert.match(card.textContent,/ohne Aktualitätsdatum/);
 assert.equal(card.querySelectorAll('iframe,video,img').length,0);
 assert.equal(card.querySelector('.card-foot a').getAttribute('href'),payload.articles[0].url);
 assert.equal(app.requestCount(),1);
 }finally{app.dom.window.close();}
});
