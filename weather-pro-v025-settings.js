/* Weather Pro v0.027 — WebGL 2 diagnostics and compatible local visual settings. */
(function(){
  'use strict';
  const KEY='weatherpro_v0025_visual_settings';
  const $=id=>document.getElementById(id);
  const DEFAULTS={globeQuality:'auto',globeFps:'auto',gpuMode:'auto',autoRotate:true,clouds:true,atmosphere:true,grid:false,defaultMapLayer:'none',mapOpacity:72,lowDataMode:false,reduceMotion:false,hideProfileEmail:false};
  let prefs={...DEFAULTS};
  let defaultLayerApplied=false;
  function read(){try{const x=JSON.parse(localStorage.getItem(KEY)||'{}');prefs={...DEFAULTS,...(x&&typeof x==='object'?x:{})};}catch(_){prefs={...DEFAULTS};}if(!['auto','high','balanced','eco'].includes(prefs.globeQuality))prefs.globeQuality='auto';if(!['auto','24','30','45','60'].includes(String(prefs.globeFps)))prefs.globeFps='auto';if(!['auto','performance','battery'].includes(prefs.gpuMode))prefs.gpuMode='auto';if(!['none','radar','precipitation_new','clouds_new','temp_new','wind_new','pressure_new'].includes(prefs.defaultMapLayer))prefs.defaultMapLayer='none';prefs.mapOpacity=Math.max(20,Math.min(100,Number(prefs.mapOpacity)||72));['autoRotate','clouds','atmosphere','grid','lowDataMode','reduceMotion','hideProfileEmail'].forEach(k=>prefs[k]=prefs[k]===true);}
  function write(){try{localStorage.setItem(KEY,JSON.stringify(prefs));}catch(e){console.warn('[WeatherPro v0.027] Не удалось сохранить настройки визуализации',e);}}
  function status(message,ok=null){const el=$('wp025WebGLStatus');if(!el)return;el.textContent=message;el.classList.toggle('good',ok===true);el.classList.toggle('bad',ok===false);}
  function syncControls(){
    const mapping={wp025GlobeQuality:prefs.globeQuality,wp025GlobeFps:prefs.globeFps,wp025GpuMode:prefs.gpuMode,wp025DefaultMapLayer:prefs.defaultMapLayer};
    Object.entries(mapping).forEach(([id,value])=>{if($(id))$(id).value=String(value);});
    const checks={wp025AutoRotate:prefs.autoRotate,wp025Clouds:prefs.clouds,wp025Atmosphere:prefs.atmosphere,wp025Grid:prefs.grid,wp025LowDataMode:prefs.lowDataMode,wp025ReduceMotion:prefs.reduceMotion,wp025HideProfileEmail:prefs.hideProfileEmail};
    Object.entries(checks).forEach(([id,value])=>{if($(id))$(id).checked=!!value;});
    if($('wp025MapOpacity'))$('wp025MapOpacity').value=String(prefs.mapOpacity);
    if($('wp025MapOpacityValue'))$('wp025MapOpacityValue').textContent=prefs.mapOpacity+'%';
    const spin=$('wp6GlobeSpin');if(spin)spin.checked=!!prefs.autoRotate;
    const c=$('wp15GlobeClouds');if(c)c.checked=!!prefs.clouds;
    const a=$('wp15GlobeAtmosphere');if(a)a.checked=!!prefs.atmosphere;
    const g=$('wp15GlobeGrid');if(g)g.checked=!!prefs.grid;
  }
  function effectiveQuality(){
    if(window.__WP026_BATTERY_LOW||prefs.lowDataMode)return 'eco';if(prefs.globeQuality!=='auto')return prefs.globeQuality;
    const mem=Number(navigator.deviceMemory||0),cores=Number(navigator.hardwareConcurrency||0),conn=navigator.connection||{};
    return (conn.saveData||['slow-2g','2g'].includes(conn.effectiveType)||(mem&&mem<=4)||(cores&&cores<=4))?'eco':'balanced';
  }
  read();
  window.WP025_PREFS=prefs;
  window.wp025GetPowerPreference=function(){if(window.__WP026_BATTERY_LOW)return 'low-power';if(prefs.gpuMode==='performance')return 'high-performance';if(prefs.gpuMode==='battery')return 'low-power';const mem=Number(navigator.deviceMemory||0),cores=Number(navigator.hardwareConcurrency||0),coarse=!!window.matchMedia?.('(pointer:coarse)').matches;return (coarse||(mem&&mem<=4)||(cores&&cores<=4)||(navigator.connection?.saveData))?'low-power':'high-performance';};
  window.wp025GetWebGLContextAttributes=function(game=false){const quality=effectiveQuality();return {alpha:false,antialias:quality!=='eco'&&prefs.gpuMode!=='battery',depth:true,stencil:false,powerPreference:window.wp025GetPowerPreference(),preserveDrawingBuffer:false};};
  window.wp025GetGlobeProfile=function(){const q=effectiveQuality();return q==='high'?{segments:112,stars:1800}:q==='eco'?{segments:48,stars:450}:{segments:76,stars:900};};
  window.wp025GetGlobePixelRatio=function(){const q=effectiveQuality();const max=q==='high'?1.8:q==='eco'?.85:1.25;return Math.max(.65,Math.min(window.devicePixelRatio||1,max));};
  window.wp025SetWebGLStatus=status;
  window.wp025SaveVisualSettings=function(){
    prefs.globeQuality=$('wp025GlobeQuality')?.value||'auto';prefs.globeFps=$('wp025GlobeFps')?.value||'auto';prefs.gpuMode=$('wp025GpuMode')?.value||'auto';
    prefs.autoRotate=$('wp025AutoRotate')?.checked!==false;prefs.clouds=$('wp025Clouds')?.checked!==false;prefs.atmosphere=$('wp025Atmosphere')?.checked!==false;prefs.grid=!!$('wp025Grid')?.checked;
    prefs.defaultMapLayer=$('wp025DefaultMapLayer')?.value||'none';prefs.lowDataMode=!!$('wp025LowDataMode')?.checked;prefs.reduceMotion=!!$('wp025ReduceMotion')?.checked;prefs.hideProfileEmail=!!$('wp025HideProfileEmail')?.checked;prefs.mapOpacity=Math.max(20,Math.min(100,Number($('wp025MapOpacity')?.value)||72));
    window.WP025_PREFS=prefs;write();syncControls();document.documentElement.classList.toggle('wp025-privacy-mode',prefs.hideProfileEmail);document.documentElement.classList.toggle('wp025-reduced-motion',prefs.reduceMotion);
    const s=window.wp15Scene;if(s){s.autoSpin=prefs.autoRotate;s.renderer?.setPixelRatio(window.wp025GetGlobePixelRatio());window.wp15ResizeGlobe?.();if(s.clouds)s.clouds.visible=prefs.clouds;if(s.atmosphere)s.atmosphere.visible=prefs.atmosphere;if(s.grid)s.grid.visible=prefs.grid;if(s.equator)s.equator.visible=prefs.grid;}
    if($('wp6GlobeSpin'))$('wp6GlobeSpin').checked=prefs.autoRotate;
    if($('wp15GlobeClouds'))$('wp15GlobeClouds').checked=prefs.clouds;
    if($('wp15GlobeAtmosphere'))$('wp15GlobeAtmosphere').checked=prefs.atmosphere;
    if($('wp15GlobeGrid'))$('wp15GlobeGrid').checked=prefs.grid;
    window.WP15_MAP_OPACITY=prefs.mapOpacity/100;
    window.wp15SetMapOpacity?.(prefs.mapOpacity);
    if($('wp025MapOpacityValue'))$('wp025MapOpacityValue').textContent=prefs.mapOpacity+'%';
    defaultLayerApplied=false;
    status('Настройки сохранены. Качество GPU применится после перезапуска глобуса; режим экономии данных уменьшает 3D-ресурсы.',true);
  };
  function getWebGL2Info(){
    let gl=window.wp15Scene?.gl||null,owned=false;
    try{if(gl?.isContextLost?.())gl=null;}catch(_){gl=null;}
    if(!gl){const canvas=document.createElement('canvas');gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'low-power'});owned=!!gl;}
    if(!gl)return {ok:false,message:'WebGL 2 недоступен. Проверьте аппаратное ускорение, браузер и драйвер GPU.'};
    const info={version:String(gl.getParameter(gl.VERSION)||'WebGL 2'),renderer:String(gl.getParameter(gl.RENDERER)||'GPU'),vendor:String(gl.getParameter(gl.VENDOR)||'Браузер'),maxTexture:gl.getParameter(gl.MAX_TEXTURE_SIZE)};
    if(owned)try{gl.getExtension('WEBGL_lose_context')?.loseContext();}catch(_){}
    return {ok:true,info};
  }
  window.wp025RunWebGLDiagnostic=function(){
    const result=getWebGL2Info();
    if(!result.ok){status(result.message,false);return result;}
    const i=result.info;status(`WebGL 2 доступен · ${i.version} · ${i.renderer} · максимальная текстура ${i.maxTexture}px`,true);return result;
  };
  window.wp025RestartGlobe=async function(){
    try{
      if(!$('globe-page')?.classList.contains('active')&&typeof window.showPage==='function'){
        window.__wp025SkipAutoGlobeStart=true;
        try{window.showPage('globe');}finally{window.__wp025SkipAutoGlobeStart=false;}
      }
      if(typeof window.wp15RecreateGlobe==='function')await window.wp15RecreateGlobe();
      else await window.wp6StartGlobe?.();
    }catch(e){status('Ошибка перезапуска: '+(e.message||e),false);}
  };
  window.wp025ResetVisualSettings=function(){prefs={...DEFAULTS};window.WP025_PREFS=prefs;write();syncControls();document.documentElement.classList.remove('wp025-privacy-mode','wp025-reduced-motion');window.wp025SaveVisualSettings();status('Настройки Weather Pro v0.027 сброшены к значениям по умолчанию.',true);};
  window.wp025ExportVisualSettings=function(){try{const blob=new Blob([JSON.stringify({application:'Weather Pro',version:'v0.027',exportedAt:new Date().toISOString(),settings:prefs},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='weather-pro-v0.027-visual-settings.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Файл настроек подготовлен.',true);}catch(e){status('Не удалось экспортировать настройки: '+(e.message||e),false);}};
  function attach(){
    read();window.WP025_PREFS=prefs;syncControls();
    ['wp025GlobeQuality','wp025GlobeFps','wp025GpuMode','wp025AutoRotate','wp025Clouds','wp025Atmosphere','wp025Grid','wp025DefaultMapLayer','wp025LowDataMode','wp025ReduceMotion','wp025HideProfileEmail'].forEach(id=>$(id)?.addEventListener('change',window.wp025SaveVisualSettings));
    $('wp025MapOpacity')?.addEventListener('input',()=>{if($('wp025MapOpacityValue'))$('wp025MapOpacityValue').textContent=$('wp025MapOpacity').value+'%';});
    $('wp025MapOpacity')?.addEventListener('change',window.wp025SaveVisualSettings);
    $('wp025RunWebGLDiagnostic')?.addEventListener('click',window.wp025RunWebGLDiagnostic);
    [['wp6GlobeSpin','wp025AutoRotate'],['wp15GlobeClouds','wp025Clouds'],['wp15GlobeAtmosphere','wp025Atmosphere'],['wp15GlobeGrid','wp025Grid']].forEach(([source,target])=>$(source)?.addEventListener('change',()=>{if($(target))$(target).checked=$(source).checked;window.wp025SaveVisualSettings();}));
    const original=window.showPage;
    if(typeof original==='function'&&!window.__wp025ShowPageWrapped){
      window.showPage=function(id){const result=original.apply(this,arguments);if(id==='map'&&!defaultLayerApplied){setTimeout(()=>{if(defaultLayerApplied)return;defaultLayerApplied=true;try{if(typeof window.setLayerByName==='function')window.setLayerByName(prefs.defaultMapLayer);window.WP15_MAP_OPACITY=prefs.mapOpacity/100;window.wp15SetMapOpacity?.(prefs.mapOpacity);}catch(e){console.warn('[WeatherPro v0.027] Default map preferences not applied',e);}},350);}return result;};window.__wp025ShowPageWrapped=true;
    }
    document.documentElement.classList.toggle('wp025-privacy-mode',prefs.hideProfileEmail);document.documentElement.classList.toggle('wp025-reduced-motion',prefs.reduceMotion);status('Готово к проверке. Запустите тест GPU или откройте 3D-глобус для проверки реального рендерера.',null);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',attach,{once:true});else attach();
})();
