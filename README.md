# Boulebanor

Statisk karta över gratis, allmänna boulebanor i Sverige. [boulebanor.se](https://boulebanor.se/)

Banorna ligger i `places.js`. Kommun, län och ort för varje bana ligger i `data/platser-geo.json`. Orts-, kommun- och länssidor, `sitemap.xml`, `llms.txt` och startsidans länslista genereras därifrån:

```bash
node scripts/build-pages.js
node scripts/verify-seo.js
```

Varje kommun och ort med minst en bana publiceras under `/boulebanor/<namn>/`. Länssidor ligger under `/lan/<lan>/`. Guider ligger under `/guide/`. Amazon-taggen sätts på ett ställe, `AMAZON_TAG` i `scripts/affiliate.js`.
