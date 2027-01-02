(function(){
  // PLACES: [namn, lat, lng, adress, område, stad, verifierad, källa, källlänk, anteckning, ungefärligt, belyst, antal, underlag, slug]
  var P = window.PLACES || [];
  // Keep all catalogue indices stable for search, links and correction forms.
  function mapped(p){return Number.isFinite(p[1]) && Number.isFinite(p[2]) && p[7]!=='osm-history';}
  var pointRows=P.map((p,i)=>i).filter(i=>mapped(P[i]));
  var townData = document.getElementById('court-towns');
  var towns = townData ? JSON.parse(townData.textContent) : {};
  function locationParts(p){
    var area = p[7]==='osm' || p[4]==='Övriga Sverige' ? '' : p[4];
    var town = towns[p[14]];
    return [p[3],area,town,p[5]].filter(function(x,i,a){return x && a.indexOf(x)===i;});
  }
  var initialBana=null, initialIndex=-1;
  try{ initialBana=new URLSearchParams(location.search).get('bana'); }catch(e){}
  if(initialBana){ for(var ii=0;ii<P.length;ii++){ if(P[ii][14]===initialBana){ initialIndex=ii; break; } } }
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function visningsnamn(p){
    var t=String(p&&p[0]!=null?p[0]:'').replace(/\s*\(OSM \d+\)\s*/g,' ').replace(/\s+/g,' ').trim();
    if(t && t.toLowerCase()!=='boulebana') return t;
    var addr=String(p&&p[3]||'').trim(), area=String(p&&p[4]||'').trim(), city=String(p&&p[5]||'').trim();
    if(addr && addr!==city) return 'Boulebana vid '+addr;
    if(city) return 'Boulebana i '+(towns[p[14]] || 'kommunen '+city);
    if(area && area!=='Övriga Sverige') return 'Boulebana i '+area;
    return 'Boulebana';
  }
  function anteckning(s){var t=String(s==null?'':s).trim(); if(/^OpenStreetMap sport=boules \(\d+ nod(?:er)?\)\.$/i.test(t) || /^OSM sport=boules utanför MVP-städer \(\d+ km\)\.$/i.test(t)) return ''; return t;}
  function popup(i){var p=P[i];
    var h='<div class="pop"><h3>'+esc(visningsnamn(p))+'</h3>';
    var addr=locationParts(p).join(', ');
    if(addr) h+='<div class="ln">📍 '+esc(addr)+'</div>';
    if(mapped(p)){
      var ex=[]; if(p[12]>1) ex.push(p[12]+' banor'); if(p[11]) ex.push('belyst'); if(p[13]) ex.push(p[13]);
      if(ex.length) h+='<div class="ln">'+esc(ex.join(' · '))+'</div>';
      var nt=anteckning(p[9]);
      if(p[10] && !nt.startsWith('Ungefärligt läge')) nt='Ungefärligt läge.';
      if(nt && !/OSM|OSÄKER|osäker|kandidat|verifier|bekräft/i.test(nt)) h+='<div class="nt">'+esc(nt)+'</div>';
      h+='<a class="dir" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination='+p[1]+','+p[2]+'">Vägbeskrivning</a>';
    }else{
      var malmo=p[5]==='Malmö';
      var url=malmo?'https://stadsatlas.malmo.se/kartor/boule':p[8];
      var action=p[7]==='club'?'Se Piteå Bouleklubbs sida':malmo?'Öppna Malmö stads karta':p[7]==='osm-history'?'Visa historik i OpenStreetMap':'Se Kalix kommuns lista';
      h+='<div class="nt">'+esc(p[9])+'</div>';
      if(/^https:\/\//.test(url)) h+='<a class="source" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+action+'</a>';
    }
    h+='<button class="fix" data-fix="'+i+'">Föreslå ändring</button></div>';
    return h;
  }
  const container = document.getElementById('map');
  let courtMap, map;
  try {
    courtMap = createCourtMap({
      container, points: pointRows.map(i => [P[i][2], P[i][1]]), initial: pointRows.indexOf(initialIndex),
      title: i => visningsnamn(P[pointRows[i]]),
      content(i) {
        const div = document.createElement('div');
        div.innerHTML = popup(pointRows[i]);
        return div;
      }
    });
    map = courtMap.map;
  } catch {
    // Even without WebGL, search and deep links should still open details.
    container.classList.add('no-webgl');
    container.textContent = 'Kartan kunde inte laddas. Sök efter en bana ovan.';

  }
  const details = document.getElementById('unmapped');
  function showDetails(i) {
    courtMap?.close();
    details.querySelector('article').innerHTML=popup(i);
    details.showModal();
  }
  if (initialIndex >= 0 && (!courtMap || !mapped(P[initialIndex]))) showDetails(initialIndex);
  document.getElementById('count').textContent = pointRows.length + ' platser';
  window.__PINS = courtMap?.count ?? 0;

  // Sök
  var q=document.getElementById('q'),res=document.getElementById('res'),clr=document.getElementById('clear');
  function norm(s){return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');}
  var idx=P.map(function(p){return norm([visningsnamn(p),p[0],p[14].split('/').pop()].concat(locationParts(p)).join(' '));});
  var timer,nomCtl;
  function hide(){
    clearTimeout(timer);
    nomCtl?.abort();
    res.style.display='none';
    res.innerHTML='';
  }
  function goTo(i){hide();q.blur();
    if (courtMap && mapped(P[i])) courtMap.select(pointRows.indexOf(i));
    else showDetails(i);
  }
  function render(local,places){
    var h='';
    if(places.length){h+='<div class="h">Platser</div>';places.forEach(function(pl,k){h+='<div class="r place" data-p="'+k+'"><b>'+esc(pl.name)+'</b><span>'+esc(pl.desc)+'</span></div>';});}
    if(local.length){h+='<div class="h">Boulebanor</div>';local.forEach(function(i){var p=P[i];
      var parts=locationParts(p);
      if(!mapped(p)) parts.push('Behöver kontrolleras');
      else if(p[10]) parts.push('Ungefärligt läge');
      h+='<div class="r" data-i="'+i+'"><b>'+esc(visningsnamn(p))+'</b><span>'+esc(parts.join(' · '))+'</span></div>';});}
    if(!h) h='<div class="r"><span>Inga träffar än…</span></div>';
    res.innerHTML=h;res.style.display='block';
    Array.prototype.forEach.call(res.querySelectorAll('.r'),function(el){el.onclick=function(){
      if(el.dataset.i!=null) goTo(+el.dataset.i);
      else if(el.dataset.p!=null){var pl=places[+el.dataset.p];hide();q.blur();
        if (!map) return;
        courtMap.close();
        if (pl.bb) map.fitBounds(pl.bb.map(([lat,lng]) => [lng,lat]), {maxZoom:13, duration:450});
        else map.easeTo({center:[pl.ll[1],pl.ll[0]], zoom:12, duration:450});
      }
    };});
  }
  function search(){
    var s=norm(q.value.trim()); clr.style.display=q.value?'block':'none';
    if(s.length<2){hide();return;}
    var words=s.split(/\s+/),local=[];
    for(var i=0;i<idx.length&&local.length<30;i++){if(words.every(function(w){return idx[i].indexOf(w)>=0 || (w.includes('/') && norm(P[i][14])===w);})) local.push(i);}
    render(local,[]);
    clearTimeout(timer);
    timer=setTimeout(function(){
      if(s.length<3) return;
      try{if(nomCtl) nomCtl.abort(); nomCtl=new AbortController();}catch(e){nomCtl=null;}
      fetch('https://nominatim.openstreetmap.org/search?format=json&limit=4&countrycodes=se&accept-language=sv&q='+encodeURIComponent(q.value.trim()),nomCtl?{signal:nomCtl.signal}:{})
        .then(function(r){return r.json();})
        .then(function(d){ if(res.style.display==='none' || norm(q.value.trim())!==s) return;
          var pls=(d||[]).map(function(x){var b=x.boundingbox;
            return {name:x.display_name.split(',')[0],desc:x.display_name.split(',').slice(1,3).join(',').trim(),ll:[+x.lat,+x.lon],bb:b?[[+b[0],+b[2]],[+b[1],+b[3]]]:null};});
          render(local,pls);
        }).catch(function(){});
    },450);
  }
  q.addEventListener('input',search);
  q.addEventListener('keydown',function(e){
    if(e.key==='Enter'){var f=res.querySelector('.r[data-p],.r[data-i]'); if(f) f.click();}
    if(e.key==='Escape') hide();
  });
  clr.onclick=function(){q.value='';hide();clr.style.display='none';q.focus();};
  map?.on('click',hide);

  // Föreslå ändring
  var sheet=document.getElementById('sheet'),ff=document.getElementById('fform'),fwrap=document.getElementById('fwrap'),thanks=document.getElementById('thanks'),ferr=document.getElementById('ferr'),fsend=document.getElementById('fsend');
  function openFix(i){if(details.open) details.close();var p=P[i]; ff.reset(); fsend.disabled=false; fsend.textContent='Skicka'; ff.bana_id.value=p[14]||''; ff.bana_namn.value=visningsnamn(p); ff.lat.value=mapped(p)?p[1]:''; ff.lng.value=mapped(p)?p[2]:'';
    var visat=visningsnamn(p); document.getElementById('fname').textContent=visat+(p[5] && visat.indexOf(p[5])<0?' · '+p[5]:''); fwrap.style.display='block'; thanks.style.display='none'; ferr.style.display='none'; sheet.classList.add('open');}
  function closeFix(){sheet.classList.remove('open');}
  document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button.fix'); if(b){e.preventDefault(); openFix(+b.dataset.fix);}});
  document.getElementById('fcancel').onclick=closeFix; document.getElementById('fclose').onclick=closeFix;
  sheet.addEventListener('click',function(e){if(e.target===sheet) closeFix();});
  ff.addEventListener('submit',function(e){e.preventDefault();
    if(!ff.fel.value){ferr.textContent='Välj vad som inte stämmer.'; ferr.style.display='block'; return;}
    fsend.disabled=true; fsend.textContent='Skickar…'; ferr.style.display='none';
    var payload={
      bana_id: ff.bana_id.value,
      bana_namn: ff.bana_namn.value,
      bana: ff.bana_namn.value,
      lat: ff.lat.value,
      lng: ff.lng.value,
      fel: ff.fel.value,
      beskrivning: ff.beskrivning.value,
      meddelande: ff.beskrivning.value,
      epost: ff.epost.value,
      'bot-field': ff['bot-field'].value
    };
    fetch('/api/andring',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
      .then(function(r){return r.json().catch(function(){return {};}).then(function(data){if(!r.ok || !data.ok) throw new Error(data.error||'Det gick inte att skicka just nu. Försök igen om en stund.');});})
      .then(function(){fwrap.style.display='none'; thanks.style.display='block';})
      .catch(function(err){ferr.textContent=err.message||'Det gick inte att skicka just nu. Försök igen om en stund.'; ferr.style.display='block';})
      .then(function(){fsend.disabled=false; fsend.textContent='Skicka';});
  });

  // Min plats
  var toast=document.getElementById('toast'),tt;
  function say(t){toast.textContent=t;toast.style.display='block';clearTimeout(tt);tt=setTimeout(function(){toast.style.display='none';},3500);}
  var me=null,meC=null;
  document.getElementById('loc').onclick=function(){
    if(!map){say('Kartan kunde inte laddas.');return;}
    if(!navigator.geolocation){say('Din webbläsare stöder inte platstjänster');return;}
    say('Hämtar din plats…');
    navigator.geolocation.getCurrentPosition(function(pos){
      const ll = [pos.coords.longitude, pos.coords.latitude];
      const accuracy = pos.coords.accuracy;
      if (!me) {
        const dot = document.createElement('div');
        dot.className = 'me';
        meC = document.createElement('div');
        meC.className = 'accuracy';
        dot.append(meC);
        me = new maplibregl.Marker({element: dot}).setLngLat(ll).addTo(map);
      } else {
        me.setLngLat(ll);
      }
      // Convert the reported accuracy in metres to Web Mercator screen pixels.
      function resizeAccuracy() {
        const metresPerPixel = 40075016.686 * Math.cos(ll[1] * Math.PI / 180) /
          (512 * Math.pow(2, map.getZoom()));
        meC.style.width = meC.style.height = Math.min(2 * accuracy / metresPerPixel, 12000) + 'px';
      }
      if (meC.update) map.off('zoom', meC.update);
      meC.update = resizeAccuracy;
      map.on('zoom', resizeAccuracy);
      courtMap.close();
      map.easeTo({center: ll, zoom: 12, duration: 450});
      resizeAccuracy();
      toast.style.display = 'none';
    },function(err){say(err.code===1?'Platsåtkomst nekad – tillåt platstjänster i inställningarna':'Kunde inte hämta din plats');},
    {enableHighAccuracy:true,timeout:10000,maximumAge:60000});
  };
})();
