(() => {
  const panel = document.querySelector('#local-map');
  const view = panel.querySelector('#map-view');
  const button = panel.querySelector('button');
  const status = panel.querySelector('p');
  const courts = [...document.querySelectorAll('.courts > li[data-lat][data-lng]')];
  let map, timeout, ready = false, failed = false;

  function expand(full) {
    const center = map.getCenter();
    const modal = typeof panel.showModal === 'function';
    if (modal) panel.close();
    panel.classList.toggle('full', full);
    document.documentElement.classList.toggle('map-open', full);
    button.textContent = full ? 'Stäng helskärm' : 'Visa karta i helskärm';
    button.setAttribute('aria-expanded', String(full));
    if (modal) {
      if (full) panel.showModal();
      else panel.setAttribute('open', '');
    }
    button.focus({preventScroll: true});
    map.resize();
    map.setCenter(center);
    if (full) {
      map.dragPan.enable();
      map.scrollZoom.enable();
    } else {
      map.scrollZoom.disable();
      if (matchMedia('(pointer: coarse)').matches) map.dragPan.disable();
    }
  }

  function fallback() {
    if (failed) return;
    failed = true;
    clearTimeout(timeout);
    if (panel.classList.contains('full')) expand(false);
    button.hidden = view.hidden = true;
    status.hidden = false;
    status.textContent = 'Kartan kunde inte laddas. Se banor och koordinater i listan nedan.';
  }

  try {
    if (!courts.length || !window.maplibregl || !window.createCourtMap) return fallback();
    view.hidden = false;
    status.hidden = true;
    const list = document.querySelector('.courts');
    const split = window.matchMedia('(min-width: 780px)');
    function selectCourt(court) {
      list.querySelector('.selected')?.classList.remove('selected');
      court.classList.add('selected');
      if (!split.matches) return;
      const row = court.getBoundingClientRect();
      const box = list.getBoundingClientRect();
      if (row.top < box.top || row.bottom > box.bottom) {
        list.scrollTop += row.top - box.top - Math.max(0, (box.height - row.height) / 2);
      }
    }
    const layer = createCourtMap({
      container: view, local: true,
      points: courts.map(court => [Number(court.dataset.lng), Number(court.dataset.lat)]),
      title: i => courts[i].querySelector('h3').textContent,
      content(i) {
        const popup = document.createElement('strong');
        popup.textContent = courts[i].querySelector('h3').textContent;
        const link = courts[i].querySelector('a.map').cloneNode(false);
        link.className = '';
        link.textContent = 'Öppna på Sverigekartan';
        popup.append(link);
        return popup;
      },
      onSelect: i => selectCourt(courts[i]),
      onClose: i => courts[i].classList.remove('selected'),
      onReady() {
        clearTimeout(timeout);
        ready = !failed;
      }
    });
    map = layer.map;
    timeout = setTimeout(fallback, 20000);
    courts.forEach((court, i) => {
      // Preserve the original deep link until the interactive map is ready.
      court.querySelector('a.map').addEventListener('click', event => {
        if (!ready || failed || event.defaultPrevented || event.button !== 0 ||
            event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        panel.scrollIntoView({block: split.matches ? 'nearest' : 'center'});
        layer.select(i, true);
      });
    });
    button.hidden = false;
    button.addEventListener('click', () => expand(!panel.classList.contains('full')));
    panel.addEventListener('cancel', event => {
      event.preventDefault();
      expand(false);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && panel.classList.contains('full')) {
        event.preventDefault();
        expand(false);
      }
    }, true);
  } catch {
    fallback();
  }
})();
