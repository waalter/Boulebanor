// Compare two local builds. No key, HTTP client, persistent queue or submissions.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { SITE } = require('./site-data');

function sitemap(root) {
  const xml = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  const dates = new Map();
  // Only accept this generator's canonical, same-site directory URLs.
  for (const [, url, date] of xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>(\d{4}-\d\d-\d\d)<\/lastmod>\s*<\/url>/g)) {
    if (!url.startsWith(SITE + '/') || !/^\/(?:[a-z0-9-]+\/)*$/.test(url.slice(SITE.length)) || dates.has(url)) {
      throw Error('Invalid or duplicate sitemap URL: ' + url);
    }
    dates.set(url, date);
  }
  if (!dates.size || dates.size !== (xml.match(/<url\b/g) || []).length || !xml.trimEnd().endsWith('</urlset>')) throw Error('Incomplete sitemap in ' + root);
  return dates;
}

// Preserve markup, links, metadata, inline data and script bodies verbatim.
// Only rewrite known external map assets in the exact tags emitted here.
// A new path or ?v= is equivalent only with the same role and file bytes.
function pageReader(root) {
  const assets = new Map();
  function digest(file) {
    const full = path.join(root, file);
    if (!assets.has(full)) assets.set(full, createHash('sha256').update(fs.readFileSync(full)).digest('hex'));
    return assets.get(full);
  }
  return (url, checkCanonical = false) => {
    const dir = url.slice(SITE.length);
    const html = fs.readFileSync(path.join(root, dir, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
    const canonicals = [];
    // Consume whole comments and raw text blocks, even if they contain tag-shaped text.
    const tokens = /<!--[\s\S]*?-->|<(script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>|<link\b[^>]*>/gi;
    const signature = html.replace(tokens, tag => {
      if (/^<link\b/i.test(tag) && /\brel\s*=\s*["']?canonical\b/i.test(tag)) canonicals.push(tag);
      const css = tag.match(/^<link rel="stylesheet" href="([^"]+)"(?: media="print" onload="this\.media='all'")?>$/);
      const js = tag.match(/^<script defer src="([^"]+)"><\/script>$/);
      if (!css && !js) return tag;
      const src = (css || js)[1];
      // Data-bearing references stay significant, including their actual data.
      if (/^places\.js(?:\?v=[\w.-]+)?$/.test(src)) return tag + digest('places.js');
      if (src === '/guide/valja-bouleklot/guide.js') return tag + digest(src);
      const match = src.match(/^(\/?(?:[a-z0-9_-]+\/)*((?:court-map|local-map|maplibre-gl|app)\.(js|css)))(?:\?v=[\w.-]+)?$/);
      if (!match || match[3] !== (css ? 'css' : 'js')) return tag;
      const file = match[1].startsWith('/') ? match[1] : dir + match[1];
      if (!fs.existsSync(path.join(root, file))) return tag;
      return tag.replace(src, match[2] + '#' + digest(file));
    });
    if (checkCanonical && (canonicals.length !== 1 || canonicals[0] !== '<link rel="canonical" href="' + url + '">')) {
      throw Error('Expected one self-canonical: ' + url);
    }
    return signature;
  };
}

function snapshot(root) {
  const read = pageReader(root);
  return new Map([...sitemap(root).keys()].map(url => [url, read(url, true)]));
}

function changes(previous, current) {
  const delta = [];
  for (const [url, content] of current) {
    if (!previous.has(url)) delta.push({ change: 'added', url });
    else if (previous.get(url) !== content) delta.push({ change: 'changed', url });
  }
  for (const url of previous.keys()) {
    if (!current.has(url)) delta.push({ change: 'removed', url });
  }
  return delta;
}

if (require.main === module) {
  const [, , baseline, current] = process.argv;
  if (process.argv.length !== 4) throw Error('Usage: node scripts/indexnow-dry-run.js <previous-build> <current-build>');
  const delta = changes(snapshot(baseline), snapshot(current));
  if (delta.length) console.log(JSON.stringify(delta, null, 2));
}

module.exports = { sitemap, pageReader };
