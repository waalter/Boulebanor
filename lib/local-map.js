(() => {
  const panel = document.querySelector('#local-map');
  const view = panel.querySelector('#map-view');
  const button = panel.querySelector('button');
  const status = panel.querySelector('p');
  const courts = [...document.querySelectorAll('.courts > li')];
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
    map.invalidateSize({pan: false});
    map.panTo(center, {animate: false});
    if (full) {
      map.dragging.enable();
      map.scrollWheelZoom.enable();
    } else {
      map.scrollWheelZoom.disable();
      if (L.Browser.mobile) map.dragging.disable();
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
    if (!courts.length || !window.L || !L.maplibreGL) return fallback();
    view.hidden = false;
    status.hidden = true;
    map = L.map(view, {zoomAnimation: false, scrollWheelZoom: false, dragging: !L.Browser.mobile, maxZoom: 19});
    const group = L.markerClusterGroup({animate: false, showCoverageOnHover: false, disableClusteringAtZoom: 18});
    const icon = L.divIcon({className: 'court-pin', iconSize: [28, 28]});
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
    for (const court of courts) {
      const point = [Number(court.dataset.lat), Number(court.dataset.lng)];
      const title = court.querySelector('h3').textContent;
      const popup = document.createElement('strong');
      popup.textContent = title;
      const source = court.querySelector('a.map');
      const link = source.cloneNode(false);
      link.className = '';
      link.textContent = 'Öppna på Sverigekartan';
      popup.append(link);
      const marker = L.marker(point, {icon, title}).bindPopup(popup);
      marker.on('popupopen', () => selectCourt(court));
      marker.on('popupclose', () => court.classList.remove('selected'));
      group.addLayer(marker);
      // Keep the original deep link until the background map is ready.
      source.addEventListener('click', event => {
        if (!ready || failed || event.defaultPrevented || event.button !== 0 ||
            event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        panel.scrollIntoView({block: split.matches ? 'nearest' : 'center'});
        // At zoom 18 even nearby courts have individual markers.
        map.setView(point, Math.max(18, map.getZoom()), {animate: false});
        marker.openPopup();
        link.focus({preventScroll: true});
      });
    }
    map.fitBounds(group.getBounds(), {padding: [32, 32], maxZoom: 16});
    map.addLayer(group);
    const layer = L.maplibreGL({
      style: 'https://tiles.openfreemap.org/styles/bright',
      attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://openmaptiles.org/">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    timeout = setTimeout(fallback, 20000);
    layer.getMaplibreMap().once('load', () => {
      clearTimeout(timeout);
      ready = !failed;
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
