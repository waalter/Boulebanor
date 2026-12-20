/**
 * Centrala Amazon-länkar. AMAZON_TAG är Store ID för boulebanor.se.
 * Tom tagg ger en ren produktlänk utan ?tag=.
 */
const AMAZON_TAG = 'boulebanor-21';

const PRODUCTS = [
  { asin: 'B0CV4M6733', name: 'KRUZZEL lekset med 8 metallklot, träkula och måttband i väska', audience: 'Nybörjare och familj' },
  { asin: 'B07QVQGNSJ', name: 'Relaxdays boulespel med 6 klot och väska', audience: 'Trädgård och budget' },
  { asin: 'B0034OLYHW', name: 'GICO boulesats med 8 stålklot, 720 g, i väska', audience: 'Familj, tyngre klot' },
  { asin: 'B000OZ44V2', name: 'New Sports boulespel med magnetlyftare', audience: 'Fritidsset med tillbehör' },
  { asin: 'B072LWQQ4Y', name: 'Obut Match 71 mm, 690 g, slät', audience: 'Klubb och tävling, insteg' },
  { asin: 'B00ZQL6138', name: 'Obut Match+ 72 mm, 710 g, slät', audience: 'Tävling, avancerad' },
];

function amazonUrl(asin) {
  const base = 'https://www.amazon.se/dp/' + asin;
  const tag = String(AMAZON_TAG || '').trim();
  return tag ? base + '?tag=' + encodeURIComponent(tag) : base;
}

module.exports = { AMAZON_TAG, PRODUCTS, amazonUrl };
