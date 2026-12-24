#!/usr/bin/env node
/**
 * Bygger orts-, kommun- och länssidor, sitemap.xml och llms.txt från places.js
 * och data/platser-geo.json. Uppdaterar startsidans länslista.
 *
 * Kör från repots rot: node scripts/build-pages.js
 */
const fs = require('fs');
const path = require('path');
const {
  SITE,
  loadPlaces,
  escapeHtml,
  displayName,
  coord,
  surfaceLabel,
  sourceLabel,
  safeHttpUrl,
  placeLine,
  jsonLdScript,
} = require('./site-data');
const { loadCatalog, nearest, pageAnchor } = require('./places-geo');
const { GUIDE, renderGuide, GUIDE_JS } = require('./guide-klot');
const { ABOUT, renderAbout } = require('./about-page');

const root = path.join(__dirname, '..');
const PAGE_CSS = `
:root{--ink:#17120f;--muted:#6f6a66;--bg:#f7f5f2;--card:#fff;--pink:#ffa8cd;--sh:0 6px 24px rgba(23,18,15,.08)}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Inter","Segoe UI",Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}
body{padding:28px 16px 72px}
.wrap{max-width:720px;margin:0 auto}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:0 0 18px}
.brand{display:inline-flex;align-items:center;gap:8px;font-weight:700;letter-spacing:-.01em;text-decoration:none;color:inherit}
.dot{width:18px;height:18px;border-radius:50%;background:var(--ink);position:relative;flex:none}
.dot:after{content:"";position:absolute;width:5px;height:5px;border-radius:50%;background:var(--pink);top:4px;left:4px}
.top nav{display:flex;flex-wrap:wrap;gap:8px 12px;justify-content:flex-end}
.top nav a{font-weight:700;font-size:14px;text-decoration:none;color:var(--ink)}
.crumb{font-size:13.5px;color:var(--muted);margin:0 0 14px}
.crumb a{color:var(--muted);text-decoration:none}
.crumb a:hover{text-decoration:underline}
h1{font-size:clamp(30px,5vw,42px);line-height:1.08;letter-spacing:-.03em;margin:0 0 12px;font-weight:700}
.sub{font-size:16px;line-height:1.45;margin:0 0 12px;color:#3b3632}
.note{color:var(--muted);font-size:14.5px;line-height:1.45;margin:0 0 22px}
.note a,.sub a{color:inherit}
h2{font-size:24px;line-height:1.2;margin:40px 0 14px}
h3{font-size:18px;line-height:1.3;letter-spacing:-.015em;margin:0 0 6px;font-weight:700}
.aeo{font-size:17.5px;line-height:1.55;margin:0 0 18px;max-width:42em}
.near{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 8px}
.near a{background:#fff;border-radius:999px;padding:8px 12px;text-decoration:none;color:var(--ink);font-weight:700;font-size:14px;box-shadow:var(--sh)}
ol.courts{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:16px}
ol.courts>li{background:var(--card);border-radius:18px;padding:18px 16px 16px;box-shadow:var(--sh)}
.faq{margin:0;padding:0}
.faq div{background:#fff;border-radius:16px;padding:14px 16px;margin:0 0 10px;box-shadow:var(--sh)}
.faq dt,.faq h3{font-size:17px;margin:0 0 6px}
.faq dd,.faq p{margin:0;line-height:1.5}
@media (max-width:700px){body{padding:22px 16px 80px}ol.courts{gap:20px}h2{margin-top:48px}}
.addr{margin:0 0 10px;color:#3b3632;font-size:14.5px;line-height:1.4}
dl.meta{display:grid;grid-template-columns:max-content 1fr;gap:4px 14px;margin:0 0 12px;font-size:14px}
dl.meta dt{color:var(--muted)}
dl.meta dd{margin:0}
dl.meta dd a{text-underline-offset:2px}
a.map{display:inline-block;background:var(--pink);color:var(--ink);text-decoration:none;font-weight:700;font-size:14px;padding:8px 14px;border-radius:999px}
a.map:hover{filter:brightness(.97)}
.foot{margin-top:26px;display:flex;flex-wrap:wrap;gap:8px 16px;font-size:14.5px}
.foot a{font-weight:700;text-underline-offset:2px}
a:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
`.trim();

function replaceBlock(html, name, inner) {
  const re = new RegExp('<!-- BUILD:' + name + ' -->[\\s\\S]*?<!-- /BUILD:' + name + ' -->');
  if (!re.test(html)) throw new Error('Saknar markör BUILD:' + name + ' i index.html');
  return html.replace(re, '<!-- BUILD:' + name + ' -->\n' + inner + '\n<!-- /BUILD:' + name + ' -->');
}

function replaceMeta(html, attr, value) {
  const re = new RegExp('(<meta ' + attr + ' content=")[^"]*(")');
  if (!re.test(html)) throw new Error('Saknar meta ' + attr);
  const safe = escapeHtml(value);
  return html.replace(re, (_, open, close) => open + safe + close);
}

function banorWord(n) {
  return n === 1 ? '1 bana' : n + ' banor';
}

function gratisBanor(n) {
  return n === 1 ? '1 gratis, allmän boulebana utomhus' : n + ' gratis, allmänna boulebanor utomhus';
}

function iKommunen(name) {
  return 'kommunen ' + name;
}

function hittaBanor(n) {
  return n === 1 ? '1 gratis boulebana' : n + ' gratis boulebanor';
}

function sourceValue(place) {
  const label = sourceLabel(place[7]);
  if (label) return label;
  const url = safeHttpUrl(place[8]);
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch (error) {
    return 'Källa';
  }
}

function placeDescription(place, locality) {
  const bits = ['Boulebana i ' + locality + '.'];
  const line = placeLine(place).filter((part) => part !== 'Övriga Sverige');
  if (line.length) bits.push(line.join(', ') + '.');
  bits.push('Koordinater ' + coord(place[1]) + ', ' + coord(place[2]) + '.');
  if (place[11]) bits.push('Belyst.');
  if (place[13]) bits.push('Underlag: ' + surfaceLabel(place[13]) + '.');
  if (place[12] > 1) bits.push(place[12] + ' banor.');
  if (place[10]) bits.push('Ungefärlig position.');
  const source = sourceValue(place);
  if (source) bits.push('Källa: ' + source + '.');
  return bits.join(' ');
}

function placeJson(place, page, anchor) {
  const pageUrl = SITE + page.path;
  const locality = page.kind === 'ort' ? page.name : page.kommun || page.name;
  const item = {
    '@type': ['SportsActivityLocation', 'Place'],
    name: displayName(place),
    description: placeDescription(place, locality),
    url: pageUrl + '#' + anchor,
    isAccessibleForFree: true,
    publicAccess: true,
    geo: { '@type': 'GeoCoordinates', latitude: place[1], longitude: place[2] },
    address: {
      '@type': 'PostalAddress',
      addressLocality: locality,
      addressRegion: page.lan || undefined,
      addressCountry: 'SE',
    },
  };
  if (String(place[3] || '').trim()) item.address.streetAddress = String(place[3]).trim();
  const props = [{ '@type': 'PropertyValue', name: 'Sport', value: 'Boule' }];
  if (place[11]) props.push({ '@type': 'PropertyValue', name: 'Belysning', value: 'Belyst' });
  if (place[13]) props.push({ '@type': 'PropertyValue', name: 'Underlag', value: surfaceLabel(place[13]) });
  if (place[12] > 1) props.push({ '@type': 'PropertyValue', name: 'Antal banor', value: String(place[12]) });
  if (place[10]) props.push({ '@type': 'PropertyValue', name: 'Position', value: 'Ungefärlig' });
  const sourceUrl = safeHttpUrl(place[8]);
  if (sourceUrl) props.push({ '@type': 'PropertyValue', name: 'Källa', value: sourceValue(place), url: sourceUrl });
  item.additionalProperty = props;
  return item;
}

function areaNames(places, skip) {
  const names = [];
  const seen = new Set(skip || []);
  places.forEach((place) => {
    const area = String(place[4] || '').trim();
    const address = String(place[3] || '').trim();
    [area, address].forEach((value) => {
      if (!value || seen.has(value) || value === 'Övriga Sverige') return;
      if (/\d/.test(value)) return;
      seen.add(value);
      names.push(value);
    });
  });
  return names;
}

function countLit(places) {
  return places.filter((place) => place[11]).length;
}

function countSurface(places, surface) {
  return places.filter((place) => place[13] === surface).length;
}

function summaryFor(page) {
  const n = page.places.length;
  const where = page.kind === 'lan' ? page.name : page.name;
  const sentences = [];
  if (page.kind === 'lan') {
    sentences.push('I ' + page.name + ' finns ' + gratisBanor(n) + ' i ' + page.kommuner.length + ' kommuner.');
  } else if (page.kind === 'kommun') {
    sentences.push('I ' + iKommunen(page.name) + ' finns ' + gratisBanor(n) + '.');
  } else if (page.combined) {
    sentences.push('I ' + page.name + ' finns ' + gratisBanor(n) + '. Sidan gäller både orten och ' + iKommunen(page.name) + '.');
  } else {
    sentences.push('I ' + page.name + ' finns ' + gratisBanor(n) + '.');
  }
  if (page.kind === 'kommun' && page.ortPages.length) {
    sentences.push((n === 1 ? 'Banan ligger i ' : 'Banorna ligger bland annat i ') + page.ortPages.slice(0, 4).map((ort) => ort.name).join(', ') + '.');
  } else if (page.kind === 'lan') {
    sentences.push('Flest banor finns i ' + page.kommuner.slice().sort((a, b) => b.places.length - a.places.length).slice(0, 3).map((kommun) => kommun.name).join(', ') + '.');
  } else {
    const areas = areaNames(page.places, [page.name, page.kommun]);
    if (areas.length) sentences.push('Banor finns bland annat vid ' + areas.slice(0, 3).join(', ') + '.');
  }
  const gravel = countSurface(page.places, 'grus');
  if (gravel) sentences.push(gravel === n ? 'Alla har grusunderlag där underlaget är angivet.' : gravel + ' av ' + n + ' har grusunderlag.');
  const lit = countLit(page.places);
  if (lit) sentences.push(lit === 1 ? '1 bana är belyst.' : lit + ' banor är belysta.');
  return sentences.slice(0, 4).join(' ');
}

function titleFor(page) {
  const n = page.places.length;
  const base = page.kind === 'lan'
    ? 'Boulebanor i ' + page.name.replace(/\s+län$/i, '') + ' län'
    : 'Boulebanor i ' + page.name;
  let title = base + ': ' + n + ' banor och karta';
  if (title.length > 65) title = base + ': ' + banorWord(n);
  if (page.combined) {
    const withKommun = 'Boulebanor i ' + page.name + ' kommun: ' + n + ' banor';
    if (withKommun.length <= 65) title = withKommun;
  }
  return title;
}

function descriptionFor(page) {
  const n = page.places.length;
  if (page.kind === 'lan') {
    return 'Hitta ' + hittaBanor(n) + ' i ' + page.name + ', fördelade på ' + page.kommuner.length + ' kommuner. Öppna kartan och se orterna.';
  }
  if (page.kind === 'kommun') {
    const orts = page.ortPages.slice(0, 2).map((ort) => ort.name);
    if (orts.length) return 'Hitta ' + hittaBanor(n) + ' i ' + iKommunen(page.name) + ', bland annat i ' + orts.join(' och ') + '. Se karta och underlag.';
    return 'Hitta ' + hittaBanor(n) + ' i ' + iKommunen(page.name) + '. Se adress, underlag och öppna kartan.';
  }
  if (page.combined) {
    return 'Hitta ' + hittaBanor(n) + ' i ' + page.name + ' och ' + iKommunen(page.name) + '. Se adress, underlag och öppna kartan.';
  }
  return 'Hitta ' + hittaBanor(n) + ' i ' + page.name + ', ' + iKommunen(page.kommun) + '. Se adress, underlag och öppna kartan.';
}

function faqFor(page) {
  const n = page.places.length;
  const lit = countLit(page.places);
  const gravel = countSurface(page.places, 'grus');
  const placeWord = page.kind === 'lan' ? page.name : page.name;
  const q1 = 'Var kan man spela boule i ' + placeWord + '?';
  let a1;
  if (page.kind === 'lan') {
    a1 = 'I ' + page.name + ' finns ' + hittaBanor(n) + ' utomhus i ' + page.kommuner.length + ' kommuner. Listan och kartan visar varje bana.';
  } else if (page.kind === 'kommun') {
    a1 = 'I ' + iKommunen(page.name) + ' finns ' + hittaBanor(n) + ' utomhus. ' + (page.ortPages.length ? 'Orter med banor är bland annat ' + page.ortPages.slice(0, 4).map((ort) => ort.name).join(', ') + '.' : 'Alla banor på sidan ligger i kommunen.');
  } else if (page.combined) {
    a1 = 'I ' + page.name + ' och ' + iKommunen(page.name) + ' finns ' + hittaBanor(n) + ' utomhus. Varje bana har koordinater och länk till kartan.';
  } else {
    a1 = 'I ' + page.name + ' finns ' + hittaBanor(n) + ' utomhus. Orten ligger i ' + iKommunen(page.kommun) + '.';
  }
  const q2 = 'Är boulebanorna i ' + placeWord + ' gratis?';
  const a2 = 'Ja. Banorna på den här sidan är allmänna och gratis att använda. Uppgifterna kommer från kommuner och OpenStreetMap.';
  const q3 = 'Finns det inomhusbanor i ' + placeWord + '?';
  const a3 = 'Nej. Katalogen tar bara med gratis boulebanor utomhus. Inomhushallar ingår inte.';
  const q4 = lit
    ? 'Finns det belysta boulebanor i ' + placeWord + '?'
    : 'Vilket underlag har boulebanorna i ' + placeWord + '?';
  const a4 = lit
    ? (lit === 1 ? '1 av ' + n + ' banor är markerad som belyst.' : lit + ' av ' + n + ' banor är markerade som belysta.')
    : (gravel ? gravel + ' av ' + n + ' banor har grusunderlag där underlaget är angivet.' : 'Underlag saknas för banorna på den här sidan.');
  return [
    { q: q1, a: a1 },
    { q: q2, a: a2 },
    { q: q3, a: a3 },
    { q: q4, a: a4 },
  ];
}

function crumbsFor(page) {
  const items = [{ name: 'Boulebanor Sverige', path: '/', url: SITE + '/' }];
  if (page.kind === 'lan') {
    items.push({ name: page.name, path: page.path, url: SITE + page.path });
  } else if (page.kind === 'ort') {
    items.push({ name: page.lan, path: '/lan/' + page.lanSlug + '/', url: SITE + '/lan/' + page.lanSlug + '/' });
    items.push({ name: page.kommun, path: page.kommunPath, url: SITE + page.kommunPath });
    items.push({ name: page.name, path: page.path, url: SITE + page.path });
  } else {
    items.push({ name: page.lan, path: '/lan/' + page.lanSlug + '/', url: SITE + '/lan/' + page.lanSlug + '/' });
    items.push({ name: page.name, path: page.path, url: SITE + page.path });
  }
  return items;
}

function jsonLdFor(page, faq, anchors) {
  const url = SITE + page.path;
  const crumbs = crumbsFor(page);
  const graph = [
    {
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: item.name,
        item: item.url,
      })),
    },
    {
      '@type': 'FAQPage',
      mainEntity: faq.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: { '@type': 'Answer', text: item.a },
      })),
    },
  ];
  if (page.kind === 'lan' || page.kind === 'kommun') {
    const children = page.kind === 'lan' ? page.kommuner : page.ortPages;
    graph.push({
      '@type': 'ItemList',
      '@id': url + '#lista',
      name: page.kind === 'lan' ? 'Kommuner med boulebanor i ' + page.name : 'Orter med boulebanor i ' + page.name,
      numberOfItems: children.length,
      itemListElement: children.map((child, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: child.name,
        item: SITE + child.path,
      })),
    });
  }
  graph.push({
    '@type': 'ItemList',
    '@id': url + '#banor',
    name: 'Boulebanor i ' + page.name,
    numberOfItems: page.places.length,
    itemListOrder: 'https://schema.org/ItemListOrderAscending',
    itemListElement: page.places.map((place, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      item: placeJson(place, page, anchors.get(place[14])),
    })),
  });
  graph.push({
    '@type': 'CollectionPage',
    name: 'Boulebanor i ' + page.name,
    url,
    inLanguage: 'sv',
    isPartOf: { '@type': 'WebSite', name: 'Boulebanor Sverige', url: SITE + '/' },
    mainEntity: { '@id': url + '#banor' },
    about: { '@type': 'Place', name: page.name, address: { '@type': 'PostalAddress', addressCountry: 'SE', addressRegion: page.lan || page.name } },
  });
  return { '@context': 'https://schema.org', '@graph': graph };
}

function renderCourt(place, anchor) {
  const rows = [['Koordinater', coord(place[1]) + ', ' + coord(place[2]), false]];
  if (place[11]) rows.push(['Belysning', 'Belyst', false]);
  if (place[13]) rows.push(['Underlag', surfaceLabel(place[13]), false]);
  if (place[12] > 1) rows.push(['Antal banor', String(place[12]), false]);
  if (place[10]) rows.push(['Position', 'Ungefärlig', false]);
  const sourceUrl = safeHttpUrl(place[8]);
  if (sourceUrl) {
    const text = sourceValue(place) || 'Källa';
    const link = '<a href="' + escapeHtml(sourceUrl) + '" rel="noopener noreferrer">' + escapeHtml(text) + '</a>';
    rows.push(['Källa', link, true]);
  }
  const dl = rows.map(([dt, dd, raw]) => '<dt>' + escapeHtml(dt) + '</dt><dd>' + (raw ? dd : escapeHtml(dd)) + '</dd>').join('');
  const line = placeLine(place).filter((part) => part !== 'Övriga Sverige');
  const address = line.length ? '<p class="addr">' + escapeHtml(line.join(' · ')) + '</p>' : '';
  const href = '/?bana=' + encodeURIComponent(place[14]);
  return [
    '<li id="' + escapeHtml(anchor) + '" data-lat="' + place[1] + '" data-lng="' + place[2] + '">',
    '<h3>' + escapeHtml(displayName(place)) + '</h3>',
    address,
    '<dl class="meta">' + dl + '</dl>',
    '<a class="map" href="' + escapeHtml(href) + '">Visa på kartan</a>',
    '</li>',
  ].filter(Boolean).join('\n');
}

function anchorsFor(places) {
  const used = new Set();
  const map = new Map();
  places.forEach((place) => map.set(place[14], pageAnchor(place, used)));
  return map;
}

function linkPills(items) {
  return items.map((item) => '<a href="' + item.path + '">' + escapeHtml(item.name) + '</a>').join('');
}

function renderFaq(faq) {
  return faq.map((item) => '<div><h3>' + escapeHtml(item.q) + '</h3><p>' + escapeHtml(item.a) + '</p></div>').join('\n');
}

function renderPage(page, catalog) {
  const title = titleFor(page);
  const description = descriptionFor(page);
  const summary = summaryFor(page);
  const faq = faqFor(page);
  const anchors = anchorsFor(page.places);
  const url = SITE + page.path;
  const crumbs = crumbsFor(page);
  const crumbHtml = crumbs.map((item, index) => {
    if (index === crumbs.length - 1) return '<span aria-current="page">' + escapeHtml(item.name) + '</span>';
    return '<a href="' + item.path + '">' + escapeHtml(item.name === 'Boulebanor Sverige' ? 'Start' : item.name) + '</a>';
  }).join(' / ');

  let h1 = 'Boulebanor i ' + page.name;
  let sub = '';
  if (page.kind === 'combined') sub = 'Orten och ' + iKommunen(page.name) + ', ' + page.lan + '.';
  else if (page.kind === 'kommun') sub = page.lan + '. Samlingssida för orterna i kommunen.';
  else if (page.kind === 'ort') sub = iKommunen(page.kommun) + ', ' + page.lan + '.';
  else h1 = 'Boulebanor i ' + page.name;

  const courts = page.places.map((place) => renderCourt(place, anchors.get(place[14]))).join('\n');
  let extra = '';
  if (page.kind === 'lan') {
    extra = '<h2>Kommuner i ' + escapeHtml(page.name) + '</h2>\n<p class="near">' + linkPills(page.kommuner) + '</p>';
  } else if (page.kind === 'kommun' && page.ortPages.length) {
    extra = '<h2>Orter i ' + escapeHtml(iKommunen(page.name)) + '</h2>\n<p class="near">' + linkPills(page.ortPages) + '</p>';
  } else if (page.kind === 'ort') {
    extra = '<h2>Kommunen</h2>\n<p>Fler banor finns på sidan för <a href="' + page.kommunPath + '">' + escapeHtml(iKommunen(page.kommun)) + '</a>.</p>';
  }

  let nearby = [];
  if (page.kind === 'lan') nearby = nearest({ lat: page.places[0][1], lng: page.places[0][2] }, catalog.lan, 4, page.slug);
  else if (page.kind === 'ort') nearby = nearest(requireCentroid(page), catalog.orter.concat(catalog.kommuner.filter((item) => item.combined)), 4, page.slug);
  else nearby = nearest(requireCentroid(page), catalog.kommuner, 4, page.slug);
  const nearHtml = nearby.length ? '<h2>Närliggande sidor</h2>\n<p class="near">' + linkPills(nearby) + '</p>' : '';

  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#f7f5f2">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="sv_SE">
<meta property="og:site_name" content="Boulebanor Sverige">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:image" content="${SITE}/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Karta över Sverige med boulebanor markerade">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<meta name="twitter:image" content="${SITE}/og-image.png">
${jsonLdScript(jsonLdFor(page, faq, anchors))}
<style>
${PAGE_CSS}
</style>
<link rel="stylesheet" href="/lib/leaflet.css">
<link rel="stylesheet" href="/lib/MarkerCluster.css">
<link rel="stylesheet" href="/lib/MarkerCluster.Default.css">
<link rel="stylesheet" href="/lib/maplibre-gl.css">
<link rel="stylesheet" href="/lib/local-map.css?v=split2">
<script defer src="/lib/leaflet.js"></script>
<script defer src="/lib/leaflet.markercluster.js"></script>
<script defer src="/lib/maplibre-gl.js"></script>
<script defer src="/lib/leaflet-maplibre-gl.js"></script>
<script defer src="/lib/local-map.js?v=split2"></script>
</head>
<body>
<div class="wrap">
<header class="top">
<a class="brand" href="/"><span class="dot" aria-hidden="true"></span>Boulebanor</a>
<nav aria-label="Sidnavigering"><a href="/#map">Karta</a> <a href="/guide/valja-bouleklot/">Klotguide</a> <a href="/om/">Om</a></nav>
</header>
<nav class="crumb" aria-label="Brödsmulor">${crumbHtml}</nav>
<main>
<h1>${escapeHtml(h1)}</h1>
${sub ? '<p class="sub">' + escapeHtml(sub) + '</p>' : ''}
<div class="explorer">
<dialog open id="local-map" aria-label="Karta över banor i ${escapeHtml(page.name)}">
<div class="map-bar"><strong>${banorWord(page.places.length)}</strong><button type="button" aria-expanded="false" aria-controls="map-view" hidden>Visa karta i helskärm</button></div>
<div id="map-view" hidden></div>
<p role="status">Se banor och koordinater i listan nedan.</p>
</dialog>
<section class="results" aria-labelledby="results-title">
<h2 id="results-title">Banorna i ${escapeHtml(page.name)}</h2>
<ol class="courts" tabindex="0" aria-labelledby="results-title">
${courts}
</ol>
</section>
</div>
<div class="details">
<p class="aeo">${escapeHtml(summary)}</p>
<p class="note">Alla banor finns också på <a href="/#map">kartan</a>. Om något inte stämmer kan du öppna banan och föreslå en ändring.</p>
${extra}
${nearHtml}
<h2>Vanliga frågor</h2>
<div class="faq">
${renderFaq(faq)}
</div>
<h2>Välja bouleklot</h2>
<p>Ska du köpa klot? Läs <a href="/guide/valja-bouleklot/">guiden om vilka bouleklot du ska välja</a>.</p>
</div>
</main>
<footer class="foot">
<a href="/">Till startsidan</a>
<a href="/#map">Öppna kartan</a>
<a href="/lan/${page.kind === 'lan' ? page.slug : page.lanSlug}/">${escapeHtml(page.kind === 'lan' ? page.name : page.lan)}</a>
<a href="/om/">Om sajten</a>
</footer>
</div>
</body>
</html>
`;
}

function requireCentroid(page) {
  const lat = page.places.reduce((sum, place) => sum + place[1], 0) / page.places.length;
  const lng = page.places.reduce((sum, place) => sum + place[2], 0) / page.places.length;
  return { lat, lng };
}

function allPages(catalog) {
  return catalog.lan.concat(catalog.kommuner, catalog.orter);
}

function renderSitemap(catalog, lastmod) {
  const urls = [SITE + '/', SITE + GUIDE.path, SITE + ABOUT.path].concat(allPages(catalog).map((page) => SITE + page.path));
  const body = urls.map((loc) => '  <url>\n    <loc>' + loc + '</loc>\n    <lastmod>' + lastmod + '</lastmod>\n  </url>').join('\n');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + body + '\n</urlset>\n';
}

function renderLlms(catalog) {
  const lines = [
    '# Boulebanor Sverige',
    '',
    '> Karta och katalog över ' + catalog.total + ' gratis, allmänna boulebanor utomhus i Sverige. Banorna ligger i ' + catalog.kommunCount + ' kommuner och ' + catalog.lanCount + ' län.',
    '',
    'Startsidan är en interaktiv karta: ' + SITE + '/',
    'Där går det att söka på bana, ort eller adress. Varje kommun och ort med minst en bana har en egen sida med namn, adress när den finns, koordinater (WGS84), belysning, underlag och källa. Uppgifterna kommer från kommuner och OpenStreetMap och kan vara ofullständiga.',
    '',
    '## Län',
    '',
  ];
  catalog.lan.forEach((lan) => {
    lines.push('- [Boulebanor i ' + lan.name + '](' + SITE + lan.path + '): ' + lan.places.length + ' gratis boulebanor i ' + lan.kommuner.length + ' kommuner');
  });
  lines.push('', '## Kommuner', '');
  catalog.kommuner.forEach((kommun) => {
    lines.push('- [Boulebanor i ' + kommun.name + '](' + SITE + kommun.path + '): ' + kommun.places.length + ' gratis boulebanor i kommunen ' + kommun.name);
  });
  if (catalog.orter.length) {
    lines.push('', '## Orter', '');
    catalog.orter.forEach((ort) => {
      lines.push('- [Boulebanor i ' + ort.name + '](' + SITE + ort.path + '): ' + ort.places.length + ' gratis boulebanor i ' + ort.name + ', kommunen ' + ort.kommun);
    });
  }
  lines.push(
    '',
    '## Karta',
    '',
    '- [Karta över alla boulebanor](' + SITE + '/): alla ' + catalog.total + ' banor, sökbara på namn, ort och adress',
    '',
    '## Guider',
    '',
    '- [' + GUIDE.title + '](' + SITE + GUIDE.path + '): storlek, vikt och skillnaden mellan fritidsset och tävlingsklot',
    '- [Om boulebanor.se](' + SITE + ABOUT.path + '): syfte, källor och kontakt',
    ''
  );
  return lines.join('\n');
}

function homeCopy(catalog) {
  return {
    summary: catalog.total + ' banor · ' + catalog.kommunCount + ' kommuner',
    paragraph: 'Karta över ' + catalog.total + ' gratis, allmänna boulebanor utomhus i Sverige. Banorna finns i ' + catalog.kommunCount + ' kommuner och ' + catalog.lanCount + ' län. Välj ett län för att se kommunerna.',
    description: 'Karta över ' + catalog.total + ' gratis, allmänna boulebanor utomhus i Sverige, i ' + catalog.kommunCount + ' kommuner. Sök på bana, ort eller adress.',
  };
}

function lanBlock(catalog, copy) {
  const links = catalog.lan.map((lan) => '      <a href="' + lan.path + '">' + escapeHtml(lan.name) + '<span>' + lan.places.length + '</span></a>').join('\n');
  return `<details id="kommuner">
  <summary><span class="k-dot" aria-hidden="true"></span>${escapeHtml(copy.summary)}</summary>
  <div class="k-panel">
    <p>${escapeHtml(copy.paragraph)}</p>
    <nav aria-label="Län med boulebanor">
${links}
    </nav>
    <p class="k-links"><a href="/guide/valja-bouleklot/">Välj bouleklot</a> · <a href="/om/">Om sajten</a></p>
  </div>
</details>`;
}

function homeJsonLd(catalog, description) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': SITE + '/#website',
        name: 'Boulebanor Sverige',
        url: SITE + '/',
        inLanguage: 'sv',
        description,
        publisher: { '@id': SITE + '/#organization' },
      },
      {
        '@type': 'Organization',
        '@id': SITE + '/#organization',
        name: 'Boulebanor Sverige',
        url: SITE + '/',
        email: 'hej@mitis.se',
      },
      {
        '@type': 'ItemList',
        '@id': SITE + '/#kommuner',
        name: 'Boulebanor per län',
        description: 'Län med minst en allmän boulebana.',
        numberOfItems: catalog.lan.length,
        itemListOrder: 'https://schema.org/ItemListOrderAscending',
        itemListElement: catalog.lan.map((lan, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: lan.name,
          item: SITE + lan.path,
        })),
      },
    ],
  };
}

function updateHome(catalog, copy) {
  const file = path.join(root, 'index.html');
  let html = fs.readFileSync(file, 'utf8');
  html = replaceBlock(html, 'LD', jsonLdScript(homeJsonLd(catalog, copy.description)));
  html = replaceBlock(html, 'KOMMUNER', lanBlock(catalog, copy));
  html = replaceMeta(html, 'name="description"', copy.description);
  html = replaceMeta(html, 'property="og:description"', copy.description);
  html = replaceMeta(html, 'name="twitter:description"', copy.description);
  html = html.replace(/<title>[^<]*<\/title>/, '<title>Boulebanor i Sverige: karta över gratis banor</title>');
  html = html.replace(/(<meta property="og:title" content=")[^"]*(")/, '$1Boulebanor i Sverige: karta över gratis banor$2');
  html = html.replace(/(<meta name="twitter:title" content=")[^"]*(")/, '$1Boulebanor i Sverige: karta över gratis banor$2');
  html = html.replace(/(<div id="count">)[\s\S]*?(<\/div>)/, (_, open, close) => open + catalog.total + ' banor' + close);
  fs.writeFileSync(file, html);
}

function writeDirPage(dir, html) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);
}

function syncDirs(base, keep) {
  fs.mkdirSync(base, { recursive: true });
  fs.readdirSync(base).forEach((name) => {
    const full = path.join(base, name);
    if (!fs.statSync(full).isDirectory()) return;
    if (!keep.has(name)) fs.rmSync(full, { recursive: true, force: true });
  });
}

function writePages(catalog) {
  const cityDir = path.join(root, 'boulebanor');
  const lanDir = path.join(root, 'lan');
  const cityKeep = new Set(catalog.kommuner.concat(catalog.orter).map((page) => page.slug));
  const lanKeep = new Set(catalog.lan.map((page) => page.slug));
  syncDirs(cityDir, cityKeep);
  syncDirs(lanDir, lanKeep);
  catalog.kommuner.concat(catalog.orter).forEach((page) => {
    writeDirPage(path.join(cityDir, page.slug), renderPage(page, catalog));
  });
  catalog.lan.forEach((page) => {
    writeDirPage(path.join(lanDir, page.slug), renderPage(page, catalog));
  });
}

function writeGuides() {
  const dir = path.join(root, 'guide', GUIDE.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), renderGuide(SITE, jsonLdScript));
  fs.writeFileSync(path.join(dir, 'guide.js'), GUIDE_JS);
  const aboutDir = path.join(root, 'om');
  fs.mkdirSync(aboutDir, { recursive: true });
  fs.writeFileSync(path.join(aboutDir, 'index.html'), renderAbout(SITE, jsonLdScript));
}

function assertNoDash(catalog) {
  allPages(catalog).forEach((page) => {
    const title = titleFor(page);
    const summary = summaryFor(page);
    if (/[–—]/.test(title + summary + descriptionFor(page))) {
      throw new Error('Tankstreck i text för ' + page.path);
    }
  });
}

function main() {
  const places = loadPlaces(root);
  const catalog = loadCatalog(root, places);
  assertNoDash(catalog);
  const copy = homeCopy(catalog);
  const lastmod = new Date().toISOString().slice(0, 10);
  writePages(catalog);
  writeGuides();
  fs.writeFileSync(path.join(root, 'sitemap.xml'), renderSitemap(catalog, lastmod));
  fs.writeFileSync(path.join(root, 'llms.txt'), renderLlms(catalog));
  updateHome(catalog, copy);
  console.log('Skrev ' + catalog.kommunCount + ' kommunsidor, ' + catalog.ortCount + ' ortssidor och ' + catalog.lanCount + ' länssidor.');
  console.log('Varav ' + catalog.combinedCount + ' sammanslagna ort- och kommunsidor och ' + catalog.hubCount + ' kommunhubbar.');
  console.log('Uppdaterade index.html, sitemap.xml och llms.txt.');
}

main();
