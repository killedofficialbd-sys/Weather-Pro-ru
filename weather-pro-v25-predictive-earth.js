/* Weather Pro v0.025 — Predictive Earth
 * Static browser module. Model estimates are explicitly separated from observed radar data.
 */
(() => {
  'use strict';

  const SNAPSHOT_KEY = 'wp25ForecastSnapshots_v1';
  const STATION_KEY = 'wp25LocalStations_v1';
  const MAX_SNAPSHOTS = 500;
  const MAX_STATIONS = 300;
  const $ = id => document.getElementById(id);
  const text = (id, value) => { const node = $(id); if (node) node.textContent = value == null ? '' : String(value); };
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const num = value => { if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) return null; const parsed = Number(value); return Number.isFinite(parsed) ? parsed : null; };
  const currentWeather = () => { try { return typeof lastWeatherData !== 'undefined' ? lastWeatherData : null; } catch (_) { return null; } };
  const currentForecast = () => { try { return typeof lastForecastData !== 'undefined' ? lastForecastData : null; } catch (_) { return null; } };
  const activeCity = () => currentWeather()?.name || (typeof currentCity !== 'undefined' ? currentCity : '') || 'Активный город';
  const coords = () => {
    const c = currentWeather()?.coord || {};
    const lat = num(c.lat), lon = num(c.lon);
    return lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? {lat, lon} : null;
  };
  const isoDate = ms => new Date(ms).toISOString().slice(0, 10);
  const isoHour = ms => new Date(ms).toISOString().slice(0, 13) + ':00';
  const formatTime = ms => new Date(ms).toLocaleString('ru-RU', {day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit'});
  const fetchJson = async (url, timeoutMs = 12000) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {cache:'no-store', signal:controller.signal});
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } finally { clearTimeout(timer); }
  };
  const readJson = (key, fallback) => {
    try { const parsed = JSON.parse(localStorage.getItem(key) || 'null'); return parsed == null ? fallback : parsed; }
    catch (_) { return fallback; }
  };
  const writeJson = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (error) { console.warn('[WeatherPro/V25] Local storage write failed', error); return false; }
  };
  const snapshots = () => {
    const rows = readJson(SNAPSHOT_KEY, []);
    return Array.isArray(rows) ? rows : [];
  };
  const stations = () => {
    const rows = readJson(STATION_KEY, []);
    return Array.isArray(rows) ? rows : [];
  };

  let stormMap = null, stormLayer = null;
  let warningMap = null, warningLayer = null;
  let stationMap = null, stationLayer = null, publicStationLayer = null;
  let publicStationsBusy = false;
  let warningGeometryCount = 0;
  let scanBusy = false, verifyBusy = false, diagnosticsBusy = false;

  function mapBase(map, lat = 52.52, lon = 13.405, zoom = 5) {
    if (!window.L) throw new Error('Leaflet не загружен');
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom:19, attribution:'© OpenStreetMap'
    }).addTo(map);
  }
  function initStormMap() {
    const node = $('wp25StormMap'); if (!node || !window.L) return;
    if (!stormMap) {
      stormMap = L.map(node, {zoomControl:true, scrollWheelZoom:false}).setView([52.52,13.405], 8);
      mapBase(stormMap);
      stormLayer = L.layerGroup().addTo(stormMap);
    }
    setTimeout(() => stormMap?.invalidateSize(), 120);
  }
  function initWarningMap() {
    const node = $('wp25WarningMap'); if (!node || !window.L) return;
    if (!warningMap) {
      warningMap = L.map(node, {zoomControl:true, scrollWheelZoom:false}).setView([50.5, 6], 5);
      mapBase(warningMap);
      warningLayer = L.featureGroup().addTo(warningMap);
    }
    setTimeout(() => warningMap?.invalidateSize(), 120);
  }
  function initStationMap() {
    const node = $('wp25StationMap'); if (!node || !window.L) return;
    if (!stationMap) {
      stationMap = L.map(node, {zoomControl:true, scrollWheelZoom:false}).setView([52.52,13.405], 4);
      mapBase(stationMap);
      stationLayer = L.layerGroup().addTo(stationMap);
      publicStationLayer = L.layerGroup().addTo(stationMap);
    }
    setTimeout(() => stationMap?.invalidateSize(), 120);
  }

  function updateHeader() {
    const w = currentWeather();
    text('wp25CityName', w?.name || activeCity() || 'Город не выбран');
    const updated = num(w?.dt) ? new Date(Number(w.dt) * 1000) : null;
    text('wp25WeatherUpdated', updated ? updated.toLocaleString('ru-RU', {hour:'2-digit', minute:'2-digit', day:'2-digit', month:'short'}) : (w ? 'Время источника не указано' : 'Нет погодного пакета'));
    text('wp25NetworkState', navigator.onLine ? 'В сети' : 'Офлайн');
    $('wp25NetworkState')?.classList.toggle('offline', !navigator.onLine);
    text('wp25SnapshotCount', snapshots().length.toLocaleString('ru-RU'));
  }

  function snapshotForecast(current = currentWeather(), forecast = currentForecast(), source = window.wp15CurrentSource || 'Weather Pro') {
    const point = current?.coord;
    const list = Array.isArray(forecast?.list) ? forecast.list : [];
    if (!point || !Number.isFinite(Number(point.lat)) || !Number.isFinite(Number(point.lon)) || !list.length) return 0;
    let rows = snapshots();
    const city = String(current?.name || activeCity()).slice(0, 90);
    const unit = (typeof settings !== 'undefined' && settings?.units) || 'metric';
    let added = 0;
    for (const item of list.slice(0, 16)) {
      const at = Number(item?.dt) * 1000;
      if (!Number.isFinite(at) || at < Date.now() - 10 * 60000) continue;
      let temp = num(item?.main?.temp), wind = num(item?.wind?.speed);
      if (temp === null) continue;
      if (unit === 'imperial') { temp = (temp - 32) * 5 / 9; if (wind !== null) wind *= 0.44704; }
      const probability = num(item?.pop);
      const rain = num(item?.rain?.['3h']) ?? num(item?.rain?.['1h']) ?? 0;
      const key = `${Number(point.lat).toFixed(3)}|${Number(point.lon).toFixed(3)}|${Math.floor(at / 3600000)}`;
      const existing = rows.find(row => row.key === key && row.city === city);
      const entry = {
        key, city, lat:Number(point.lat), lon:Number(point.lon), targetAt:at,
        capturedAt:Date.now(), source:String(source || 'Weather Pro').slice(0,50),
        tempC:temp, windMs:wind, pop:probability === null ? null : clamp(probability,0,1),
        forecastPrecipMm:rain
      };
      if (existing) {
        if (Date.now() - Number(existing.capturedAt || 0) > 20 * 60000) { Object.assign(existing, entry); added++; }
      } else { rows.push(entry); added++; }
    }
    rows.sort((a,b) => Number(a.targetAt) - Number(b.targetAt));
    rows = rows.slice(-MAX_SNAPSHOTS);
    writeJson(SNAPSHOT_KEY, rows);
    text('wp25SnapshotCount', rows.length.toLocaleString('ru-RU'));
    text('wp25AccSnapshots', rows.length.toLocaleString('ru-RU'));
    if (added && $('wp25AccuracyStatus')) $('wp25AccuracyStatus').textContent = `Сохранено ${added} новых прогнозных точек для ${city}. Они будут проверены после наступления прогнозного времени.`;
    return added;
  }
  function captureForecastNow() {
    const count = snapshotForecast();
    if (!count) {
      text('wp25AccuracyStatus', 'Не удалось сохранить снимок: загрузите город и прогноз с координатами.');
      window.showNotification?.('Нет доступного прогноза для сохранения', true);
      return;
    }
    window.showNotification?.(`Сохранено прогнозных точек: ${count}`);
    renderAccuracySummary();
  }
  function installForecastCaptureHook() {
    if (window.__wp25GetWeatherWrapped || typeof window.getWeather !== 'function') return;
    const original = window.getWeather;
    window.getWeather = async function (...args) {
      const result = await original.apply(this, args);
      try { snapshotForecast(); updateHeader(); } catch (error) { console.warn('[WeatherPro/V25] Forecast snapshot failed', error); }
      return result;
    };
    window.__wp25GetWeatherWrapped = true;
  }

  function riskScore(row) {
    const p = num(row.prob) ?? 0;
    const mm = num(row.mm) ?? 0;
    const wind = num(row.wind) ?? 0;
    const cape = num(row.cape) ?? 0;
    const thunder = [95,96,99].includes(Number(row.code));
    return Math.round(clamp(p * .42 + Math.min(mm,12) * 2.8 + Math.min(wind,25) * 0.85 + (thunder ? 22 : 0) + Math.min(cape / 2000 * 13,13), 0, 100));
  }
  function riskLabel(score) {
    if (score >= 70) return ['Очень высокий', '#fb7185'];
    if (score >= 48) return ['Высокий', '#fbbf24'];
    if (score >= 25) return ['Умеренный', '#34d399'];
    return ['Низкий', '#60a5fa'];
  }
  function compass(lat, lon, centerLat, centerLon) {
    const dy = lat - centerLat, dx = (lon - centerLon) * Math.cos(centerLat * Math.PI / 180);
    const angle = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
    return ['С','СВ','В','ЮВ','Ю','ЮЗ','З','СЗ'][Math.round(angle / 45) % 8];
  }
  function updateLightning(center, lpiValue = null) {
    if (!center) return;
    const cape = num(center.cape), code = num(center.code), probability = num(center.prob), mm = num(center.mm);
    const thunder = [95,96,99].includes(code);
    let score = (cape === null ? 0 : Math.min(42, cape / 50)) + (thunder ? 32 : 0) + Math.min(15, (probability || 0) * .15) + Math.min(11, (mm || 0) * 2.2);
    score = Math.round(clamp(score,0,100));
    const label = score >= 70 ? 'Высокий модельный потенциал' : score >= 45 ? 'Повышенный модельный потенциал' : score >= 20 ? 'Низкий / умеренный потенциал' : 'Невысокий модельный потенциал';
    const ring = $('wp25LightningRing');
    if (ring) ring.style.setProperty('--score', `${score * 3.6}deg`);
    text('wp25LightningScore', score);
    text('wp25LightningLevel', label);
    text('wp25CapeValue', cape === null ? 'Нет данных' : `${Math.round(cape)} J/kg`);
    text('wp25LpiValue', lpiValue === null ? 'Нет данных для региона' : `${Number(lpiValue).toFixed(2)} J/kg`);
    text('wp25ThunderCode', code === null ? '—' : `${code}${thunder ? ' · грозовой код' : ''}`);
    text('wp25ThunderRain', probability === null ? '—' : `${Math.round(probability)}%`);
  }

  async function runStormScan() {
    if (scanBusy) return;
    const center = coords();
    if (!center) { text('wp25StormStatus','Сначала загрузите погоду для города, чтобы получить его координаты.'); return; }
    if (!window.L) { text('wp25StormStatus','Leaflet не загружен. Карта анализа недоступна.'); return; }
    scanBusy = true;
    const button = $('wp25StormScanBtn'); if (button) { button.disabled = true; button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Анализируем…'; }
    text('wp25StormStatus','Запрашиваем прогнозные параметры для 9 точек вокруг выбранного города…');
    try {
      initStormMap();
      const dLat = 0.16, dLon = 0.16 / Math.max(.35, Math.cos(center.lat * Math.PI / 180));
      const points = [];
      for (let y=-1; y<=1; y++) for (let x=-1; x<=1; x++) points.push({lat:clamp(center.lat + y*dLat,-89.5,89.5), lon:clamp(center.lon + x*dLon,-179.5,179.5)});
      const base = {
        latitude:points.map(p=>p.lat.toFixed(4)).join(','), longitude:points.map(p=>p.lon.toFixed(4)).join(','),
        hourly:'precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_direction_10m,cape',
        forecast_days:'1', timezone:'UTC', wind_speed_unit:'ms', precipitation_unit:'mm'
      };
      let payload;
      try { payload = await fetchJson('https://api.open-meteo.com/v1/forecast?' + new URLSearchParams(base)); }
      catch (firstError) {
        const fallback = {...base}; fallback.hourly = 'precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_direction_10m';
        payload = await fetchJson('https://api.open-meteo.com/v1/forecast?' + new URLSearchParams(fallback));
        console.warn('[WeatherPro/V25] CAPE unavailable; scanned without CAPE', firstError);
      }
      const series = Array.isArray(payload) ? payload : [payload];
      if (series.length !== points.length) throw new Error(`API вернул ${series.length} точек вместо ${points.length}`);
      let lpiPeak = null;
      try {
        const lpiParams = new URLSearchParams({latitude:center.lat,longitude:center.lon,minutely_15:'lightning_potential,cape',forecast_minutely_15:'24',timezone:'UTC'});
        const lpiData = await fetchJson('https://api.open-meteo.com/v1/forecast?' + lpiParams, 9000);
        const mins = lpiData.minutely_15 || {}, lpiTimes = mins.time || [];
        const lpiValues = lpiTimes.map((value,i)=>({at:Date.parse(value+'Z'),value:num(mins.lightning_potential?.[i])})).filter(x=>Number.isFinite(x.at)&&x.at>=Date.now()-15*60000&&x.at<=Date.now()+6*3600000&&x.value!==null);
        if (lpiValues.length) lpiPeak = Math.max(...lpiValues.map(x=>x.value));
      } catch (lpiError) { console.info('[WeatherPro/V25] 15-minute LPI not available for this region/model', lpiError); }
      const now = Date.now();
      const analyzed = series.map((entry,index) => {
        const hourly = entry?.hourly || {}, times = hourly.time || [];
        const indices = times.map((value,i)=>({i,at:Date.parse(value+'Z')})).filter(x=>Number.isFinite(x.at)&&x.at>=now-30*60000&&x.at<=now+6*3600000);
        const read = key => indices.map(x=>num(hourly[key]?.[x.i])).filter(v=>v!==null);
        const max = values => values.length ? Math.max(...values) : null;
        const rows = indices.map(x=>({
          prob:num(hourly.precipitation_probability?.[x.i]), mm:num(hourly.precipitation?.[x.i]),
          code:num(hourly.weather_code?.[x.i]), wind:num(hourly.wind_speed_10m?.[x.i]),
          windDir:num(hourly.wind_direction_10m?.[x.i]), cape:num(hourly.cape?.[x.i]), at:x.at
        }));
        const best = rows.reduce((a,b)=>!a||riskScore(b)>riskScore(a)?b:a,null) || {};
        const row = { ...points[index], prob:max(read('precipitation_probability')), mm:max(read('precipitation')), code:max(read('weather_code')), wind:max(read('wind_speed_10m')), cape:max(read('cape')), bestAt:best.at, windDir:best.windDir };
        row.score = riskScore(row); row.level = riskLabel(row.score);
        return row;
      });
      stormLayer?.clearLayers();
      analyzed.forEach((point,index)=>{
        const radius = 9500 + (point.score * 85);
        L.circle([point.lat,point.lon],{radius,color:point.level[1],weight:1.5,opacity:.9,fillColor:point.level[1],fillOpacity:.22}).bindPopup(
          `<strong>Модельная точка ${index+1}</strong><br>Оценка риска: ${point.level[0]} (${point.score}/100)<br>Осадки: ${point.prob==null?'—':Math.round(point.prob)+'%'} · до ${point.mm==null?'—':point.mm.toFixed(1)+' мм'}<br>Ветер: ${point.wind==null?'—':point.wind.toFixed(1)+' м/с'}<br>CAPE: ${point.cape==null?'нет данных':Math.round(point.cape)+' J/kg'}<br>Окно: ближайшие 6 часов`
        ).addTo(stormLayer);
      });
      // Modelled movement hint: compute the weighted centroid of high-risk grid nodes per forecast hour.
      // It is a forecast signal only, not radar-based storm-cell tracking.
      const track = [];
      const firstTimes = series[0]?.hourly?.time || [];
      firstTimes.forEach((time, timeIndex) => {
        const at = Date.parse(time + 'Z');
        if (!Number.isFinite(at) || at < now || at > now + 6 * 3600000) return;
        let weightSum=0, latSum=0, lonSum=0;
        series.forEach((entry, pointIndex) => {
          const h=entry.hourly||{}, row={
            prob:num(h.precipitation_probability?.[timeIndex]), mm:num(h.precipitation?.[timeIndex]),
            code:num(h.weather_code?.[timeIndex]), wind:num(h.wind_speed_10m?.[timeIndex]), cape:num(h.cape?.[timeIndex])
          };
          const score=riskScore(row);
          if(score>=25){const weight=score-18;weightSum+=weight;latSum+=points[pointIndex].lat*weight;lonSum+=points[pointIndex].lon*weight;}
        });
        if(weightSum>0)track.push({lat:latSum/weightSum,lon:lonSum/weightSum,at});
      });
      if(track.length>1){
        L.polyline(track.map(p=>[p.lat,p.lon]),{color:'#fb923c',weight:3,opacity:.9,dashArray:'6 7'}).bindPopup('Расчётное перемещение зоны повышенного погодного сигнала · модельный прогноз').addTo(stormLayer);
        L.circleMarker([track[track.length-1].lat,track[track.length-1].lon],{radius:5,color:'#fff',weight:1,fillColor:'#fb923c',fillOpacity:1}).bindPopup('Расчётная позиция сигнала к '+formatTime(track[track.length-1].at)).addTo(stormLayer);
      }
      const bounds = L.latLngBounds(analyzed.map(p=>[p.lat,p.lon])); stormMap.fitBounds(bounds,{padding:[22,22]});
      const strongest = analyzed.slice().sort((a,b)=>b.score-a.score)[0];
      updateLightning(analyzed.reduce((best,p)=>riskScore(p)>riskScore(best||{})?p:best,null), lpiPeak);
      const capeAvailable = analyzed.some(p=>p.cape!==null);
      text('wp25StormSubtitle', `${activeCity()} · 9 модельных точек · горизонт до 6 часов`);
      text('wp25StormStatus', `Наиболее выраженный прогнозный сигнал: сектор ${compass(strongest.lat,strongest.lon,center.lat,center.lon)} от центра, ${strongest.level[0].toLowerCase()} уровень (${strongest.score}/100). ${capeAvailable?'CAPE получен.':'CAPE недоступен в этом ответе.'} ${lpiPeak===null?'LPI недоступен для этой области/модели.':'Пик LPI: '+Number(lpiPeak).toFixed(2)+' J/kg.'} ${track.length>1?'Пунктир — расчётное смещение зоны сигнала по почасовому прогнозу.':'Сигнал движения по сетке недостаточно выражен.'} Это не обнаруженная радаром штормовая ячейка.`);
      $('wp25StormStatus')?.classList.toggle('warn', strongest.score>=48);
      $('wp25StormStatus')?.classList.toggle('good', strongest.score<25);
      window.__wp25LastStormScan = {at:Date.now(),city:activeCity(),points:analyzed,track,lpiPeak};
      window.wp15UpdateGlobeMarkers?.();
    } catch (error) {
      console.warn('[WeatherPro/V25] Storm scan failed',error);
      text('wp25StormStatus',`Не удалось выполнить скан: ${error.message}. Проверьте соединение и повторите запрос.`);
      $('wp25StormStatus')?.classList.add('warn');
    } finally {
      scanBusy = false;
      if (button) { button.disabled=false; button.innerHTML='<i class="fa-solid fa-crosshairs"></i> Сканировать район'; }
    }
  }

  function renderWarningsFromXml(xml) {
    initWarningMap();
    if (!warningLayer || !xml) return;
    warningLayer.clearLayers(); warningGeometryCount = 0;
    const elements = Array.from(xml.getElementsByTagName('*'));
    const polygonNodes = elements.filter(node => String(node.localName || node.nodeName).toLowerCase().split(':').pop() === 'polygon');
    for (const node of polygonNodes) {
      const raw = String(node.textContent || '').trim().replace(/\s+/g,' ');
      const values = raw.split(/[ ,]+/).map(Number).filter(Number.isFinite);
      if (values.length < 6 || values.length % 2 !== 0) continue;
      const latlngs = [];
      for (let i=0;i<values.length;i+=2) {
        const lat=values[i], lon=values[i+1];
        if (Math.abs(lat)>90 || Math.abs(lon)>180) { latlngs.length=0; break; }
        latlngs.push([lat,lon]);
      }
      if (latlngs.length < 3) continue;
      let parent=node.parentElement;
      while(parent && String(parent.localName).toLowerCase()!=='entry') parent=parent.parentElement;
      const title=parent?.getElementsByTagName('*') && Array.from(parent.getElementsByTagName('*')).find(x=>String(x.localName).toLowerCase()==='title')?.textContent?.trim() || 'Официальное предупреждение';
      L.polygon(latlngs,{color:'#f59e0b',weight:2,opacity:.9,fillColor:'#fbbf24',fillOpacity:.17}).bindPopup(`<strong>${esc(title)}</strong><br>Граница получена из Atom-ленты MeteoAlarm.`).addTo(warningLayer);
      warningGeometryCount++;
    }
    if (warningGeometryCount) {
      warningMap.fitBounds(warningLayer.getBounds(),{padding:[16,16],maxZoom:8});
      text('wp25WarningMapStatus',`На карте отображено геометрических областей: ${warningGeometryCount}. Контуры показаны только там, где они присутствуют в официальной ленте.`);
      $('wp25WarningMapStatus')?.classList.add('good');
    } else {
      text('wp25WarningMapStatus','В полученной Atom-ленте нет пригодных GeoRSS-полигонов. Список предупреждений остаётся доступен ниже и в Emergency Center.');
      $('wp25WarningMapStatus')?.classList.add('warn');
    }
  }
  window.wp25RenderMeteoAlarmGeometry = renderWarningsFromXml;

  async function refreshWarnings() {
    text('wp25WarningMapStatus','Обновляем официальную ленту MeteoAlarm…');
    initWarningMap();
    if (typeof window.wp6LoadEmergency === 'function') {
      try { await window.wp6LoadEmergency(); }
      catch (error) { console.warn('[WeatherPro/V25] Warning refresh error',error); }
    } else text('wp25WarningMapStatus','Модуль официальных предупреждений V24 недоступен. Откройте Emergency Center.');
    const source = $('wp6OfficialAlerts'), preview = $('wp25WarningFeedPreview');
    if (preview && source) preview.innerHTML = source.innerHTML || '<div class="wp25-empty">Лента не вернула записей.</div>';
    if (!warningGeometryCount && source?.textContent?.trim()) $('wp25WarningMapStatus')?.classList.add('warn');
    setTimeout(()=>warningMap?.invalidateSize(),160);
  }

  function renderQuality(items) {
    const box=$('wp25QualityList'); if(!box)return;
    box.innerHTML=items.map(item=>`<div class="wp25-quality-item"><div><strong>${esc(item.name)}</strong><small>${esc(item.detail)}</small></div><span class="wp25-quality-state ${esc(item.state)}">${esc(item.label)}</span></div>`).join('');
  }
  async function runDiagnostics() {
    if (diagnosticsBusy) return;
    diagnosticsBusy=true;
    text('wp25QualityList','Выполняем сетевые проверки…');
    const c=coords() || {lat:52.52,lon:13.405};
    const results=[];
    const test=async (name,url,parse,detail) => {
      const started=performance.now();
      try {
        const data=await fetchJson(url,9000);
        if (parse && !parse(data)) throw new Error('Ответ получен, но структура неполная');
        results.push({name,state:'ok',label:'ДОСТУПЕН',detail:`${detail} · ${Math.round(performance.now()-started)} мс`});
      } catch(error) {
        results.push({name,state:'bad',label:'НЕДОСТУПЕН',detail:`${detail}: ${error.message}`});
      }
    };
    try {
      const q=new URLSearchParams({latitude:c.lat,longitude:c.lon,current:'temperature_2m',timezone:'UTC'});
      const rain='https://api.rainviewer.com/public/weather-maps.json';
      const halfLat=0.12,halfLon=0.12/Math.max(.2,Math.cos(c.lat*Math.PI/180));
      const bbox=[c.lon-halfLon,c.lat-halfLat,c.lon+halfLon,c.lat+halfLat].map(v=>clamp(v,-180,180).toFixed(4)).join(',');
      const stationParams=new URLSearchParams({bbox,limit:'1',minimal:'true',format:'json'});
      await Promise.all([
        test('Open-Meteo Forecast','https://api.open-meteo.com/v1/forecast?'+q,d=>Number.isFinite(Number(d?.current?.temperature_2m)),'Проверка прогностического API'),
        test('RainViewer Radar metadata',rain,d=>!!d?.host&&Array.isArray(d?.radar?.past),'Проверка метаданных архивных радарных кадров'),
        test('openSenseMap Public Network','https://api.opensensemap.org/boxes?'+stationParams,d=>Array.isArray(d),'Проверка открытой сети метеодатчиков')
      ]);
      results.push({name:'Leaflet / картографический движок',state:window.L?'ok':'bad',label:window.L?'ЗАГРУЖЕН':'НЕТ',detail:window.L?'Библиотека карт доступна в этой вкладке.':'Leaflet не обнаружен; интерактивные карты не смогут инициализироваться.'});
      results.push({name:'Состояние сети браузера',state:navigator.onLine?'ok':'bad',label:navigator.onLine?'ONLINE':'OFFLINE',detail:navigator.onLine?'Браузер сообщает о подключении к сети; доступность отдельных API проверяется отдельно.':'Браузер сообщает об отсутствии сети.'});
      const w=currentWeather(), age=num(w?.dt)?Date.now()-Number(w.dt)*1000:null;
      const freshness=age===null?'Нет временной метки погодного пакета':age<90*60000?`Источник обновлялся около ${Math.max(0,Math.round(age/60000))} мин назад`:`Погодному пакету около ${Math.round(age/60000)} мин`;
      results.push({name:'Свежесть текущей погоды',state:age===null?'warn':age<90*60000?'ok':'warn',label:age===null?'НЕТ ДАННЫХ':age<90*60000?'СВЕЖИЕ':'УСТАРЕВАЮТ',detail:freshness});
      const source=window.wp15CurrentSource || 'Не указан';
      results.push({name:'Активный погодный источник',state:w?'ok':'warn',label:w?'ЗАГРУЖЕН':'ОЖИДАЕТ',detail:`${source}. Наличие ключа не подтверждает разрешения тарифа на конкретные карты.`});
      renderQuality(results);
    } finally { diagnosticsBusy=false; }
  }

  function renderAccuracySummary() {
    const rows=snapshots();
    text('wp25AccSnapshots',rows.length.toLocaleString('ru-RU'));
    text('wp25SnapshotCount',rows.length.toLocaleString('ru-RU'));
    const matured=rows.filter(row=>Number(row.targetAt)<Date.now()-8*3600000);
    text('wp25AccPairs', matured.length ? `${matured.length} готовы к сверке` : '—');
    if (!rows.length) text('wp25AccuracyStatus','Снимков пока нет. Они будут собираться при обновлении погодного прогноза или вручную.');
    else if (!matured.length) text('wp25AccuracyStatus',`Сохранено ${rows.length} точек. Для проверки дождитесь завершения прогнозного времени и ближайшего обновления исторического ряда ECMWF IFS (обновляется циклами примерно раз в 6 часов).`);
  }
  async function verifyAccuracy() {
    if (verifyBusy) return;
    const all=snapshots();
    if (!all.length) { text('wp25AccuracyStatus','Сначала сохраните прогноз, затем вернитесь к его проверке после наступления времени прогноза.'); return; }
    const matured=all.filter(row=>Number(row.targetAt)<Date.now()-8*3600000 && Number(row.targetAt)>Date.now()-10*86400000);
    if (!matured.length) { text('wp25AccuracyStatus','Пока нет достаточно старых прогнозных точек за последние 10 дней. Сохраните прогнозы и проверьте позже.'); return; }
    verifyBusy=true;
    const button=$('wp25VerifyBtn'); if(button){button.disabled=true;button.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> Сверяем…';}
    text('wp25AccuracyStatus','Запрашиваем исторический ряд ECMWF IFS и сопоставляем значения по часовым меткам UTC…');
    const groups=new Map();
    for (const row of matured) {
      if (!Number.isFinite(Number(row.lat))||!Number.isFinite(Number(row.lon))) continue;
      const date=isoDate(Number(row.targetAt));
      const key=`${Number(row.lat).toFixed(2)}|${Number(row.lon).toFixed(2)}|${date}`;
      if(!groups.has(key))groups.set(key,{lat:Number(row.lat),lon:Number(row.lon),date,rows:[]});
      groups.get(key).rows.push(row);
    }
    const selected=Array.from(groups.values()).sort((a,b)=>a.date.localeCompare(b.date)).slice(-8);
    let tempErrors=[],windErrors=[],brier=[],results=[],successGroups=0;
    try {
      for (const group of selected) {
        const params=new URLSearchParams({latitude:group.lat,longitude:group.lon,start_date:group.date,end_date:group.date,hourly:'temperature_2m,precipitation,wind_speed_10m',models:'ecmwf_ifs',timezone:'UTC',temperature_unit:'celsius',wind_speed_unit:'ms',precipitation_unit:'mm'});
        try {
          const archive=await fetchJson('https://archive-api.open-meteo.com/v1/archive?'+params,14000);
          const hourly=archive.hourly||{}, times=hourly.time||[];
          if(!times.length)throw new Error('Архив не вернул почасовые значения');
          let matched=0;
          for (const row of group.rows) {
            const target=isoHour(Number(row.targetAt));
            let index=times.indexOf(target.slice(0,16));
            if(index<0){const targetMs=Number(row.targetAt);let best=Infinity;times.forEach((t,i)=>{const d=Math.abs(Date.parse(t+'Z')-targetMs);if(d<best){best=d;index=i;}});if(best>45*60000)index=-1;}
            if(index<0)continue;
            const actualTemp=num(hourly.temperature_2m?.[index]),actualWind=num(hourly.wind_speed_10m?.[index]);
            const rainWindow=[-2,-1,0].map(offset=>num(hourly.precipitation?.[index+offset])).filter(v=>v!==null);
            const actualRain=rainWindow.length?rainWindow.reduce((a,b)=>a+b,0):null;
            if(actualTemp!==null&&num(row.tempC)!==null)tempErrors.push(Math.abs(actualTemp-Number(row.tempC)));
            if(actualWind!==null&&num(row.windMs)!==null)windErrors.push(Math.abs(actualWind-Number(row.windMs)));
            if(actualRain!==null&&num(row.pop)!==null){const observed=actualRain>=0.1?1:0; brier.push((Number(row.pop)-observed)**2);}
            matched++;
          }
          if(matched){successGroups++;results.push({date:group.date,city:group.rows[0]?.city||'Место',matched});}
        } catch(error) { results.push({date:group.date,city:group.rows[0]?.city||'Место',error:error.message}); }
      }
      const mean=arr=>arr.length?arr.reduce((a,b)=>a+b,0)/arr.length:null;
      const t=mean(tempErrors),w=mean(windErrors),b=mean(brier),pairs=Math.max(tempErrors.length,windErrors.length,brier.length);
      text('wp25AccPairs',pairs?pairs.toLocaleString('ru-RU'):'0');
      text('wp25AccTemp',t===null?'—':`${t.toFixed(2)} °C`);
      text('wp25AccWind',w===null?'—':`${w.toFixed(2)} м/с`);
      text('wp25AccBrier',b===null?'—':b.toFixed(3));
      const box=$('wp25AccuracyResults');
      if(box)box.innerHTML=results.map(row=>`<div class="wp25-result-row"><strong>${esc(row.city)} · ${esc(row.date)}</strong><span>${row.error?`Архив недоступен: ${esc(row.error)}`:`Сопоставлено: ${row.matched} ч.`}</span><span>${row.error?'': 'Источник: ECMWF IFS / Open-Meteo'}</span></div>`).join('') || '<div class="wp25-empty">Нет групп, которые удалось проверить.</div>';
      text('wp25AccuracyStatus',pairs?`Проверено групп: ${successGroups}/${selected.length}. Ошибки рассчитаны относительно исторического модельного ряда ECMWF IFS. Это не наземная метеостанция.`:'Архив не вернул совпадающих точек. Проверьте доступность ECMWF IFS или проверьте доступность после следующего 6-часового обновления ECMWF IFS.');
      if(!pairs)$('wp25AccuracyStatus')?.classList.add('warn');
    } finally {
      verifyBusy=false;
      if(button){button.disabled=false;button.innerHTML='<i class="fa-solid fa-chart-line"></i> Проверить архив';}
    }
  }

  function cleanStation(row) {
    if (!row || typeof row !== 'object') return null;
    const lat=num(row.lat),lon=num(row.lon),name=String(row.name||'').trim().slice(0,48);
    if (!name || lat===null || lon===null || Math.abs(lat)>90 || Math.abs(lon)>180) return null;
    const validValue=(key,min,max)=>{const v=num(row[key]);return v===null?null:clamp(v,min,max);};
    return {id:String(row.id||Date.now()+Math.random()).slice(0,80),name,city:String(row.city||'').slice(0,70),lat,lon,temp:validValue('temp',-90,65),humidity:validValue('humidity',0,100),pressure:validValue('pressure',800,1100),wind:validValue('wind',0,150),rain:validValue('rain',0,2000),createdAt:Number(row.createdAt)||Date.now()};
  }
  function renderStations() {
    const all=stations().map(cleanStation).filter(Boolean).slice(-MAX_STATIONS);
    const publicRows=Array.isArray(window.__wp25PublicStations)?window.__wp25PublicStations:[];
    initStationMap();
    stationLayer?.clearLayers();
    publicStationLayer?.clearLayers();
    const list=$('wp25StationList');
    if(list) list.innerHTML=all.length?all.slice().reverse().map((s,revIndex)=>{
      const index=all.length-1-revIndex;
      const readings=[s.temp===null?null:`${s.temp.toFixed(1)} °C`,s.humidity===null?null:`${Math.round(s.humidity)}% влажности`,s.pressure===null?null:`${Math.round(s.pressure)} гПа`,s.wind===null?null:`${s.wind.toFixed(1)} м/с`,s.rain===null?null:`${s.rain.toFixed(1)} мм`].filter(Boolean).join(' · ');
      return `<article class="wp25-station-item"><div><strong>${esc(s.name)}</strong><small>${esc(s.city||'Локальная станция')} · ${s.lat.toFixed(4)}, ${s.lon.toFixed(4)}<br>${esc(readings||'Измерения не введены')}<br>${formatTime(s.createdAt)}</small></div><button class="wp25-station-remove" type="button" aria-label="Удалить станцию" onclick="wp25RemoveStation(${index})"><i class="fa-solid fa-trash"></i></button></article>`;
    }).join(''):'<div class="wp25-empty">Локальных записей пока нет. Добавьте измерение или импортируйте JSON.</div>';
    all.forEach(s=>{
      if(!stationLayer)return;
      const readings=[s.temp===null?null:`Температура: ${s.temp.toFixed(1)} °C`,s.humidity===null?null:`Влажность: ${Math.round(s.humidity)}%`,s.pressure===null?null:`Давление: ${Math.round(s.pressure)} гПа`,s.wind===null?null:`Ветер: ${s.wind.toFixed(1)} м/с`,s.rain===null?null:`Осадки: ${s.rain.toFixed(1)} мм`].filter(Boolean).join('<br>');
      L.circleMarker([s.lat,s.lon],{radius:8,color:'#60a5fa',weight:2,fillColor:'#2563eb',fillOpacity:.8}).bindPopup(`<strong>${esc(s.name)}</strong><br>${esc(s.city)}<br>${readings?readings+'<br>':''}Локальная пользовательская запись · ${formatTime(s.createdAt)}`).addTo(stationLayer);
    });
    const publicList=$('wp25PublicStationList');
    if(publicList) publicList.innerHTML=publicRows.length?publicRows.slice(0,40).map(row=>{
      const readings=row.measurements.slice(0,4).map(m=>`${esc(m.title)}: ${esc(m.value)}${m.unit?' '+esc(m.unit):''}`).join(' · ');
      const parsedUpdated=Date.parse(row.updatedAt||'');
      const freshness=Number.isFinite(parsedUpdated)?formatTime(parsedUpdated):'время не указано';
      return `<article class="wp25-station-item"><div><strong>${esc(row.name)}</strong><small>openSenseMap · ${row.lat.toFixed(4)}, ${row.lon.toFixed(4)}<br>${readings||'Нет метеопоказаний'}<br>Последнее измерение: ${esc(freshness)}</small></div><span class="wp25-quality-state ${row.stale?'warn':'ok'}">${row.stale?'СТАРОЕ':'АКТУАЛЬНОЕ'}</span></article>`;
    }).join(''):'<div class="wp25-empty">Публичные станции ещё не загружены или поблизости нет станций с доступными метеопоказаниями.</div>';
    publicRows.forEach(row=>{
      if(!publicStationLayer)return;
      const readings=row.measurements.slice(0,5).map(m=>`${esc(m.title)}: ${esc(m.value)}${m.unit?' '+esc(m.unit):''}`).join('<br>');
      L.circleMarker([row.lat,row.lon],{radius:7,color:'#c084fc',weight:2,fillColor:'#9333ea',fillOpacity:.82}).bindPopup(`<strong>${esc(row.name)}</strong><br>${readings||'Метеопоказания недоступны'}<br>openSenseMap · ${esc(row.updatedAt||'время не указано')}${row.stale?'<br><b>Измерение устарело</b>':''}`).addTo(publicStationLayer);
    });
    const bounds=[...all.map(s=>[s.lat,s.lon]),...publicRows.map(s=>[s.lat,s.lon])];
    if(bounds.length>1&&stationMap)stationMap.fitBounds(L.latLngBounds(bounds),{padding:[24,24],maxZoom:10});
    else if(bounds.length===1&&stationMap)stationMap.setView(bounds[0],10);
    else if(stationMap&&coords()){const c=coords();stationMap.setView([c.lat,c.lon],9);}
    setTimeout(()=>stationMap?.invalidateSize(),120);
  }
  function publicStationFromBox(box) {
    const coordinates=box?.currentLocation?.coordinates;
    const lon=num(coordinates?.[0]),lat=num(coordinates?.[1]);
    if(lat===null||lon===null||Math.abs(lat)>90||Math.abs(lon)>180)return null;
    const sensors=Array.isArray(box.sensors)?box.sensors:[];
    const measurements=sensors.map(sensor=>{
      const measurement=sensor?.lastMeasurement;
      const value=num(measurement?.value);
      if(value===null)return null;
      const title=String(sensor.title||sensor.sensorType||'').trim();
      const norm=title.toLowerCase();
      const weatherLike=/(temp|temperatur|humidity|feuchte|humid|pressure|luftdruck|wind|regen|rain|precip|niederschlag)/i.test(norm);
      if(!weatherLike)return null;
      return {title,value:String(measurement.value),unit:String(sensor.unit||''),createdAt:measurement.createdAt||null};
    }).filter(Boolean);
    if(!measurements.length)return null;
    const stamps=measurements.map(m=>Date.parse(m.createdAt||'')).filter(Number.isFinite);
    const latest=stamps.length?new Date(Math.max(...stamps)).toISOString():box.lastMeasurementAt||box.updatedAt||null;
    const age=latest?Date.now()-Date.parse(latest):Infinity;
    return {id:String(box._id||''),name:String(box.name||'Открытая метеостанция').slice(0,90),lat,lon,measurements,updatedAt:latest,stale:!Number.isFinite(age)||age>6*3600000};
  }
  async function findPublicStations() {
    if(publicStationsBusy)return;
    const center=coords();
    if(!center){text('wp25PublicStationStatus','Сначала загрузите погоду для города, чтобы определить район поиска.');return;}
    publicStationsBusy=true;
    const button=document.querySelector('[onclick="wp25FindPublicStations()"]');
    if(button){button.disabled=true;button.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> Ищем…';}
    text('wp25PublicStationStatus','Ищем открытые уличные датчики в радиусе около 30 км через openSenseMap…');
    try{
      const dLat=30/111.32,dLon=30/(111.32*Math.max(.2,Math.cos(center.lat*Math.PI/180)));
      const bbox=[center.lon-dLon,center.lat-dLat,center.lon+dLon,center.lat+dLat].map(v=>clamp(v,-180,180).toFixed(5)).join(',');
      const params=new URLSearchParams({bbox,full:'true',exposure:'outdoor',limit:'100',format:'json'});
      const payload=await fetchJson('https://api.opensensemap.org/boxes?'+params,18000);
      if(!Array.isArray(payload))throw new Error('API вернул неожиданный формат');
      const found=payload.map(publicStationFromBox).filter(Boolean).sort((a,b)=>(Date.parse(b.updatedAt||'')||0)-(Date.parse(a.updatedAt||'')||0)).slice(0,100);
      window.__wp25PublicStations=found;
      renderStations();
      text('wp25PublicStationStatus',found.length?`Получено публичных станций с метеопоказаниями: ${found.length}. Фиолетовые маркеры — openSenseMap; записи пользователей остаются отдельным слоем.`:'В заданном радиусе API не вернул публичных станций с доступными метеопоказаниями. Попробуйте увеличить радиус позже или проверить другой город.');
      $('wp25PublicStationStatus')?.classList.toggle('good',found.length>0);
      $('wp25PublicStationStatus')?.classList.toggle('warn',found.length===0);
      window.wp15UpdateGlobeMarkers?.();
    }catch(error){
      console.warn('[WeatherPro/V25] openSenseMap lookup failed',error);
      text('wp25PublicStationStatus',`Не удалось получить публичные станции: ${error.message}. Проверьте соединение или доступность API; ваши локальные измерения не затронуты.`);
      $('wp25PublicStationStatus')?.classList.remove('good');
      $('wp25PublicStationStatus')?.classList.add('warn');
    }finally{
      publicStationsBusy=false;
      if(button){button.disabled=false;button.innerHTML='<i class="fa-solid fa-satellite-dish"></i> Найти публичные';}
    }
  }
  function addStation(event) {
    event?.preventDefault?.();
    const row=cleanStation({id:`station-${Date.now()}`,name:$('wp25StationName')?.value,city:$('wp25StationCity')?.value,lat:$('wp25StationLat')?.value,lon:$('wp25StationLon')?.value,temp:$('wp25StationTemp')?.value,humidity:$('wp25StationHumidity')?.value,pressure:$('wp25StationPressure')?.value,wind:$('wp25StationWind')?.value,rain:$('wp25StationRain')?.value,createdAt:Date.now()});
    if(!row){window.showNotification?.('Проверьте название и координаты станции',true);return;}
    const all=stations().map(cleanStation).filter(Boolean);all.push(row);
    if(!writeJson(STATION_KEY,all.slice(-MAX_STATIONS))){window.showNotification?.('Не удалось сохранить станцию в локальном хранилище',true);return;}
    $('wp25StationForm')?.reset();renderStations();window.wp15UpdateGlobeMarkers?.();window.showNotification?.('Локальное измерение сохранено');
  }
  function removeStation(index) {
    const all=stations(); if(!Number.isInteger(index)||index<0||index>=all.length)return;
    all.splice(index,1);writeJson(STATION_KEY,all);renderStations();window.wp15UpdateGlobeMarkers?.();
  }
  function exportStations() {
    const data=stations().map(cleanStation).filter(Boolean);
    const blob=new Blob([JSON.stringify({format:'WeatherProLocalStations',version:1,exportedAt:new Date().toISOString(),stations:data},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='weather-pro-local-stations.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);
  }
  function importStations(event) {
    const file=event?.target?.files?.[0]; if(!file)return;
    const reader=new FileReader();
    reader.onload=()=>{
      try {
        const parsed=JSON.parse(String(reader.result||''));
        const imported=Array.isArray(parsed)?parsed:parsed.stations;
        if(!Array.isArray(imported))throw new Error('В файле нет массива stations');
        const valid=imported.map(cleanStation).filter(Boolean);
        if(!valid.length)throw new Error('В файле нет пригодных записей с координатами');
        const merged=stations().map(cleanStation).filter(Boolean);
        const seen=new Set(merged.map(s=>s.id));
        valid.forEach(s=>{if(!seen.has(s.id)){merged.push(s);seen.add(s.id);}});
        if(!writeJson(STATION_KEY,merged.slice(-MAX_STATIONS)))throw new Error('Локальное хранилище недоступно');
        renderStations();window.wp15UpdateGlobeMarkers?.();window.showNotification?.(`Импортировано станций: ${valid.length}`);
      } catch(error){window.showNotification?.(`Импорт не выполнен: ${error.message}`,true);}
      finally {if(event.target)event.target.value='';}
    };
    reader.onerror=()=>window.showNotification?.('Не удалось прочитать файл',true);
    reader.readAsText(file);
  }

  function renderRouteReview(route) {
    const box=$('wp25RouteReview'); if(!box||!route||!Array.isArray(route.weatherPoints))return;
    const pts=route.weatherPoints.filter(p=>p.available);
    if(!pts.length){box.hidden=false;box.innerHTML='<h3>Weather Route Intelligence</h3><p>Погодных данных для контрольных точек недостаточно, поэтому общий индекс не рассчитан.</p>';return;}
    const scores=pts.map(p=>{
      let score=0;
      score+=Math.min(35,(num(p.rain)||0)*.35);
      score+=Math.min(30,Math.max(0,(num(p.wind)||0)-5)*2.1);
      if(Number(p.code)>=95)score+=28;
      if(Number(p.temp)<=0&&(num(p.mm)||0)>=.5)score+=18;
      if(Number(p.code)>=71&&Number(p.code)<=77)score+=10;
      return clamp(score,0,100);
    });
    const average=scores.reduce((a,b)=>a+b,0)/scores.length,worst=Math.max(...scores);
    const label=worst>=65?'Повышенный погодный риск':worst>=38?'Умеренный погодный риск':'Низкий модельный риск';
    const worstPoint=pts[scores.indexOf(worst)] || pts[0];
    box.hidden=false;
    box.innerHTML=`<h3><i class="fa-solid fa-route"></i> Weather Route Intelligence</h3><div class="wp25-route-score"><strong>${Math.round(average)}/100</strong><span>средний расчётный индекс · пик ${Math.round(worst)}/100</span></div><p><b>${esc(label)}.</b> Наиболее выраженный сигнал: ${esc(worstPoint.label||'контрольная точка')}. Расчёт основан на прогнозе в ${pts.length} точках маршрута, не на дорожных датчиках. Проверьте официальный дорожный трафик и предупреждения.</p>`;
  }

  // The independent 3D Earth globe receives forecast-risk markers and local-station markers.
  // These are point signals from model/station records, not a raster radar overlay.
  function disposeGroup(group) {
    if (!group) return;
    group.traverse?.(node => {
      if (node.geometry && typeof node.geometry.dispose === 'function') node.geometry.dispose();
      if (node.material) {
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        materials.forEach(material => material?.dispose?.());
      }
    });
    group.clear?.();
  }
  function globePosition(THREE, lat, lon, radius) {
    const a=lat*Math.PI/180,b=lon*Math.PI/180;
    return new THREE.Vector3(-radius*Math.cos(a)*Math.sin(b),radius*Math.sin(a),radius*Math.cos(a)*Math.cos(b));
  }
  function renderGlobeSignals() {
    let sceneRef=null;
    try { sceneRef=typeof wp15Scene!=='undefined'?wp15Scene:null; } catch (_) {}
    if (!sceneRef?.THREE || !sceneRef.spin) { window.wp026RenderGlobeMarkers?.(); return; }
    const THREE=sceneRef.THREE;
    if (!sceneRef.wp25WeatherGroup) {
      sceneRef.wp25WeatherGroup=new THREE.Group();
      sceneRef.wp25WeatherGroup.name='WeatherProV25Signals';
      sceneRef.spin.add(sceneRef.wp25WeatherGroup);
    }
    const root=sceneRef.wp25WeatherGroup;
    disposeGroup(root);
    const riskEnabled=$('wp25GlobeRiskToggle')?.checked!==false;
    const stationsEnabled=$('wp25GlobeStationToggle')?.checked!==false;
    const scan=window.__wp25LastStormScan;
    const scanMatchesCity=!!scan && String(scan.city||'')===String(activeCity()||'');
    if (riskEnabled && scanMatchesCity && Array.isArray(scan.points)) {
      const colorFor=score=>score>=65?0xfb7185:score>=42?0xfbbf24:score>=22?0x34d399:0x60a5fa;
      scan.points.slice(0,12).forEach(point=>{
        const lat=num(point.lat),lon=num(point.lon),score=num(point.score);
        if(lat===null||lon===null||score===null)return;
        const color=colorFor(score),pos=globePosition(THREE,lat,lon,2.055);
        const dot=new THREE.Mesh(new THREE.SphereGeometry(.018+Math.min(score,100)*.00016,10,8),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.94}));
        dot.position.copy(pos);root.add(dot);
        if(score>=42){
          const ring=new THREE.Mesh(new THREE.TorusGeometry(.035+score*.00035,.004,4,22),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.7}));
          ring.position.copy(pos.clone().multiplyScalar(1.002));
          ring.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),pos.clone().normalize());
          root.add(ring);
        }
      });
      const track=Array.isArray(scan.track)?scan.track.filter(p=>num(p.lat)!==null&&num(p.lon)!==null):[];
      if(track.length>1){
        const vertices=track.map(p=>globePosition(THREE,Number(p.lat),Number(p.lon),2.062));
        const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(vertices),new THREE.LineBasicMaterial({color:0xfb923c,transparent:true,opacity:.88}));
        root.add(line);
      }
    }
    if (stationsEnabled) {
      const localRows=stations().map(cleanStation).filter(Boolean).slice(-80).map(station=>({...station,public:false}));
      const publicRows=(Array.isArray(window.__wp25PublicStations)?window.__wp25PublicStations:[]).slice(-80).map(station=>({...station,public:true}));
      [...localRows,...publicRows].forEach(station=>{
        const pos=globePosition(THREE,station.lat,station.lon,2.068);
        const color=station.public?0xc084fc:0x5eead4;
        const dot=new THREE.Mesh(new THREE.SphereGeometry(.018,10,8),new THREE.MeshBasicMaterial({color}));
        dot.position.copy(pos);root.add(dot);
        const ring=new THREE.Mesh(new THREE.TorusGeometry(.035,.004,4,20),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.8}));
        ring.position.copy(pos.clone().multiplyScalar(1.001));
        ring.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),pos.clone().normalize());
        root.add(ring);
      });
    }
  }
  function installGlobeOverlayHook() {
    if (window.__wp25GlobeOverlayWrapped || typeof window.wp15UpdateGlobeMarkers!=='function') return;
    const original=window.wp15UpdateGlobeMarkers;
    window.wp15UpdateGlobeMarkers=function(...args){
      const result=original.apply(this,args);
      renderGlobeSignals();
      return result;
    };
    window.__wp25GlobeOverlayWrapped=true;
    renderGlobeSignals();
  }
  installGlobeOverlayHook();
  document.addEventListener('DOMContentLoaded',installGlobeOverlayHook,{once:true});
  window.addEventListener('wp25:storm-scan-updated',renderGlobeSignals);

  function open3DRadar() {
    window.__wp25PendingRadar = true;
    if (typeof window.showPage==='function') window.showPage('map');
    if (typeof window.setLayerByName==='function') {
      try { window.initRadar?.(); window.setLayerByName('radar'); } catch(error) { console.warn('[WeatherPro/V25] 2D radar layer failed',error); }
      document.querySelectorAll('.layer-btn').forEach(button=>button.classList.toggle('active',button.dataset.layer==='radar'));
    }
    if (typeof window.wp13Open3DMap==='function') window.wp13Open3DMap();
    setTimeout(()=>window.wp13Sync3DWeatherLayer?.('radar'),850);
    setTimeout(()=>window.wp13Sync3DWeatherLayer?.('radar'),1500);
  }

  function onOpen() {
    updateHeader();
    renderAccuracySummary();
    renderStations();
    initStormMap(); initWarningMap();
    setTimeout(()=>{stormMap?.invalidateSize();warningMap?.invalidateSize();stationMap?.invalidateSize();},220);
    if (!warningGeometryCount) refreshWarnings();
    snapshotForecast();
    installForecastCaptureHook();
  }

  window.wp25OnOpen = onOpen;
  window.wp25RunStormScan = runStormScan;
  window.wp25RefreshWarnings = refreshWarnings;
  window.wp25RunDiagnostics = runDiagnostics;
  window.wp25CaptureForecastNow = captureForecastNow;
  window.wp25VerifyAccuracy = verifyAccuracy;
  window.wp25AddStation = addStation;
  window.wp25RemoveStation = removeStation;
  window.wp25ExportStations = exportStations;
  window.wp25ImportStations = importStations;
  window.wp25FindPublicStations = findPublicStations;
  window.wp25Open3DRadar = open3DRadar;
  window.wp25RenderRouteReview = renderRouteReview;

  document.addEventListener('DOMContentLoaded', () => {
    updateHeader();
    renderAccuracySummary();
    renderStations();
    installForecastCaptureHook();
    window.addEventListener('online',updateHeader);
    window.addEventListener('offline',updateHeader);
    // Capture already-restored cache data when this module starts.
    setTimeout(()=>{snapshotForecast();updateHeader();},900);
  });
  // The app loads scripts at the end of body, after DOMContentLoaded may already have fired.
  updateHeader();
  renderAccuracySummary();
  renderStations();
  installForecastCaptureHook();
  setTimeout(()=>{snapshotForecast();updateHeader();},900);
})();
