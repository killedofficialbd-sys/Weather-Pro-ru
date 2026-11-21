/* Weather Pro V18 — transparent client error telemetry; no messages, passwords or form contents. */
(function(){
  'use strict';
  const recent=new Map();
  function currentUser(){try{return typeof fbAuth!=='undefined'&&fbAuthReady!==false?fbAuth?.currentUser||null:null;}catch(_){return null;}}
  function clean(value,max){return String(value??'').replace(/[\r\n\t]+/g,' ').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[email]').replace(/(password|token|authorization)\s*[:=]\s*[^\s,;]+/gi,'$1=[redacted]').slice(0,max);}
  function logError(kind,message,source,line,column){
    const user=currentUser();if(!user||typeof fbDb==='undefined'||!fbDb)return;
    const payload={uid:user.uid,kind:clean(kind,32),message:clean(message||'Неизвестная ошибка',220),source:clean((String(source||'').split('/').pop()||''),100),line:Math.max(0,Number(line)||0),column:Math.max(0,Number(column)||0),page:clean(location.pathname,100),userAgent:clean(navigator.userAgent,180),appVersion:'V18.0',createdAt:firebase.firestore.FieldValue.serverTimestamp()};
    const key=[payload.kind,payload.message,payload.source,payload.line].join('|');const now=Date.now();if(now-(recent.get(key)||0)<60000)return;recent.set(key,now);if(recent.size>100){const first=recent.keys().next().value;recent.delete(first);}
    fbDb.collection('wpClientErrors').add(payload).catch(error=>console.warn('[WeatherPro/V18] Не удалось отправить запись ошибки:',error.code||error.message));
  }
  window.addEventListener('error',event=>{if(event instanceof ErrorEvent){logError('runtime',event.message,event.filename,event.lineno,event.colno);}else if(event?.target&&event.target!==window){const src=event.target.src||event.target.href;if(src)logError('resource','Не удалось загрузить ресурс',src,0,0);}},true);
  window.addEventListener('unhandledrejection',event=>{const reason=event.reason;logError('promise',reason?.message||reason||'Необработанное отклонение Promise','',0,0);});
  window.wp18ReportClientError=(message,details={})=>logError(details.kind||'manual',message,details.source||'',details.line||0,details.column||0);
})();
