// MapLibre uses 512px tiles. Its zoom 3 is Leaflet zoom 4.
window.createCourtMap = function createCourtMap({container, points, title, content,
    initial = -1, local = false, onSelect, onClose, onReady}) {
  const mobile = matchMedia('(pointer: coarse)').matches;
  const features = points.map((coordinates, i) => ({
    type: 'Feature', id: i, properties: {i}, geometry: {type: 'Point', coordinates}
  }));
  const bounds = local
    ? points.reduce((box, point) => box.extend(point), new maplibregl.LngLatBounds())
    : [[10.9, 55.2], [24.2, 69.1]];
  const map = new maplibregl.Map({
    container, style: 'https://tiles.openfreemap.org/styles/bright',
    ...(initial < 0 ? {bounds, fitBoundsOptions: local ? {padding: 32, maxZoom: 15} : {}} :
      {center: points[initial], zoom: 17}),
    minZoom: local ? 0 : 3, maxZoom: 18,
    dragRotate: false, touchPitch: false, pitchWithRotate: false,
    dragPan: !local || !mobile, scrollZoom: !local,
    attributionControl: false, fadeDuration: 0,
    locale: {'NavigationControl.ZoomIn': 'Zooma in', 'NavigationControl.ZoomOut': 'Zooma ut',
      'Popup.Close': 'Stäng', 'Map.Title': 'Karta över boulebanor'}
  });
  // Start at the previous overview scale, clear of the floating controls.
  if (initial < 0) map.setZoom(Math.floor(map.getZoom()));
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.AttributionControl({compact: false}));
  map.addControl(new maplibregl.NavigationControl({showCompass: false}), local ? 'top-left' : 'bottom-left');

  let popup;
  function open(i, focusLink = false) {
    popup?.remove();
    const body = content(i);
    // Keep every entry reachable even when multiple courts share one point.
    points.forEach(([x, y], j) => {
      if (j === i || x !== points[i][0] || y !== points[i][1]) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'same-point';
      button.textContent = title(j);
      button.onclick = () => open(j);
      body.append(button);
    });
    popup = new maplibregl.Popup({
      offset: local ? 15 : 11, maxWidth: local ? 'min(270px, 82vw)' : 'min(328px, 92vw)',
      anchor: 'bottom', focusAfterOpen: false
    }).setLngLat(points[i]).setDOMContent(body).addTo(map);
    popup.on('close', () => onClose?.(i));
    onSelect?.(i);
    const frame = container.getBoundingClientRect();
    const box = popup.getElement().getBoundingClientRect();
    const top = local ? 6 : Math.min(152, frame.height * 0.28);
    const dx = Math.min(0, box.left - frame.left - 8) + Math.max(0, box.right - frame.right + 8);
    const dy = Math.min(0, box.top - frame.top - top);
    if (dx || dy) map.panBy([dx, dy], {duration: 0});
    if (focusLink) body.querySelector('a')?.focus({preventScroll: true});
  }

  function select(i, focus = false) {
    popup?.remove();
    map.jumpTo({center: points[i], zoom: Math.max(17, map.getZoom())});
    open(i, focus);
  }

  const grouped = ['has', 'point_count'];
  const single = ['!', grouped];
  const radius = ['step', ['get', 'point_count'], 13, 10, 16, 100, 20];
  const hitLayers = ['court-clusters', 'court-pins'];
  function hit(point) {
    return map.queryRenderedFeatures(point, {layers: hitLayers})[0];
  }
  async function activate(feature, focus) {
    const props = feature.properties;
    if (!props.cluster) return open(props.i, focus);
    popup?.remove();
    const zoom = await map.getSource('courts').getClusterExpansionZoom(props.cluster_id);
    map.easeTo({center: feature.geometry.coordinates, zoom, duration: 380});
  }

  // Keep visible courts and clusters available to keyboard and screen readers.
  const buttons = document.createElement('div');
  container.append(buttons);
  const controls = new Map();
  function updateControls() {
    const seen = new Set();
    for (const feature of map.queryRenderedFeatures({layers: hitLayers})) {
      const props = feature.properties;
      const id = props.cluster ? 'group-' + props.cluster_id : 'court-' + props.i;
      if (seen.has(id)) continue;
      seen.add(id);
      let button = controls.get(id);
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.className = 'court-focus';
        button.setAttribute('aria-label', props.cluster ? 'Zooma in på ' + props.point_count + ' platser' : title(props.i));
        button.onclick = () => {
          if (props.cluster) map.getCanvas().focus({preventScroll: true});
          activate(feature, true);
        };
        controls.set(id, button);
        buttons.append(button);
      }
      const {x, y} = map.project(feature.geometry.coordinates);
      button.style.left = x + 'px';
      button.style.top = y + 'px';
    }
    for (const [id, button] of controls) {
      if (!seen.has(id)) {
        button.remove();
        controls.delete(id);
      }
    }
  }

  map.once('load', () => {
    map.addSource('courts', {
      type: 'geojson', data: {type: 'FeatureCollection', features},
      cluster: true, clusterMaxZoom: 16, clusterRadius: local ? 80 : 48
    });
    map.addLayer({id: 'court-clusters', type: 'circle', source: 'courts', filter: grouped,
      paint: {'circle-color': local ? '#ffa8cd' : '#17120f', 'circle-radius': local ? 20 : radius,
        'circle-stroke-width': local ? 0 : 4, 'circle-stroke-color': '#ffa8cd', 'circle-stroke-opacity': 0.55}});
    map.addLayer({id: 'court-counts', type: 'symbol', source: 'courts', filter: grouped,
      layout: {'text-field': ['to-string', ['get', 'point_count']], 'text-size': 13,
        'text-font': ['Noto Sans Bold'], 'text-allow-overlap': true, 'text-ignore-placement': true},
      paint: {'text-color': local ? '#17120f' : '#fff'}});
    map.addLayer({id: 'court-pins', type: 'circle', source: 'courts', filter: single,
      paint: {'circle-color': local ? '#17120f' : '#3e8a6e', 'circle-radius': local ? 12 : 8,
        'circle-stroke-color': 'white', 'circle-stroke-width': local ? 2 : 2.5}});
    if (local) map.addLayer({id: 'court-centers', type: 'circle', source: 'courts', filter: single,
      paint: {'circle-color': '#ffa8cd', 'circle-radius': 5}});
    map.on('idle', updateControls);
    map.on('mousemove', event => {
      const feature = hit(event.point);
      map.getCanvas().style.cursor = feature ? 'pointer' : '';
      map.getCanvas().title = feature && !feature.properties.cluster ? title(feature.properties.i) : '';
    });
    map.on('click', event => {
      const feature = hit(event.point);
      if (feature) activate(feature, false);
    });
    onReady?.();
  });
  if (initial >= 0) open(initial);
  return {map, select, count: features.length, close: () => popup?.remove()};
};
