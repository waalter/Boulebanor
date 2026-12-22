const { PRODUCTS, amazonUrl } = require('./affiliate');

const GUIDE = {
  slug: 'valja-bouleklot',
  path: '/guide/valja-bouleklot/',
  title: 'Vilka bouleklot ska man välja? Guide för nybörjare och tävling (2027)',
  description: 'Fritidsset eller tävlingsklot? Se vad som skiljer storlek, vikt och godkännande innan du väljer bouleklot.',
  h1: 'Vilka bouleklot ska man välja?',
};

const DISCLOSURE = 'Annons: Sidan innehåller affiliatelänkar. Köper du via dem får vi provision från Amazon, utan extra kostnad för dig. Som Amazon-partner tjänar vi pengar på kvalificerade köp.';

const SUMMARY = 'Nybörjare klarar sig med ett fritidsset. För klubb och tävling ska kloten vara godkända av FIPJP: 650–800 gram och 70,5–80 millimeter, valt efter handstorlek och om du lägger eller skjuter.';

const FAQ = [
  {
    q: 'Vilka bouleklot räcker för en nybörjare?',
    a: 'Ett fritidsset räcker för trädgård, park och spel med familjen. Kloten behöver inte vara FIPJP-godkända så länge du inte tävlar.',
  },
  {
    q: 'Vilken vikt och storlek gäller i tävling?',
    a: 'FIPJP godkänner klot på 650–800 gram och 70,5–80 millimeter. Inom det spannet väljer du efter handstorlek och om du lägger eller skjuter.',
  },
  {
    q: 'Ska läggare och skytt ha olika klot?',
    a: 'Ofta ja. Läggare väljer gärna något lättare klot, runt 680–700 gram. Skyttar väljer ofta 710–720 gram så att klotet orkar flytta ett annat klot.',
  },
  {
    q: 'Rostfritt eller kolstål?',
    a: 'Rostfritt rostar inte och passar den som spelar ibland. Kolstål får en mörk yta men används mycket i tävling. Båda fungerar om mått och vikt stämmer.',
  },
  {
    q: 'Kan barn spela med vanliga tävlingsklot?',
    a: 'Tävlingsklot på 680 gram och uppåt är tunga för mindre barn. Ett lättare fritidsset är ett bättre första val.',
  },
];

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function productCards() {
  return PRODUCTS.map((product) => {
    const href = amazonUrl(product.asin);
    return `<article class="product">
<p class="eyebrow">${escapeHtml(product.audience)}</p>
<h3>${escapeHtml(product.name)}</h3>
<p>Se aktuellt pris på Amazon.se.</p>
<p class="adnote">${escapeHtml(DISCLOSURE)}</p>
<a class="buy" href="${escapeHtml(href)}" rel="sponsored nofollow noopener" target="_blank">Se på Amazon.se</a>
</article>`;
  }).join('\n');
}

function faqHtml() {
  return FAQ.map((item) => `<article class="faq">
<h3>${escapeHtml(item.q)}</h3>
<p>${escapeHtml(item.a)}</p>
</article>`).join('\n');
}

function guideJsonLd(site) {
  const url = site + GUIDE.path;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Boulebanor Sverige', item: site + '/' },
          { '@type': 'ListItem', position: 2, name: 'Välja bouleklot', item: url },
        ],
      },
      {
        '@type': 'Article',
        headline: GUIDE.title,
        description: GUIDE.description,
        inLanguage: 'sv',
        datePublished: '2026-12-20',
        dateModified: '2026-12-20',
        mainEntityOfPage: url,
        author: { '@type': 'Organization', name: 'Boulebanor Sverige', url: site + '/' },
        publisher: { '@type': 'Organization', name: 'Boulebanor Sverige', url: site + '/', email: 'hej@mitis.se' },
      },
      {
        '@type': 'FAQPage',
        mainEntity: FAQ.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      },
    ],
  };
}

const GUIDE_CSS = `
:root{--ink:#17120f;--muted:#6f6a66;--bg:#f7f5f2;--card:#fff;--pink:#ffa8cd;--line:#ece8e3;--sh:0 6px 24px rgba(23,18,15,.08)}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Inter","Segoe UI",Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}
body{padding:28px 16px 80px}
.wrap{max-width:760px;margin:0 auto}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:0 0 28px}
.brand{display:inline-flex;align-items:center;gap:8px;font-weight:700;text-decoration:none;color:inherit}
.dot{width:18px;height:18px;border-radius:50%;background:var(--ink);position:relative;flex:none}
.dot:after{content:"";position:absolute;width:5px;height:5px;border-radius:50%;background:var(--pink);top:4px;left:4px}
.top nav{display:flex;flex-wrap:wrap;gap:8px 14px}
.top nav a{color:var(--ink);font-weight:700;font-size:14px;text-decoration:none}
.crumb{font-size:13.5px;color:var(--muted);margin:0 0 18px}
.crumb a{color:var(--muted)}
.ad{background:#fff;border:1px solid var(--line);border-radius:16px;padding:14px 16px;font-size:14px;line-height:1.5;margin:0 0 28px}
h1{font-size:clamp(32px,5vw,46px);line-height:1.08;letter-spacing:-.03em;margin:0 0 18px}
.aeo{font-size:18px;line-height:1.55;margin:0 0 36px;max-width:42em}
h2{font-size:26px;line-height:1.2;letter-spacing:-.02em;margin:48px 0 16px}
h3{font-size:18px;line-height:1.3;margin:0 0 8px}
p,li{font-size:16.5px;line-height:1.6}
.tablewrap{overflow-x:auto;margin:0 0 12px}
table{width:100%;border-collapse:collapse;background:#fff;border-radius:16px;overflow:hidden}
th,td{text-align:left;padding:14px 14px;border-bottom:1px solid var(--line);vertical-align:top;font-size:15px;line-height:1.45}
th{font-size:13px;color:var(--muted);font-weight:700}
.guidebox,.product,.faq,.cta{background:var(--card);border-radius:20px;padding:22px 20px;box-shadow:var(--sh);margin:0 0 18px}
.guidebox label{display:block;font-weight:700;margin:16px 0 8px}
.guidebox select{width:100%;font:inherit;font-size:16px;padding:12px 14px;border-radius:12px;border:1px solid var(--line);background:#faf9f7}
#reko{margin:18px 0 0;font-size:17px;line-height:1.5}
.products{display:flex;flex-direction:column;gap:18px}
.eyebrow{margin:0 0 6px;color:var(--muted);font-size:13px;font-weight:700}
.product p{margin:0 0 10px}
.adnote{color:var(--muted);font-size:13.5px;line-height:1.45}
a.buy,.cta a{display:inline-block;background:var(--pink);color:var(--ink);text-decoration:none;font-weight:700;padding:12px 16px;border-radius:999px}
.faq p{margin:0}
.cta{margin-top:36px}
.cta p{margin:0 0 16px}
.foot{margin-top:36px;display:flex;flex-wrap:wrap;gap:10px 16px}
.foot a{font-weight:700;color:var(--ink)}
@media (max-width:700px){
  body{padding:22px 16px 88px}
  h2{margin:56px 0 18px}
  .product,.faq,.guidebox,.cta{padding:22px 18px;margin-bottom:22px}
  .products{gap:22px}
  th,td{padding:12px 10px}
}
`.trim();

function renderGuide(site, jsonLdScript) {
  const url = site + GUIDE.path;
  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#f7f5f2">
<title>${escapeHtml(GUIDE.title)}</title>
<meta name="description" content="${escapeHtml(GUIDE.description)}">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="canonical" href="${url}">
<meta property="og:type" content="article">
<meta property="og:locale" content="sv_SE">
<meta property="og:site_name" content="Boulebanor Sverige">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${escapeHtml(GUIDE.title)}">
<meta property="og:description" content="${escapeHtml(GUIDE.description)}">
<meta property="og:image" content="${site}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(GUIDE.title)}">
<meta name="twitter:description" content="${escapeHtml(GUIDE.description)}">
<meta name="twitter:image" content="${site}/og-image.png">
${jsonLdScript(guideJsonLd(site))}
<style>
${GUIDE_CSS}
</style>
</head>
<body>
<div class="wrap">
<header class="top">
<a class="brand" href="/"><span class="dot" aria-hidden="true"></span>Boulebanor</a>
<nav aria-label="Sidnavigering"><a href="/">Karta</a><a href="/guide/valja-bouleklot/">Klotguide</a><a href="/om/">Om</a></nav>
</header>
<nav class="crumb" aria-label="Brödsmulor"><a href="/">Start</a> / <span aria-current="page">Välja bouleklot</span></nav>
<p class="ad">${escapeHtml(DISCLOSURE)}</p>
<main>
<h1>${escapeHtml(GUIDE.h1)}</h1>
<p class="aeo">${escapeHtml(SUMMARY)}</p>

<h2>Snabbval</h2>
<div class="tablewrap">
<table>
<thead><tr><th>Du spelar</th><th>Välj</th><th>Storlek och vikt</th></tr></thead>
<tbody>
<tr><td>Trädgård och park</td><td>Fritidsset med väska</td><td>Storlek spelar mindre roll än att kloten är lätta att ta med</td></tr>
<tr><td>Motionär och klubb</td><td>Klubbklot, gärna FIPJP-märkta</td><td>Ofta 71–73 mm och 680–710 g</td></tr>
<tr><td>Tävling, läggare</td><td>Godkända tävlingsklot</td><td>Ofta 71–73 mm och 680–700 g</td></tr>
<tr><td>Tävling, skytt</td><td>Godkända tävlingsklot</td><td>Ofta 72–74 mm och 710–720 g</td></tr>
<tr><td>Barn</td><td>Lätt fritidsset</td><td>Lättare än tävlingsklot på 680 g och uppåt</td></tr>
</tbody>
</table>
</div>

<h2>Storlek och vikt efter hand</h2>
<div class="guidebox">
<p>Välj handstorlek och spelstil. Rekommendationen är en startpunkt inom tävlingsspannet, inte en regel.</p>
<label for="hand">Handstorlek</label>
<select id="hand">
<option value="small">Liten hand</option>
<option value="medium" selected>Mellanstor hand</option>
<option value="large">Stor hand</option>
</select>
<label for="style">Spelstil</label>
<select id="style">
<option value="place">Läggare</option>
<option value="all" selected>Allround</option>
<option value="shoot">Skytt</option>
<option value="child">Barn</option>
</select>
<p id="reko">Mellanstor hand och allround: prova 73 mm och 700–710 g.</p>
</div>

<h2>Så väljer du klot</h2>
<h3>Storlek</h3>
<p>Tävlingsklot är 70,5–80 mm. De flesta vuxna hamnar på 71–76 mm. Klotet ska ligga stadigt i handen utan att du kramar det. Är handen liten, börja på 71–72 mm. Är handen stor, prova 74–76 mm.</p>
<h3>Vikt</h3>
<p>Tävling tillåter 650–800 g. Ett vanligt val är 680–720 g. Läggare tar ofta den lättare delen av spannet. Skyttar tar ofta den tyngre, så att klotet orkar flytta ett annat klot.</p>
<h3>Hårdhet</h3>
<p>Mjuka klot stannar mer när de landar. Hårda klot studsar mer och passar hårt grus. På en vanlig parkplan är medel eller mjukt ett rimligt förstaval.</p>
<h3>Räffling</h3>
<p>Släta klot är enklast att börja med. Räfflade klot ger mer grepp men ändrar hur klotet rullar. Byt inte till räfflat förrän du vet att greppet är problemet.</p>
<h3>Rostfritt eller kolstål</h3>
<p>Rostfritt håller sig blankt och rostar inte. Kolstål mörknar med tiden och är vanligt i tävling. Materialet avgör inte om klotet är godkänt. Mått, vikt och märkning gör det.</p>
<h3>Fritidsklot och tävlingsklot</h3>
<p>Fritidsset säljs för lek och behöver inte följa FIPJP. Tävlingsklot ska vara godkända, väga 650–800 g och mäta 70,5–80 mm. Spelar du bara i parken räcker fritidssetet. Ska du tävla, köp godkända klot.</p>

<h2>Klot att jämföra</h2>
<p>Priset ändras. Öppna produkten på Amazon.se för aktuellt pris.</p>
<div class="products">
${productCards()}
</div>

<h2>Tillbehör</h2>
<h3>Måttband</h3>
<p>Ett måttband avgör vilket klot som ligger närmast lillen. Det behövs så fort spelet blir jämnt.</p>
<h3>Magnetlyftare</h3>
<p>En magnetlyftare plockar upp kloten utan att du böjer dig varje gång. Den ingår i vissa fritidsset.</p>
<h3>Lille</h3>
<p>Lillen är den lilla målkulan. De flesta set har en. En extra lille är bra om den första försvinner i gräset.</p>
<h3>Väska</h3>
<p>En väska håller ihop tre klot, lillen och måttbandet. Det är det tillbehör som används varje gång.</p>

<h2>Vanliga frågor</h2>
${faqHtml()}

<section class="cta">
<h2>Hitta en bana</h2>
<p>När kloten är valda behöver du en plan. Kartan visar gratis, allmänna boulebanor.</p>
<a href="/">Hitta en gratis boulebana nära dig</a>
</section>
</main>
<footer class="foot">
<a href="/">Till kartan</a>
<a href="/om/">Om sajten</a>
</footer>
</div>
<script defer src="/guide/valja-bouleklot/guide.js"></script>
</body>
</html>
`;
}

const GUIDE_JS = `(() => {
  const hand = document.getElementById('hand');
  const style = document.getElementById('style');
  const out = document.getElementById('reko');
  if (!hand || !style || !out) return;
  const size = { small: '71–72 mm', medium: '72–74 mm', large: '74–76 mm' };
  const weight = { place: '680–700 g', all: '700–710 g', shoot: '710–720 g' };
  const handLabel = { small: 'Liten hand', medium: 'Mellanstor hand', large: 'Stor hand' };
  const styleLabel = { place: 'läggare', all: 'allround', shoot: 'skytt', child: 'barn' };
  function update() {
    if (style.value === 'child') {
      out.textContent = 'Barn: välj ett lätt fritidsset, inte tävlingsklot på 680 g och uppåt.';
      return;
    }
    out.textContent = handLabel[hand.value] + ' och ' + styleLabel[style.value] + ': prova ' + size[hand.value] + ' och ' + weight[style.value] + '.';
  }
  hand.addEventListener('change', update);
  style.addEventListener('change', update);
  update();
})();
`;

module.exports = { GUIDE, FAQ, DISCLOSURE, SUMMARY, renderGuide, GUIDE_JS, guideJsonLd };
