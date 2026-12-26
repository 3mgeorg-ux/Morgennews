import fs from "node:fs/promises";
import path from "node:path";

const MAX_PER_TOPIC = 30;
const MAX_PER_SOURCE = 15;
const OUT_FILE = path.resolve("news.json");

const FEEDS = {
  "Schlagzeilen": [
    { name: "Tagesschau", url: "https://www.tagesschau.de/index~rss2.xml" },
    { name: "Deutschlandfunk", url: "https://www.deutschlandfunk.de/nachrichten-100.rss" }
  ],
  "Lokales": [
    { name: "hessenschau", url: "https://www.hessenschau.de/index.rss" },
    { name: "Google News Walluf/Wiesbaden", url: "https://news.google.com/rss/search?q=Wiesbaden+OR+Walluf+OR+Rheingau&hl=de&gl=DE&ceid=DE:de" }
  ],
  "Politik": [
    { name: "Tagesschau Politik", url: "https://www.tagesschau.de/inland/index~rss2.xml" },
    { name: "Deutschlandfunk Politik", url: "https://www.deutschlandfunk.de/politik-im-deutschlandfunk-100.rss" },
    { name: "NIUS (Google News)", url: "https://news.google.com/rss/search?q=site:nius.de&hl=de&gl=DE&ceid=DE:de" },
    { name: "COMPACT (Google News)", url: "https://news.google.com/rss/search?q=site:compact-online.de&hl=de&gl=DE&ceid=DE:de" }
  ],
  "Wirtschaft": [
    { name: "Tagesschau Wirtschaft", url: "https://www.tagesschau.de/wirtschaft/index~rss2.xml" },
    { name: "Deutschlandfunk Wirtschaft", url: "https://www.deutschlandfunk.de/wirtschaft-100.rss" }
  ],
  "Rente & Soziales": [
    { name: "Google News Rente", url: "https://news.google.com/rss/search?q=Rente+OR+Aktivrente+OR+Sozialversicherung&hl=de&gl=DE&ceid=DE:de" }
  ],
  "Digital": [
    { name: "heise online", url: "https://www.heise.de/rss/heise-atom.xml" },
    { name: "Golem", url: "https://rss.golem.de/rss.php?feed=ATOM2.0" }
  ],
  "Honor Huawei": [
    { name: "Google News Honor Huawei", url: "https://news.google.com/rss/search?q=Honor+OR+Huawei+Smartphone&hl=de&gl=DE&ceid=DE:de" }
  ],
  "E-Bike": [
    { name: "Google News E-Bike", url: "https://news.google.com/rss/search?q=E-Bike+OR+Pedelec+OR+Brose&hl=de&gl=DE&ceid=DE:de" }
  ],
  "Kochen": [
    { name: "Google News Kochen", url: "https://news.google.com/rss/search?q=Kochen+Rezepte+K%C3%BCche&hl=de&gl=DE&ceid=DE:de" }
  ],
  "Brot backen": [
    { name: "Google News Brot backen", url: "https://news.google.com/rss/search?q=Sauerteig+OR+Brot+backen&hl=de&gl=DE&ceid=DE:de" }
  ],
  "Ninja Küche": [
    { name: "Google News Ninja", url: "https://news.google.com/rss/search?q=Ninja+Woodfire+OR+Ninja+Combi+OR+Ninja+Foodi&hl=de&gl=DE&ceid=DE:de" }
  ],
  "Gastro/Kita": [
    { name: "Google News Gastro Kita", url: "https://news.google.com/rss/search?q=Gemeinschaftsverpflegung+OR+Kita+K%C3%BCche+OR+DGE&hl=de&gl=DE&ceid=DE:de" }
  ],
  "Smart Home": [
    { name: "heise Smart Home", url: "https://www.heise.de/rss/heise-Rubrik-Smart-Home.xml" }
  ],
  "Android Auto": [
    { name: "Google News Android Auto", url: "https://news.google.com/rss/search?q=Android+Auto&hl=de&gl=DE&ceid=DE:de" }
  ],
  "ChatGPT": [
    { name: "Google News ChatGPT", url: "https://news.google.com/rss/search?q=ChatGPT+OR+OpenAI&hl=de&gl=DE&ceid=DE:de" }
  ]
};

const BLOCKED_SOURCES = [
  "news.de"
  // Weitere Domains oder Verlagsnamen in Kleinschreibung ergänzen, z. B. "beispiel.de"
];

const AD_PATTERNS = [
  /\banzeige\b/i,
  /\bsponsored\b/i,
  /\baffiliatelink\b/i,
  /\bdeal der woche\b/i,
  /\b\*werbung\*/i
];

function decodeEntities(str = "") {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block, names) {
  for (const name of names) {
    const re = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i");
    const m = block.match(re);
    if (m && m[1]) return m[1].trim();
  }
  return "";
}

function extractImage(block) {
  const candidates = [
    block.match(/<(?:media:content|media:thumbnail|enclosure)[^>]+url=["']([^"']+)["']/i)?.[1],
    block.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1]
  ].filter(Boolean);

  for (const url of candidates) {
    const clean = url.replace(/&amp;/g, "&");
    if (/^https?:\/\//i.test(clean) && !/(pixel|tracking|spacer|1x1)/i.test(clean)) {
      return clean;
    }
  }
  return "";
}

function parseFeedXml(xml, topic, sourceName) {
  const items = [];
  const blocks = [
    ...(xml.match(/<item\b[\s\S]*?<\/item>/gi) || []),
    ...(xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [])
  ];

  for (const block of blocks) {
    const title = decodeEntities(extractTag(block, ["title"]));
    if (!title) continue;

    let url = decodeEntities(extractTag(block, ["link", "guid"]));
    if (!url) {
      url = block.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1] || "";
    }

    const summary = decodeEntities(
      extractTag(block, ["description", "summary", "content:encoded", "content"])
    ).slice(0, 260);

    if (AD_PATTERNS.some((re) => re.test(`${title} ${summary}`))) continue;

    const rawDate = extractTag(block, ["pubDate", "published", "updated", "dc:date"]);
    const parsedDate = Date.parse(rawDate);
    const date = Number.isNaN(parsedDate) ? new Date().toISOString() : new Date(parsedDate).toISOString();

    items.push({
      id: `${topic}:${url || title}`.slice(0, 180),
      topic,
      title,
      source: sourceName,
      date,
      summary,
      url,
      image: extractImage(block)
    });
  }
  return items;
}

async function fetchFeed(topic, source) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(source.url, {
      signal: controller.signal,
      headers: { "User-Agent": "MorgennewsBot/0.8 (+github-actions)" }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    return parseFeedXml(xml, topic, source.name);
  } catch (err) {
    console.warn(`[WARN] ${topic} / ${source.name}: ${err.message}`);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function extractSourceSuffix(title = "") {
  const m = title.match(/\s+-\s+([^-]+)$/);
  return m ? m[1].trim().toLowerCase() : "";
}

function isBlockedItem(item) {
  const url = (item.url || "").toLowerCase();
  const title = (item.title || "").toLowerCase();
  const suffix = extractSourceSuffix(item.title);

  return BLOCKED_SOURCES.some((entry) => {
    const needle = entry.trim().toLowerCase();
    return needle && (url.includes(needle) || title.includes(needle) || suffix.includes(needle));
  });
}

function canonicalKey(item) {
  const normUrl = (item.url || "")
    .replace(/^https?:\/\/(www\.)?/i, "")
    .replace(/[?#].*$/, "")
    .toLowerCase();
  const normTitle = item.title.toLowerCase().replace(/[^a-z0-9äöüß]+/g, " ").trim();
  return normUrl || normTitle;
}

function normalizeTitleKey(title = "") {
  return title
    .toLowerCase()
    .replace(/\s+-\s+[a-z0-9äöüß.\s-]+$/i, "")
    .replace(/[^a-z0-9äöüß]+/g, " ")
    .trim();
}

function interleaveBySource(results, maxPerSource = MAX_PER_SOURCE) {
  const queues = results.map((items) =>
    items
      .filter((item) => !isBlockedItem(item))
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
      .slice(0, maxPerSource)
  );

  const merged = [];
  let added = true;
  while (added) {
    added = false;
    for (const q of queues) {
      if (q.length > 0) {
        merged.push(q.shift());
        added = true;
      }
    }
  }
  return merged;
}

async function main() {
  const allArticles = [];

  for (const [topic, sources] of Object.entries(FEEDS)) {
    const results = await Promise.all(sources.map((s) => fetchFeed(topic, s)));
    const balanced = interleaveBySource(results);

    const seenKeys = new Set();
    const seenTitles = new Set();
    const deduped = [];
    const sourceCounts = new Map();

    for (const item of balanced) {
      const key = canonicalKey(item);
      const tKey = normalizeTitleKey(item.title);
      if (!key || seenKeys.has(key)) continue;
      if (tKey && seenTitles.has(tKey)) continue;

      seenKeys.add(key);
      if (tKey) seenTitles.add(tKey);
      deduped.push(item);
      sourceCounts.set(item.source, (sourceCounts.get(item.source) || 0) + 1);
      if (deduped.length >= MAX_PER_TOPIC) break;
    }

    allArticles.push(...deduped);
    const breakdown = [...sourceCounts.entries()].map(([k, v]) => `${k}: ${v}`).join(", ");
    console.log(`[OK] ${topic}: ${deduped.length} Artikel (${breakdown})`);
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    maxPerTopic: MAX_PER_TOPIC,
    totalArticles: allArticles.length,
    articles: allArticles
  };

  await fs.writeFile(OUT_FILE, JSON.stringify(payload, null, 2), "utf8");
  console.log(`Gespeichert: ${OUT_FILE} (${allArticles.length} Artikel)`);
}

main();
