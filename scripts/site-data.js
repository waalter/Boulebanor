/**
 * Delad läsning av places.js för bygg- och kontrollskripten.
 * Fält: [namn, lat, lng, adress, område, stad, verifierad, källa, källlänk,
 *        anteckning, ungefärligt, belyst, antal, underlag, slug]
 */
const fs = require('fs');
const path = require('path');

const SITE = 'https://boulebanor.se';
const MIN_PLACES = 5;

function loadPlaces(root) {
  const src = fs.readFileSync(path.join(root, 'places.js'), 'utf8');
  const start = src.indexOf('[');
  const end = src.lastIndexOf(']');
  if (start < 0 || end < start) throw new Error('places.js saknar en JSON-array');
  const places = JSON.parse(src.slice(start, end + 1));
  if (!Array.isArray(places)) throw new Error('places.js är inte en array');
  return places;
}

// Keep historical references and entries without a reliable position searchable.
function mapped(p) {
  return Number.isFinite(p[1]) && Number.isFinite(p[2]) && p[7] !== 'osm-history';
}

function displayName(place) {
  const rawName = Array.isArray(place) ? place[0] : place;
  const cleaned = String(rawName || '')
    .replace(/\s*\(OSM \d+\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned && cleaned.toLowerCase() !== 'boulebana') return cleaned;
  if (!Array.isArray(place)) return cleaned || 'Boulebana';

  const address = String(place[3] || '').trim();
  const area = String(place[4] || '').trim();
  const city = String(place[5] || '').trim();
  if (address && address !== city) return 'Boulebana vid ' + address;
  if (city) return 'Boulebana i ' + city;
  if (area && area !== 'Övriga Sverige') return 'Boulebana i ' + area;
  return 'Boulebana';
}

function publicNote(note) {
  const text = String(note || '').trim();
  if (/^OpenStreetMap sport=boules \(\d+ nod(?:er)?\)\.$/i.test(text)) return '';
  if (/^OSM sport=boules utanför MVP-städer \(\d+ km\)\.$/i.test(text)) return '';
  return text;
}

function slugify(name) {
  return String(name)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function coord(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '';
  const text = String(n);
  if (text.includes('e') || text.length > 12) return String(Math.round(n * 1e6) / 1e6);
  return text;
}

function surfaceLabel(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const known = { grus: 'Grus', stenmjöl: 'Stenmjöl' };
  return known[text] || text.charAt(0).toUpperCase() + text.slice(1);
}

function sourceLabel(value) {
  switch (value) {
    case 'kommun': return 'Kommun';
    case 'club': return 'Piteå Bouleklubb';
    case 'osm-history': return 'OpenStreetMap (historik)';
    case 'osm': return 'OpenStreetMap';
    case 'osm+kommun-match': return 'OpenStreetMap och kommun';
    default: return '';
  }
}

function safeHttpUrl(url) {
  const text = String(url || '').trim();
  if (/^https?:\/\//i.test(text) && !/[\s<>"]/.test(text)) return text;
  return '';
}

function courtAnchor(slug) {
  const parts = String(slug).split('/');
  const local = (parts.length > 1 ? parts.slice(1).join('-') : parts[0]).toLowerCase();
  const safe = local.replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
  if (!safe) throw new Error('Ogiltigt ankar-id för ' + slug);
  return safe;
}

function placeLine(place) {
  const address = String(place[3] || '').trim();
  const area = String(place[4] || '').trim();
  const city = String(place[5] || '').trim();
  const parts = [];
  if (address) parts.push(address);
  if (area && area !== address && area !== city) parts.push(area);
  return parts;
}

function loadStats(root) {
  const places = loadPlaces(root);
  const byCity = new Map();
  let withoutCity = 0;

  places.forEach((place) => {
    if (typeof place[1] !== 'number' || typeof place[2] !== 'number' || !place[14]) {
      throw new Error('Ogiltig bana: ' + place[0]);
    }
    const name = String(place[5] || '').trim();
    if (!name) {
      withoutCity += 1;
      return;
    }
    if (!byCity.has(name)) byCity.set(name, []);
    byCity.get(name).push(place);
  });

  const all = [...byCity.entries()].map(([name, list]) => ({
    name,
    slug: slugify(name),
    places: list.sort((a, b) => displayName(a).localeCompare(displayName(b), 'sv') || String(a[14]).localeCompare(String(b[14]), 'sv')),
  }));
  all.sort((a, b) => a.name.localeCompare(b.name, 'sv') || a.slug.localeCompare(b.slug));

  const seen = new Map();
  all.forEach((city) => {
    if (!city.slug) throw new Error('Tom slug för ' + city.name);
    if (seen.has(city.slug)) throw new Error('Slugkrock: ' + city.slug + ' (' + seen.get(city.slug) + ' / ' + city.name + ')');
    seen.set(city.slug, city.name);
    const anchors = new Set();
    city.places.forEach((place) => {
      const anchor = courtAnchor(place[14]);
      if (anchors.has(anchor)) throw new Error('Ankarkrock i ' + city.name + ': ' + anchor);
      anchors.add(anchor);
    });
  });

  return {
    places,
    total: places.length,
    withoutCity,
    withCity: places.length - withoutCity,
    cityCount: all.length,
    all,
    listed: all.filter((city) => city.places.length >= MIN_PLACES),
  };
}

function jsonLdScript(data) {
  const json = JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  return '<script type="application/ld+json">' + json + '</script>';
}

module.exports = {
  SITE,
  MIN_PLACES,
  mapped,
  loadPlaces,
  loadStats,
  slugify,
  displayName,
  publicNote,
  escapeHtml,
  coord,
  surfaceLabel,
  sourceLabel,
  safeHttpUrl,
  courtAnchor,
  placeLine,
  jsonLdScript,
};
