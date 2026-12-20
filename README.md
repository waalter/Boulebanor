# Boulebanor

Statisk karta över gratis, allmänna boulebanor i Sverige. [boulebanor.se](https://boulebanor.se/)

Banorna ligger i `places.js`. Kommunsidor, `sitemap.xml`, `llms.txt` och startsidans kommunlista genereras därifrån:

```bash
node scripts/build-pages.js
node scripts/verify-seo.js
```

Kommuner med minst fem banor publiceras under `/boulebanor/<kommun>/`. Guider ligger under `/guide/`. Amazon-taggen sätts på ett ställe, `AMAZON_TAG` i `scripts/affiliate.js`.
