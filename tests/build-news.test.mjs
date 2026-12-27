import test from 'node:test';
import assert from 'node:assert/strict';
import {parseFeedXml,pickArticles,build,decodeXml} from '../scripts/build-news.mjs';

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

test('Kochen: Original-Rezeptkategorien erkennen, Werbung und fremde Kategorie-Treffer ausschließen',async()=>{
 const {FEEDS}=await import('../scripts/build-news.mjs');
 const provider=FEEDS.Kochen[0];
 const xml=rss(item('Mini-Thunfisch-Sandwiches','https://www.gaumenfreundin.de/sandwich/',date,'<category>Fingerfood</category><category>20 Minuten Rezepte</category>'),item('Werbetext','https://www.gaumenfreundin.de/produkt/',date,'<category>Rezepte</category><category>Anzeige</category>'),item('Unklarer Text','https://www.gaumenfreundin.de/sonstiges/',date,'<category>Allgemein</category>'));
 const r=parseFeedXml(xml,'Kochen',provider,now);
 assert.deepEqual(r.articles.map(a=>a.title),['Mini-Thunfisch-Sandwiches']);
 assert.equal(r.articles[0].recipeCategory,true);
 assert.equal(pickArticles(r.articles,'Kochen',now).length,1);
 assert.equal(parseFeedXml(xml,'Kochen',src,now).articles.length,0);
});
test('Kochen: aktuelle Originalrezepte vor Suchtreffern, Ausgabe chronologisch, maximal 30',async()=>{
 const direct={topic:'Kochen',title:'Käsefondue Rezept',source:'Emmi kocht einfach',feed:'Emmi kocht einfach',url:'https://emmikochteinfach.de/kaesefondue/',date:'2026-12-25T10:00:00Z'};
 const search=Array.from({length:40},(_,i)=>({...direct,title:'Rezept '+i,source:'Verlag '+i,feed:'Google News Kochen',url:'https://news.google.com/rss/articles/'+i,date:'2026-12-26T10:00:00Z'}));
 const result=pickArticles([direct,...search],'Kochen',now);
 assert.equal(result.length,30);
 assert.ok(result.some(a=>a.url===direct.url));
 assert.equal(result.at(-1).url,direct.url);
});

test('Ninja: Video-Links deduplizieren, falsche Modellvarianten ausschließen und keine Video-Seite für Bilder abrufen',async()=>{
 const {enrichArticleImages}=await import('../scripts/build-news.mjs');
 const items=[
 item('Ninja Combi Video','https://www.youtube.com/watch?v=aQu-SRq5cJA'),
 item('Ninja Combi Gerätevorstellung','https://youtu.be/aQu-SRq5cJA?si=x'),
 item('Ninja SLUSHi XL Rezept','https://example.test/xl'),
 item('Ninja Artisan Pizzaofen Rezept','https://example.test/artisan'),
 item('Ninja CREAMi Deluxe Rezept','https://example.test/deluxe')];
 const rows=parseFeedXml(rss(...items),'Ninja Küche',src,now).articles;
 assert.equal(rows.length,2);
 const picked=pickArticles(rows,'Ninja Küche',now);
 assert.equal(picked.length,1);assert.equal(picked[0].contentType,'video');
 let calls=0;
 const r=await enrichArticleImages(picked,{feeds:{'Ninja Küche':[src]},fetchImpl:async()=>{calls++;throw Error('kein Abruf');}});
 assert.equal(calls,0);assert.equal(r.attempts,0);
});

test('Ninja: geprüfte Quellen für alle vier Geräte, ältere Fachbeiträge klar gekennzeichnet',async()=>{
 const {NINJA_GUIDES}=await import('../scripts/build-news.mjs');
 const older={topic:'Ninja Küche',title:'Ninja SLUSHi Rezept',source:'Fachquelle',date:'2026-08-01T10:00:00Z',url:'https://example.test/older'};
 const current={...older,title:'Ninja SLUSHi Tipps',date:'2026-12-25T10:00:00Z',url:'https://example.test/current'};
 const rows=pickArticles([older,current,...NINJA_GUIDES],'Ninja Küche',now);
 assert.equal(rows[0].url,current.url);assert.equal(rows[0].olderReference,false);
 assert.equal(rows[1].url,older.url);assert.equal(rows[1].olderReference,true);
 assert.equal(rows.length,17);
 const devices=['Combi','CREAMi','SLUSHi','Pizzaofen'];
 for(const device of devices) {
   const group=rows.filter(a=>a.device===device);
   assert.ok(group.some(a=>a.contentType==='video'),device);
   assert.ok(group.some(a=>a.title.includes('Rezept')&&a.contentType!=='video'),device);
 }
 assert.equal(rows.filter(a=>a.evergreen).length,15);
});
