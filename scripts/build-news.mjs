import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const MAX_PER_TOPIC = 30;
const DAY = 86400000;
// These sections already prioritize original feeds in pickArticles. A full
// selection of fresh originals cannot be improved by a generic Google fallback.
const DIRECT_FIRST_TOPICS = new Set(["Rente & Soziales","E-Bike","Kochen"]);
const google = (name, query) => ({ name, url: "https://news.google.com/rss/search?" + new URLSearchParams({q:query,hl:"de",gl:"DE",ceid:"DE:de"}), google:true });
const feed = (name,url) => ({name,url});
const HEISE = feed("heise online","https://www.heise.de/rss/heise-atom.xml");
const GOLEM = feed("Golem","https://rss.golem.de/rss.php?feed=ATOM2.0");
const MOBIFLIP = feed("mobiFlip","https://www.mobiflip.de/feed/");

export const FEEDS = {
  "Schlagzeilen": [
    feed("Tagesschau","https://www.tagesschau.de/index~rss2.xml"),
    feed("Deutschlandfunk","https://www.deutschlandfunk.de/nachrichten-100.rss"),
    feed("ZDFheute","https://www.zdfheute.de/rss/zdf/nachrichten"),
    feed("n-tv","https://www.n-tv.de/rss"),
    feed("FAZ","https://www.faz.net/rss/aktuell/"),
    feed("DER SPIEGEL","https://www.spiegel.de/index.rss"),
    feed("WELT","https://www.welt.de/feeds/latest.rss"),
    feed("t-online","https://www.t-online.de/nachrichten/feed.rss")
  ],
  "Lokales": [
    feed("Stadt Wiesbaden","https://www.wiesbaden.de/pressemitteilungen/?sp%3Aout=rss"),
    feed("Wiesbaden aktuell","https://wiesbadenaktuell.de/feed/"),
    feed("Merkurist Wiesbaden","https://www.merkurist.de/newsfeed/wiesbaden/"),
    feed("hessenschau","https://www.hessenschau.de/index.rss"),
    google("FFH Regional","site:ffh.de (Wiesbaden OR Rheingau OR Walluf) when:14d"),
    google("Rheingau und Walluf","(Rheingau OR Walluf OR Eltville OR Geisenheim OR Oestrich-Winkel OR Rüdesheim) when:14d"),
    google("Wiesbaden","Wiesbaden when:14d")
  ],
  "Politik": [
    feed("Tagesschau Politik","https://www.tagesschau.de/inland/index~rss2.xml"),
    feed("Deutschlandfunk Politik","https://www.deutschlandfunk.de/politikportal-100.rss"),
    feed("n-tv Politik","https://www.n-tv.de/politik/rss"),
    feed("NIUS","https://www.nius.de/rss"),
    feed("COMPACT","https://www.compact-online.de/feed/"),
    google("NIUS (Google News)","site:nius.de when:7d"),
    google("COMPACT (Google News)","site:compact-online.de when:7d")
  ],
  "Wirtschaft": [
    feed("Tagesschau Wirtschaft","https://www.tagesschau.de/wirtschaft/index~rss2.xml"),
    feed("Deutschlandfunk Wirtschaft","https://www.deutschlandfunk.de/wirtschaft-106.rss"),
    feed("n-tv Wirtschaft","https://www.n-tv.de/wirtschaft/rss"),
    feed("t-online Wirtschaft","https://www.t-online.de/finanzen/feed.rss")
  ],
  "Rente & Soziales": [feed("Rentenbescheid24","https://rentenbescheid24.de/feed/"),feed("Gegen Hartz","https://www.gegen-hartz.de/feed"),google("Google News Rente","(Rente OR Aktivrente OR Sozialversicherung OR Grundsicherung) when:7d")],
  "Digital": [HEISE,GOLEM,feed("Teltarif","https://www.teltarif.de/feed/news/20.rss2"),feed("Notebookcheck","https://www.notebookcheck.com/News.37.100.html"),feed("Netzwelt","https://feeds.feedburner.com/netzwelt"),feed("PC-WELT","https://www.pcwelt.de/feed?story_types=news%2Cfeature"),feed("Caschys Blog","https://stadt-bremerhaven.de/feed/"),feed("t-online Digital","https://www.t-online.de/digital/feed.rss")],
  "Honor Huawei": [feed("Huawei Blog","https://www.huaweiblog.de/feed/"),google("Honor","(Honor Smartphone OR Honor Tablet OR Honor Magic) when:30d"),google("Huawei","(Huawei Smartphone OR Huawei MatePad OR Huawei Watch) when:30d")],
  "E-Bike": [feed("wattmoves","https://wattmoves.de/feed/"),feed("Pedelec & Elektro-Fahrrad","https://www.pedelec-elektro-fahrrad.de/feed/"),feed("eMTB-News","https://www.emtb-news.de/news/feed/"),feed("Nimms Rad","https://www.nimms-rad.de/news/feed/"),feed("E-MOUNTAINBIKE Magazin","https://ebike-mtb.com/feed/"),google("Google News E-Bike","(E-Bike OR Pedelec OR Brose E-Bike) when:14d")],
  "Kochen": [feed("Gaumenfreundin","https://www.gaumenfreundin.de/feed/"),feed("Einfach Malene","https://www.einfachmalene.de/feed/"),feed("Emmi kocht einfach","https://emmikochteinfach.de/feed/"),feed("S-Küche","https://www.s-kueche.com/feed/"),feed("Madame Cuisine","https://www.madamecuisine.de/feed/"),feed("Maltes Kitchen","https://www.malteskitchen.de/feed/"),feed("MakeItSweet","https://makeitsweet.de/feed/"),google("Google News Kochen","(Kochrezept OR Rezepte OR Kochtechnik) when:14d")],
  "Brot backen": [feed("Plötzblog","https://www.ploetzblog.de/feed"),feed("Brotbackliebe und mehr","https://brotbackliebeundmehr.com/feed/"),google("Google News Brot backen","(Sauerteig OR Brot backen OR Brötchen backen) when:30d")],
  "Ninja Küche": [
    google("Ninja Combi",'"Ninja Combi" (Rezept OR Tipps OR Anleitung OR Video)'),
    google("Ninja CREAMi",'"Ninja Creami" (Rezept OR Tipps OR Anleitung OR Video) -Deluxe -"Scoop & Swirl"'),
    google("Ninja SLUSHi",'"Ninja Slushi" (Rezept OR Tipps OR Anleitung OR Video)'),
    google("Ninja Pizzaofen",'("Ninja Pizzaofen" OR "Ninja Woodfire Outdoor Ofen" OR "Ninja OO101") (Rezept OR Tipps OR Anleitung OR Video)')
  ],
  "Gastro/Kita": [
    feed("Gourmet Report","https://www.gourmet-report.de/feed/"),
    feed("Gastro.de","https://www.gastro.de/rss/"),
    google("Gastro Fachmedien","(site:hogapage.de OR site:hotelier.de OR site:gourmet-report.de OR site:gastro.de OR site:gastronomie.de) when:30d"),
    google("Kita Verpflegung","(Kita Verpflegung OR Kita Essen OR Gemeinschaftsverpflegung OR Schulverpflegung) when:30d"),
    google("Kita Fachquellen","(site:fitkid-aktion.de OR site:nqz.de OR site:unser-kitaessen.de OR site:ichkannkochen.de) when:90d")
  ],
  "Smart Home": [HEISE,GOLEM,MOBIFLIP,feed("SmarthomeAssistent","https://www.smarthomeassistent.de/feed/"),google("Google News Smart Home",'("Smart Home" OR Matter Smarthome OR Home Assistant) when:14d')],
  "Android Auto": [feed("GoogleWatchBlog","https://www.googlewatchblog.de/feed/"),google("Google News Android Auto",'"Android Auto" when:14d')],
  "ChatGPT": [HEISE,GOLEM,MOBIFLIP,feed("The Decoder","https://the-decoder.de/feed/"),google("Google News ChatGPT","(ChatGPT OR OpenAI) when:7d")]
};

// Geprüfte, dauerhaft nützliche Links; absichtlich ohne erfundenes Publikationsdatum.
const NINJA_GUIDES = [
  ["Combi","Ninja Combi – Hähnchen-Fajitas mit Reis und Bohnen (Rezept)","Ninja Test Kitchen","https://www.sharkninja.de/hahnchen-fajitas-mit-reis-und-bohnen/REC8547EU.html"],
  ["Combi","Ninja Combi SFP700EU – häufige Fragen und Tipps","SharkNinja Support","https://support.sharkninja.de/de/article/SFP700EU-Serien-Ninja-Combi-12-in-1-Multikocher-Ofen-HeiC39Fluftfritteuse-FAQ-de"],
  ["CREAMi","Ninja CREAMi NC300EU – Test mit Schokoladeneis-Rezept (2023)","Eisrezepte.net","https://www.eisrezepte.net/ninja-creami-eismaschine.html"],
  ["CREAMi","Ninja CREAMi – Bananeneis-Rezept","Eisrezepte.net","https://www.eisrezepte.net/eismaschine/bananeneis.html"],
  ["SLUSHi","Ninja SLUSHi – hausgemachte Limonade (Rezept)","Ninja Test Kitchen","https://www.sharkninja.de/frozen-hausgemachte-limonade-slushi/REC8651EU.html"],
  ["SLUSHi","Ninja SLUSHi FS301EU – häufige Fragen und Tipps","SharkNinja Support","https://support.sharkninja.de/de/article/FS301EU-Serien-Ninja-SLUSHi-Slush-Eismaschine-FAQ-de"],
  ["Pizzaofen","Ninja Woodfire Pizzaofen OO101EU – Bedienungsanleitung","SharkNinja Support","https://support.sharkninja.de/de/article/OO101EU-Serien-Ninja-Woodfire-Outdoor-Ofen-Bedienungsanleitung-de"]
].map(([device,title,source,url])=>({id:("Ninja Küche:"+url).slice(0,180),topic:"Ninja Küche",device,title,source,feed:"Geprüfte Geräte-Ratgeber",date:null,evergreen:true,summary:"",url,image:""}));

const AGE_DAYS = {"Schlagzeilen":3,"Lokales":14,"Politik":7,"Wirtschaft":14,"Rente & Soziales":14,"Digital":7,"Honor Huawei":30,"E-Bike":14,"Kochen":14,"Brot backen":30,"Ninja Küche":730,"Gastro/Kita":90,"Smart Home":14,"Android Auto":14,"ChatGPT":7};
const AD = /\b(?:anzeige|advertorial|sponsored|affiliate(?:link)?|deal der woche|schnäppchen|rabattiert|rabattcode|gutscheincode|black friday|cyber monday|kaufangebot|zinsfrei|finanzierung|bestpreis|jetzt kaufen|tickets gewinnen|tiefstpreis|rekordpreis|rabatt|premium sale)\b|\*werbung\*/i;
const BLOCKED = ["news.de"];
const ENTITIES = {amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" ",auml:"ä",ouml:"ö",uuml:"ü",Auml:"Ä",Ouml:"Ö",Uuml:"Ü",szlig:"ß",ndash:"–",mdash:"—",hellip:"…",laquo:"«",raquo:"»"};
function entities(str="") {
  return String(str).replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi,(m,k)=>{
    if(k[0]==="#"){const n=k[1].toLowerCase()==="x"?parseInt(k.slice(2),16):Number(k.slice(1));return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):m;}
    return ENTITIES[k]??m;
  });
}
function cdata(s=""){return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1");}
function plain(s=""){return entities(entities(cdata(s))).replace(/<[^>]+>/g," ").replace(/[\s\u200b\u200c\u200d]+/g," ").trim();}
function tag(block,names){
  for(const name of names){const m=block.match(new RegExp("<"+name+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+name+"\\s*>","i"));if(m&&m[1].trim())return m[1].trim();}
  return "";
}
function attr(element,name){const m=element.match(new RegExp("(?:^|\\s)"+name+"\\s*=\\s*([\"'])([\\s\\S]*?)\\1","i"));return m?entities(m[2]):"";}
function httpUrl(raw,base){
  try{const u=new URL(entities(cdata(raw)).trim(),base);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u.href:"";}catch{return "";}
}
function extractLink(block,base){
  const links=block.match(/<link\b[^>]*>/gi)||[];
  for(const l of links){const h=attr(l,"href"), rel=attr(l,"rel");if(h&&(!rel||rel==="alternate")){const u=httpUrl(h,base);if(u)return u;}}
  const raw=tag(block,["link","guid"]);
  return raw?httpUrl(raw,base):"";
}
// Bildadressen möglichst aus redaktionellen Medienfeldern, nie aus einem allgemeinen Seitenlogo.
function imageUrl(raw,base){
  if(!raw)return "";
  let u=httpUrl(raw,base);
  if(!u)return "";
  const parsed=new URL(u);
  // Dieser Originalfeed liefert fehlerhaft "www.smarthomeassistent.de/wp-content/..."
  // als relativen Bildpfad. Korrigiere ausschließlich diesen exakten, eigenen Upload-Pfad.
  const duplicatedHost=parsed.hostname==="www.smarthomeassistent.de"&&
    parsed.pathname.match(/^\/(?:feed\/)?www\.smarthomeassistent\.de(\/wp-content\/uploads\/.+)$/);
  if(duplicatedHost){
    parsed.pathname=duplicatedHost[1];
    u=parsed.href;
  }
  if(/^(?:logo|site[-_]?logo|favicon)(?:[-_]?\d+x\d+)?\.[a-z0-9]+$/i.test(parsed.pathname.split("/").pop()||""))return "";
  if(/(?:^|[/.?=_-])(?:tracking|tracker|spacer|pixel|1x1|favicon|placeholder|default[-_]?image|adserver|advertisement|banner|avatar|facebook[-_]?profil|social[-_]?(?:default|share)|site[-_]?logo|website[-_]?logo)(?:[/.?=&_-]|$)/i.test(parsed.pathname+parsed.search)||/\.(?:svg|mp[34]|m4a|webm|pdf)(?:$|\?)/i.test(u))return "";
  return u;
}
function extractImage(block,base){
  const parts=[...entities(cdata(block)).matchAll(/<(media:content|media:thumbnail|enclosure|img)\b[^>]*>/gi)];
  const candidates=[];
  for(const m of parts){
    const type=attr(m[0],"type"), medium=attr(m[0],"medium"), kind=m[1].toLowerCase();
    if((type&&!type.startsWith("image/"))||(medium&&medium!=="image"))continue;
    const w=Number(attr(m[0],"width")),h=Number(attr(m[0],"height"));
    if((w&&w<120)||(h&&h<80))continue;
    const raw=kind==="img"?(attr(m[0],"data-src")||attr(m[0],"src")):attr(m[0],"url");
    const u=imageUrl(raw,base);
    if(u)candidates.push({u,rank:kind==="media:content"||kind==="enclosure"?3:kind==="media:thumbnail"?2:1,area:w*h});
  }
  return candidates.sort((a,b)=>b.rank-a.rank||b.area-a.area)[0]?.u||"";
}
export function extractArticleImage(html,base){
  // Nur explizit als Artikelvorschau veröffentlichtes Open-Graph-/Twitter-Bild.
  const head=html.split(/<\/head\s*>|<body\b/i)[0].slice(0,512000);
  const fields=new Map();
  for(const m of head.matchAll(/<meta\b[^>]*>/gi)){
    const k=(attr(m[0],"property")||attr(m[0],"name")).toLowerCase(),v=attr(m[0],"content");
    if(k&&v&&!fields.has(k))fields.set(k,v);
  }
  const w=Number(fields.get("og:image:width")),h=Number(fields.get("og:image:height"));
  const og=(w&&w<120)||(h&&h<80)?[]:[fields.get("og:image:secure_url"),fields.get("og:image"),fields.get("og:image:url")];
  const tw=[fields.get("twitter:image"),fields.get("twitter:image:src")];
  return [...og,...tw].map(v=>imageUrl(v||"",base)).find(u=>u&&!/\/(?:image|bild|default|share|fallback)\.(?:jpg|jpeg|png|webp)(?:\?|$)/i.test(u))||"";
}
function hostRoot(raw){
  try{return new URL(raw).hostname.toLowerCase().split(".").slice(-2).join(".");}catch{return "";}
}
async function limitedHead(response){
  if(!response.body)return (await response.text()).slice(0,512000);
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let s="",total=0;
  try{
    while(total<512000){
      const {done,value}=await reader.read();if(done)break;
      total+=value.length;s+=decoder.decode(value,{stream:true});
      if(/<\/head\s*>|<body\b/i.test(s))break;
    }
  }finally{await reader.cancel().catch(()=>{});}
  return s.slice(0,512000);
}
export async function enrichArticleImages(articles,{previous=[],feeds=FEEDS,fetchImpl=fetch,maxRequests=42,maxPerHost=6}={}){
  const old=new Map(previous.filter(a=>a.image).map(a=>[canonicalKey(a),a.image]));
  const allowed=new Map(Object.values(feeds).flat().filter(s=>!s.google).map(s=>[s.name,hostRoot(s.url)]));
  const result=articles.map(a=>({...a,image:imageUrl(a.image||"",a.url)||imageUrl(old.get(canonicalKey(a))||"",a.url)}));
  const requests=new Map(),paused=new Set(),tasks=[];
  for(const a of result){
    if(a.image)continue;
    const host=hostRoot(a.url),guide=NINJA_GUIDES.some(g=>g.url===a.url);
    // Keine Google-Weiterleitungen auflösen; nur die bekannten Originalanbieter abrufen.
    if(!host||host==="google.com"||(!guide&&allowed.get(a.feed||a.source)!==host))continue;
    if((requests.get(host)||0)>=maxPerHost||tasks.length>=maxRequests)continue;
    requests.set(host,(requests.get(host)||0)+1);tasks.push({a,host});
  }
  const found=[];
  // Pro Host höchstens eine Anfrage gleichzeitig; Fehler beeinflussen den News-Build nicht.
  const groups=new Map();
  for(const task of tasks){if(!groups.has(task.host))groups.set(task.host,[]);groups.get(task.host).push(task.a);}
  const hosts=[...groups];
  let attempts=0;
  for(let i=0;i<hosts.length;i+=4)await Promise.all(hosts.slice(i,i+4).map(async([host,items])=>{
    for(const a of items){
      if(paused.has(host))break;
      attempts++;
      try{
        let url=a.url,res;
        for(let redirect=0;redirect<4;redirect++){
          res=await fetchImpl(url,{redirect:"manual",signal:AbortSignal.timeout(7000),headers:{"User-Agent":"Morgenblick RSS Reader/1.0","Accept":"text/html, application/xhtml+xml"}});
          if(![301,302,303,307,308].includes(res.status))break;
          const next=httpUrl(res.headers.get("location")||"",url);
          await res.body?.cancel().catch(()=>{});
          if(!next||hostRoot(next)!==host){res=null;break;}
          url=next;
        }
        if(!res)continue;
        if(res.status===429||res.status===503)paused.add(host);
        if(!res.ok||!/(text\/html|application\/xhtml\+xml)/i.test(res.headers.get("content-type")||"")){await res.body?.cancel().catch(()=>{});continue;}
        const image=extractArticleImage(await limitedHead(res),url);
        if(image)found.push({a,image});
      }catch{/* Blockierte oder fehlende Bildmetadaten bleiben ohne Bild. */}
    }
  }));
  // Dasselbe generische Seitenbild für mehrere unterschiedliche Artikel ist kein Artikelbild.
  const seen=new Map();
  for(const {a,image} of found){if(!seen.has(image))seen.set(image,new Set());seen.get(image).add(canonicalKey(a));}
  let added=0;
  for(const {a,image} of found)if(seen.get(image).size===1){a.image=image;added++;}
  return {articles:result,attempts,added};
}
function publisherTitle(title,publisher){
  const suffix=" - "+publisher;
  return publisher&&title.toLowerCase().endsWith(suffix.toLowerCase())?title.slice(0,-suffix.length).trim():title;
}
function titleKey(t=""){return t.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu," ").trim();}
function canonicalKey(item){
  try{const u=new URL(item.url);u.hash="";for(const k of [...u.searchParams.keys()])if(/^utm_|^(oc|gclid|fbclid|ref)$/i.test(k))u.searchParams.delete(k);return u.hostname.replace(/^www\./,"")+u.pathname.replace(/\/$/,"")+u.search;}
  catch{return titleKey(item.title);}
}
function sourceKey(s=""){return s.toLowerCase().replace(/^www\./,"").trim();}
function badItem(a){const s=sourceKey(a.source);if((s==="zdfheute"||a.feed==="ZDFheute")&&(/^(?:Entdecken Sie das ZDF-Nachrichtenstudio|Aktuelle Pressemitteilungen des ZDF)$/i.test(a.title)||/^https?:\/\/(?:3d|presseportal)\.zdf\.de\//i.test(a.url)))return true;return AD.test(a.title+" "+(a.summary||""))||/\/(?:werbung|anzeige|advertorial|sponsored)(?:[/-]|$)/i.test(a.url)||BLOCKED.some(x=>s===x||s.endsWith("."+x));}

export function relevant(a){
  const t=(a.title+" "+(a.summary||"")).toLowerCase(), source=a.source||"";
  switch(a.topic){
    case "Lokales": return !/tickets.{0,30}gewinnen|kino(?:programm|film)|^vorschau:/i.test(a.title)&&(/wiesbaden|rheingau|walluf|eltville|geisenheim|oestrich|rüdesheim|schlangenbad|kiedrich|lorch|rheingau-taunus/i.test(a.title)||/stadt wiesbaden|wiesbaden aktuell|merkurist wiesbaden/i.test(source+" "+(a.feed||"")));
    case "Politik": return /politik|regierung|bundeskanzler|minister|bundestag|parlament|koalition|wahl|opposition|partei|europäische union|\beu\b|\bnato\b|diplomat|staatschef|präsident|gesetz|haushalt|afd|\bcdu\b|\bcsu\b|\bspd\b|grüne|linke|\bfdp\b|\bbsw\b/i.test(t);
    case "Rente & Soziales": return /rente|rentner|sozialversicherung|grundsicherung|bürgergeld|pflegeversicherung|sozialhilfe|sozialleistung/i.test(t);
    case "Honor Huawei": return /\b(honor|huawei|matepad|matebook|mate\s?\d+)\b/i.test(t)&&/smartphone|handy|tablet|magic|mate|watch|nova|pura|fold|android|harmonyos|technik|mobil/i.test(t);
    case "E-Bike": return /e[- ]?bike|e[- ]?mtb|e[- ]?mountainbike|e[- ]?enduro|pedelec|brose.{0,30}(?:motor|rad)|elektrofahrrad/i.test(t)&&!/unfall|diebstahl|gestohl|entwend|festnahme|geschossen|schießt|schoss|verletz|tödlich|verlosung|gewinnspiel|\bm\s*\/\s*w\s*\/\s*d\b|\ball gender\b|stellenangebot|jobangebot|karrierechance/i.test(a.title);
    case "Kochen": return !/\be[- ]?rezept|viagra|arznei|apotheke|krankengeld|e[- ]?card|patient|belieferungsfrist|verschreibung/i.test(a.title)&&(/rezept|koch(?:en|technik|tipp)|küchentipp|zubereit|gerichte/i.test(t)||(a.recipeCategory===true&&FEEDS.Kochen.some(src=>!src.google&&src.name===a.feed)));
    case "Brot backen": return (/Plötzblog|Brotbackliebe/i.test(a.feed||"")&&/brot|brötchen|sauerteig|teig|back/i.test(t))||/sauerteig|brot.{0,20}(?:backen|rezept|teig)|(?:backen|rezept|teig).{0,20}brot|brötchen.{0,20}(?:backen|rezept)|brotteig/i.test(t);
    case "Ninja Küche": return Boolean(ninjaDevice(a))&&!/günstiger|preis|\bangebot\b|\bsale\b|\bspare\b|\bkosten?\b|\bamazon\b|\beuro\b|€|statt\s+ninja|ninjas?\s+slushi\s+twist/i.test(a.title)&&/rezept|tipp|anleitung|zubereit|kochprogramm|programme.{0,30}getestet|frozen cocktails|bedienung|faq/i.test(t);
    case "Gastro/Kita": return !/\bm\s*\/\s*w\s*\/\s*d\b|\ball gender\b|auszubildende|^ausbildung |karrierechance|stellenangebot|jobangebot/i.test(a.title)&&/gastro|küche|koch|essen|verpflegung|speise|restaurant|hotel|catering|lebensmittel|hygiene|ernährung|dge/i.test(t);
    case "Smart Home": return !/heimkinotest|filmrezension/i.test(a.title)&&/smart[- ]?home|home assistant|zigbee|matter[- ](?:standard|gerät|smart|update|support)|smarte? (?:steckdose|lampe|thermostat|beleuchtung)|hausautomation|openhab|homematic/i.test(t);
    case "Android Auto": return /android auto/i.test(t);
    case "ChatGPT": return /chatgpt|openai|gpt[- ]?[456]/i.test(t);
    default:return true;
  }
}
function ninjaDevice(a){
  const t=(a.title+" "+(a.summary||"")).toLowerCase();
  if(/\bninja\s+combi\b|\bsfp700\b/.test(t))return "Combi";
  if(/\bninja\s+creami\b|\bnc300\b/.test(t)&&!/deluxe|scoop\s*(?:&|and|und)\s*swirl/i.test(t))return "CREAMi";
  if(/\bninja\s+slushi\b|\bfs301\b/.test(t))return "SLUSHi";
  if(/ninja.{0,35}(?:pizzaofen|pizza oven|outdoor[- ]ofen)|\boo101\b/.test(t)&&!/woodfire[- ]grill/i.test(t))return "Pizzaofen";
  return "";
}
export function parseFeedXml(xml,topic,src,now=Date.now()){
  if(!/<(?:rss|feed|rdf:RDF)\b/i.test(xml)||/<html\b/i.test(xml.slice(0,500)))throw Error("Kein gültiger RSS-/Atom-Feed");
  const blocks=[...(xml.match(/<item\b[\s\S]*?<\/item\s*>/gi)||[]),...(xml.match(/<entry\b[\s\S]*?<\/entry\s*>/gi)||[])];
  if(!blocks.length)throw Error("Feed enthält keine Einträge");
  const articles=[];let validEntries=0;
  for(const block of blocks){
    const publisher=src.google?plain(tag(block,["source"]))||src.name:src.name;
    const title=publisherTitle(plain(tag(block,["title"])),src.google?publisher:"");
    const url=extractLink(block,src.url);
    const date=Date.parse(plain(tag(block,["pubDate","published","dc:date","updated"])));
    if(!title||!url||!Number.isFinite(date)||date>now+5*60000)continue;
    validEntries++;
    const categories=[...(block.matchAll(/<category\b[^>]*>([\s\S]*?)<\/category\s*>/gi))].map(m=>plain(m[1]));
    if(topic==="Kochen"?categories.some(c=>AD.test(c)):AD.test(plain(tag(block,["category"]))))continue;
    let summary=plain(tag(block,["description","summary","content:encoded","content"])).slice(0,260);
    if(src.google&&[titleKey(title),titleKey(title+" "+publisher)].includes(titleKey(summary)))summary="";
    const item={id:(topic+":"+url).slice(0,180),topic,title,source:publisher,feed:src.name,date:new Date(date).toISOString(),summary,url,image:extractImage(block,src.url)};
    if(topic==="Kochen"&&!src.google&&FEEDS.Kochen.some(s=>!s.google&&s.url===src.url&&s.name===src.name)){
      // Anerkannte Rezeptkategorien ausschließlich in diesen eigenen RSS-Feeds.
      const sourceCategories=src.name==="S-Küche"?/^(Dips|Aufstriche|Fisch|Party Food|Desserts|Saucen|Gemüse|Salate|Gebäck|Fleisch|Herzhaftes Soulfood)$/i:
        src.name==="Madame Cuisine"?/^(Herzhaft bis Deftig|Kuchen|Weihnachtsplätzchen & Gebäck|Vegetarisch|Quiche & Tarte|Suppen & Eintöpfe)$/i:null;
      if(categories.some(c=>/rezepte?/i.test(c)||(sourceCategories&&sourceCategories.test(c))))item.recipeCategory=true;
    }
    if(topic==="Ninja Küche")item.device=ninjaDevice(item);
    if(!badItem(item)&&relevant(item))articles.push(item);
  }
  return {articles,entries:blocks.length,validEntries};
}
export function decodeXml(bytes,contentType=""){
  const ascii=new TextDecoder("ascii").decode(bytes.slice(0,400));
  const charset=contentType.match(/charset\s*=\s*["']?([\w-]+)/i)?.[1]||ascii.match(/encoding\s*=\s*["']([^"']+)/i)?.[1]||"utf-8";
  try{return new TextDecoder(charset).decode(bytes);}catch{return new TextDecoder("utf-8").decode(bytes);}
}
function fresh(a,now){if(a.evergreen&&a.topic==="Ninja Küche")return true;const date=Date.parse(a.date);return Number.isFinite(date)&&date<=now+5*60000&&date>=now-(AGE_DAYS[a.topic]||14)*DAY;}
function unique(items){
  const urls=new Set(), titles=new Set(), out=[];
  for(const a of items){
    const u=canonicalKey(a),t=titleKey(a.title);
    if(!u||!t||urls.has(u)||titles.has(t))continue;
    urls.add(u);titles.add(t);out.push(a);
  }
  return out;
}
const recentFirst=(a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0);
export function pickArticles(items,topic,now=Date.now()){
  const isGoogle=a=>/^Google News/i.test(a.feed||"")||hostRoot(a.url)==="google.com";
  const targeted=topic==="E-Bike"||topic==="Kochen";
  // In diesen Rubriken hat ein identischer Originalartikel mit echtem Quellbild
  // Vorrang vor dem möglicherweise neu datierten Google-Weiterleitungslink.
  const candidates=unique(items.filter(a=>fresh(a,now)&&!badItem(a)&&relevant(a)).sort((a,b)=>targeted?(Number(isGoogle(a))-Number(isGoogle(b))||recentFirst(a,b)):recentFirst(a,b))).sort(recentFirst);
  // Schlagzeilen: zunächst die neueste Ausgabe der letzten 24 Stunden
  // ausgewogen über alle verfügbaren Verlage verteilen. Kein Verlag erhält
  // eine Sonderbehandlung. Bei wenigen Treffern flexibel auffüllen, ohne
  // die bestehende Altersgrenze oder das 30er-Limit zu überschreiten.
  if(topic==="Schlagzeilen") {
    const chosen=[], counts=new Map();
    const groups=[
      candidates.filter(a=>!a.cached&&Date.parse(a.date)>=now-DAY),
      candidates.filter(a=>!a.cached&&Date.parse(a.date)<now-DAY),
      candidates.filter(a=>a.cached)
    ];
    for(const group of groups){
      for(let cap=1;cap<=15&&chosen.length<MAX_PER_TOPIC;cap++){
        for(const a of group){
          if(chosen.length>=MAX_PER_TOPIC)break;
          if(chosen.includes(a))continue;
          const key=sourceKey(a.source);
          if((counts.get(key)||0)>=cap)continue;
          chosen.push(a);counts.set(key,(counts.get(key)||0)+1);
        }
      }
    }
    return chosen.sort(recentFirst);
  }
  const guides=topic==="Ninja Küche"?candidates.filter(a=>a.evergreen):[];
  const sorted=candidates.filter(a=>!a.evergreen);
  // Fachrubriken: frische Originalquellen vor Google-Suchtreffern, danach wieder chronologisch.
  if(["Rente & Soziales","E-Bike","Kochen"].includes(topic)){
    sorted.sort((a,b)=>Number(isGoogle(a))-Number(isGoogle(b))||recentFirst(a,b));
  }
  const counts=new Map(), selected=[];
  for(const a of guides)counts.set(ninjaDevice(a),(counts.get(ninjaDevice(a))||0)+1);
  const max=topic==="Ninja Küche"?10:topic==="Kochen"?12:15;
  for(const a of sorted){
    const key=topic==="Ninja Küche"?ninjaDevice(a):sourceKey(a.source);
    if((counts.get(key)||0)>=max)continue;
    counts.set(key,(counts.get(key)||0)+1);selected.push(a);
    if(selected.length>=MAX_PER_TOPIC-guides.length)break;
  }
  // Keine künstliche Auffüllung mit veralteten oder irrelevanten Treffern.
  return [...selected.sort(recentFirst),...guides].slice(0,MAX_PER_TOPIC);
}

async function download(src,fetchImpl=fetch){
  const res=await fetchImpl(src.url,{signal:AbortSignal.timeout(18000),headers:{"User-Agent":"Morgenblick RSS Reader/1.0","Accept":"application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.1"}});
  if(!res.ok){const e=Error("HTTP "+res.status);e.status=res.status;e.retryAfter=res.headers.get("retry-after");throw e;}
  const bytes=new Uint8Array(await res.arrayBuffer());
  if(bytes.length>8000000)throw Error("Feed zu groß");
  return decodeXml(bytes,res.headers.get("content-type")||"");
}
export async function build({previous={},now=Date.now(),fetchImpl=fetch,feeds=FEEDS}={}){
  const old=Array.isArray(previous.articles)?previous.articles:[];
  let all=[],status=[],successful=0;
  const cache=new Map(), tails=new Map(), paused=new Map();
  // Honor the provider's requested backoff across separate scheduled builds.
  const allowedHosts=new Set(Object.values(feeds).flat().map(s=>new URL(s.url).host));
  for(const [host,until] of Object.entries(previous.sourceBackoffUntil||{})){
    if(allowedHosts.has(host)&&Number.isFinite(until)&&until>now)paused.set(host,until);
  }
  const get=src=>{
    if(cache.has(src.url))return cache.get(src.url);
    const host=new URL(src.url).host;
    // At most one request per host at a time. Shares the existing feed cache.
    const promise=(tails.get(host)||Promise.resolve()).then(async()=>{
      if(paused.has(host)){
        const e=Error("Pausiert nach HTTP 429; nächster planmäßiger Abruf");
        e.paused=true;throw e;
      }
      try{return await download(src,fetchImpl);}
      catch(e){
        if(e.status===429){
          const value=String(e.retryAfter||"").trim();
          const until=/^\d+$/.test(value)?now+Number(value)*1000:Date.parse(value);
          paused.set(host,Number.isFinite(until)&&until>now?until:now+15*60000);
        }
        throw e;
      }
    });
    tails.set(host,promise.catch(()=>{}));
    cache.set(src.url,promise);
    return promise;
  };
  const order=Object.keys(feeds);
  const priority=["Ninja Küche","Lokales", ...order.filter(t=>!["Ninja Küche","Lokales"].includes(t))].filter(t=>t in feeds);
  for(const topic of priority){
    const sources=feeds[topic];
    const results=[];
    // Finish direct feeds before deciding about optional searches. Other
    // sections retain their existing priority, in particular regional/device searches.
    const groups=DIRECT_FIRST_TOPICS.has(topic)?
      [sources.filter(s=>!s.google),sources.filter(s=>s.google)]:[sources];
    // Begrenzte Parallelität: insbesondere Google News nicht mit Anfragen überfluten.
    for(const group of groups)for(let i=0;i<group.length;i+=2){
      results.push(...await Promise.all(group.slice(i,i+2).map(async src=>{
        try{
          if(src.google&&DIRECT_FIRST_TOPICS.has(topic)&&/^Google News /i.test(src.name)&&
            pickArticles(results.filter(r=>r.ok&&!r.skipped).flatMap(r=>r.articles)
              .filter(a=>!a.cached&&hostRoot(a.url)!=="google.com"),topic,now).length>=MAX_PER_TOPIC)
            return {name:src.name,ok:true,entries:0,articles:[],skipped:true,skipReason:"30 passende Originalartikel"};
          // Anbieterbezogene Google-Suche nur bei fehlenden frischen Direktartikeln.
          const directName=src.google&&src.name.endsWith(" (Google News)")?src.name.slice(0,-14):null;
          if(directName&&results.some(r=>r.name===directName&&r.ok&&r.articles.some(a=>fresh(a,now))))
            return {name:src.name,ok:true,entries:0,articles:[],skipped:true};
          const {articles,entries,validEntries}=parseFeedXml(await get(src),topic,src,now);
          if(!validEntries)throw Error("Keine Einträge mit gültigem Link und Datum");
          successful++;
          return {name:src.name,ok:true,entries,articles};
        }catch(e){return {name:src.name,ok:false,error:String(e.message||e),paused:Boolean(e.paused),articles:[]};}
      })));
    }
    const failures=results.filter(r=>!r.ok), names=new Set(failures.map(r=>r.name));
    const previousTopic=old.filter(a=>a.topic===topic).map(a=>{
      if(!a.feed&&/Google News/i.test(a.source||"")){const m=a.title?.match(/^(.*) - ([^-]+)$/);if(m)return {...a,feed:a.source,source:m[2].trim(),title:m[1].trim()};}
      return a;
    });
    let pool=results.flatMap(r=>r.articles);
    if(topic==="Ninja Küche"&&feeds===FEEDS)pool.push(...NINJA_GUIDES);
    if(failures.length){
      const backup=previousTopic.filter(a=>failures.length===results.length||names.has(a.feed||a.source)||!a.feed||!sources.some(s=>s.name===a.feed)).map(a=>({...a,cached:true}));
      pool.push(...backup);
    }
    let picked=pickArticles(pool,topic,now);
    if(failures.length===results.length&&previousTopic.length){
      // Bei einem vollständigen Rubrikausfall die letzte Ausgabe sichtbar erhalten,
      // auch wenn sie inzwischen älter ist; nie ein neues Artikeldatum erfinden.
      picked=unique(previousTopic.filter(a=>!badItem(a)&&relevant(a)&&!a.evergreen).sort(recentFirst)).slice(0,MAX_PER_TOPIC).map(a=>({...a,cached:true}));
      if(topic==="Ninja Küche"&&feeds===FEEDS)picked=pickArticles([...picked,...NINJA_GUIDES],topic,now);
    }
    all.push(...picked);
    status.push({topic,count:picked.length,failed:failures.length,feeds:results.map(({name,ok,entries,error,articles,skipped,skipReason,paused})=>({name,ok,...(ok?{entries,accepted:articles.length,...(skipped?{skipped:true,...(skipReason?{skipReason}:{})}:{})}:{error,...(paused?{paused:true}:{})})}))});
  }
  if(successful===0&&!old.length)throw Error("Alle Quellen ausgefallen; keine bisherige Ausgabe vorhanden");
  // Ein Totalausfall darf weder den Inhalt noch den letzten erfolgreichen Stand ersetzen.
  if(successful===0){all=old.map(a=>({...a,cached:true}));}
  if(successful>0){all.sort((a,b)=>order.indexOf(a.topic)-order.indexOf(b.topic)||recentFirst(a,b));status.sort((a,b)=>order.indexOf(a.topic)-order.indexOf(b.topic));}
  return {generatedAt:successful>0?new Date(now).toISOString():previous.generatedAt||null,checkedAt:new Date(now).toISOString(),maxPerTopic:MAX_PER_TOPIC,totalArticles:all.length,topics:Object.keys(feeds),sourceStatus:status,sourceBackoffUntil:Object.fromEntries(paused),articles:all};
}

async function main(){
  const out=path.resolve(process.env.MORGENBLICK_OUTPUT||"news.json");
  let previous={};
  try{previous=JSON.parse(await fs.readFile(out,"utf8"));}catch(e){if(e.code!=="ENOENT")throw e;}
  const result=await build({previous});
  if(result.generatedAt===result.checkedAt){
    const images=await enrichArticleImages(result.articles,{previous:previous.articles||[]});
    result.articles=images.articles;
    console.log("[INFO] Artikelbilder: "+images.added+" zusätzlich gefunden bei "+images.attempts+" Seitenabrufen");
  }
  for(const s of result.sourceStatus){
    for(const f of s.feeds)if(!f.ok)console.warn("[WARN] "+s.topic+" / "+f.name+": "+f.error);
    console.log("[INFO] "+s.topic+": "+s.count+" Artikel; "+s.failed+" Quellenfehler");
  }
  const tmp=out+".tmp";
  await fs.writeFile(tmp,JSON.stringify(result,null,2)+"\n","utf8");
  await fs.rename(tmp,out);
  console.log("Gespeichert: "+out+" ("+result.totalArticles+" Artikel)");
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error(e);process.exitCode=1;});
