#!/usr/bin/env node
/**
 * Bygger kommunsidor, sitemap.xml och llms.txt från places.js
 * och uppdaterar startsidans kommunlista och strukturerade data.
 *
 * Kör från repots rot: node scripts/build-pages.js
 */
const fs = require('fs');
const path = require('path');
const {
  SITE,
  MIN_PLACES,
  loadStats,
  escapeHtml,
  displayName,
  coord,
  surfaceLabel,
  sourceLabel,
  safeHttpUrl,
  courtAnchor,
  placeLine,
  jsonLdScript,
} = require('./site-data');
const { GUIDE, renderGuide, GUIDE_JS } = require('./guide-klot');
const { ABOUT, renderAbout } = require('./about-page');

const root = path.join(__dirname, '..');
const CITY_CSS = `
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
.lead{font-size:17.5px;line-height:1.45;margin:0 0 8px;max-width:40em}
.note{color:var(--muted);font-size:14.5px;line-height:1.45;margin:0 0 22px}
.lead a,.note a{color:inherit}
h2{font-size:24px;line-height:1.2;margin:40px 0 14px}
.aeo{font-size:17.5px;line-height:1.55;margin:0 0 18px;max-width:42em}
.near{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 8px}
.near a{background:#fff;border-radius:999px;padding:8px 12px;text-decoration:none;color:var(--ink);font-weight:700;font-size:14px;box-shadow:var(--sh)}
ol{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:16px}
li{background:var(--card);border-radius:18px;padding:18px 16px 16px;box-shadow:var(--sh)}
li h3{font-size:18px;line-height:1.3;letter-spacing:-.015em;margin:0 0 6px;font-weight:700}
@media (max-width:700px){body{padding:22px 16px 80px}ol{gap:20px}h2{margin-top:48px}}
.addr{margin:0 0 10px;color:#3b3632;font-size:14.5px;line-height:1.4}
dl{display:grid;grid-template-columns:max-content 1fr;gap:4px 14px;margin:0 0 12px;font-size:14px}
dt{color:var(--muted)}
dd{margin:0}
dd a{text-underline-offset:2px}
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

function placeDescription(place, cityName) {
  const bits = ['Boulebana i ' + cityName + '.'];
  const line = placeLine(place);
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

function placeJson(place, city) {
  const anchor = courtAnchor(place[14]);
  const pageUrl = SITE + '/boulebanor/' + city.slug + '/';
  const item = {
    '@type': 'SportsActivityLocation',
    name: displayName(place),
    description: placeDescription(place, city.name),
    url: pageUrl + '#' + anchor,
    isAccessibleForFree: true,
    publicAccess: true,
    geo: { '@type': 'GeoCoordinates', latitude: place[1], longitude: place[2] },
    address: { '@type': 'PostalAddress', addressLocality: city.name, addressCountry: 'SE' },
  };
  if (String(place[3] || '').trim()) item.address.streetAddress = String(place[3]).trim();

  const props = [{ '@type': 'PropertyValue', name: 'Sport', value: 'Boule' }];
  if (place[11]) props.push({ '@type': 'PropertyValue', name: 'Belysning', value: 'Belyst' });
  if (place[13]) props.push({ '@type': 'PropertyValue', name: 'Underlag', value: surfaceLabel(place[13]) });
  if (place[12] > 1) props.push({ '@type': 'PropertyValue', name: 'Antal banor', value: String(place[12]) });
  if (place[10]) props.push({ '@type': 'PropertyValue', name: 'Position', value: 'Ungefärlig' });
  const sourceUrl = safeHttpUrl(place[8]);
  if (sourceUrl) {
    props.push({ '@type': 'PropertyValue', name: 'Källa', value: sourceValue(place), url: sourceUrl });
  }
  item.additionalProperty = props;
  return item;
}

function cityJsonLd(city) {
  const url = SITE + '/boulebanor/' + city.slug + '/';
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Boulebanor Sverige', item: SITE + '/' },
          { '@type': 'ListItem', position: 2, name: city.name, item: url },
        ],
      },
      {
        '@type': 'ItemList',
        '@id': url + '#lista',
        name: 'Boulebanor i ' + city.name,
        numberOfItems: city.places.length,
        itemListOrder: 'https://schema.org/ItemListOrderAscending',
        itemListElement: city.places.map((place, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          item: placeJson(place, city),
        })),
      },
      {
        '@type': 'CollectionPage',
        name: 'Boulebanor i ' + city.name,
        url,
        inLanguage: 'sv',
        isPartOf: { '@type': 'WebSite', name: 'Boulebanor Sverige', url: SITE + '/' },
        mainEntity: { '@id': url + '#lista' },
      },
    ],
  };
}

function renderCourt(place, city) {
  const anchor = courtAnchor(place[14]);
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
  const line = placeLine(place);
  const address = line.length ? '<p class="addr">' + escapeHtml(line.join(' · ')) + '</p>' : '';
  const href = '/?bana=' + encodeURIComponent(place[14]);
  return [
    '<li id="' + escapeHtml(anchor) + '">',
    '<h3>' + escapeHtml(displayName(place)) + '</h3>',
    address,
    '<dl>' + dl + '</dl>',
    '<a class="map" href="' + escapeHtml(href) + '">Visa på kartan</a>',
    '</li>',
  ].filter(Boolean).join('\n');
}

function cityCentroid(city) {
  const lat = city.places.reduce((sum, place) => sum + place[1], 0) / city.places.length;
  const lng = city.places.reduce((sum, place) => sum + place[2], 0) / city.places.length;
  return { lat, lng };
}

function nearbyCities(city, listed) {
  const origin = cityCentroid(city);
  return listed
    .filter((other) => other.slug !== city.slug)
    .map((other) => {
      const point = cityCentroid(other);
      const dLat = point.lat - origin.lat;
      const dLng = (point.lng - origin.lng) * Math.cos(origin.lat * Math.PI / 180);
      return { city: other, dist: dLat * dLat + dLng * dLng };
    })
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 4)
    .map((item) => item.city);
}

function citySummary(city) {
  const n = city.places.length;
  const areas = [];
  const seen = new Set();
  city.places.forEach((place) => {
    const area = String(place[4] || '').trim();
    if (area && area !== city.name && !seen.has(area)) {
      seen.add(area);
      areas.push(area);
    }
  });
  const surfaces = {};
  let lit = 0;
  let gravel = 0;
  city.places.forEach((place) => {
    if (place[13]) surfaces[surfaceLabel(place[13])] = (surfaces[surfaceLabel(place[13])] || 0) + 1;
    if (place[13] === 'grus') gravel += 1;
    if (place[11]) lit += 1;
  });
  const sentences = ['I ' + city.name + ' finns ' + n + ' gratis, allmänna boulebanor utomhus.'];
  if (areas.length) sentences.push('Banor finns bland annat i ' + areas.slice(0, 3).join(', ') + '.');
  else {
    const named = city.places.map(displayName).filter((name) => name.indexOf('Boulebana') !== 0).slice(0, 3);
    if (named.length) sentences.push('Bland banorna finns ' + named.join(', ') + '.');
  }
  if (gravel) sentences.push(gravel + ' av ' + n + ' har grusunderlag.');
  else if (Object.keys(surfaces).length) sentences.push('Underlaget är angivet för ' + Object.values(surfaces).reduce((a, b) => a + b, 0) + ' banor.');
  if (lit) sentences.push(lit === 1 ? '1 bana är belyst.' : lit + ' banor är belysta.');
  return sentences.slice(0, 4).join(' ');
}

function cityDescription(city) {
  const n = city.places.length;
  const area = city.places.map((place) => String(place[4] || '').trim()).find((value) => value && value !== city.name);
  if (area) return 'Hitta ' + n + ' gratis boulebanor i ' + city.name + ', bland annat i ' + area + '. Se underlag och öppna kartan.';
  return 'Hitta ' + n + ' gratis boulebanor i ' + city.name + '. Se adress, underlag och öppna kartan innan du åker.';
}

function renderCity(city, listed) {
  const n = city.places.length;
  const url = SITE + '/boulebanor/' + city.slug + '/';
  const title = 'Boulebanor i ' + city.name + ' – ' + n + ' gratis banor';
  const description = cityDescription(city);
  const summary = citySummary(city);
  const nearby = nearbyCities(city, listed);
  const courts = city.places.map((place) => renderCourt(place, city)).join('\n');
  const nearLinks = nearby.map((other) => '<a href="/boulebanor/' + other.slug + '/">' + escapeHtml(other.name) + '</a>').join('');
  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#f7f5f2">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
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
${jsonLdScript(cityJsonLd(city))}
<style>
${CITY_CSS}
</style>
</head>
<body>
<div class="wrap">
<header class="top">
<a class="brand" href="/"><span class="dot" aria-hidden="true"></span>Boulebanor</a>
<nav aria-label="Sidnavigering"><a href="/#map">Karta</a> <a href="/guide/valja-bouleklot/">Klotguide</a> <a href="/om/">Om</a></nav>
</header>
<nav class="crumb" aria-label="Brödsmulor"><a href="/">Start</a> / <span aria-current="page">${escapeHtml(city.name)}</span></nav>
<main>
<h1>Boulebanor i ${escapeHtml(city.name)}</h1>
<p class="aeo">${escapeHtml(summary)}</p>
<p class="note">Alla banor finns också på <a href="/#map">kartan</a>. Om något inte stämmer kan du öppna banan och föreslå en ändring.</p>
<h2>Banorna i ${escapeHtml(city.name)}</h2>
<ol>
${courts}
</ol>
<h2>Närliggande kommuner</h2>
<p class="near">${nearLinks}</p>
<h2>Välja bouleklot</h2>
<p>Ska du köpa klot? Läs <a href="/guide/valja-bouleklot/">guiden om vilka bouleklot du ska välja</a>.</p>
</main>
<footer class="foot">
<a href="/">Till startsidan</a>
<a href="/#map">Öppna kartan</a>
<a href="/om/">Om sajten</a>
</footer>
</div>
</body>
</html>
`;
}

function renderSitemap(listed, lastmod) {
  const urls = [SITE + '/', SITE + GUIDE.path, SITE + ABOUT.path].concat(listed.map((city) => SITE + '/boulebanor/' + city.slug + '/'));
  const body = urls.map((loc) => '  <url>\n    <loc>' + loc + '</loc>\n    <lastmod>' + lastmod + '</lastmod>\n  </url>').join('\n');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + body + '\n</urlset>\n';
}

function renderLlms(stats) {
  const lines = [
    '# Boulebanor Sverige',
    '',
    '> Karta och katalog över ' + stats.total + ' gratis, allmänna boulebanor utomhus i Sverige. ' + stats.withCity + ' banor ligger i ' + stats.cityCount + ' kommuner. ' + stats.withoutCity + ' banor saknar angiven kommun.',
    '',
    'Startsidan är en interaktiv karta: ' + SITE + '/',
    'Där går det att söka på bana, ort eller adress. Kommuner med minst ' + MIN_PLACES + ' banor har egna sidor med namn, adress när den finns, koordinater (WGS84), belysning, underlag och källa. Uppgifterna kommer från kommuner och OpenStreetMap och kan vara ofullständiga.',
    '',
    '## Kommuner',
    '',
  ];
  stats.listed.forEach((city) => {
    lines.push('- [Boulebanor i ' + city.name + '](' + SITE + '/boulebanor/' + city.slug + '/): ' + city.places.length + ' gratis boulebanor i ' + city.name);
  });
  lines.push(
    '',
    '## Karta',
    '',
    '- [Karta över alla boulebanor](' + SITE + '/): alla ' + stats.total + ' banor, sökbara på namn, ort och adress',
    '',
    '## Guider',
    '',
    '- [' + GUIDE.title + '](' + SITE + GUIDE.path + '): storlek, vikt och skillnaden mellan fritidsset och tävlingsklot',
    '- [Om boulebanor.se](' + SITE + ABOUT.path + '): syfte, källor och kontakt',
    ''
  );
  return lines.join('\n');
}

function homeCopy(stats) {
  return {
    summary: stats.total + ' banor · ' + stats.cityCount + ' kommuner',
    paragraph: 'Karta över ' + stats.total + ' gratis, allmänna boulebanor utomhus i Sverige. ' + stats.withCity + ' banor ligger i ' + stats.cityCount + ' kommuner och ' + stats.withoutCity + ' banor saknar angiven kommun. Här är de ' + stats.listed.length + ' kommuner som har minst ' + MIN_PLACES + ' banor.',
    description: 'Karta över ' + stats.total + ' gratis, allmänna boulebanor utomhus i Sverige, i ' + stats.cityCount + ' kommuner. Sök på bana, ort eller adress.',
  };
}

function kommunerBlock(stats, copy) {
  const links = stats.listed.map((city) => '      <a href="/boulebanor/' + city.slug + '/">' + escapeHtml(city.name) + '<span>' + city.places.length + '</span></a>').join('\n');
  return `<details id="kommuner">
  <summary><span class="k-dot" aria-hidden="true"></span>${escapeHtml(copy.summary)}</summary>
  <div class="k-panel">
    <p>${escapeHtml(copy.paragraph)}</p>
    <nav aria-label="Kommuner med minst fem boulebanor">
${links}
    </nav>
    <p class="k-links"><a href="/guide/valja-bouleklot/">Välj bouleklot</a> · <a href="/om/">Om sajten</a></p>
  </div>
</details>`;
}

function homeJsonLd(stats, description) {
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
        name: 'Boulebanor per kommun',
        description: 'Kommuner med minst ' + MIN_PLACES + ' allmänna boulebanor.',
        numberOfItems: stats.listed.length,
        itemListOrder: 'https://schema.org/ItemListOrderAscending',
        itemListElement: stats.listed.map((city, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: city.name,
          item: SITE + '/boulebanor/' + city.slug + '/',
        })),
      },
    ],
  };
}

function updateHome(stats, copy) {
  const file = path.join(root, 'index.html');
  let html = fs.readFileSync(file, 'utf8');
  html = replaceBlock(html, 'LD', jsonLdScript(homeJsonLd(stats, copy.description)));
  html = replaceBlock(html, 'KOMMUNER', kommunerBlock(stats, copy));
  html = replaceMeta(html, 'name="description"', copy.description);
  html = replaceMeta(html, 'property="og:description"', copy.description);
  html = replaceMeta(html, 'name="twitter:description"', copy.description);
  html = html.replace(/(<div id="count">)[\s\S]*?(<\/div>)/, (_, open, close) => open + stats.total + ' banor' + close);
  fs.writeFileSync(file, html);
}

function writeCities(listed) {
  const dir = path.join(root, 'boulebanor');
  fs.mkdirSync(dir, { recursive: true });
  const keep = new Set(listed.map((city) => city.slug));
  fs.readdirSync(dir).forEach((name) => {
    const full = path.join(dir, name);
    if (!fs.statSync(full).isDirectory()) return;
    if (!keep.has(name)) fs.rmSync(full, { recursive: true, force: true });
  });
  listed.forEach((city) => {
    const cityDir = path.join(dir, city.slug);
    fs.mkdirSync(cityDir, { recursive: true });
    fs.writeFileSync(path.join(cityDir, 'index.html'), renderCity(city, listed));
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

function main() {
  const stats = loadStats(root);
  const copy = homeCopy(stats);
  const lastmod = new Date().toISOString().slice(0, 10);
  writeCities(stats.listed);
  writeGuides();
  fs.writeFileSync(path.join(root, 'sitemap.xml'), renderSitemap(stats.listed, lastmod));
  fs.writeFileSync(path.join(root, 'llms.txt'), renderLlms(stats));
  updateHome(stats, copy);
  const courts = stats.listed.reduce((sum, city) => sum + city.places.length, 0);
  console.log('Skrev ' + stats.listed.length + ' kommunsidor (' + courts + ' banor av ' + stats.total + ').');
  console.log('Skrev guiden ' + GUIDE.path + ' och ' + ABOUT.path + '.');
  console.log('Uppdaterade index.html, sitemap.xml och llms.txt.');
}

main();
