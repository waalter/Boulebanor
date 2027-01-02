/**
 * Läser kommun/län-tabellen och den tilldelade geografin per bana.
 * Ortnamn kommer från SCB tätort 2025 när banan ligger i en tätort
 * vars namn är en enskild ort. Kommun kommer från koordinaten.
 */
const fs = require('fs');
const path = require('path');
const { mapped, slugify, displayName, courtAnchor } = require('./site-data');

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function loadKommuner(root) {
  const data = readJson(path.join(root, 'data', 'kommuner.json'));
  const byName = new Map();
  const byKod = new Map();
  data.kommuner.forEach((row) => {
    byName.set(row.namn, row);
    byKod.set(row.kod, row);
  });
  if (byName.size !== 290) throw new Error('Kommunlistan ska ha 290 kommuner');
  return { byName, byKod, alla: data.kommuner };
}

function loadGeo(root) {
  const file = path.join(root, 'data', 'platser-geo.json');
  if (!fs.existsSync(file)) throw new Error('Saknar data/platser-geo.json');
  return readJson(file);
}

function lanSlug(lan) {
  return slugify(String(lan).replace(/\s+län$/i, ''));
}

function isCompoundOrt(name) {
  return / och |, /.test(name);
}

function pagePath(slug) {
  return '/boulebanor/' + slug + '/';
}

function lanPath(slug) {
  return '/lan/' + slug + '/';
}

function sortPlaces(list) {
  return list.sort((a, b) => displayName(a).localeCompare(displayName(b), 'sv') || String(a[14]).localeCompare(String(b[14]), 'sv'));
}

function centroid(places) {
  places = places.filter(mapped);
  const lat = places.reduce((sum, place) => sum + place[1], 0) / places.length;
  const lng = places.reduce((sum, place) => sum + place[2], 0) / places.length;
  return { lat, lng };
}

function dist2(a, b) {
  const dLat = a.lat - b.lat;
  const dLng = (a.lng - b.lng) * Math.cos(a.lat * Math.PI / 180);
  return dLat * dLat + dLng * dLng;
}

function nearest(origin, items, limit, skipSlug) {
  return items
    .filter((item) => item.slug !== skipSlug && item.places && item.places.length)
    .map((item) => ({ item, dist: dist2(origin, centroid(item.places)) }))
    .sort((a, b) => a.dist - b.dist || a.item.name.localeCompare(b.item.name, 'sv'))
    .slice(0, limit)
    .map((row) => row.item);
}

function pageAnchor(place, used) {
  let anchor = courtAnchor(place[14]);
  if (used.has(anchor)) {
    anchor = String(place[14]).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  if (!anchor || used.has(anchor)) throw new Error('Ankarkrock: ' + place[14]);
  used.add(anchor);
  return anchor;
}

function uniqueAnchors(places, label) {
  const used = new Set();
  places.forEach((place) => {
    try {
      pageAnchor(place, used);
    } catch (error) {
      throw new Error('Ankarkrock i ' + label + ': ' + place[14]);
    }
  });
}

function loadCatalog(root, places) {
  const kommuner = loadKommuner(root);
  const geo = loadGeo(root);
  const missing = [];
  const enriched = places.map((place) => {
    const row = geo[place[14]];
    if (!row || !row.kommun || !row.lan) {
      missing.push(place[14]);
      return null;
    }
    const kommun = kommuner.byName.get(row.kommun);
    if (!kommun) throw new Error('Okänd kommun för ' + place[14] + ': ' + row.kommun);
    if (kommun.lan !== row.lan) throw new Error('Län stämmer inte för ' + place[14]);
    return {
      place,
      kommun: row.kommun,
      lan: row.lan,
      ort: row.ort || '',
      tatortKod: row.tatortKod || '',
    };
  });
  if (missing.length) throw new Error('Saknar geografi för ' + missing.length + ' banor, t.ex. ' + missing[0]);

  const byKommun = new Map();
  const byLan = new Map();
  enriched.forEach((row) => {
    if (!byKommun.has(row.kommun)) byKommun.set(row.kommun, []);
    byKommun.get(row.kommun).push(row);
    if (!byLan.has(row.lan)) byLan.set(row.lan, []);
    byLan.get(row.lan).push(row);
  });

  const kommunPages = [];
  const ortPages = [];
  const slugOwner = new Map();

  function claim(slug, owner) {
    if (!slug) throw new Error('Tom slug för ' + owner);
    if (slugOwner.has(slug)) throw new Error('Slugkrock: ' + slug + ' (' + slugOwner.get(slug) + ' / ' + owner + ')');
    slugOwner.set(slug, owner);
  }

  [...byKommun.entries()].sort((a, b) => a[0].localeCompare(b[0], 'sv')).forEach(([kommunName, rows]) => {
    const meta = kommuner.byName.get(kommunName);
    const placesInKommun = sortPlaces(rows.map((row) => row.place));
    uniqueAnchors(placesInKommun, kommunName);
    const ortMap = new Map();
    rows.forEach((row) => {
      const ort = row.ort;
      if (!ort || ort === kommunName || isCompoundOrt(ort)) return;
      if (!ortMap.has(ort)) ortMap.set(ort, []);
      ortMap.get(ort).push(row.place);
    });
    const otherOrter = [...ortMap.entries()]
      .map(([name, list]) => ({ name, places: sortPlaces(list) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'sv'));
    const seatPlaces = rows.filter((row) => !row.ort || row.ort === kommunName || isCompoundOrt(row.ort)).map((row) => row.place);
    const combined = otherOrter.length === 0;
    const kommunSlug = slugify(kommunName);
    claim(kommunSlug, 'kommun ' + kommunName);
    const page = {
      kind: combined ? 'combined' : 'kommun',
      name: kommunName,
      kommun: kommunName,
      lan: meta.lan,
      lanSlug: lanSlug(meta.lan),
      slug: kommunSlug,
      path: pagePath(kommunSlug),
      places: placesInKommun,
      orter: otherOrter,
      seatCount: seatPlaces.length,
      combined,
    };
    kommunPages.push(page);

    otherOrter.forEach((ort) => {
      let slug = slugify(ort.name);
      if (slugOwner.has(slug)) slug = slugify(kommunName + '-' + ort.name);
      claim(slug, 'ort ' + ort.name + ' i ' + kommunName);
      const ortPlaces = ort.places;
      uniqueAnchors(ortPlaces, ort.name);
      ortPages.push({
        kind: 'ort',
        name: ort.name,
        kommun: kommunName,
        lan: meta.lan,
        lanSlug: lanSlug(meta.lan),
        slug,
        path: pagePath(slug),
        places: ortPlaces,
        kommunSlug,
        kommunPath: pagePath(kommunSlug),
      });
    });
  });

  const lanPages = [...byLan.entries()].sort((a, b) => a[0].localeCompare(b[0], 'sv')).map(([lan, rows]) => {
    const slug = lanSlug(lan);
    const kommunerInLan = kommunPages.filter((page) => page.lan === lan);
    return {
      kind: 'lan',
      name: lan,
      slug,
      path: lanPath(slug),
      places: sortPlaces(rows.map((row) => row.place)),
      kommuner: kommunerInLan,
    };
  });

  const ortByKommun = new Map();
  ortPages.forEach((page) => {
    if (!ortByKommun.has(page.kommun)) ortByKommun.set(page.kommun, []);
    ortByKommun.get(page.kommun).push(page);
  });
  kommunPages.forEach((page) => {
    page.ortPages = ortByKommun.get(page.kommun) || [];
  });

  for (const page of [...kommunPages, ...ortPages, ...lanPages]) {
    page.mapped = page.places.filter(mapped);
    if (!page.mapped.length) throw Error('Ingen kartpunkt för ' + page.path);
  }
  return {
    mappedCount: places.filter(mapped).length,
    total: places.length,
    kommuner: kommunPages,
    orter: ortPages,
    lan: lanPages,
    kommunCount: kommunPages.length,
    ortCount: ortPages.length,
    lanCount: lanPages.length,
    combinedCount: kommunPages.filter((page) => page.combined).length,
    hubCount: kommunPages.filter((page) => !page.combined).length,
    geo,
  };
}

module.exports = {
  loadKommuner,
  loadGeo,
  loadCatalog,
  lanSlug,
  pagePath,
  lanPath,
  nearest,
  centroid,
  isCompoundOrt,
  pageAnchor,
};
