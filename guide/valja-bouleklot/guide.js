(() => {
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
