/* Weather Pro v0.027 — functional app preferences and diagnostics. */
(() => {
  'use strict';
  const KEY='weatherpro_v0026_app_settings';
  const $=id=>document.getElementById(id);
  const DEFAULTS={startPage:'home',rememberMapLayer:true,autoRefresh:false,refreshMinutes:30,quietHours:false,quietStart:'22:00',quietEnd:'07:00',severeOnly:false,fontScale:'normal',highContrast:false,keepAwake:false,pauseWhenHidden:true,autoBatterySaver:false,batteryThreshold:20,pause3DOffscreen:true,autoRestoreAfterNetwork:true};
  const ALLOWED_LAYERS=['none','radar','precipitation_new','clouds_new','temp_new','wind_new','pressure_new'];
  let cfg={...DEFAULTS},refreshTimer=0,wakeLock=null,refreshBusy=false,batteryApi=null,batteryUpdate=null;
  const status=(msg,ok=null)=>{const n=$('wp026SettingsStatus');if(n){n.textContent=msg;n.classList.toggle('good',ok===true);n.classList.toggle('bad',ok===false);}};
  function read(){try{const raw=JSON.parse(localStorage.getItem(KEY)||'{}');cfg={...DEFAULTS,...(raw&&typeof raw==='object'?raw:{})};}catch(_){cfg={...DEFAULTS};}
    if(!['home','map','globe','planet','stats','worldhub'].includes(cfg.startPage))cfg.startPage='home';
    if(![15,30,60].includes(Number(cfg.refreshMinutes)))cfg.refreshMinutes=30;
    if(!['normal','large','xlarge'].includes(cfg.fontScale))cfg.fontScale='normal';
    for(const k of ['rememberMapLayer','autoRefresh','quietHours','severeOnly','highContrast','keepAwake','pauseWhenHidden','autoBatterySaver','pause3DOffscreen','autoRestoreAfterNetwork'])cfg[k]=cfg[k]===true;
    if(![15,20,25,30].includes(Number(cfg.batteryThreshold)))cfg.batteryThreshold=20;
    for(const k of ['quietStart','quietEnd'])if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(cfg[k])))cfg[k]=DEFAULTS[k];
  }
  function write(){try{localStorage.setItem(KEY,JSON.stringify(cfg));return true;}catch(e){console.warn('[WeatherPro/v0.027] settings save',e);status('Не удалось сохранить локальные настройки. Возможно, хранилище переполнено.',false);return false;}}
  function sync(){
    const values={wp026StartPage:cfg.startPage,wp026RefreshMinutes:String(cfg.refreshMinutes),wp026QuietStart:cfg.quietStart,wp026QuietEnd:cfg.quietEnd,wp026FontScale:cfg.fontScale};
    Object.entries(values).forEach(([id,v])=>{if($(id))$(id).value=String(v);});
    if($('wp026BatteryThreshold'))$('wp026BatteryThreshold').value=String(cfg.batteryThreshold);
    const checks={wp026RememberMapLayer:cfg.rememberMapLayer,wp026AutoRefresh:cfg.autoRefresh,wp026QuietHours:cfg.quietHours,wp026SevereOnly:cfg.severeOnly,wp026HighContrast:cfg.highContrast,wp026KeepAwake:cfg.keepAwake,wp026PauseHidden:cfg.pauseWhenHidden,wp026AutoBatterySaver:cfg.autoBatterySaver,wp026Pause3DOffscreen:cfg.pause3DOffscreen,wp026AutoRestoreNetwork:cfg.autoRestoreAfterNetwork};
    Object.entries(checks).forEach(([id,v])=>{if($(id))$(id).checked=!!v;});
  }
  function applyAppearance(){
    const root=document.documentElement;root.classList.toggle('wp026-high-contrast',cfg.highContrast);
    root.classList.toggle('wp026-font-large',cfg.fontScale==='large');root.classList.toggle('wp026-font-xlarge',cfg.fontScale==='xlarge');
  }
  function inQuietHours(){if(!cfg.quietHours)return false;const now=new Date(),current=now.getHours()*60+now.getMinutes();const parse=s=>{const [h,m]=String(s).split(':').map(Number);return h*60+m;};const start=parse(cfg.quietStart),end=parse(cfg.quietEnd);return start===end?true:(start<end?current>=start&&current<end:current>=start||current<end);}
  function installNotificationRules(){
    if(window.__wp026NotificationRules||typeof window.wp70NotifyFromEvents!=='function')return;
    const original=window.wp70NotifyFromEvents;
    window.wp70NotifyFromEvents=function(events){
      if(!Array.isArray(events)||!events.length)return;
      let rows=events;
      if(cfg.severeOnly)rows=rows.filter(x=>Number(x?.score)>=80);
      if(inQuietHours())rows=rows.filter(x=>Number(x?.score)>=95);
      if(!rows.length)return;
      return original.call(this,rows);
    };
    window.__wp026NotificationRules=true;
  }
  function scheduleRefresh(){clearInterval(refreshTimer);refreshTimer=0;if(!cfg.autoRefresh)return;refreshTimer=setInterval(async()=>{
      if(refreshBusy||!navigator.onLine||(cfg.pauseWhenHidden&&document.hidden))return;
      if(typeof window.wp026RefreshCurrentWeather!=='function')return;
      refreshBusy=true;try{await window.wp026RefreshCurrentWeather();}catch(e){console.warn('[WeatherPro/v0.027] auto refresh',e);}finally{refreshBusy=false;}
    },Number(cfg.refreshMinutes)*60000);
  }
  async function setWakeLock(enabled){
    cfg.keepAwake=!!enabled;
    if(!cfg.keepAwake){try{await wakeLock?.release?.();}catch(_){}wakeLock=null;return;}
    if(!('wakeLock'in navigator)){status('Этот браузер не поддерживает удержание экрана включённым.',false);cfg.keepAwake=false;sync();write();return;}
    try{wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>{wakeLock=null;});status('Экран будет оставаться включённым, пока приложение активно.',true);}
    catch(e){cfg.keepAwake=false;sync();write();status('Не удалось включить удержание экрана: '+(e.message||e),false);}
  }
  function save(){
    cfg.startPage=$('wp026StartPage')?.value||'home';cfg.rememberMapLayer=!!$('wp026RememberMapLayer')?.checked;cfg.autoRefresh=!!$('wp026AutoRefresh')?.checked;cfg.refreshMinutes=Number($('wp026RefreshMinutes')?.value||30);
    cfg.quietHours=!!$('wp026QuietHours')?.checked;cfg.quietStart=$('wp026QuietStart')?.value||'22:00';cfg.quietEnd=$('wp026QuietEnd')?.value||'07:00';cfg.severeOnly=!!$('wp026SevereOnly')?.checked;cfg.fontScale=$('wp026FontScale')?.value||'normal';cfg.highContrast=!!$('wp026HighContrast')?.checked;cfg.pauseWhenHidden=$('wp026PauseHidden')?.checked!==false;
    const wantWake=!!$('wp026KeepAwake')?.checked;cfg.keepAwake=wantWake;cfg.autoBatterySaver=!!$('wp026AutoBatterySaver')?.checked;cfg.batteryThreshold=Number($('wp026BatteryThreshold')?.value||20);cfg.pause3DOffscreen=$('wp026Pause3DOffscreen')?.checked!==false;cfg.autoRestoreAfterNetwork=$('wp026AutoRestoreNetwork')?.checked!==false;window.WP026_SETTINGS=cfg;write();applyAppearance();scheduleRefresh();installNotificationRules();window.wp026SetGlobeBackgroundPause?.(cfg.pause3DOffscreen);if(wantWake&&!wakeLock)setWakeLock(true);else if(!wantWake&&wakeLock)setWakeLock(false);refreshBatteryPolicy();
    status('Дополнительные настройки сохранены на этом устройстве.',true);
  }
  async function initBatteryWatcher(){
    if(typeof navigator.getBattery!=='function'){window.__WP026_BATTERY_LOW=false;if(cfg.autoBatterySaver)status('Автоэкономия батареи недоступна: браузер не предоставляет Battery API.',false);return;}
    try{batteryApi=await navigator.getBattery();batteryUpdate=refreshBatteryPolicy;batteryApi.addEventListener('levelchange',batteryUpdate);batteryApi.addEventListener('chargingchange',batteryUpdate);refreshBatteryPolicy();}
    catch(e){window.__WP026_BATTERY_LOW=false;if(cfg.autoBatterySaver)status('Не удалось прочитать уровень заряда: '+(e.message||e),false);}
  }
  function refreshBatteryPolicy(){
    const low=!!(cfg.autoBatterySaver&&batteryApi&&!batteryApi.charging&&Number(batteryApi.level)<=Number(cfg.batteryThreshold||20)/100);
    const previous=!!window.__WP026_BATTERY_LOW;window.__WP026_BATTERY_LOW=low;
    if(low!==previous&&window.wp15Scene?.active){Promise.resolve(window.wp15RecreateGlobe?.()).catch(e=>console.warn('[WeatherPro/v0.027] GPU quality refresh',e));}
    if(cfg.autoBatterySaver&&!batteryApi)status('Автоэкономия включена, но уровень батареи скрыт браузером.');
    else if(low)status(`Низкий заряд (${Math.round(batteryApi.level*100)}%). Для 3D включён экономный профиль GPU.`,true);
    else if(cfg.autoBatterySaver&&batteryApi)status(`Автоэкономия активна. Перейдёт в Eco ниже ${cfg.batteryThreshold}% при работе от батареи.`,true);
  }
  function resetAppSettings(){
    if(!window.confirm('Сбросить дополнительные настройки v0.027 к значениям по умолчанию? Аккаунт, Firebase, чаты и погодные данные не будут удалены.'))return;
    cfg={...DEFAULTS};window.WP026_SETTINGS=cfg;write();sync();applyAppearance();scheduleRefresh();installNotificationRules();
    try{localStorage.removeItem('wp026_last_map_layer');}catch(_){}
    window.wp026SetGlobeBackgroundPause?.(cfg.pause3DOffscreen);
    if(wakeLock)setWakeLock(false);
    refreshBatteryPolicy();
    status('Дополнительные настройки сброшены. Аккаунт, Firebase, чаты и пользовательские данные не затронуты.',true);
  }
  function bindMapMemory(){
    if(window.__wp026MapMemoryWrapped||typeof window.setLayerByName!=='function')return;
    const original=window.setLayerByName;
    window.setLayerByName=function(layer){const result=original.apply(this,arguments);if(cfg.rememberMapLayer&&ALLOWED_LAYERS.includes(String(layer))){try{localStorage.setItem('wp026_last_map_layer',String(layer));}catch(_){}}return result;};
    window.__wp026MapMemoryWrapped=true;
  }
  function restoreMapLayer(){if(!cfg.rememberMapLayer)return;let layer='';try{layer=localStorage.getItem('wp026_last_map_layer')||'';}catch(_){}if(!ALLOWED_LAYERS.includes(layer))return;try{window.setLayerByName?.(layer);document.querySelectorAll('.layer-btn').forEach(b=>b.classList.toggle('active',b.dataset.layer===layer));document.querySelectorAll('.wp16-map-mode[data-wp16-map]').forEach(b=>b.classList.toggle('active',b.dataset.wp16Map===layer));}catch(e){console.warn('[WeatherPro/v0.027] restore map layer',e);}}
  function installPageHooks(){
    if(typeof window.showPage==='function'&&!window.__wp026PageHook){const original=window.showPage;window.showPage=function(id){const result=original.apply(this,arguments);if(id==='map')setTimeout(restoreMapLayer,420);if(id==='globe')setTimeout(()=>window.wp15StartGlobe?.(),120);return result;};window.__wp026PageHook=true;}
  }
  function testWebGL2Shaders(gl){
    const sources=[[gl.VERTEX_SHADER,'#version 300 es\nprecision highp float; in vec2 p; void main(){gl_Position=vec4(p,0.0,1.0); }'],[gl.FRAGMENT_SHADER,'#version 300 es\nprecision highp float; out vec4 c; void main(){c=vec4(0.1,0.4,0.8,1.0);}']];const shaders=[];
    try{for(const [type,source] of sources){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh)||'GLSL compile failed');shaders.push(sh);}const program=gl.createProgram();shaders.forEach(sh=>gl.attachShader(program,sh));gl.linkProgram(program);const ok=gl.getProgramParameter(program,gl.LINK_STATUS);const detail=gl.getProgramInfoLog(program)||'';gl.deleteProgram(program);if(!ok)throw new Error(detail||'GLSL link failed');return {ok:true};}
    finally{shaders.forEach(sh=>{try{gl.deleteShader(sh);}catch(_){}});}
  }
  async function runSystemCheck(){
    const rows=[];let gl=window.wp15Scene?.gl||null,owned=false;
    try{if(gl?.isContextLost?.())gl=null;if(!gl){const c=document.createElement('canvas');gl=c.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'low-power'});owned=!!gl;}rows.push(['WebGL 2',gl?'Доступен':'Недоступен',!!gl]);if(gl){rows.push(['GPU',String(gl.getParameter(gl.RENDERER)||'Браузерный GPU'),true]);rows.push(['Максимальная текстура',String(gl.getParameter(gl.MAX_TEXTURE_SIZE))+' px',true]);rows.push(['Вершинные атрибуты',String(gl.getParameter(gl.MAX_VERTEX_ATTRIBS)),true]);try{const shader=testWebGL2Shaders(gl);rows.push(['GLSL ES 3.00','Компиляция и линковка прошли',shader.ok]);}catch(e){rows.push(['GLSL ES 3.00',e.message,false]);}if(owned)gl.getExtension('WEBGL_lose_context')?.loseContext();}}catch(e){rows.push(['WebGL 2',e.message,false]);}
    rows.push(['Сеть',navigator.onLine?'Подключена':'Нет подключения',navigator.onLine]);
    try{const regs='serviceWorker'in navigator?await navigator.serviceWorker.getRegistrations():[];rows.push(['Service Worker',regs.length?`Зарегистрирован (${regs.length})`:'Не зарегистрирован',regs.length>0]);}catch(e){rows.push(['Service Worker',e.message,false]);}
    try{const q=await navigator.storage?.estimate?.();rows.push(['Хранилище',q?`${(q.usage/1048576).toFixed(1)} МБ использовано из ${(q.quota/1048576).toFixed(0)} МБ`:'API недоступен',!!q]);}catch(e){rows.push(['Хранилище',e.message,false]);}
    try{localStorage.setItem('__wp026_test','1');localStorage.removeItem('__wp026_test');rows.push(['Локальные настройки','Чтение и запись доступны',true]);}catch(e){rows.push(['Локальные настройки',e.message,false]);}
    const appChecks=[['Навигация',typeof window.showPage==='function'],['Погодный загрузчик',typeof window.getWeather==='function'],['Погодная карта',typeof window.setLayerByName==='function'],['Нативный 3D-движок',typeof window.wp15StartGlobe==='function'],['Глубокий аудит источников',typeof window.wp6RunDiagnostics==='function']];
    appChecks.forEach(([name,ok])=>rows.push([name,ok?'Модуль загружен':'Функция не найдена',ok]));
    let firebaseReady=false;try{firebaseReady=typeof fbReady!=='undefined'&&!!fbReady&&typeof fbDb!=='undefined'&&!!fbDb&&typeof fbAuth!=='undefined'&&!!fbAuth;}catch(_){}rows.push(['Firebase',firebaseReady?'Клиент Auth / Firestore готов':'Клиент не инициализирован',firebaseReady]);
    const globeActive=!!window.wp15Scene?.active;rows.push(['3D-глобус',globeActive?'Native WebGL 2 запущен':(gl?'WebGL 2 доступен, откройте страницу 3D-планеты':'Будет использован 2D-резерв, WebGL 2 недоступен'),globeActive?true:(gl?null:false)]);
    const report=rows.map(x=>`${x[2]===true?'OK':x[2]===null?'INFO':'CHECK'} · ${x[0]}: ${x[1]}`).join('\n');const box=$('wp026Diagnostics');if(box)box.textContent=report;const failed=rows.some(x=>x[2]===false);status(failed?'Проверка завершена: есть пункты, требующие внимания.':'Проверка завершена. Ошибок в доступных проверках не обнаружено.',!failed);window.__wp026LastDiagnostic=report;return report;
  }
  async function updateApp(){
    if(!('serviceWorker'in navigator)){status('Service Worker не поддерживается этим браузером.',false);return;}
    status('Проверяем наличие новой версии…');
    try{
      const reg=await navigator.serviceWorker.getRegistration();
      if(!reg){status('Service Worker ещё не зарегистрирован. Обновите страницу через HTTPS.',false);return;}
      let foundResolve;
      const foundPromise=new Promise(resolve=>{foundResolve=resolve;});
      const onFound=()=>foundResolve(reg.installing||null);
      reg.addEventListener('updatefound',onFound,{once:true});
      await reg.update();
      let worker=reg.waiting||reg.installing;
      if(!worker)worker=await Promise.race([foundPromise,new Promise(resolve=>setTimeout(()=>resolve(null),3000))]);
      reg.removeEventListener('updatefound',onFound);
      worker=reg.waiting||reg.installing||worker;
      if(worker&&worker.state!=='installed'){
        status('Новая версия загружается…');
        await new Promise(resolve=>{
          let done=false;const finish=()=>{if(done)return;done=true;worker.removeEventListener('statechange',check);resolve();};
          const check=()=>{if(['installed','activated','redundant'].includes(worker.state))finish();};
          worker.addEventListener('statechange',check);check();setTimeout(finish,15000);
        });
      }
      if(reg.waiting){
        status('Новая версия готова. Применяем обновление…',true);
        let changed=false;
        navigator.serviceWorker.addEventListener('controllerchange',()=>{changed=true;location.reload();},{once:true});
        reg.waiting.postMessage({type:'SKIP_WAITING'});
        setTimeout(()=>{if(!changed)status('Новая версия активируется. Перезагрузите страницу вручную, если она не обновилась.',true);},6000);
      }else status('Проверка выполнена. Ожидающих обновлений нет. Если файлы только что опубликованы, обновите страницу и повторите проверку.',true);
    }catch(e){status('Не удалось проверить обновление: '+(e.message||e),false);}
  }
  async function clearWeatherCache(){try{if(!('caches'in window)){status('Cache Storage не поддерживается.',false);return;}const keys=await caches.keys();const targets=keys.filter(k=>/weather-pro-.*-weather$/i.test(k));const done=await Promise.all(targets.map(k=>caches.delete(k)));status(`Удалено погодных кэшей: ${done.filter(Boolean).length}. Оболочка приложения, Firebase и аккаунт не затронуты.`,true);}catch(e){status('Не удалось очистить погодный кэш: '+e.message,false);}}
  function exportSettings(){try{const visual=(()=>{try{return JSON.parse(localStorage.getItem('weatherpro_v0025_visual_settings')||'{}');}catch(_){return {};}})();const blob=new Blob([JSON.stringify({application:'Weather Pro',version:'v0.027',exportedAt:new Date().toISOString(),appSettings:cfg,visualSettings:visual},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='weather-pro-v0.027-settings.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);status('Резервная копия настроек создана. Пароли, ключи Firebase и данные аккаунта не экспортируются.',true);}catch(e){status('Ошибка экспорта: '+e.message,false);}}
  function importSettingsFile(event){const file=event?.target?.files?.[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const data=JSON.parse(String(reader.result||''));const imported=data.appSettings||data.settings;if(!imported||typeof imported!=='object')throw new Error('В файле не найдены настройки Weather Pro.');cfg={...DEFAULTS,...Object.fromEntries(Object.keys(DEFAULTS).filter(k=>Object.prototype.hasOwnProperty.call(imported,k)).map(k=>[k,imported[k]]))};readValidate();if(data.visualSettings&&typeof data.visualSettings==='object'){const allow=['globeQuality','globeFps','gpuMode','autoRotate','clouds','atmosphere','grid','defaultMapLayer','mapOpacity','lowDataMode','reduceMotion','hideProfileEmail'];const safe=Object.fromEntries(allow.filter(k=>Object.prototype.hasOwnProperty.call(data.visualSettings,k)).map(k=>[k,data.visualSettings[k]]));try{const prev=JSON.parse(localStorage.getItem('weatherpro_v0025_visual_settings')||'{}');localStorage.setItem('weatherpro_v0025_visual_settings',JSON.stringify({...prev,...safe}));}catch(_){}}window.WP026_SETTINGS=cfg;write();sync();applyAppearance();scheduleRefresh();installNotificationRules();window.wp026SetGlobeBackgroundPause?.(cfg.pause3DOffscreen);refreshBatteryPolicy();if(typeof window.wp025SaveVisualSettings==='function')window.wp025SaveVisualSettings();status('Настройки импортированы. Для применения стартовой страницы перезапустите приложение.',true);}catch(e){status('Не удалось импортировать файл: '+e.message,false);}finally{event.target.value='';}};reader.onerror=()=>status('Не удалось прочитать файл настроек.',false);reader.readAsText(file);}
  function readValidate(){if(!['home','map','globe','planet','stats','worldhub'].includes(cfg.startPage))cfg.startPage='home';if(![15,30,60].includes(Number(cfg.refreshMinutes)))cfg.refreshMinutes=30;if(!['normal','large','xlarge'].includes(cfg.fontScale))cfg.fontScale='normal';for(const k of ['rememberMapLayer','autoRefresh','quietHours','severeOnly','highContrast','keepAwake','pauseWhenHidden','autoBatterySaver','pause3DOffscreen','autoRestoreAfterNetwork'])cfg[k]=cfg[k]===true;if(![15,20,25,30].includes(Number(cfg.batteryThreshold)))cfg.batteryThreshold=20;}
  function applyStartPage(){if(window.__wp026StartPageApplied||cfg.startPage==='home')return;const params=new URLSearchParams(location.search);if(params.has('page')||params.has('wpChat')||params.has('chat'))return;if(!$('home-page')?.classList.contains('active'))return;window.__wp026StartPageApplied=true;window.showPage?.(cfg.startPage);}
  function init(){read();window.WP026_SETTINGS=cfg;sync();applyAppearance();scheduleRefresh();installNotificationRules();bindMapMemory();installPageHooks();
    const ids=['wp026StartPage','wp026RememberMapLayer','wp026AutoRefresh','wp026RefreshMinutes','wp026QuietHours','wp026QuietStart','wp026QuietEnd','wp026SevereOnly','wp026FontScale','wp026HighContrast','wp026KeepAwake','wp026PauseHidden','wp026AutoBatterySaver','wp026BatteryThreshold','wp026Pause3DOffscreen','wp026AutoRestoreNetwork'];ids.forEach(id=>$(id)?.addEventListener('change',save));
    $('wp026SystemCheck')?.addEventListener('click',runSystemCheck);$('wp026DeepAudit')?.addEventListener('click',()=>{status('Открываем Data Engine: там запустится полная проверка OpenWeather, Open-Meteo, RainViewer и Firebase.');window.showPage?.('engine');});$('wp026UpdateApp')?.addEventListener('click',updateApp);$('wp026ResetAppSettings')?.addEventListener('click',resetAppSettings);$('wp026ClearWeatherCache')?.addEventListener('click',clearWeatherCache);$('wp026ExportSettings')?.addEventListener('click',exportSettings);$('wp026ImportSettingsButton')?.addEventListener('click',()=>$('wp026ImportSettingsFile')?.click());$('wp026ImportSettingsFile')?.addEventListener('change',importSettingsFile);$('wp026CopyDiagnostics')?.addEventListener('click',async()=>{const text=window.__wp026LastDiagnostic||await runSystemCheck();try{await navigator.clipboard.writeText(text);status('Отчёт диагностики скопирован.',true);}catch(_){status('Браузер не разрешил копирование. Выделите текст отчёта вручную.',false);}});
    document.addEventListener('visibilitychange',()=>{if(document.hidden){if(wakeLock){wakeLock.release().catch(()=>{});wakeLock=null;}return;}if(cfg.keepAwake&&!wakeLock)setWakeLock(true);if(cfg.autoRefresh&&typeof window.wp026RefreshCurrentWeather==='function'&&navigator.onLine){} });
    bindMapMemory();installPageHooks();initBatteryWatcher();window.wp026SetGlobeBackgroundPause?.(cfg.pause3DOffscreen);window.addEventListener('online',()=>{if(cfg.autoRestoreAfterNetwork&&cfg.autoRefresh){setTimeout(()=>{if(navigator.onLine&&!document.hidden)window.wp026RefreshCurrentWeather?.().catch(e=>console.warn('[WeatherPro/v0.027] online refresh',e));},1800);}});setTimeout(applyStartPage,1300);
  }
  window.wp026SaveSettings=save;window.wp026ResetAppSettings=resetAppSettings;window.wp026RunSystemCheck=runSystemCheck;window.wp026UpdateApp=updateApp;window.wp026ClearWeatherCache=clearWeatherCache;window.wp026ExportSettings=exportSettings;window.wp026ImportSettingsFile=importSettingsFile;window.WP026_SETTINGS=cfg;
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
