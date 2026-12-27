function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

const ABOUT = {
  path: '/om/',
  title: 'Om boulebanor.se – gratis banor, källor och kontakt',
  description: 'Se hur vi räknar spelplatser, var uppgifterna om boulebanor kommer från och hur du tipsar om fel.',
  h1: 'Om boulebanor.se',
};

function aboutJsonLd(site) {
  const url = site + ABOUT.path;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': site + '/#organization',
        name: 'Boulebanor Sverige',
        url: site + '/',
        email: 'hej@mitis.se',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Boulebanor Sverige', item: site + '/' },
          { '@type': 'ListItem', position: 2, name: 'Om sajten', item: url },
        ],
      },
    ],
  };
}

function renderAbout(site, jsonLdScript) {
  const url = site + ABOUT.path;
  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#f7f5f2">
<title>${escapeHtml(ABOUT.title)}</title>
<meta name="description" content="${escapeHtml(ABOUT.description)}">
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
<meta property="og:url" content="${url}">
<meta property="og:title" content="${escapeHtml(ABOUT.title)}">
<meta property="og:description" content="${escapeHtml(ABOUT.description)}">
<meta property="og:image" content="${site}/og-image.png">
${jsonLdScript(aboutJsonLd(site))}
<style>
:root{--ink:#17120f;--muted:#6f6a66;--bg:#f7f5f2;--card:#fff;--pink:#ffa8cd}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Inter","Segoe UI",Roboto,Helvetica,Arial,sans-serif}
body{padding:28px 16px 80px}
.wrap{max-width:720px;margin:0 auto}
.top{display:flex;justify-content:space-between;gap:12px;align-items:center;margin:0 0 28px}
.top a{color:inherit;font-weight:700;text-decoration:none}
.top nav{display:flex;gap:14px;flex-wrap:wrap}
h1{font-size:clamp(32px,5vw,44px);line-height:1.08;margin:0 0 18px}
h2{font-size:24px;margin:44px 0 12px}
p{font-size:17px;line-height:1.6;margin:0 0 14px}
.card{background:var(--card);border-radius:20px;padding:22px 20px;margin:28px 0}
a.cta{display:inline-block;background:var(--pink);color:var(--ink);text-decoration:none;font-weight:700;padding:12px 16px;border-radius:999px}
@media (max-width:700px){body{padding:22px 16px 88px}h2{margin-top:52px}.card{padding:22px 18px}}
</style>
</head>
<body>
<div class="wrap">
<header class="top">
<a href="/">Boulebanor</a>
<nav aria-label="Sidnavigering"><a href="/">Karta</a><a href="/guide/valja-bouleklot/">Klotguide</a><a href="/om/">Om</a></nav>
</header>
<nav aria-label="Brödsmulor"><a href="/">Start</a> / <span aria-current="page">Om sajten</span></nav>
<main>
<h1>${escapeHtml(ABOUT.h1)}</h1>
<p>Målet med Boulebanor.se är att hjälpa dig hitta allmänna utomhusbanor där du kan spela boule gratis. Kontrollera villkor och bokade tider lokalt före besöket.</p>
<h2>Var uppgifterna kommer från</h2>
<p>Banorna kommer från kommunala listor och från OpenStreetMap. En del banor är kontrollerade mot kommunens uppgifter. Andra finns bara i OpenStreetMap och kan vara felplacerade eller borttagna.</p>
<p>Varje markör räknas som en plats. En plats kan ha flera spelbanor. Kommun och län bestäms utifrån kartpositionen. Vi anger ort när positionen kan kopplas till ett enskilt ortnamn i SCB:s tätortsindelning 2025.</p>
<h2>Tipsa om en bana</h2>
<div class="card">
<p>Saknas en bana, eller stämmer adressen inte? Öppna banan på kartan och välj Föreslå ändring. Skriv vad som är fel. Du kan också mejla <a href="mailto:hej@mitis.se">hej@mitis.se</a>.</p>
</div>
<h2>Avsändare</h2>
<p>Sajten drivs av Boulebanor Sverige. Kontakt: <a href="mailto:hej@mitis.se">hej@mitis.se</a>.</p>
<p><a class="cta" href="/">Hitta en gratis boulebana nära dig</a></p>
</main>
</div>
</body>
</html>
`;
}

module.exports = { ABOUT, renderAbout, aboutJsonLd };
