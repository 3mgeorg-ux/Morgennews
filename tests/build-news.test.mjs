import test from 'node:test';
import assert from 'node:assert/strict';
import {FEEDS,parseFeedXml,pickArticles,build,decodeXml} from '../scripts/build-news.mjs';

const now=Date.parse('2026-12-26T12:00:00Z');
const date='Sat, 26 Dec 2026 10:00:00 GMT';
const src={name:'Quelle',url:'https://example.test/feed'};
const item=(title,url='https://example.test/1',pubDate=date,extra='')=>`<item><title>${title}</title><link>${url}</link><pubDate>${pubDate}</pubDate>${extra}</item>`;
const rss=(...items)=>`<?xml version="1.0"?><rss><channel>${items.join('')}</channel></rss>`;
const response=xml=>new Response(xml,{headers:{'content-type':'application/rss+xml; charset=utf-8'}});

test('RSS: korrekte Daten, Entitäten und nur Bild-Enclosures',()=>{
 const r=parseFeedXml(rss(item('Brot &amp; Brötchen','https://example.test/a',date,'<description>Text &amp;nbsp; heute</description><enclosure type="audio/mpeg" url="https://example.test/a.mp3"/><media:thumbnail url="https://example.test/a.jpg"/>')), 'Schlagzeilen',src,now);
 assert.equal(r.articles[0].title,'Brot & Brötchen');
 assert.equal(r.articles[0].summary,'Text heute');
 assert.equal(r.articles[0].image,'https://example.test/a.jpg');
 assert.equal(r.articles[0].date,'2026-12-26T10:00:00.000Z');
});
test('Atom: alternate link statt self, published statt updated',()=>{
 const xml=`<feed><entry><title>News</title><link rel="self" href="https://example.test/api"/><link href="https://example.test/article" rel="alternate"/><published>2026-12-25T10:00:00Z</published><updated>2026-12-26T10:00:00Z</updated></entry></feed>`;
 const a=parseFeedXml(xml,'Digital',src,now).articles[0];
 assert.equal(a.url,'https://example.test/article');
 assert.equal(a.date,'2026-12-25T10:00:00.000Z');
});
test('Google News: Originalverlag statt Suchfeed, keine wiederholte Vorschau',()=>{
 const a=parseFeedXml(rss(item('Ninja Combi Rezept - Verlag','https://news.google.com/rss/articles/a',date,'<description><![CDATA[<a>Ninja Combi Rezept</a>&amp;nbsp; Verlag]]></description><source url="https://verlag.test">Verlag</source>')),'Ninja Küche',{...src,google:true},now).articles[0];
 assert.equal(a.source,'Verlag');assert.equal(a.title,'Ninja Combi Rezept');assert.equal(a.summary,'');assert.equal(a.device,'Combi');
});
test('Fehlerhafte Daten werden nicht als neue Nachrichten erfunden',()=>{
 const r=parseFeedXml(rss(item('Ohne Datum','https://example.test/a','unbekannt'),item('Zukunft','https://example.test/b','Sat, 26 Dec 2026 15:00:00 GMT'),item('Anzeige jetzt kaufen','https://example.test/c')),'Schlagzeilen',src,now);
 assert.equal(r.articles.length,0);
 assert.throws(()=>parseFeedXml('<html>Fehler</html>','Digital',src,now));
});
test('ISO-8859-1 aus Golem wird richtig dekodiert',()=>{
 const bytes=Uint8Array.from(Buffer.from('<?xml encoding="ISO-8859-1"?><rss>könnte</rss>','latin1'));
 assert.match(decodeXml(bytes,'text/xml; charset=ISO-8859-1'),/könnte/);
});
test('Ninja: nur passende Geräte, kein Deluxe und kein Woodfire-Grill',()=>{
 const r=parseFeedXml(rss(...['Ninja Combi Rezept','Ninja CREAMi Eis Rezept','Ninja CREAMi Deluxe Rezept','Ninja SLUSHi Rezept','Ninja Woodfire Grill Tipps','Ninja Pizzaofen Tipps'].map((t,i)=>item(t,'https://example.test/'+i))),'Ninja Küche',src,now);
 assert.deepEqual(r.articles.map(a=>a.device),['Combi','CREAMi','SLUSHi','Pizzaofen']);
});
test('30 Artikel max, Dubletten vorher, ältere Treffer entfallen, neueste zuerst',()=>{
 const base={topic:'Schlagzeilen',source:'A',date:'2026-12-26T10:00:00Z',summary:''};
 const a=Array.from({length:50},(_,i)=>({...base,source:i%2?'A':'B',title:'Artikel '+i,url:'https://example.test/'+i}));
 a.push({...base,title:'Artikel 0',url:'https://example.test/duplicate'}, {...base,title:'Alt',url:'https://example.test/alt',date:'2026-12-20T10:00:00Z'});
 const p=pickArticles(a,'Schlagzeilen',now);
 assert.equal(p.length,30);assert.equal(new Set(p.map(x=>x.title)).size,30);assert.ok(!p.some(x=>x.title==='Alt'));
 assert.ok(p.every((x,i)=>i===0||Date.parse(p[i-1].date)>=Date.parse(x.date)));
});
test('Teilausfall: letzte Ausgabe der fehlgeschlagenen Quelle erhalten',async()=>{
 const feeds={'Schlagzeilen':[src,{name:'Zweite',url:'https://two.test/feed'}]};
 const old={id:'old',topic:'Schlagzeilen',title:'Alte Nachricht',source:'Zweite',feed:'Zweite',url:'https://two.test/old',date:'2026-12-25T12:00:00Z'};
 const r=await build({previous:{generatedAt:old.date,articles:[old]},now,feeds,fetchImpl:async url=>url===src.url?response(rss(item('Neu'))):new Response('',{status:503})});
 assert.equal(r.articles.length,2);assert.equal(r.articles.find(a=>a.id==='old').cached,true);assert.equal(r.sourceStatus[0].failed,1);
});
test('Totalausfall: alter Nachrichtenzeitpunkt und alle bisherigen Artikel bleiben',async()=>{
 const previous={generatedAt:'2026-12-25T09:00:00Z',articles:[{id:'alt',title:'Alt',topic:'Schlagzeilen',source:'Quelle',url:'https://example.test/alt',date:'2026-12-25T09:00:00Z'}]};
 const r=await build({previous,now,feeds:{'Schlagzeilen':[src]},fetchImpl:async()=>new Response('',{status:503})});
 assert.equal(r.generatedAt,previous.generatedAt);assert.equal(r.articles[0].id,'alt');assert.equal(r.sourceStatus[0].failed,1);
});
test('429: weitere Quellen desselben Hosts werden pausiert',async()=>{
 let requests=0;
 const r=await build({previous:{generatedAt:'2026-12-25T09:00:00Z',articles:[{id:'alt',title:'Alt',topic:'Schlagzeilen',source:'Quelle',url:'https://example.test/alt',date:'2026-12-25T09:00:00Z'}]},now,feeds:{'Schlagzeilen':[src],Digital:[{name:'andere',url:'https://example.test/second'}]},fetchImpl:async()=>{requests++;return new Response('',{status:429});}});
 assert.equal(requests,1);assert.match(r.sourceStatus[1].feeds[0].error,/Pausiert/);
});
test('Ninja-Angebote, Twist und Gastro-Stellenanzeigen werden ausgeschlossen',()=>{
 const ninja=parseFeedXml(rss(item('Ninja SLUSHi Rezept nur 120 Euro'),item('Ninja SLUSHi Twist Rezept','https://example.test/twist'),item('Ninja Combi Tipps','https://example.test/combi')),'Ninja Küche',src,now);
 assert.deepEqual(ninja.articles.map(a=>a.device),['Combi']);
 const gastro=parseFeedXml(rss(item('Ausbildung Koch (m/w/d)'),item('Kita-Küche: neues Verpflegungskonzept','https://example.test/kita')),'Gastro/Kita',src,now);
 assert.equal(gastro.articles.length,1);
});
test('Ninja-Ratgeber ohne Datum bleiben als solche unter den datierten Artikeln',()=>{
 const a={topic:'Ninja Küche',title:'Ninja Combi Rezept',source:'A',date:null,evergreen:true,url:'https://example.test/guide'};
 const b={topic:'Ninja Küche',title:'Ninja SLUSHi Rezept',source:'B',date:'2026-12-26T10:00:00Z',url:'https://example.test/news'};
 assert.deepEqual(pickArticles([a,b],'Ninja Küche',now).map(x=>x.url),[b.url,a.url]);
});

test('Bilder: redaktionelles Medienfeld gewinnt vor kleinem Trackingbild',()=>{
 const a=parseFeedXml(rss(item('Nachricht','https://example.test/a',date,'<description><![CDATA[<img src="https://example.test/logo.png" width="300"/><img src="https://example.test/pixel.gif" width="1" height="1"/>]]></description><media:thumbnail url="https://example.test/klein.jpg" width="150"/><media:content url="https://example.test/foto.jpg" type="image/jpeg" width="800" height="600"/>')),'Schlagzeilen',src,now).articles[0];
 assert.equal(a.image,'https://example.test/foto.jpg');
});
test('Artikelbild: Open Graph vor Twitter, relative URL, keine Logos',async()=>{
 const {extractArticleImage}=await import('../scripts/build-news.mjs');
 assert.equal(extractArticleImage('<head><meta content="/artikel.jpg?a=1&amp;b=2" property="og:image"><meta name="twitter:image" content="/twitter.jpg"></head>','https://example.test/story'),'https://example.test/artikel.jpg?a=1&b=2');
 assert.equal(extractArticleImage('<head><meta property="og:image" content="/logo.png"></head><body><meta property="og:image" content="/fake.jpg">','https://example.test/story'),'');
 assert.equal(extractArticleImage('<head><meta property="og:image" content="/tiny.jpg"><meta property="og:image:width" content="1"></head>','https://example.test/story'),'');
});
test('Artikelbilder: nur bekannte Direktquellen, vorhandenes Bild bleibt, kein Google-Abruf',async()=>{
 const {enrichArticleImages}=await import('../scripts/build-news.mjs');
 const a=(key,url,image='')=>({topic:'Schlagzeilen',source:'Quelle',feed:'Quelle',url,title:key,image});
 const rows=[a('A','https://example.test/a','https://example.test/existing.jpg'),a('B','https://example.test/b'),a('C','https://news.google.com/rss/articles/xyz'),a('D','https://other.invalid/d'),a('E','https://example.test/e')];
 const calls=[];
 const r=await enrichArticleImages(rows,{feeds:{Schlagzeilen:[src]},previous:[a('E','https://example.test/e','https://example.test/old.jpg')],fetchImpl:async url=>{calls.push(url);return new Response('<head><meta property="og:image" content="/b.jpg"></head>',{headers:{'content-type':'text/html'}})}});
 assert.deepEqual(calls,['https://example.test/b']);
 assert.deepEqual(r.articles.map(x=>x.image),['https://example.test/existing.jpg','https://example.test/b.jpg','','','https://example.test/old.jpg']);
 assert.equal(r.added,1);
});
test('Artikelbilder: identische allgemeine Vorschau und fremde Redirects werden nicht verwendet',async()=>{
 const {enrichArticleImages}=await import('../scripts/build-news.mjs');
 const rows=['a','b','c'].map(k=>({topic:'Schlagzeilen',source:'Quelle',feed:'Quelle',url:'https://example.test/'+k,title:k,image:''}));
 const calls=[];
 const r=await enrichArticleImages(rows,{feeds:{Schlagzeilen:[src]},fetchImpl:async url=>{calls.push(url);return url.endsWith('/c')?new Response(null,{status:302,headers:{location:'https://other.invalid/c'}}):new Response('<head><meta property="og:image" content="/common.jpg"></head>',{headers:{'content-type':'text/html'}})}});
 assert.equal(r.added,0);assert.ok(r.articles.every(a=>!a.image));assert.equal(calls.length,3);
});
test('Artikelbilder: 429 pausiert weitere Seiten derselben Quelle',async()=>{
 const {enrichArticleImages}=await import('../scripts/build-news.mjs');
 const rows=['a','b'].map(k=>({topic:'Schlagzeilen',source:'Quelle',feed:'Quelle',url:'https://example.test/'+k,title:k,image:''}));
 let calls=0;
 const r=await enrichArticleImages(rows,{feeds:{Schlagzeilen:[src]},fetchImpl:async()=>{calls++;return new Response('',{status:429})}});
 assert.equal(r.attempts,1);assert.equal(calls,1);
});
test('Ein Artikel über ein Firmenlogo darf sein echtes RSS-Bild behalten',async()=>{
 const {enrichArticleImages,extractArticleImage}=await import('../scripts/build-news.mjs');
 const a={topic:'Wirtschaft',source:'Quelle',feed:'Quelle',url:'https://example.test/bericht',title:'Nvidia',image:'https://example.test/nvidia-logo-104.jpg'};
 const r=await enrichArticleImages([a],{feeds:{Wirtschaft:[src]},fetchImpl:async()=>{throw Error('kein Abruf nötig')}});
 assert.equal(r.articles[0].image,a.image);
 assert.equal(extractArticleImage('<meta property="og:image" content="/facebook-profil_version3.png">',a.url),'');
});

test('Direktfeed hat Vorrang vor anbieterspezifischer Google-Suche',async()=>{
 const direct={name:'Quelle',url:'https://example.test/feed'};
 const fallback={name:'Quelle (Google News)',url:'https://news.google.com/rss/search?q=quelle',google:true};
 const feeds={'Schlagzeilen':[direct,{name:'Andere',url:'https://other.test/feed'},fallback]};
 let calls=[];
 const r=await build({now,feeds,fetchImpl:async url=>{calls.push(url);return response(rss(item('Nachricht',url+'/artikel')));}});
 assert.ok(!calls.includes(fallback.url));
 assert.equal(r.sourceStatus[0].feeds[2].skipped,true);
 calls=[];
 await build({now,feeds,fetchImpl:async url=>{calls.push(url);return url===direct.url?new Response('',{status:503}):response(rss(item('Nachricht',url+'/artikel')));}});
 assert.ok(calls.includes(fallback.url));
});

test('Schlagzeilen: acht verfügbare Quellen gleichmäßig, ohne Deutschlandfunk-Vorrang',()=>{
 const rows=Array.from({length:8},(_,source)=>Array.from({length:20},(_,i)=>({topic:'Schlagzeilen',source:source===0?'Deutschlandfunk':'Verlag '+source,title:'Nachricht '+source+' '+i,url:'https://example.test/'+source+'/'+i,date:new Date(now-(source*30+i)*60000).toISOString()}))).flat();
 const out=pickArticles(rows,'Schlagzeilen',now);
 const counts={};for(const a of out)counts[a.source]=(counts[a.source]||0)+1;
 assert.equal(out.length,30);assert.equal(Object.keys(counts).length,8);
 assert.ok(Object.values(counts).every(n=>n===3||n===4));
 assert.ok(out.every((a,i)=>i===0||Date.parse(out[i-1].date)>=Date.parse(a.date)));
});
test('Schlagzeilen: frische echte Artikel gehen vor altem oder übernommenem Angebot',()=>{
 const row=(i,source,age,cached=false)=>({topic:'Schlagzeilen',source,title:'Nachricht '+i,url:'https://example.test/'+i,date:new Date(now-age*3600000).toISOString(),cached});
 const rows=[...Array.from({length:30},(_,i)=>row(i,i%2?'A':'B',2)),row(31,'C',25),row(32,'D',1,true),row(33,'E',80)];
 const out=pickArticles(rows,'Schlagzeilen',now);
 assert.equal(out.length,30);assert.ok(out.every(a=>['A','B'].includes(a.source)));
 assert.equal(pickArticles([row(1,'A',1),row(2,'B',2)],'Schlagzeilen',now).length,2);
});

test('Kochen: echte Rezeptkategorien, alternative Originalfeeds und keine medizinischen Rezepte',async()=>{
 const {FEEDS}=await import('../scripts/build-news.mjs');
 const gaumen=FEEDS.Kochen.find(s=>s.name==='Gaumenfreundin');
 const skueche=FEEDS.Kochen.find(s=>s.name==='S-Küche');
 const madame=FEEDS.Kochen.find(s=>s.name==='Madame Cuisine');
 const recipe=item('Kartoffelsalat','https://www.gaumenfreundin.de/kartoffelsalat/',date,'<category>Rezepte</category><media:thumbnail url="https://www.gaumenfreundin.de/salat.jpg"/>');
 assert.equal(parseFeedXml(rss(recipe),'Kochen',gaumen,now).articles.length,1);
 assert.equal(parseFeedXml(rss(recipe),'Kochen',src,now).articles.length,0);
 assert.equal(parseFeedXml(rss(item('E-Rezept in der Apotheke')),'Kochen',src,now).articles.length,0);
 const daily=item('Kartoffelsalat','https://www.s-kueche.com/kartoffelsalat/',date,'<category>Salate</category><media:thumbnail url="https://www.s-kueche.com/salat.jpg"/>');
 assert.equal(parseFeedXml(rss(daily),'Kochen',skueche,now).articles[0].image,'https://www.s-kueche.com/salat.jpg');
 assert.equal(parseFeedXml(rss(item('Hotels in Paris','https://www.madamecuisine.de/paris/',date,'<category>Reisen</category>')),'Kochen',madame,now).articles.length,0);
 assert.equal(parseFeedXml(rss(item('Vegane Blätterteigschnecken','https://www.madamecuisine.de/schnecken/',date,'<category>Herzhaft bis Deftig</category>')),'Kochen',madame,now).articles.length,1);
});
test('E-Bike: E-MTB und E-Enduro statt Unfall- und Gewinnspielmeldungen',()=>{
 const rows=['E-MTB Innovation','E-Enduro Testfahrt','E-Bike Unfall','E-Bike Gewinnspiel','E-Bikes gestohlen'].map((t,i)=>item(t,'https://example.test/'+i));
 assert.deepEqual(parseFeedXml(rss(...rows),'E-Bike',src,now).articles.map(a=>a.title),['E-MTB Innovation','E-Enduro Testfahrt']);
});
test('E-Bike und Kochen: gleiche Originalmeldung gewinnt vor Google, Zeitfolge und Limit bleiben',()=>{
 for(const topic of ['E-Bike','Kochen']){
  const title=topic==='E-Bike'?'E-Bike Test':'Rezept Kartoffelsalat';
  const base={topic,title,source:'Original',feed:'Original',date:'2026-12-26T09:00:00Z',url:'https://example.test/a',image:'https://example.test/a.jpg'};
  const google={...base,feed:'Google News',url:'https://news.google.com/rss/articles/a',date:'2026-12-26T11:00:00Z',image:''};
  const others=Array.from({length:50},(_,i)=>({...base,source:'Quelle '+i%4,feed:'Quelle '+i%4,title:title+' '+i,url:'https://example.test/'+i}));
  const chosen=pickArticles([google,base,...others],topic,now);
  assert.equal(chosen.length,30);
  assert.equal(chosen.find(a=>a.title===title)?.url,base.url);
  assert.ok(chosen.every((a,i)=>i===0||Date.parse(chosen[i-1].date)>=Date.parse(a.date)));
 }
});

test('Google-Fallback erst nach vollständiger Auswahl passender Originalmeldungen, je Fachrubrik',async()=>{
 for(const topic of ['Kochen','E-Bike','Rente & Soziales']){
   const direct=Array.from({length:3},(_,n)=>({name:'Quelle '+n,url:'https://source'+n+'.test/feed'}));
   const fallback={name:'Google News '+topic,url:'https://news.google.com/rss/search?q='+encodeURIComponent(topic),google:true};
   const title={'Kochen':'Kochrezept Kartoffelsalat','E-Bike':'E-Bike Test','Rente & Soziales':'Rente Anspruch'}[topic];
   const calls=[];
   const r=await build({now,feeds:{[topic]:[fallback,...direct]},fetchImpl:async url=>{
     calls.push(url);
     assert.notEqual(url,fallback.url);
     return response(rss(...Array.from({length:10},(_,i)=>item(title+' '+url+' '+i,url+'/artikel/'+i))));
   }});
   assert.equal(calls.length,3); assert.equal(r.articles.length,30);
   assert.equal(r.sourceStatus[0].failed,0);
   assert.equal(r.sourceStatus[0].feeds.find(f=>f.name===fallback.name).skipReason,'30 passende Originalartikel');
 }
});
test('Google-Fallback bleibt bei zu wenigen eindeutigen Originalartikeln notwendig',async()=>{
 const direct={name:'Quelle',url:'https://example.test/feed'};
 const fallback={name:'Google News E-Bike',url:'https://news.google.com/rss/search?q=ebike',google:true};
 const calls=[];
 const r=await build({now,feeds:{'E-Bike':[direct,fallback]},fetchImpl:async url=>{
   calls.push(url);
   if(url===direct.url)return response(rss(...Array.from({length:35},(_,i)=>item('E-Bike Test '+i,'https://example.test/'+i))));
   return response(rss(item('E-Bike Motor - Partner','https://news.google.com/rss/articles/xyz',date,'<source>Partner</source>')));
 }});
 assert.ok(calls.includes(fallback.url));
 assert.equal(r.articles.length,16); // max 15 per original source; raw count alone is insufficient
});
test('Google-Fallback bleibt bei Dubletten oder alten Originalen notwendig',async()=>{
 const direct=Array.from({length:3},(_,n)=>({name:'Quelle '+n,url:'https://source'+n+'.test/feed'}));
 const fallback={name:'Google News Kochen',url:'https://news.google.com/rss/search?q=kochen',google:true};
 const calls=[];
 await build({now,feeds:{Kochen:[...direct,fallback]},fetchImpl:async url=>{
   calls.push(url);
   if(url===fallback.url)return response(rss(item('Rezept Kuchen','https://news.google.com/rss/articles/xyz')));
   return response(rss(...Array.from({length:15},(_,i)=>item('Kochrezept '+i,url+'/'+i,i>4?'Tue, 01 Dec 2026 10:00:00 GMT':date))));
 }});
 assert.ok(calls.includes(fallback.url));
});
test('Lokale, Marken- und Geräte-Suchen werden nicht aufgrund einer vollen Rubrik ausgelassen',async()=>{
 const direct=Array.from({length:3},(_,n)=>({name:'Quelle '+n,url:'https://source'+n+'.test/feed'}));
 const fallback={name:'Google News Lokales',url:'https://news.google.com/rss/search?q=local',google:true};
 const calls=[];
 await build({now,feeds:{Lokales:[...direct,fallback]},fetchImpl:async url=>{
   calls.push(url);return response(rss(...Array.from({length:12},(_,i)=>item('Wiesbaden Meldung '+url+' '+i,url+'/artikel/'+i))));
 }});
 assert.ok(calls.includes(fallback.url));
});

test('gleichzeitige Anfragen an denselben Host werden nach 429 nicht mehr versendet',async()=>{
 const feeds={Schlagzeilen:[{name:'A',url:'https://example.test/a'},{name:'B',url:'https://example.test/b'},{name:'C',url:'https://other.test/c'}]};
 const calls=[];
 const r=await build({now,feeds,fetchImpl:async url=>{
   calls.push(url);return url.includes('example.test')?new Response('',{status:429,headers:{'retry-after':'3600'}}):response(rss(item('Andere Quelle',url+'/article')));
 }});
 assert.deepEqual(calls,['https://example.test/a','https://other.test/c']);
 assert.equal(r.sourceStatus[0].feeds[0].paused,undefined);
 assert.equal(r.sourceStatus[0].feeds[1].paused,true);
 assert.equal(r.sourceBackoffUntil['example.test'],now+3600000);
 const nextCalls=[];
 const next=await build({now:now+30*60000,previous:r,feeds,fetchImpl:async url=>{nextCalls.push(url);return response(rss(item('Neue Meldung',url+'/article')));}});
 assert.deepEqual(nextCalls,['https://other.test/c']);
 assert.equal(next.sourceStatus[0].feeds[0].paused,true);
 assert.equal(next.sourceBackoffUntil['example.test'],now+3600000);
 const afterCalls=[];
 const after=await build({now:now+3600000,previous:next,feeds,fetchImpl:async url=>{afterCalls.push(url);return response(rss(item('Meldung '+url,url+'/article')));}});
 assert.equal(afterCalls.length,3);
 assert.deepEqual(after.sourceBackoffUntil,{});
});
test('HTTP-Datum und 15-Minuten-Ersatzfrist für Retry-After',async()=>{
 const feeds={Schlagzeilen:[src,{name:'B',url:'https://other.test/feed'}],Digital:[{name:'C',url:'https://third.test/feed'}]};
 const r=await build({now,feeds,fetchImpl:async url=>url===src.url?new Response('',{status:429,headers:{'retry-after':new Date(now+7200000).toUTCString()}}):url.includes('other.test')?new Response('',{status:429}):response(rss(item('Unabhängige Nachricht',url+'/story')))});
 assert.equal(r.sourceBackoffUntil['example.test'],now+7200000);
 assert.equal(r.sourceBackoffUntil['other.test'],now+15*60000);
 assert.equal(r.articles.length,1);
});

test('Smart Home: der konkrete doppelte Hostpfad im Originalfeed wird korrigiert',()=>{
 const feed={name:'SmarthomeAssistent',url:'https://www.smarthomeassistent.de/feed/'};
 const good='https://www.smarthomeassistent.de/wp-content/uploads/2026/12/hue.jpg.webp';
 const row=item('Home Assistant und Hue','https://www.smarthomeassistent.de/hue',date,'<description><![CDATA[<img src="www.smarthomeassistent.de/wp-content/uploads/2026/12/hue.jpg.webp">]]></description>');
 assert.equal(parseFeedXml(rss(row),'Smart Home',feed,now).articles[0].image,good);
 const other=item('Home Assistant und Hue','https://example.test/hue',date,'<media:content url="https://example.test/www.smarthomeassistent.de/wp-content/uploads/hue.jpg" type="image/jpeg"/>');
 assert.equal(parseFeedXml(rss(other),'Smart Home',src,now).articles[0].image,'https://example.test/www.smarthomeassistent.de/wp-content/uploads/hue.jpg');
 const ad=item('Smart Home Anzeige jetzt kaufen','https://www.smarthomeassistent.de/ad',date);
 assert.equal(parseFeedXml(rss(ad),'Smart Home',feed,now).articles.length,0);
});
test('Neue Originalquellen: Fachthemen bleiben gefiltert, Google-Suche bleibt erhalten',async()=>{
 const {FEEDS}=await import('../scripts/build-news.mjs');
 for(const [topic,name,title] of [['Smart Home','SmarthomeAssistent','Matter-Standard: neue Zigbee-Geräte'],['ChatGPT','The Decoder','OpenAI veröffentlicht GPT-5']]){
  const original=FEEDS[topic].find(s=>s.name===name);
  assert.ok(original&&!original.google);
  assert.ok(FEEDS[topic].some(s=>s.google));
  const result=parseFeedXml(rss(item(title,'https://example.test/article'),item('Fußball heute','https://example.test/football')),topic,original,now);
  assert.equal(result.articles.length,1);
 }
});

test('E-Bike: weitere Originalquelle, Stellenanzeigen bleiben außen vor',()=>{
 const s=FEEDS['E-Bike'].find(x=>x.name==='E-MOUNTAINBIKE Magazin');
 assert.equal(s.url,'https://ebike-mtb.com/feed/');
 const r=parseFeedXml(rss(item('E-MTB Redakteur (m/w/d) gesucht','https://ebike-mtb.com/job',date),item('E-Bike Jobangebot','https://ebike-mtb.com/stellen',date),item('E-MTB im Test','https://ebike-mtb.com/test',date)),'E-Bike',s,now);
 assert.deepEqual(r.articles.map(a=>a.title),['E-MTB im Test']);
});
