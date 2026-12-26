import fs from "node:fs/promises";
import path from "node:path";

const MAX_PER_TOPIC = 30;
const OUT_FILE = path.resolve("news.json");

const FEEDS = {
  "Schlagzeilen": [
    { name: "Tagesschau", url: "https://www.tagesschau.de/index~rss2.xml" },
    { name: "Deutschlandfunk", url: "https://www.deutschlandfunk.de/nachrichten-100.rss" }
  ],
  "Lokales": [
    { name: "Google News Walluf/Wiesbaden", url: "https://news.google.com/rss/search?q=Wiesbaden+OR+Walluf+OR+Rheingau&hl=de&gl=DE&ceid=DE:de" }
  ],
  "Politik": [
    { name: "Tagesschau Politik", url: "https://www.tagesschau.de/inland/index~rss2.xml" }
  ],
  "Wirtschaft": [
    { name: "Tagesschau Wirtschaft", url: "https://www.tagesschau.de/wirtschaft/index~rss2.xml" }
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
  "Ninja Küche":
