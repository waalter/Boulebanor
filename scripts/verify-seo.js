#!/usr/bin/env node
/**
 * Kontrollerar orts-, kommun- och länssidor, JSON-LD, sitemap, robots, llms
 * och omdirigeringar. Kräver att build-pages.js körts.
 */
const fs = require('fs');
const path = require('path');
const {
  SITE,
  mapped, loadPlaces,
  slugify,
  escapeHtml,
  coord,
  surfaceLabel,
  sourceLabel,
  safeHttpUrl,
} = require('./site-data');
const { courtName, courtLine, mapSource, positionNote } = require('./local-facts');
const { loadCatalog, pageAnchor } = require('./places-geo');

const root = path.join(__dirname, '..');
const geo = require('../data/platser-geo.json');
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
  ['Googlebot', 'GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'CCBot'].forEach((bot) => {
    const block = new RegExp('User-agent:\\s*' + bot + '[\\s\\S]*?Allow:\\s*/', 'i');
    if (!block.test(text)) fail('robots.txt tillåter inte ' + bot);
  });
}

function catalogPages(catalog) {
  return catalog.lan.concat(catalog.kommuner, catalog.orter);
}

function checkSitemap(catalog) {
  const xml = read('sitemap.xml');
  if (!xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')) fail('sitemap.xml saknar XML-deklaration');
  if (!xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')) fail('sitemap.xml saknar urlset');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  const expected = [SITE + '/', SITE + '/guide/valja-bouleklot/', SITE + '/om/'].concat(catalogPages(catalog).map((page) => SITE + page.path));
  sameMultiset(locs, expected, 'sitemap.xml');
  const dates = [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((match) => match[1]);
  if (dates.length !== locs.length) fail('sitemap.xml saknar lastmod');
  dates.forEach((date) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail('Ogiltig lastmod ' + date);
  });
}

function checkLlms(catalog) {
  const text = read('llms.txt');
  if (!text.startsWith('# Boulebanor Sverige')) fail('llms.txt saknar titel');
  if (!text.includes(String(catalog.total)) || !text.includes(String(catalog.kommunCount))) fail('llms.txt saknar antal banor eller kommuner');
  catalogPages(catalog).forEach((page) => {
    if (!text.includes('(' + SITE + page.path + ')')) fail('llms.txt saknar ' + page.path);
  });
}

function checkHome(catalog) {
  const html = read('index.html');
  if (!html.includes('<h1 class="t">') || !html.includes('Boulebanor i Sverige</h1>')) fail('Startsidan saknar tydlig h1');
  [catalog.total, catalog.kommunCount, catalog.lanCount].forEach((value) => {
    if (!html.includes(String(value))) fail('Startsidan saknar talet ' + value);
  });
  if (!html.includes('<div id="count">' + catalog.mappedCount + ' platser</div>')) fail('Räknaren på startsidan stämmer inte');
  if (!html.includes('href="/guide/valja-bouleklot/"')) fail('Startsidan länkar inte till klotguiden');
  catalog.lan.forEach((lan) => {
    if (!html.includes('href="' + lan.path + '"')) fail('Startsidan länkar inte till ' + lan.path);
  });
  ['rel="canonical" href="https://boulebanor.se/"', 'action="/api/andring"', 'name="bot-field"'].forEach((needle) => {
    if (!html.includes(needle)) fail('Startsidan saknar ' + needle);
  });
  const towns = JSON.parse((html.match(/id="court-towns">([^<]+)</) || [])[1] || '{}');
  Object.entries(geo).forEach(([id, loc]) => {
    if (towns[id] !== (loc.ort || undefined)) fail('Fel sökort för ' + id);
  });
  const app = read('app.js');
  if (!app.includes("fetch('/api/andring'") && !app.includes('fetch("/api/andring"')) fail('Formuläret skickar inte till /api/andring');
  if (!fs.existsSync(path.join(root, 'functions/api/andring.js'))) fail('Saknar functions/api/andring.js');
  const nodes = parseLd(html, 'Startsidan');
  const { types, typed } = collect(nodes);
  requireTypes(types, 'Startsidan', ['WebSite', 'ItemList', 'Organization']);
  const list = typed.find((node) => typesOf(node).includes('ItemList') && node['@id'] === SITE + '/#kommuner');
  if (!list) fail('Startsidan saknar länslistans ItemList');
  else if (list.numberOfItems !== catalog.lan.length) fail('Startsidans ItemList har fel antal');
}

function anchorsFor(places) {
  const used = new Set();
  const map = new Map();
  places.forEach((place) => map.set(place[14], pageAnchor(place, used)));
  return map;
}

function checkPage(page) {
  const rel = page.path.replace(/^\//, '') + 'index.html';
  const html = read(rel);
  const label = page.path;
  const canonical = SITE + page.path;
  if ((html.match(/<h1[\s>]/g) || []).length !== 1) fail(label + ' har inte exakt en h1');
  if (!html.includes('rel="canonical" href="' + canonical + '"')) fail(label + ' saknar canonical');
  if (!html.includes('class="aeo"')) fail(label + ' saknar AEO-sammanfattning');
  if (!html.includes('href="/guide/valja-bouleklot/"')) fail(label + ' länkar inte till klotguiden');
  if (!html.includes('Var kan man spela boule i ')) fail(label + ' saknar AEO-frågan');
  const title = (html.match(/<title>([^<]+)<\/title>/) || [])[1] || '';
  const description = (html.match(/<meta name="description" content="([^"]+)"/) || [])[1] || '';
  if (!title.includes(page.name.replace(/\s+län$/i, '')) && !title.includes(page.name)) fail(label + ' har fel titel');
  if (page.kind !== 'lan') {
    if (!title.startsWith('Boule ' + page.name + ' | ') || !/\bboulebanor\b/i.test(title)) {
      fail(label + ' saknar Boule + ortnamn eller boulebanor i titeln');
    }
    const count = page.mapped.length + (page.mapped.length === 1 ? ' plats' : ' platser');
    if (!title.includes(count) || !description.includes(count) || /\b1 platser\b/.test(title + ' ' + description)) {
      fail(label + ' har fel platsantal eller böjning i metadata');
    }
  }
  const h1 = (html.match(/<h1>([^<]+)<\/h1>/) || [])[1] || '';
  const aeo = (html.match(/<p class="aeo">([^<]+)<\/p>/) || [])[1] || '';
  if (/[–—]/.test(title + h1 + description + aeo)) fail(label + ' innehåller tankstreck i titel, rubrik eller sammanfattning');
  if (!description.includes(String(page.mapped.length))) fail(label + ' har ingen metabeskrivning med antal');
  if (page.combined && !html.includes('kommunen ' + page.name)) fail(label + ' täcker inte kommunen i texten');

  const anchors = anchorsFor(page.places);
  const stripped = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
  page.places.forEach((place) => {
    const anchor = anchors.get(place[14]);
    if (!stripped.includes('id="' + anchor + '"')) fail(label + ' saknar ' + place[14]);
    const card = stripped.split('<li id="' + anchor + '"')[1]?.split('</li>')[0] || '';
    const url = safeHttpUrl(place[8]);
    if (!card.includes('href="/?bana=' + encodeURIComponent(place[14]) + '"') ||
        (url && !card.includes('href="' + escapeHtml(url) + '"'))) fail(label + ' fel källa eller direktlänk för ' + place[14]);
    if (!mapped(place)) {
      if (/data-lat|data-lng|Koordinater|Visa på kartan/.test(card) ||
          !card.includes(escapeHtml(place[9])) || !card.includes('Behöver kontrolleras')) fail(label + ' fel kontrollpost ' + place[14]);
      return;
    }
    if (place[10] && (!card.includes(escapeHtml(positionNote(place))) || !card.includes('<dd>Ungefärlig</dd>'))) fail(label + ' omärkt position ' + place[14]);
    if (!card.includes(coord(place[1]) + ', ' + coord(place[2]))) fail(label + ' saknar koordinater för ' + place[0]);
    courtLine(place).forEach((part) => {
      if (!stripped.includes(escapeHtml(part))) fail(label + ' saknar adressdel för ' + place[0] + ': ' + part);
    });
    if (place[11] && !stripped.includes('Belyst')) fail(label + ' saknar belysning för ' + place[0]);
    if (place[13] && !stripped.includes(escapeHtml(surfaceLabel(place[13])))) fail(label + ' saknar underlag för ' + place[0]);
    const sourceUrl = safeHttpUrl(place[8]);
    if (sourceUrl && !stripped.includes(escapeHtml(sourceUrl))) fail(label + ' saknar källa för ' + place[0]);
    const source = mapSource(place) || sourceLabel(place[7]);
    if (source && !card.includes(escapeHtml(source))) fail(label + ' saknar källnamn för ' + place[0]);
    const href = '/?bana=' + encodeURIComponent(place[14]);
    if (!stripped.includes('href="' + escapeHtml(href) + '"')) fail(label + ' saknar kartlänk för ' + place[0]);
    if (!stripped.includes('<h3>' + escapeHtml(courtName(place)) + '</h3>') && !stripped.includes(escapeHtml(courtName(place)))) {
      fail(label + ' visar inte namnet ' + courtName(place));
    }
  });

  const nodes = parseLd(html, label);
  const { types, typed } = collect(nodes);
  requireTypes(types, label, ['ItemList', 'SportsActivityLocation', 'Place', 'GeoCoordinates', 'BreadcrumbList', 'FAQPage']);
  const lists = typed.filter((node) => typesOf(node).includes('ItemList') && node['@id'] === canonical + '#banor');
  const list = lists[0];
  if (!list || list.numberOfItems !== page.places.length) fail(label + ' ItemList har fel längd');
  const locations = typed.filter((node) => typesOf(node).includes('SportsActivityLocation'));
  if (locations.length !== page.mapped.length) fail(label + ' har ' + locations.length + ' SportsActivityLocation');
  const faq = typed.find((node) => typesOf(node).includes('FAQPage'));
  const questions = faq && faq.mainEntity || [];
  if (questions.length < 4) fail(label + ' FAQPage har för få frågor');
  const pairs = [...stripped.matchAll(/<div><h3>([^<]+)<\/h3><p>([^<]+)<\/p><\/div>/g)];
  if (pairs.length !== questions.length) fail(label + ' olika antal synliga frågor och FAQPage-frågor');
  questions.forEach((question, i) => {
    const answer = question.acceptedAnswer && question.acceptedAnswer.text;
    if (!answer || pairs[i]?.[1] !== escapeHtml(question.name) || pairs[i]?.[2] !== escapeHtml(answer)) {
      fail(label + ' synlig fråga eller svar avviker från FAQPage: ' + question.name);
    }
  });
  if (!questions.some(q => q.name === 'Vilka boulebanor visas på kartan?' && q.acceptedAnswer.text.includes('utomhusbanor')) ||
      /Finns det inomhusbanor|Nej\. Katalogen|\b1 banor\b/i.test(html)) fail(label + ' missvisande urval eller böjning');
  const pins = [...stripped.matchAll(/<li id="[^"]+" data-lat="([^"]+)" data-lng="([^"]+)">[\s\S]*?href="\/\?bana=([^"]+)"/g)];
  if (pins.length !== page.mapped.length) fail(label + ' fel antal kartnålar');
  let pinIndex = 0;
  page.places.forEach((p, i) => {
    const item = list?.itemListElement[i]?.item;
    if (!mapped(p)) {
      if (item?.['@type'] !== 'Thing' || item.geo || item.name !== courtName(p) ||
          item.description !== p[9] || item.subjectOf?.url !== p[8]) fail(label + ' fel kontrollpost i JSON-LD ' + p[14]);
      return;
    }
    const pin = pins[pinIndex++];
    const attributes = item?.additionalProperty || [];
    if (safeHttpUrl(p[8]) && !attributes.some(x => x.name === 'Källa' && x.url === p[8])) fail(label + ' fel källänk i JSON-LD ' + p[14]);
    if (!!p[10] !== attributes.some(x => x.name === 'Position' && x.value === 'Ungefärlig')) fail(label + ' fel position i JSON-LD ' + p[14]);
    const loc = geo[p[14]];
    if (!pin || +pin[1] !== p[1] || +pin[2] !== p[2] || pin[3] !== encodeURIComponent(p[14])) fail(label + ' fel kartnål ' + p[14]);
    if (item?.geo?.latitude !== p[1] || item?.geo?.longitude !== p[2] || item.name !== courtName(p) ||
        item.address.addressLocality !== (loc.ort || undefined) || item.address.addressRegion !== loc.lan ||
        item.containedInPlace?.name !== loc.kommun) fail(label + ' fel plats i JSON-LD ' + p[14]);
  });
  if (label === '/boulebanor/borgholm/' && (!stripped.includes('13 inomhusbanor och nio utomhusbanor i Tjusby') ||
      !stripped.includes('https://www.borgholm.se/tennishall-och-utebanor/') || /Tjusby/.test(JSON.stringify(list)))) {
    fail('Borgholm ska skilja kommunens information om Tjusby från kartlistan');
  }
  if (label === '/boulebanor/farjestaden/' && page.places.length === 1 &&
      (!title.includes('1 plats') || html.includes('vid Kalmar') || !stripped.includes('<h3>Boulebana i Färjestaden</h3>') ||
       !stripped.includes('/?bana=kalmar%2Fosm-1290035229'))) fail('Fel singular, ort eller kartlänk i Färjestaden');
}

function checkGuide() {
  const html = read('guide/valja-bouleklot/index.html');
  if (!html.includes('rel="canonical" href="https://boulebanor.se/guide/valja-bouleklot/"')) fail('Guiden saknar canonical');
  const { AMAZON_TAG } = require('./affiliate');
  if (AMAZON_TAG !== 'boulebanor-21') fail('Amazon-taggen är ändrad');
  ['B0CV4M6733', 'B07QVQGNSJ', 'B0034OLYHW', 'B000OZ44V2', 'B072LWQQ4Y', 'B00ZQL6138'].forEach((asin) => {
    const expected = 'https://www.amazon.se/dp/' + asin + '?tag=' + AMAZON_TAG;
    if (!html.includes(expected)) fail('Guiden saknar ' + expected);
  });
}

function checkAbout() {
  const html = read('om/index.html');
  if (!html.includes('rel="canonical" href="https://boulebanor.se/om/"')) fail('Om-sidan saknar canonical');
}

function checkDirectories(catalog) {
  const city = fs.readdirSync(path.join(root, 'boulebanor')).filter((name) => fs.statSync(path.join(root, 'boulebanor', name)).isDirectory());
  sameMultiset(city, catalog.kommuner.concat(catalog.orter).map((page) => page.slug), 'boulebanor-mappar');
  const lan = fs.readdirSync(path.join(root, 'lan')).filter((name) => fs.statSync(path.join(root, 'lan', name)).isDirectory());
  sameMultiset(lan, catalog.lan.map((page) => page.slug), 'lan-mappar');
}

function checkUniqueMeta(catalog) {
  const titles = new Map();
  const descriptions = new Map();
  const canonicals = new Map();
  catalogPages(catalog).concat([{ path: '/' }, { path: '/guide/valja-bouleklot/' }, { path: '/om/' }]).forEach((page) => {
    const rel = page.path === '/' ? 'index.html' : page.path.replace(/^\//, '') + 'index.html';
    const html = read(rel);
    const title = (html.match(/<title>([^<]+)<\/title>/) || [])[1];
    const description = (html.match(/<meta name="description" content="([^"]+)"/) || [])[1];
    const canonical = (html.match(/rel="canonical" href="([^"]+)"/) || [])[1];
    [['title', title, titles], ['description', description, descriptions], ['canonical', canonical, canonicals]].forEach(([kind, value, map]) => {
      if (!value) fail(rel + ' saknar ' + kind);
      else if (map.has(value)) fail('Duplicerad ' + kind + ': ' + value);
      else map.set(value, rel);
    });
  });
}

function checkLinks(catalog) {
  const htmlFiles = ['index.html'];
  catalogPages(catalog).forEach((page) => htmlFiles.push(page.path.replace(/^\//, '') + 'index.html'));
  const incoming = new Map();
  catalogPages(catalog).forEach((page) => incoming.set(page.path, 0));
  htmlFiles.forEach((rel) => {
    const html = read(rel);
    [...html.matchAll(/href="(\/[^"]*)"/g)].forEach((match) => {
      const href = match[1].split('#')[0].split('?')[0];
      if (incoming.has(href)) incoming.set(href, incoming.get(href) + 1);
      if (href.startsWith('/boulebanor/') || href.startsWith('/lan/')) {
        const target = href.replace(/^\//, '') + 'index.html';
        if (!fs.existsSync(path.join(root, target))) fail(rel + ' länkar till saknad sida ' + href);
      }
    });
  });
  incoming.forEach((count, href) => {
    if (!count) fail('Föräldralös sida: ' + href);
  });
}

function checkExistingUrls() {
  ['jonkoping', 'falkenberg', 'gavle', 'goteborg', 'stockholm', 'malmo'].forEach((slug) => {
    if (!fs.existsSync(path.join(root, 'boulebanor', slug, 'index.html'))) fail('Befintlig URL saknas: /boulebanor/' + slug + '/');
  });
}

function main() {
  if (slugify('Malmö') !== 'malmo' || slugify('Göteborg') !== 'goteborg') fail('slugify hanterar inte svenska namn');
  const places = loadPlaces(root);
  const catalog = loadCatalog(root, places);
  if (catalog.kommuner.some((page) => page.places.length < 1)) fail('Kommunsida utan banor');
  checkHome(catalog);
  checkDirectories(catalog);
  catalogPages(catalog).forEach(checkPage);
  checkSitemap(catalog);
  checkRobots();
  checkLlms(catalog);
  checkGuide();
  checkAbout();
  checkRedirects();
  checkUniqueMeta(catalog);
  checkLinks(catalog);
  checkExistingUrls();

  if (errors.length) {
    console.error(errors.slice(0, 80).map((error) => '- ' + error).join('\n'));
    if (errors.length > 80) console.error('... och ' + (errors.length - 80) + ' fel till');
    process.exit(1);
  }
  const sitemapCount = 3 + catalog.lanCount + catalog.kommunCount + catalog.ortCount;
  console.log('OK: ' + catalog.kommunCount + ' kommuner, ' + catalog.ortCount + ' orter, ' + catalog.lanCount + ' län, ' + sitemapCount + ' URL:er i sitemap, ' + catalog.total + ' platser.');
}

main();
