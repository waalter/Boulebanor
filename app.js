(function(){
  // PLACES: [namn, lat, lng, adress, område, stad, verifierad, källa, källlänk, anteckning, ungefärligt, belyst, antal, underlag, slug]
  var P = window.PLACES || [];
  var townData = document.getElementById('court-towns');
  var towns = townData ? JSON.parse(townData.textContent) : {};
  function locationParts(p){
    var area = p[7]==='osm' || p[4]==='Övriga Sverige' ? '' : p[4];
    var town = towns[p[14]];
    return [p[3],area,town,p[5]].filter(function(x,i,a){return x && a.indexOf(x)===i;});
  }
  var map = L.map('map', {zoomControl:true, minZoom:4, maxZoom:19, worldCopyJump:true, tap:true});
  map.zoomControl.setPosition('bottomleft');
  L.maplibreGL({
    style: 'https://tiles.openfreemap.org/styles/bright',
    attribution: '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
  }).addTo(map);
  var initialBana=null, initialIndex=-1;
  try{ initialBana=new URLSearchParams(location.search).get('bana'); }catch(e){}
  if(initialBana){ for(var ii=0;ii<P.length;ii++){ if(P[ii][14]===initialBana){ initialIndex=ii; break; } } }
  if(initialIndex>=0) map.setView([P[initialIndex][1], P[initialIndex][2]], 16, {animate:false});
  else map.fitBounds(L.latLngBounds([55.2, 10.9], [69.1, 24.2]));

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
    var ex=[]; if(p[12]>1) ex.push(p[12]+' banor'); if(p[11]) ex.push('belyst'); if(p[13]) ex.push(p[13]);
    if(ex.length) h+='<div class="ln">'+esc(ex.join(' · '))+'</div>';
    var nt=anteckning(p[9]); if(nt && !/OSM|OSÄKER|osäker|kandidat|verifier|bekräft/i.test(nt)) h+='<div class="nt">'+esc(nt)+'</div>';
    h+='<a class="dir" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination='+p[1]+','+p[2]+'">Vägbeskrivning</a><button class="fix" data-fix="'+i+'">Föreslå ändring</button></div>';
    return h;
  }
  var icon=L.divIcon({className:'',html:'<div class="pin"></div>',iconSize:[21,21],iconAnchor:[10,10],popupAnchor:[0,-9]});
  var cluster=L.markerClusterGroup({chunkedLoading:true,showCoverageOnHover:false,maxClusterRadius:48,spiderfyOnMaxZoom:true,
    chunkProgress:function(processed,total){ if(initialIndex>=0 && processed===total) setTimeout(function(){ goTo(initialIndex); },0); },
    iconCreateFunction:function(c){var n=c.getChildCount(),s=n<10?34:n<100?40:48;
      return L.divIcon({html:'<div style="width:'+(s-8)+'px;height:'+(s-8)+'px;margin:4px;border-radius:50%;display:flex;align-items:center;justify-content:center"><span style="line-height:1">'+n+'</span></div>',className:'marker-cluster',iconSize:[s,s]});}});
  var markers=P.map(function(p,i){
    var m=L.marker([p[1],p[2]],{icon:icon,title:visningsnamn(p)});
    m.bindPopup(function(){return popup(i);},{maxWidth:290,minWidth:230,autoPanPaddingTopLeft:[10,150]});
    return m;
  });
  cluster.addLayers(markers); map.addLayer(cluster);
  document.getElementById('count').textContent=P.length+' platser';
  window.__PINS=markers.length;

  // Sök
  var q=document.getElementById('q'),res=document.getElementById('res'),clr=document.getElementById('clear');
  function norm(s){return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');}
  var idx=P.map(function(p){return norm([visningsnamn(p),p[0],p[14].split('/').pop()].concat(locationParts(p)).join(' '));});
  var timer,nomCtl;
  function hide(){res.style.display='none';res.innerHTML='';}
  function goTo(i){hide();q.blur();
    cluster.zoomToShowLayer(markers[i],function(){markers[i].openPopup();});}
  function render(local,places){
    var h='';
    if(places.length){h+='<div class="h">Platser</div>';places.forEach(function(pl,k){h+='<div class="r place" data-p="'+k+'"><b>'+esc(pl.name)+'</b><span>'+esc(pl.desc)+'</span></div>';});}
    if(local.length){h+='<div class="h">Boulebanor</div>';local.forEach(function(i){var p=P[i];
      h+='<div class="r" data-i="'+i+'"><b>'+esc(visningsnamn(p))+'</b><span>'+esc(locationParts(p).join(' · '))+'</span></div>';});}
    if(!h) h='<div class="r"><span>Inga träffar än…</span></div>';
    res.innerHTML=h;res.style.display='block';
    Array.prototype.forEach.call(res.querySelectorAll('.r'),function(el){el.onclick=function(){
      if(el.dataset.i!=null) goTo(+el.dataset.i);
      else if(el.dataset.p!=null){var pl=places[+el.dataset.p];hide();q.blur();if(pl.bb) map.fitBounds(pl.bb,{maxZoom:14}); else map.setView(pl.ll,13);}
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
        .then(function(d){ if(norm(q.value.trim())!==s) return;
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
  map.on('click',hide);

  // Föreslå ändring
  var sheet=document.getElementById('sheet'),ff=document.getElementById('fform'),fwrap=document.getElementById('fwrap'),thanks=document.getElementById('thanks'),ferr=document.getElementById('ferr'),fsend=document.getElementById('fsend');
  function openFix(i){var p=P[i]; ff.reset(); fsend.disabled=false; fsend.textContent='Skicka'; ff.bana_id.value=p[14]||''; ff.bana_namn.value=visningsnamn(p); ff.lat.value=p[1]; ff.lng.value=p[2];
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
    if(!navigator.geolocation){say('Din webbläsare stöder inte platstjänster');return;}
    say('Hämtar din plats…');
    navigator.geolocation.getCurrentPosition(function(pos){
      var ll=[pos.coords.latitude,pos.coords.longitude];
      if(!me){me=L.marker(ll,{icon:L.divIcon({className:'',html:'<div class="me"></div>',iconSize:[22,22],iconAnchor:[11,11]}),zIndexOffset:1000}).addTo(map);
        meC=L.circle(ll,{radius:pos.coords.accuracy,weight:0,fillColor:'#3d7cf0',fillOpacity:.12}).addTo(map);}
      else{me.setLatLng(ll);meC.setLatLng(ll).setRadius(pos.coords.accuracy);}
      map.setView(ll,13); toast.style.display='none';
    },function(err){say(err.code===1?'Platsåtkomst nekad – tillåt platstjänster i inställningarna':'Kunde inte hämta din plats');},
    {enableHighAccuracy:true,timeout:10000,maximumAge:60000});
  };
})();
