/* Weather Pro V18 — unified Founder Operations console. */
(function(){
  'use strict';
  const OWNER='killedofficialbd@gmail.com';
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const db=()=>{try{return typeof fbDb!=='undefined'?fbDb:null;}catch(_){return null;}};
  const user=()=>{try{return typeof fbAuth!=='undefined'&&fbAuthReady!==false?fbAuth?.currentUser||null:null;}catch(_){return null;}};
  const owner=()=>user()?.emailVerified===true&&String(user()?.email||'').trim().toLowerCase()===OWNER;
  let initialized=false,maintenanceData={maintenance:false,message:''},regRows=[],errorRows=[],recordRows=[],historyRows=[],registrationUnsubscribe=null,registrationIds=new Set(),registrationFirstSnapshot=true,errorUnsubscribe=null,maintenanceUnsubscribe=null;
  function note(id,message,error=false){const el=$(id);if(!el)return;el.textContent=message;el.classList.toggle('is-error',error);el.classList.toggle('is-good',!error);}
  function ts(value){return value?.toDate?value.toDate():value instanceof Date?value:null;}
  function fmt(value){const d=ts(value);return d?d.toLocaleString('ru-RU'):'—';}
  function safeAuth(){if(!owner()){if(typeof showNotification==='function')showNotification('Инструменты доступны только подтверждённому аккаунту основателя.',true);return false;}return true;}
  function localDayKey(date){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
  function drawRegistrationChart(rows){
    const canvas=$('wp18RegistrationChart');if(!canvas)return;const ctx=canvas.getContext('2d');if(!ctx)return;
    const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='rgba(7,16,31,.24)';ctx.fillRect(0,0,w,h);
    const days=[];const now=new Date();for(let i=13;i>=0;i--){const d=new Date(now);d.setHours(0,0,0,0);d.setDate(d.getDate()-i);days.push({date:d,key:localDayKey(d),count:0});}
    rows.forEach(r=>{const d=ts(r.registeredAt);if(!d)return;const key=localDayKey(d);const day=days.find(x=>x.key===key);if(day)day.count++;});
    const max=Math.max(1,...days.map(x=>x.count));const left=38,right=20,top=18,bottom=42,plotH=h-top-bottom,plotW=w-left-right,slot=plotW/days.length;
    ctx.font='18px system-ui';ctx.fillStyle='#e6f2ff';ctx.textAlign='left';ctx.fillText(String(days.reduce((a,x)=>a+x.count,0)),left,22);
    ctx.font='11px system-ui';ctx.fillStyle='#91a8c4';ctx.fillText('регистраций за 14 дней',left+30,22);
    for(let i=0;i<4;i++){const y=top+plotH*(i/3);ctx.strokeStyle='rgba(148,163,184,.13)';ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(w-right,y);ctx.stroke();}
    days.forEach((day,i)=>{const barW=Math.max(8,slot*.54),barH=day.count/max*(plotH-12),x=left+i*slot+(slot-barW)/2,y=top+plotH-barH;const grad=ctx.createLinearGradient(0,y,0,top+plotH);grad.addColorStop(0,'#60a5fa');grad.addColorStop(1,'#4f46e5');ctx.fillStyle=grad;ctx.beginPath();ctx.roundRect(x,y,barW,Math.max(2,barH),5);ctx.fill();if(day.count){ctx.fillStyle='#dbeafe';ctx.font='11px system-ui';ctx.textAlign='center';ctx.fillText(String(day.count),x+barW/2,y-6);}ctx.fillStyle='#8fa6c1';ctx.font='10px system-ui';ctx.textAlign='center';ctx.fillText(day.date.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'}),x+barW/2,h-16);});
  }
  function renderRegistrationRows(){
    drawRegistrationChart(regRows);
    const root=$('wp18NewUsersList');if(root){const recent=regRows.slice(0,12);root.innerHTML=recent.length?recent.map(r=>`<div class="wp18-record-row"><div class="wp18-record-avatar"><i class="fa-solid fa-user-plus"></i></div><div class="wp18-record-main"><strong>${esc(r.displayName||'Без имени')}</strong><small>${esc(r.email||r.uid||'—')}</small></div><time>${esc(fmt(r.registeredAt))}</time></div>`).join(''):'<div class="wp17-admin-empty">Пока нет зарегистрированных профилей с датой регистрации.</div>';}
    const recent24=regRows.filter(r=>{const d=ts(r.registeredAt);return d&&Date.now()-d.getTime()<=86400000;}).length;
    const count=$('wp18NewUserCount');if(count)count.textContent=`Новых за 24 часа: ${recent24}`;
  }
  async function loadRegistrations(){
    if(!safeAuth()||!db())return;
    if(registrationUnsubscribe){registrationUnsubscribe();registrationUnsubscribe=null;}
    registrationFirstSnapshot=true;registrationIds=new Set();
    note('wp18RegistrationStatus','Подключаю живой центр новых регистраций…');
    try{
      registrationUnsubscribe=db().collection('publicProfiles').orderBy('registeredAt','desc').limit(500).onSnapshot(snap=>{
        const next=[];snap.forEach(doc=>{const data=doc.data()||{};next.push({...data,uid:data.uid||doc.id});});
        if(!registrationFirstSnapshot){snap.docChanges().forEach(change=>{if(change.type==='added'&&!registrationIds.has(change.doc.id)){const u=change.doc.data()||{};if(typeof showNotification==='function')showNotification(`Новый пользователь: ${String(u.displayName||u.email||'Регистрация').slice(0,70)}`);}});}
        registrationIds=new Set(snap.docs.map(doc=>doc.id));registrationFirstSnapshot=false;regRows=next;renderRegistrationRows();
        note('wp18RegistrationStatus',`Живое обновление включено · ${regRows.length} профилей с registeredAt. Старые профили без даты регистрации не включаются.`);
      },error=>{console.warn('[WeatherPro/V18] registration listener failed',error);note('wp18RegistrationStatus','Не удалось загрузить статистику: '+(error.code||error.message),true);});
    }catch(e){console.warn('[WeatherPro/V18] registration listener failed',e);note('wp18RegistrationStatus','Не удалось подключить центр регистраций: '+(e.code||e.message),true);}
  }
  function loadErrors(){
    if(!safeAuth()||!db())return;
    if(errorUnsubscribe)return;
    const root=$('wp18ErrorList');
    try{
      errorUnsubscribe=db().collection('wpClientErrors').orderBy('createdAt','desc').limit(35).onSnapshot(snap=>{
        errorRows=[];snap.forEach(d=>errorRows.push({id:d.id,...d.data()}));
        if(root)root.innerHTML=errorRows.length?errorRows.map(e=>`<div class="wp18-record-row wp18-error-row"><div class="wp18-record-avatar error"><i class="fa-solid fa-bug"></i></div><div class="wp18-record-main"><strong>${esc(e.message||'Ошибка без описания')}</strong><small>${esc(e.kind||'runtime')} · ${esc(e.source||'—')} · UID ${esc(e.uid||'—')}</small></div><time>${esc(fmt(e.createdAt))}</time></div>`).join(''):'<div class="wp17-admin-empty">Ошибок пока не зарегистрировано.</div>';
      },error=>{if(root)root.innerHTML='<div class="wp17-admin-empty">Журнал ошибок недоступен. Проверь Firestore Rules.</div>';console.warn('[WeatherPro/V18] errors unavailable',error);});
    }catch(e){if(root)root.innerHTML='<div class="wp17-admin-empty">Не удалось подключить журнал ошибок.</div>';console.warn('[WeatherPro/V18] errors unavailable',e);}
  }
  async function loadGameRecords(){if(!safeAuth()||!db())return;const body=$('wp18GameRecords');note('wp18GameRecordsStatus','Загружаю таблицу рекордов…');try{const snap=await db().collection('wpGameRecords').orderBy('score','desc').limit(80).get();recordRows=[];snap.forEach(d=>recordRows.push({id:d.id,...d.data()}));if(body)body.innerHTML=recordRows.length?recordRows.map((r,i)=>`<tr><td>${esc(r.displayName||'Игрок')}</td><td><span class="wp17-admin-uid" title="${esc(r.uid||'')}">${esc(r.uid||'—')}</span></td><td><strong>${Number(r.score)||0}</strong></td><td>${Math.max(0,Number(r.duration)||0)} c</td><td>${esc(fmt(r.createdAt))}</td><td><button type="button" class="wp17-admin-action" data-wp18-delete-record="${esc(r.id)}">Удалить</button></td></tr>`).join(''):'<tr><td colspan="6" class="wp17-admin-empty">Пока нет синхронизированных рекордов.</td></tr>';note('wp18GameRecordsStatus',`Загружено рекордов: ${recordRows.length}. Результаты из браузера помечаются как клиентские и не являются античит-защищёнными.`);}
    catch(e){if(body)body.innerHTML='<tr><td colspan="6" class="wp17-admin-empty">Рекорды недоступны. Опубликуй новые Firestore Rules.</td></tr>';note('wp18GameRecordsStatus','Ошибка загрузки: '+(e.code||e.message),true);}}
  async function deleteGameRecord(id){if(!safeAuth()||!db()||!id)return;const item=recordRows.find(r=>r.id===id);if(!item)return;if(!confirm(`Удалить рекорд ${item.score} очков игрока ${item.displayName||item.uid}?`))return;if(typeof window.wp20ReauthenticateFounder!=='function'){note('wp18GameRecordsStatus','Модуль повторной проверки личности недоступен. Действие отменено.',true);return;}const verified=await window.wp20ReauthenticateFounder('Подтвердите личность основателя перед удалением рекорда.');if(!verified)return;try{await db().collection('wpGameRecords').doc(id).delete();await recordFounderEvent('delete_game_record',`Удалён рекорд ${item.score} · UID ${item.uid||'—'}`);await loadGameRecords();}catch(e){note('wp18GameRecordsStatus','Не удалось удалить рекорд: '+(e.code||e.message),true);}}
  async function loadProfileHistory(){if(!safeAuth()||!db())return;const root=$('wp18ProfileHistory');try{const snap=await db().collection('wpProfileHistory').orderBy('changedAt','desc').limit(60).get();historyRows=[];snap.forEach(d=>historyRows.push(d.data()||{}));if(root)root.innerHTML=historyRows.length?historyRows.map(h=>{const changes=Array.isArray(h.changes)?h.changes:[];return `<div class="wp18-history-card"><div class="wp18-history-top"><strong>UID: ${esc(h.uid||'—')}</strong><time>${esc(fmt(h.changedAt))}</time></div><div class="wp18-change-list">${changes.map(c=>`<div><b>${esc(c.field||'Поле')}</b><span>${esc(c.before||'—')} <i class="fa-solid fa-arrow-right-long"></i> ${esc(c.after||'—')}</span></div>`).join('')}</div></div>`;}).join(''):'<div class="wp17-admin-empty">История изменений пока пустая. Новые записи появятся при изменениях профиля.</div>';}
    catch(e){if(root)root.innerHTML='<div class="wp17-admin-empty">История недоступна. Проверь Firestore Rules.</div>';console.warn('[WeatherPro/V18] profile history unavailable',e);}}
  async function recordFounderEvent(action,detail){try{const me=user();if(!me||!db())return;await db().collection('wpFounderEvents').add({actorUid:me.uid,action:String(action).slice(0,60),detail:String(detail||'').slice(0,240),createdAt:firebase.firestore.FieldValue.serverTimestamp()});}catch(e){console.warn('[WeatherPro/V18] founder event not saved',e.code||e.message);}}
  async function loadFounderEvents(){if(!safeAuth()||!db())return;const root=$('wp18FounderEvents');try{const snap=await db().collection('wpFounderEvents').orderBy('createdAt','desc').limit(40).get();if(root)root.innerHTML=snap.size? snap.docs.map(doc=>{const e=doc.data()||{};return `<div class="wp18-record-row"><div class="wp18-record-avatar"><i class="fa-solid fa-shield-halved"></i></div><div class="wp18-record-main"><strong>${esc(e.action||'Операция')}</strong><small>${esc(e.detail||'—')}</small></div><time>${esc(fmt(e.createdAt))}</time></div>`;}).join(''):'<div class="wp17-admin-empty">Журнал действий пока пуст.</div>'; }catch(e){if(root)root.innerHTML='<div class="wp17-admin-empty">Журнал действий недоступен. Проверь Firestore Rules.</div>';console.warn('[WeatherPro/V18] founder events unavailable',e);}}
  function loadMaintenance(){
    if(!db()||maintenanceUnsubscribe)return;
    try{
      maintenanceUnsubscribe=db().collection('wpSiteConfig').doc('global').onSnapshot(snap=>{
        maintenanceData=snap.exists?{maintenance:!!snap.data().maintenance,message:String(snap.data().message||'')}:{maintenance:false,message:''};
        const toggle=$('wp18MaintenanceToggle'),message=$('wp18MaintenanceMessage'),pill=$('wp18MaintenanceState');
        if(toggle)toggle.checked=maintenanceData.maintenance;if(message&&document.activeElement!==message)message.value=maintenanceData.message;
        if(pill){pill.textContent=maintenanceData.maintenance?'ВКЛЮЧЕНО':'ВЫКЛЮЧЕНО';pill.classList.toggle('on',maintenanceData.maintenance);}
        note('wp18MaintenanceStatus','Статус обслуживания синхронизирован в реальном времени.');applyMaintenanceGate();
      },error=>{note('wp18MaintenanceStatus','Нет доступа к настройкам обслуживания: '+(error.code||error.message),true);});
    }catch(e){note('wp18MaintenanceStatus','Не удалось подключить статус обслуживания: '+(e.code||e.message),true);}
  }
  function applyMaintenanceGate(){const gate=$('wp18MaintenanceGate');if(!gate)return;const show=!!maintenanceData.maintenance&&!owner();gate.hidden=!show;const msg=$('wp18MaintenanceGateMessage');if(msg)msg.textContent=maintenanceData.message||'Weather Pro временно недоступен. Мы скоро вернёмся.';document.body.classList.toggle('wp18-maintenance-active',show);}
  async function saveMaintenance(){if(!safeAuth()||!db())return;if(typeof window.wp20ReauthenticateFounder!=='function'){note('wp18MaintenanceStatus','Модуль повторной проверки личности недоступен. Действие отменено.',true);return;}const verified=await window.wp20ReauthenticateFounder('Подтвердите личность основателя перед изменением режима обслуживания.');if(!verified)return;const maintenance=!!$('wp18MaintenanceToggle')?.checked;const message=String($('wp18MaintenanceMessage')?.value||'').trim().slice(0,300);const me=user();const btn=$('wp18SaveMaintenance');if(btn)btn.disabled=true;note('wp18MaintenanceStatus','Сохраняю настройки…');try{await db().collection('wpSiteConfig').doc('global').set({maintenance,message,updatedAt:firebase.firestore.FieldValue.serverTimestamp(),updatedBy:me.uid});maintenanceData={maintenance,message};const pill=$('wp18MaintenanceState');if(pill){pill.textContent=maintenance?'ВКЛЮЧЕНО':'ВЫКЛЮЧЕНО';pill.classList.toggle('on',maintenance);}await recordFounderEvent('maintenance_changed',maintenance?'Включён режим обслуживания':'Выключен режим обслуживания');note('wp18MaintenanceStatus','Настройки обслуживания сохранены.');applyMaintenanceGate();if(typeof showNotification==='function')showNotification(maintenance?'Режим обслуживания включён.':'Режим обслуживания выключен.');}catch(e){note('wp18MaintenanceStatus','Ошибка сохранения: '+(e.code||e.message),true);}finally{if(btn)btn.disabled=false;}}
  async function refreshAll(){if(!safeAuth())return;await Promise.allSettled([loadRegistrations(),loadErrors(),loadGameRecords(),loadProfileHistory(),loadFounderEvents(),loadMaintenance()]);}
  function init(){if(initialized)return;initialized=true;
    $('wp18RefreshRegistrations')?.addEventListener('click',loadRegistrations);$('wp18RefreshErrors')?.addEventListener('click',loadErrors);$('wp18RefreshGameRecords')?.addEventListener('click',loadGameRecords);$('wp18RefreshProfileHistory')?.addEventListener('click',loadProfileHistory);$('wp18RefreshFounderEvents')?.addEventListener('click',loadFounderEvents);$('wp18SaveMaintenance')?.addEventListener('click',saveMaintenance);
    $('wp18GameRecords')?.addEventListener('click',e=>{const b=e.target.closest('[data-wp18-delete-record]');if(b)deleteGameRecord(b.dataset.wp18DeleteRecord);});
    const original=window.showPage;if(typeof original==='function'&&!window.wp18FounderPageWrapped){window.showPage=function(id){if(id==='admin'&&!owner()){if(typeof showNotification==='function')showNotification('Доступ только для основателя Weather Pro.',true);return false;}const result=original.apply(this,arguments);if(id==='admin')refreshAll();else{if(registrationUnsubscribe){registrationUnsubscribe();registrationUnsubscribe=null;}if(errorUnsubscribe){errorUnsubscribe();errorUnsubscribe=null;}}return result;};window.wp18FounderPageWrapped=true;}
    window.wp18RefreshFounderOperations=refreshAll;
    try{if(typeof fbDb!=='undefined'&&fbDb){loadMaintenance();}}catch(_){}
    try{if(typeof fbAuth!=='undefined'&&fbAuth?.onAuthStateChanged)fbAuth.onAuthStateChanged(()=>{applyMaintenanceGate();if(owner()&&$('admin-page')?.classList.contains('active'))refreshAll();else if(!owner()){if(registrationUnsubscribe){registrationUnsubscribe();registrationUnsubscribe=null;}if(errorUnsubscribe){errorUnsubscribe();errorUnsubscribe=null;}}});}catch(_){}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
