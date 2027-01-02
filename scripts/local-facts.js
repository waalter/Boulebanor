// Only mapped entries are counted as locations. Others remain in the list.
const { coord, displayName, surfaceLabel } = require('./site-data');
const geo = require('../data/platser-geo.json');
const join = new Intl.ListFormat('sv');
const sites = n => n + (n === 1 ? ' plats' : ' platser');
const municipalities = n => n + (n === 1 ? ' kommun' : ' kommuner');
// A municipal map can identify a point without verifying the other details.
function mapSource(p) {
  if (!p[10] || p[7] !== 'kommun') return '';
  return { Kalmar: 'Kalmar kommun', Malmö: 'Malmö stad', Umeå: 'Umeå kommun', Danderyd: 'Danderyds kommun', Stockholm: 'Stockholms stad', Göteborg: 'Göteborgs Stad' }[p[5]] || '';
}
function positionNote(p) {
  if (!p[10]) return '';
  const source = mapSource(p);
  if (p[14] === 'stockholm/spanga-kronofogdevagen') return 'Ungefärligt läge vid Spånga utegym';
  if (p[5] === 'Göteborg') return 'Ungefärligt läge vid näridrottsplatsen';
  return 'Ungefärligt läge' + (source ? ' enligt ' + source : '');
}
const uncertain = p => p[7] === 'unknown' || (p[7] === 'kommun' && !p[6]);
const area = page => page.kommun === page.name ? 'kommunen ' + page.name : page.name;

// Count only explicit matches, not places with missing or compound locality names.
const townCount = page => page.mapped.filter(p => geo[p[14]].ort === page.name).length;

function courtName(p) {
  const loc = geo[p[14]];
  const name = displayName(p);
  if (name !== 'Boulebana i ' + loc.kommun) return name;
  return 'Boulebana i ' + (loc.ort || 'kommunen ' + loc.kommun);
}

function courtLine(p) {
  const loc = geo[p[14]];
  // OSM imports use field 4 for the old import area, not the court's town.
  const district = p[7] !== 'osm' && p[4] !== loc.kommun ? p[4] : '';
  const parts = [p[3], district, loc.ort, loc.kommun !== loc.ort ? 'Kommun: ' + loc.kommun : ''];
  return [...new Set(parts.filter(x => x && x !== 'Övriga Sverige'))];
}

function surfaceAnswer(places) {
  const counts = new Map();
  for (const p of places) {
    if (p[13]) counts.set(p[13], (counts.get(p[13]) || 0) + 1);
  }
  const missing = places.filter(p => !p[13]).length;
  if (!counts.size) return 'Katalogen saknar uppgift om underlag här.';
  if (places.length === 1) return 'Angivet underlag är ' + places[0][13] + '.';
  const parts = [...counts].map(([type, n]) => surfaceLabel(type) + ' anges för ' + sites(n) + '.');
  if (missing) parts.push('Uppgift saknas för ' + sites(missing) + '.');
  return parts.join(' ');
}

function localDetail(page) {
  const places = page.mapped;
  if (page.kind === 'lan') {
    const top = [...page.kommuner].sort((a, b) => b.mapped.length - a.mapped.length).slice(0, 3);
    return 'Kartan täcker ' + municipalities(page.kommuner.length) + ', ' +
      (top.length === page.kommuner.length ? '' : 'bland annat ') +
      join.format(top.map(a => a.name + ' (' + sites(a.mapped.length) + ')')) + '.';
  }
  if (places.length === 1) {
    const p = places[0];
    const point = coord(p[1]) + ', ' + coord(p[2]);
    const count = p[12] > 1 ? ' Här finns ' + p[12] + ' registrerade banor.' : '';
    return (p[10] ? 'Ungefärlig kartposition' : 'Kartposition') + ': ' + point + '.' + count;
  }
  if (page.kommun === page.name) {
    const seat = townCount(page);
    if (seat) return 'Av dessa ligger ' + seat + ' i tätorten ' + page.name + '.';
    if (page.ortPages.length) {
      const examples = page.ortPages.slice(0, 3).map(t => t.name + ' (' + sites(t.mapped.length) + ')');
      return 'På kartan finns bland annat ' + join.format(examples) + '.';
    }
  }
  const multiple = places.filter(p => p[12] > 1);
  if (multiple.length) return 'Flera banor finns registrerade på ' + sites(multiple.length) + '.';
  return surfaceAnswer(places);
}

function introFor(page) {
  const n = sites(page.mapped.length);
  if (page.kind === 'lan') return n + ' i ' + municipalities(page.kommuner.length) + ' i ' + page.name + '.';
  if (page.kind === 'ort') return n + ' i ' + page.name + ', kommunen ' + page.kommun + '.';
  return n + ' i kommunen ' + page.name + ', ' + page.lan + '.';
}

function titleFor(page) {
  const n = sites(page.mapped.length);
  if (page.kind === 'lan') return 'Boulebanor i ' + page.name + ': karta över ' + n;
  const prefix = 'Boule ' + page.name + ' | ';
  if (page.kind !== 'ort' && !townCount(page)) return prefix + 'Boulebanor i kommunen (' + n + ')';
  if (page.mapped.length === 1) return prefix + 'Karta över boulebanor (' + n + ')';
  return prefix + n + ' med boulebanor på kartan';
}

function descriptionFor(page) {
  const n = sites(page.mapped.length);
  const lit = page.mapped.some(p => p[11]);
  const surface = page.mapped.some(p => p[13]);
  if (page.kind === 'lan') {
    const details = lit ? 'Se vilka som har belysning och öppna kartan.' :
      surface ? 'Se karta, koordinater och uppgifter om underlag.' :
      'Öppna kartan och se koordinater och källor.';
    return 'Hitta ' + n + ' för boule i ' + page.name + '. ' + details;
  }

  const town = page.kind === 'ort';
  const seat = townCount(page);
  const where = town ? page.name + ' (kommunen ' + page.kommun + ')' : seat ? page.name : area(page);
  const scope = town || seat === page.mapped.length ? ' i tätorten' :
    seat ? ' i kommunen, varav ' + seat + ' i tätorten' : '';
  const details = page.mapped.every(uncertain) ? 'Uppgifterna är osäkra. Kontrollera före besök.' :
    lit ? 'Se koordinater och uppgifter om belysning.' :
    surface ? 'Se koordinater och uppgifter om underlag.' : 'Se koordinater och källor.';
  return 'Vill du spela boule i ' + where + '? Kartan visar ' + n + scope + '. ' + details;
}

function summaryFor(page) {
  const n = page.mapped.length;
  const note = page.mapped.every(uncertain) ? ' Uppgifterna är osäkra.' : '';
  return 'Kartan visar ' + sites(n) + ' för boule utomhus i ' + area(page) + '.' + note + ' ' + localDetail(page);
}

function faqFor(page) {
  const where = area(page);
  const places = page.mapped;
  const lit = places.filter(p => p[11]);
  const uncertainCount = places.filter(uncertain).length;
  const named = places.find(p => !uncertain(p) && !courtName(p).startsWith('Boulebana i ')) ||
    places.find(p => !uncertain(p)) || places[0];
  const location = courtName(named).replace(/^Boulebana i /, 'en boulebana i ') + ' (' + coord(named[1]) + ', ' + coord(named[2]) + ')';
  const caution = uncertain(named) ? 'Uppgiften är osäker. Kontrollera källan före besök.' : 'Välj ”Visa på kartan” för att se platsen.';
  const note = named[10] && named[9]?.startsWith('Ungefärligt läge') ? named[9] :
    (named[10] ? 'Positionen är ungefärlig. ' : '') + caution;
  const whereAnswer = (places.length === 1 ? 'Kartan visar ' : 'Ett exempel är ') +
    location + '. ' + note;
  const faq = [
    { q: 'Var kan man spela boule i ' + where + '?', a: whereAnswer },
    { q: 'Är det gratis att spela boule i ' + where + '?',
      a: 'Vi saknar säkra uppgifter om aktuella avgifter. ' + (uncertainCount ?
        'För ' + sites(uncertainCount) + ' är uppgifterna osäkra. ' + (places.some(p => !p[8]) ? 'Kontrollera före besök.' : 'Kontrollera källan innan du åker.') :
        'Kontrollera villkoren hos den som sköter banan, särskilt vid bokade tider.') },
    { q: 'Vilket underlag finns för boule i ' + where + '?', a: surfaceAnswer(places) },
    { q: 'Vilka boulebanor visas på kartan?',
      a: 'Kartan visar utomhusbanor i ' + where + '. Målet är att hitta allmänna banor där man kan spela gratis. Inomhushallar ingår inte i kartan.' }
  ];
  if (lit.length) faq.splice(1, 0, {
    q: 'Var finns belysta boulebanor i ' + where + '?',
    a: 'Belysning är angiven för ' + join.format(lit.map(courtName)) + '.'
  });
  return faq;
}

module.exports = { sites, municipalities, uncertain, mapSource, positionNote, courtName, courtLine, introFor, summaryFor, titleFor, descriptionFor, faqFor };
