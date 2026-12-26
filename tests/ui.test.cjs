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
