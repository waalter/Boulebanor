#!/usr/bin/env node
/**
 * Kontrollerar att kommunsidor, JSON-LD, sitemap, robots, llms och
 * omdirigeringar stämmer med places.js. Kräver att build-pages.js körts.
 */
const fs = require('fs');
const path = require('path');
const {
  SITE,
  MIN_PLACES,
  loadStats,
  slugify,
  escapeHtml,
  displayName,
  coord,
  surfaceLabel,
  sourceLabel,
  safeHttpUrl,
  courtAnchor,
  placeLine,
} = require('./site-data');

const root = path.join(__dirname, '..');
const errors = [];

function fail(message) {
  errors.push(message);
}

function read(rel) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) {
    fail('Saknar ' + rel);
    return '';
  }
  return fs.readFileSync(file, 'utf8');
}

function jsonLdBlocks(html) {
  const blocks = [];
  const re = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
  let match;
  while ((match = re.exec(html))) blocks.push(match[1]);
  return blocks;
}

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    node.forEach((item) => walk(item, visit));
    return;
  }
  visit(node);
  Object.keys(node).forEach((key) => {
    if (key !== '@context') walk(node[key], visit);
  });
}

function typesOf(node) {
  const value = node['@type'];
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function parseLd(html, label) {
  const blocks = jsonLdBlocks(html);
  if (!blocks.length) fail(label + ' saknar JSON-LD');
  const nodes = [];
  blocks.forEach((block, index) => {
    try {
      nodes.push(JSON.parse(block));
    } catch (error) {
      fail(label + ' JSON-LD #' + index + ' är ogiltig: ' + error.message);
    }
  });
  return nodes;
}

function collect(nodes) {
  const types = new Set();
  const typed = [];
  nodes.forEach((node) => walk(node, (item) => {
    const itemTypes = typesOf(item);
    itemTypes.forEach((type) => types.add(type));
    if (itemTypes.length) typed.push(item);
  }));
  return { types, typed };
}

function requireTypes(found, label, expected) {
  expected.forEach((type) => {
    if (!found.has(type)) fail(label + ' saknar schema.org-typ ' + type);
  });
}

function multiset(values) {
  const map = new Map();
  values.forEach((value) => map.set(value, (map.get(value) || 0) + 1));
  return map;
}

function sameMultiset(a, b, label) {
  const left = multiset(a);
  const right = multiset(b);
  const keys = new Set([...left.keys(), ...right.keys()]);
  keys.forEach((key) => {
    if (left.get(key) !== right.get(key)) fail(label + ' skiljer sig för ' + key);
  });
}

function checkRedirects() {
  const text = read('_redirects');
  const rules = new Map();
  text.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const parts = trimmed.split(/\s+/);
    if (parts.length < 3) {
      fail('Ogiltig rad i _redirects: ' + line);
      return;
    }
    rules.set(parts[0], { to: parts[1], status: parts[2] });
  });
  ['/stockholm', '/stockholm/', '/stockholm.html', '/stad', '/stad/', '/stad.html'].forEach((from) => {
    const rule = rules.get(from);
    if (!rule) fail('_redirects saknar ' + from);
    else if (rule.to !== '/') fail(from + ' pekar på ' + rule.to + ' i stället för /');
    else if (rule.status !== '301') fail(from + ' är inte en 301');
  });
  ['stockholm.html', 'stad.html'].forEach((file) => {
    if (fs.existsSync(path.join(root, file))) fail(file + ' finns kvar som mjuk omdirigering');
  });
}

function checkRobots() {
  const text = read('robots.txt');
  if (!/^User-agent:\s*\*/m.test(text)) fail('robots.txt saknar User-agent: *');
  if (!/^Allow:\s*\/\s*$/m.test(text)) fail('robots.txt tillåter inte crawl');
  if (/^Disallow:/m.test(text)) fail('robots.txt innehåller Disallow');
  if (!/^Sitemap:\s+https:\/\/boulebanor\.se\/sitemap\.xml\s*$/m.test(text)) fail('robots.txt pekar inte på sitemapen');
  ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'CCBot'].forEach((bot) => {
    const block = new RegExp('User-agent:\\s*' + bot + '[\\s\\S]*?Allow:\\s*/', 'i');
    if (!block.test(text)) fail('robots.txt tillåter inte ' + bot);
  });
}

function checkSitemap(stats) {
  const xml = read('sitemap.xml');
  if (!xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')) fail('sitemap.xml saknar XML-deklaration');
  if (!xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')) fail('sitemap.xml saknar urlset');
  if ((xml.match(/<url>/g) || []).length !== (xml.match(/<\/url>/g) || []).length) fail('sitemap.xml har obalanserade url-taggar');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  const expected = [SITE + '/', SITE + '/guide/valja-bouleklot/', SITE + '/om/'].concat(stats.listed.map((city) => SITE + '/boulebanor/' + city.slug + '/'));
  sameMultiset(locs, expected, 'sitemap.xml');
  locs.forEach((loc) => {
    if (!loc.startsWith('https://boulebanor.se/')) fail('Relativ eller fel sajt i sitemap: ' + loc);
  });
  const dates = [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((match) => match[1]);
  if (dates.length !== locs.length) fail('sitemap.xml saknar lastmod');
  dates.forEach((date) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail('Ogiltig lastmod ' + date);
  });
}

function checkLlms(stats) {
  const text = read('llms.txt');
  if (!text.startsWith('# Boulebanor Sverige')) fail('llms.txt saknar titel');
  if (!text.includes('> Karta och katalog')) fail('llms.txt saknar sammanfattning');
  if (!text.includes(String(stats.total)) || !text.includes(String(stats.cityCount))) fail('llms.txt saknar antal banor eller kommuner');
  stats.listed.forEach((city) => {
    const url = SITE + '/boulebanor/' + city.slug + '/';
    if (!text.includes('(' + url + ')')) fail('llms.txt saknar ' + url);
  });
  if (!text.includes(SITE + '/')) fail('llms.txt saknar startsidan');
  if (!text.includes(SITE + '/guide/valja-bouleklot/')) fail('llms.txt saknar klotguiden');
  if (!text.includes(SITE + '/om/')) fail('llms.txt saknar om-sidan');
}

function checkHome(stats) {
  const html = read('index.html');
  if (!html.includes('<h1 class="t">') || !html.includes('Boulebanor i Sverige</h1>')) fail('Startsidan saknar tydlig h1');
  const copyNumbers = [stats.total, stats.withCity, stats.withoutCity, stats.cityCount, stats.listed.length, MIN_PLACES];
  copyNumbers.forEach((value) => {
    if (!html.includes(String(value))) fail('Startsidan saknar talet ' + value + ' i rå HTML');
  });
  if (!html.includes('<div id="count">' + stats.total + ' banor</div>')) fail('Räknaren på startsidan stämmer inte');
  if (!html.includes('href="/guide/valja-bouleklot/"')) fail('Startsidan länkar inte till klotguiden');
  if (!html.includes('href="/om/"')) fail('Startsidan länkar inte till om-sidan');
  stats.listed.forEach((city) => {
    const href = 'href="/boulebanor/' + city.slug + '/"';
    if (!html.includes(href)) fail('Startsidan länkar inte till ' + city.slug);
  });
  stats.all.filter((city) => city.places.length < MIN_PLACES).forEach((city) => {
    if (html.includes('/boulebanor/' + city.slug + '/')) fail('Startsidan länkar till kommun under tröskeln: ' + city.name);
  });

  ['rel="canonical" href="https://boulebanor.se/"', 'href="/favicon.svg"', 'https://boulebanor.se/og-image.png', 'name="twitter:card" content="summary_large_image"', 'id="klotguide"', 'href="/guide/valja-bouleklot/"', 'action="/api/andring"', 'name="bot-field"'].forEach((needle) => {
    if (!html.includes(needle)) fail('Startsidan saknar ' + needle);
  });
  if (/data-netlify|netlify-honeypot|name="form-name"/.test(html)) fail('Startsidan har kvar Netlify-formulärattribut');
  const app = read('app.js');
  if (!app.includes('fetch(\'/api/andring\'') && !app.includes('fetch("/api/andring"')) fail('Formuläret skickar inte till /api/andring');
  if (!fs.existsSync(path.join(root, 'functions/api/andring.js'))) fail('Saknar functions/api/andring.js');
  if (/http-equiv=["']refresh["']/i.test(html)) fail('Startsidan har meta-refresh');

  const scripts = [...html.matchAll(/<script\b([^>]*)>/gi)];
  let srcCount = 0;
  scripts.forEach((match) => {
    if (!/\ssrc\s*=/.test(match[1])) return;
    srcCount += 1;
    if (!/\sdefer(?:\s|=|>|$)/.test(match[1]) && !match[1].includes(' defer')) fail('Skript utan defer: ' + match[1]);
  });
  if (!html.includes('<script defer src="lib/maplibre-gl.js"></script>')) fail('maplibre-gl.js laddas inte med defer');
  if (!html.includes('<script defer src="app.js"></script>')) fail('app.js saknas');
  if (srcCount < 6) fail('För få skript på startsidan');
  if (html.includes('L.map(')) fail('Kartan initieras fortfarande inline i index.html');

  const nodes = parseLd(html, 'Startsidan');
  const { types, typed } = collect(nodes);
  requireTypes(types, 'Startsidan', ['WebSite', 'ItemList', 'Organization']);
  const website = typed.find((node) => typesOf(node).includes('WebSite'));
  if (!website || website.url !== SITE + '/' || website.name !== 'Boulebanor Sverige') fail('WebSite-objektet är ofullständigt');
  const list = typed.find((node) => typesOf(node).includes('ItemList') && node['@id'] === SITE + '/#kommuner');
  if (!list) fail('Startsidan saknar kommunlistans ItemList');
  else {
    if (list.numberOfItems !== stats.listed.length) fail('Startsidans ItemList har fel antal');
    const urls = (list.itemListElement || []).map((item) => item.item);
    sameMultiset(urls, stats.listed.map((city) => SITE + '/boulebanor/' + city.slug + '/'), 'Startsidans ItemList');
  }
}

function checkCity(city) {
  const rel = path.join('boulebanor', city.slug, 'index.html');
  const html = read(rel);
  const label = city.name;
  const canonical = SITE + '/boulebanor/' + city.slug + '/';
  if (!html.includes('<h1>Boulebanor i ' + escapeHtml(city.name) + '</h1>')) fail(label + ' saknar h1');
  if (!html.includes('rel="canonical" href="' + canonical + '"')) fail(label + ' saknar canonical');
  if (!html.includes('href="/"') || !html.includes('href="/#map"')) fail(label + ' saknar länk till start eller karta');
  if ((html.match(/<h1[\s>]/g) || []).length !== 1) fail(label + ' har inte exakt en h1');
  if (!html.includes('class="aeo"')) fail(label + ' saknar AEO-sammanfattning');
  if (!html.includes('href="/guide/valja-bouleklot/"')) fail(label + ' länkar inte till klotguiden');
  if (!html.includes('Närliggande kommuner')) fail(label + ' saknar närliggande kommuner');
  const meta = html.match(/<meta name="description" content="([^"]+)"/);
  if (!meta || !meta[1].includes(city.name) || !meta[1].includes(String(city.places.length))) fail(label + ' har ingen unik metabeskrivning');
  if (/http-equiv=["']refresh["']/i.test(html)) fail(label + ' har meta-refresh');

  const stripped = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
  const sections = new Map();
  const re = /<li id="([^"]+)">([\s\S]*?)<\/li>/g;
  let match;
  while ((match = re.exec(stripped))) sections.set(match[1], match[2]);
  if (sections.size !== city.places.length) fail(label + ' har ' + sections.size + ' banor i HTML, väntade ' + city.places.length);

  city.places.forEach((place) => {
    const anchor = courtAnchor(place[14]);
    const section = sections.get(anchor);
    if (!section) {
      fail(label + ' saknar ' + place[0] + ' (' + anchor + ')');
      return;
    }
    if (!section.includes('<h3>' + escapeHtml(displayName(place)) + '</h3>')) fail(label + ' visar inte namnet ' + displayName(place));
    if (/\(OSM \d+\)/.test(section)) fail(label + ' visar OSM-id för ' + place[14]);
    if (!section.includes(coord(place[1]) + ', ' + coord(place[2]))) fail(label + ' saknar koordinater för ' + place[0]);
    placeLine(place).forEach((part) => {
      if (!section.includes(escapeHtml(part))) fail(label + ' saknar adressdel för ' + place[0] + ': ' + part);
    });
    if (place[11] && !section.includes('Belyst')) fail(label + ' saknar belysning för ' + place[0]);
    if (place[13] && !section.includes(escapeHtml(surfaceLabel(place[13])))) fail(label + ' saknar underlag för ' + place[0]);
    const sourceUrl = safeHttpUrl(place[8]);
    if (sourceUrl && !section.includes(escapeHtml(sourceUrl))) fail(label + ' saknar källa för ' + place[0]);
    if (sourceLabel(place[7]) && !section.includes(escapeHtml(sourceLabel(place[7])))) fail(label + ' saknar källnamn för ' + place[0]);
    const href = '/?bana=' + encodeURIComponent(place[14]);
    if (!section.includes('href="' + escapeHtml(href) + '"')) fail(label + ' saknar kartlänk för ' + place[0]);
  });

  const nodes = parseLd(html, label);
  const { types, typed } = collect(nodes);
  requireTypes(types, label, ['ItemList', 'SportsActivityLocation', 'GeoCoordinates', 'BreadcrumbList']);
  const list = typed.find((node) => typesOf(node).includes('ItemList'));
  if (!list || list.numberOfItems !== city.places.length || (list.itemListElement || []).length !== city.places.length) {
    fail(label + ' ItemList har fel längd');
  }
  const locations = typed.filter((node) => typesOf(node).includes('SportsActivityLocation'));
  if (locations.length !== city.places.length) fail(label + ' har ' + locations.length + ' SportsActivityLocation');
  sameMultiset(locations.map((node) => node.name), city.places.map((place) => displayName(place)), label + ' namn i JSON-LD');
  const geos = typed.filter((node) => typesOf(node).includes('GeoCoordinates'));
  geos.forEach((geo) => {
    if (typeof geo.latitude !== 'number' || typeof geo.longitude !== 'number') fail(label + ' har ogiltiga koordinater i JSON-LD');
  });
  sameMultiset(
    geos.map((geo) => geo.latitude + ',' + geo.longitude),
    city.places.map((place) => place[1] + ',' + place[2]),
    label + ' koordinater i JSON-LD'
  );
  const crumbs = typed.find((node) => typesOf(node).includes('BreadcrumbList'));
  const crumbItems = crumbs && crumbs.itemListElement || [];
  if (crumbItems.length !== 2 || crumbItems[0].item !== SITE + '/' || crumbItems[1].name !== city.name || crumbItems[1].item !== canonical) {
    fail(label + ' har fel BreadcrumbList');
  }
}

function checkGuide() {
  const html = read('guide/valja-bouleklot/index.html');
  const title = 'Vilka bouleklot ska man välja? Guide för nybörjare och tävling (2027)';
  if (!html.includes('<title>' + title + '</title>')) fail('Guiden har fel titel');
  if (!html.includes('rel="canonical" href="https://boulebanor.se/guide/valja-bouleklot/"')) fail('Guiden saknar canonical');
  if ((html.match(/<h1[\s>]/g) || []).length !== 1) fail('Guiden har inte exakt en h1');
  if (!html.includes('class="aeo"')) fail('Guiden saknar AEO-sammanfattning');
  if (!html.includes('650–800') || !html.includes('70,5–80')) fail('Guiden saknar tävlingsspannet i sammanfattningen');
  if (!html.includes('Annons: Sidan innehåller affiliatelänkar')) fail('Guiden saknar annonsmärkning');
  if (!html.includes('Se aktuellt pris på Amazon.se')) fail('Guiden saknar pristexten');
  if (/(\d[\d\s]*kr|SEK|pris:\s*\d)/i.test(html.replace(/<script[\s\S]*?<\/script>/g, ''))) fail('Guiden innehåller ett hårdkodat pris');
  const { AMAZON_TAG } = require('./affiliate');
  ['B0CV4M6733', 'B07QVQGNSJ', 'B0034OLYHW', 'B000OZ44V2', 'B072LWQQ4Y', 'B00ZQL6138'].forEach((asin) => {
    const expected = 'https://www.amazon.se/dp/' + asin + (AMAZON_TAG ? '?tag=' + AMAZON_TAG : '');
    if (!html.includes(expected)) fail('Guiden saknar ' + expected);
  });
  const buys = [...html.matchAll(/<a class="buy"[^>]*>/g)].map((match) => match[0]);
  if (buys.length !== 6) fail('Guiden har ' + buys.length + ' köpknappar');
  buys.forEach((tag) => {
    if (!tag.includes('rel="sponsored nofollow noopener"') || !tag.includes('target="_blank"')) fail('Köplänk saknar sponsored nofollow');
    if (AMAZON_TAG && !tag.includes('?tag=' + AMAZON_TAG)) fail('Köplänk saknar taggen ' + AMAZON_TAG);
    if (!AMAZON_TAG && tag.includes('?tag=')) fail('Tom tagg ska inte ge ?tag=');
  });
  if (!html.includes('Hitta en gratis boulebana nära dig')) fail('Guiden saknar CTA till kartan');
  if (!html.includes('id="hand"') || !html.includes('id="style"')) fail('Guiden saknar storleksguiden');
  const nodes = parseLd(html, 'Guiden');
  const { types, typed } = collect(nodes);
  requireTypes(types, 'Guiden', ['Article', 'FAQPage', 'BreadcrumbList']);
  const faq = typed.find((node) => typesOf(node).includes('FAQPage'));
  const questions = faq && faq.mainEntity || [];
  if (questions.length < 4) fail('FAQPage har för få frågor');
  questions.forEach((question) => {
    if (!html.includes(question.name)) fail('FAQ-frågan saknas i HTML: ' + question.name);
    const answer = question.acceptedAnswer && question.acceptedAnswer.text;
    if (!answer || !html.includes(answer)) fail('FAQ-svaret matchar inte HTML: ' + question.name);
  });
}

function checkAbout() {
  const html = read('om/index.html');
  if ((html.match(/<h1[\s>]/g) || []).length !== 1) fail('Om-sidan har inte exakt en h1');
  if (!html.includes('rel="canonical" href="https://boulebanor.se/om/"')) fail('Om-sidan saknar canonical');
  if (!html.includes('hej@mitis.se')) fail('Om-sidan saknar kontakt');
  if (!html.includes('OpenStreetMap')) fail('Om-sidan saknar datakälla');
  const nodes = parseLd(html, 'Om-sidan');
  const { types } = collect(nodes);
  requireTypes(types, 'Om-sidan', ['Organization', 'BreadcrumbList']);
}

function checkDirectories(stats) {
  const dir = path.join(root, 'boulebanor');
  if (!fs.existsSync(dir)) {
    fail('Mappen boulebanor saknas');
    return;
  }
  const found = fs.readdirSync(dir).filter((name) => fs.statSync(path.join(dir, name)).isDirectory());
  sameMultiset(found, stats.listed.map((city) => city.slug), 'kommunmappar');
}

function main() {
  if (slugify('Malmö') !== 'malmo' || slugify('Göteborg') !== 'goteborg' || slugify('Örebro') !== 'orebro' || slugify('Upplands-Bro') !== 'upplands-bro') {
    fail('slugify hanterar inte svenska kommunnamn');
  }
  const stats = loadStats(root);
  if (stats.listed.length !== stats.all.filter((city) => city.places.length >= MIN_PLACES).length) fail('Fel antal listade kommuner');
  checkHome(stats);
  checkDirectories(stats);
  stats.listed.forEach(checkCity);
  checkSitemap(stats);
  checkRobots();
  checkLlms(stats);
  checkGuide();
  checkAbout();
  checkRedirects();

  const htmlFiles = [];
  function walkFiles(dir) {
    fs.readdirSync(dir).forEach((name) => {
      if (name === '.git' || name === 'node_modules' || name === '.github') return;
      const full = path.join(dir, name);
      if (fs.statSync(full).isDirectory()) walkFiles(full);
      else if (name.endsWith('.html')) htmlFiles.push(full);
    });
  }
  walkFiles(root);
  htmlFiles.forEach((file) => {
    const html = fs.readFileSync(file, 'utf8');
    if (/http-equiv=["']refresh["']/i.test(html)) fail('Meta-refresh i ' + path.relative(root, file));
  });

  if (errors.length) {
    console.error(errors.map((error) => '- ' + error).join('\n'));
    process.exit(1);
  }
  const courts = stats.listed.reduce((sum, city) => sum + city.places.length, 0);
  console.log('OK: ' + stats.listed.length + ' kommunsidor, ' + courts + ' banor i rå HTML, ' + stats.total + ' banor totalt.');
}

main();
