/* Weather Pro V20 Security Center.
 * Static browser module: Firebase Auth + Firestore compat SDK only.
 * No server runtime, build pipeline or external enforcement service is introduced.
 * Client-side security events are helpful account history, not forensic audit evidence.
 */
(function(){
  'use strict';
  const OWNER_EMAIL='killedofficialbd@gmail.com';
  const DEVICE_KEY='wp20_security_device_id';
  const LOGIN_MARK_KEY='wp20_security_last_login';
  const $=id=>document.getElementById(id);
  let pendingTotpSecret=null;
  let initialized=false;
  let lastUserUid=null;

  function auth(){try{return typeof fbAuth!=='undefined'&&fbAuth?fbAuth:null;}catch(_){return null;}}
  function db(){try{return typeof fbDb!=='undefined'&&fbDb?fbDb:null;}catch(_){return null;}}
  function current(){return auth()?.currentUser||null;}
  function toast(message,error=false){if(typeof window.showNotification==='function')window.showNotification(message,error);else console[error?'error':'info']('[WeatherPro/Security]',message);}
  function timestamp(){return firebase.firestore.FieldValue.serverTimestamp();}
  function uid(){return current()?.uid||null;}
  function deviceId(){
    try{let id=localStorage.getItem(DEVICE_KEY);if(id&&/^[a-zA-Z0-9_-]{20,80}$/.test(id))return id;id=(crypto?.randomUUID?crypto.randomUUID():('wp20_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2))).replace(/[^a-zA-Z0-9_-]/g,'');localStorage.setItem(DEVICE_KEY,id);return id;}
    catch(_){return 'tab_'+Math.random().toString(36).slice(2,22);}
  }
  function browserName(){const ua=navigator.userAgent||'';if(/Edg\//.test(ua))return 'Microsoft Edge';if(/Firefox\//.test(ua))return 'Firefox';if(/CriOS\//.test(ua)||/Chrome\//.test(ua))return 'Chrome';if(/Safari\//.test(ua))return 'Safari';return 'Другой браузер';}
  function platformName(){const ua=navigator.userAgent||'';if(/Android/i.test(ua))return 'Android';if(/iPhone|iPad|iPod/i.test(ua))return 'iOS';if(/Windows/i.test(ua))return 'Windows';if(/Macintosh|Mac OS/i.test(ua))return 'macOS';if(/Linux/i.test(ua))return 'Linux';return 'Не определено';}
  function deviceLabel(){return `${platformName()} · ${browserName()}`.slice(0,90);}
  function providerName(user){return (user?.providerData||[]).map(x=>x.providerId).join(',').slice(0,80)||'unknown';}
  function safeText(el,value){if(el)el.textContent=String(value??'');}
  function fmtDate(value){try{const d=value?.toDate?value.toDate():new Date(value);return Number.isNaN(d.getTime())?'Дата не определена':d.toLocaleString('ru-RU',{dateStyle:'medium',timeStyle:'short'});}catch(_){return 'Дата не определена';}}
  function createRow(icon,title,detail){const row=document.createElement('div');row.className='wp20-security-row';const ico=document.createElement('div');ico.className='wp20-security-row-icon';const i=document.createElement('i');i.className='fa-solid '+icon;i.setAttribute('aria-hidden','true');ico.appendChild(i);const main=document.createElement('div');main.className='wp20-security-row-main';const strong=document.createElement('strong');strong.textContent=title;const small=document.createElement('small');small.textContent=detail;main.append(strong,small);row.append(ico,main);return row;}

  async function recordEvent(type,extra={}){
    const user=current(), firestore=db();if(!user||!firestore)return false;
    const allowed=['sign_in','account_created','email_verification_sent','email_verified','password_changed','mfa_enabled','mfa_disabled','sign_out'];
    if(!allowed.includes(type))return false;
    try{
      await firestore.collection('users').doc(user.uid).collection('securityEvents').add({
        type,provider:providerName(user),device:deviceLabel(),platform:platformName(),
        emailVerified:!!user.emailVerified,createdAt:timestamp(),
        detail:String(extra.detail||'').slice(0,120)
      });
      return true;
    }catch(error){console.warn('[WeatherPro/Security] Не удалось записать событие:',error.code||error.message);return false;}
  }

  async function registerDevice(user,isNewLogin){
    const firestore=db();if(!user||!firestore)return;
    const id=deviceId();
    try{
      const ref=firestore.collection('users').doc(user.uid).collection('securitySessions').doc(id);
      const snap=await ref.get();
      if(snap.exists){
        // Firestore Rules intentionally allow an existing device record to update only lastSeenAt.
        await ref.update({lastSeenAt:timestamp()});
      }else{
        await ref.set({deviceId:id,deviceLabel:deviceLabel(),browser:browserName(),platform:platformName(),createdAt:timestamp(),lastSeenAt:timestamp()});
      }
    }catch(error){console.warn('[WeatherPro/Security] Список устройств недоступен:',error.code||error.message);}
    if(isNewLogin){
      const key=user.metadata?.lastSignInTime||String(Date.now());
      let previous='';try{previous=localStorage.getItem(LOGIN_MARK_KEY)||'';}catch(_){}
      if(previous!==user.uid+'|'+key){
        const created=Date.parse(user.metadata?.creationTime||'');
        const first=Number.isFinite(created)&&Date.now()-created<5*60*1000;
        await recordEvent(first?'account_created':'sign_in');
        try{localStorage.setItem(LOGIN_MARK_KEY,user.uid+'|'+key);}catch(_){}
      }
    }
  }

  function setState(id,text,type){const el=$(id);if(!el)return;el.textContent=text;el.className='wp20-security-state'+(type?' '+type:'');}
  function mfaFactors(user){try{return user?.multiFactor?.enrolledFactors||[];}catch(_){return [];}}
  function updateStatus(){
    const user=current();
    if(!user){
      setState('wp20AuthState','Не выполнен вход','warn');setState('wp20EmailState','Недоступно','warn');setState('wp20MfaState','Недоступно','warn');
      safeText($('wp20SecurityIdentity'),'Войдите в аккаунт Weather Pro, чтобы управлять защитой.');
      const founderNote=$('wp20FounderSecurityNote');if(founderNote)founderNote.hidden=true;
      const sendBtn=$('wp20SendVerification');if(sendBtn)sendBtn.hidden=true;
      const mfaButton=$('wp20MfaStart');if(mfaButton){mfaButton.disabled=true;mfaButton.textContent='Войдите, чтобы настроить';}
      const disableBtn=$('wp20MfaDisable');if(disableBtn)disableBtn.hidden=true;
      const pwdBox=$('wp20PasswordChangeBox');if(pwdBox)pwdBox.hidden=true;
      return;
    }
    setState('wp20AuthState','Аккаунт активен','good');
    setState('wp20EmailState',user.emailVerified?'Email подтверждён':'Email не подтверждён',user.emailVerified?'good':'warn');
    const factors=mfaFactors(user),totp=factors.some(f=>f.factorId==='totp');
    setState('wp20MfaState',totp?'TOTP включена':'Дополнительный фактор не настроен',totp?'good':'warn');
    safeText($('wp20SecurityIdentity'),`${user.email||user.uid} · UID ${user.uid}`);
    const isFounder=String(user.email||'').toLowerCase()===OWNER_EMAIL;
    const founderNote=$('wp20FounderSecurityNote');if(founderNote)founderNote.hidden=!isFounder;
    const sendBtn=$('wp20SendVerification');if(sendBtn)sendBtn.hidden=!!user.emailVerified;
    const mfaButton=$('wp20MfaStart');if(mfaButton)mfaButton.textContent=totp?'Приложение-аутентификатор подключено':'Настроить приложение-аутентификатор';
    if(mfaButton)mfaButton.disabled=totp||!user.emailVerified;
    const disableBtn=$('wp20MfaDisable');if(disableBtn)disableBtn.hidden=!totp;
    const pwdBox=$('wp20PasswordChangeBox');if(pwdBox){const hasPassword=(user.providerData||[]).some(p=>p.providerId==='password');pwdBox.hidden=!hasPassword;}
  }

  async function refreshLists(){
    const user=current(),firestore=db();updateStatus();
    const devices=$('wp20SecurityDevices'),events=$('wp20SecurityEvents');
    if(!devices||!events)return;
    devices.replaceChildren();events.replaceChildren();
    if(!user||!firestore){devices.append(createEmpty('Войдите в аккаунт, чтобы увидеть устройства.'));events.append(createEmpty('История доступна после входа.'));return;}
    try{
      const snap=await firestore.collection('users').doc(user.uid).collection('securitySessions').orderBy('lastSeenAt','desc').limit(12).get();
      if(!snap.size)devices.append(createEmpty('Пока нет записей об устройствах.'));
      snap.forEach(doc=>{const d=doc.data()||{};const isCurrent=doc.id===deviceId();devices.append(createRow(isCurrent?'fa-laptop':'fa-mobile-screen-button',`${d.deviceLabel||'Устройство'}${isCurrent?' · Это устройство':''}`,`Последняя активность: ${fmtDate(d.lastSeenAt)} · ${isCurrent?'Сессия этого браузера':'Ранее использовавшееся устройство'}`));});
    }catch(error){devices.append(createEmpty('Не удалось загрузить список устройств. Опубликуйте новые Firestore Rules.'));console.warn('[WeatherPro/Security] devices query failed',error.code||error.message);}
    try{
      const snap=await firestore.collection('users').doc(user.uid).collection('securityEvents').orderBy('createdAt','desc').limit(20).get();
      if(!snap.size)events.append(createEmpty('Событий пока нет.'));
      snap.forEach(doc=>{const e=doc.data()||{};const labels={sign_in:'Вход в аккаунт',account_created:'Создан аккаунт',email_verification_sent:'Отправлено письмо подтверждения',email_verified:'Email подтверждён',password_changed:'Изменён пароль',mfa_enabled:'Включена двухфакторная защита',mfa_disabled:'Отключена двухфакторная защита',sign_out:'Выход из аккаунта'};events.append(createRow('fa-shield-halved',labels[e.type]||'Событие безопасности',`${fmtDate(e.createdAt)} · ${e.device||'Устройство не определено'} · ${e.detail||e.provider||'—'}`));});
    }catch(error){events.append(createEmpty('История недоступна. Проверьте публикацию новых Firestore Rules.'));console.warn('[WeatherPro/Security] events query failed',error.code||error.message);}
  }
  function createEmpty(message){const el=document.createElement('div');el.className='wp20-security-empty';el.textContent=message;return el;}

  async function sendVerification(){const user=current();if(!user){toast('Сначала войдите в аккаунт.',true);return;}if(user.emailVerified){toast('Электронная почта уже подтверждена.');updateStatus();return;}try{await user.sendEmailVerification({url:location.origin+location.pathname});await recordEvent('email_verification_sent');toast('Письмо отправлено. Откройте ссылку из письма, затем обновите статус.');}catch(error){toast('Не удалось отправить письмо: '+(error.code||error.message),true);}}
  async function refreshVerification(){
    const user=current();if(!user)return;
    try{
      await user.reload();
      if(user.emailVerified&&typeof user.getIdToken==='function'){
        await user.getIdToken(true);
        if(typeof window.syncToCloud==='function')await window.syncToCloud();
      }
      updateStatus();
      if(user.emailVerified)await recordEvent('email_verified');
      toast(user.emailVerified?'Email подтверждён.':'Подтверждение пока не найдено. Проверьте почту и папку «Спам».',!user.emailVerified);
    }catch(error){toast('Не удалось обновить статус: '+(error.code||error.message),true);}
  }

  async function resolveTotpChallenge(error){
    const resolver=error?.resolver||auth()?.getMultiFactorResolver?.(error);
    const hint=resolver?.hints?.find(item=>item.factorId==='totp');
    if(!resolver||!hint)throw new Error('Для этого аккаунта доступен неподдерживаемый дополнительный фактор.');
    const code=String(window.prompt('Введите 6-значный код из приложения-аутентификатора:')||'').replace(/\s/g,'');
    if(!/^\d{6}$/.test(code))throw new Error('Код не введён или имеет неверный формат.');
    const assertion=firebase.auth.TotpMultiFactorGenerator.assertionForSignIn(hint.uid,code);
    return await resolver.resolveSignIn(assertion);
  }
  async function reauthenticate(user=current()){
    if(!user)throw new Error('Войдите в аккаунт.');
    const providers=user.providerData||[];
    try{
      if(providers.some(p=>p.providerId==='google.com')){
        const provider=new firebase.auth.GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
        await user.reauthenticateWithPopup(provider);return true;
      }
      if(providers.some(p=>p.providerId==='password')){
        const password=window.prompt('Для подтверждения личности введите текущий пароль:');
        if(password===null) return false;
        if(!password)throw new Error('Пароль не введён.');
        const credential=firebase.auth.EmailAuthProvider.credential(user.email,password);
        await user.reauthenticateWithCredential(credential);return true;
      }
      throw new Error('Для этого способа входа повторная проверка личности не поддерживается в текущей конфигурации.');
    }catch(error){
      if(error?.code==='auth/multi-factor-auth-required'){
        await resolveTotpChallenge(error);
        return true;
      }
      throw error;
    }
  }
  window.wp20ReauthenticateFounder=async function(reason){
    const user=current();if(!user||String(user.email||'').toLowerCase()!==OWNER_EMAIL||user.emailVerified!==true){toast('Для этой операции требуется подтверждённый аккаунт основателя.',true);return false;}
    try{const ok=await reauthenticate(user);if(!ok)return false;toast(reason||'Личность основателя подтверждена.');return true;}
    catch(error){toast('Не удалось повторно подтвердить вход: '+(error.code||error.message),true);return false;}
  };

  async function changePassword(){
    const user=current();if(!user){toast('Сначала войдите в аккаунт.',true);return;}
    const next=String($('wp20NewPassword')?.value||'');
    const confirm=String($('wp20ConfirmPassword')?.value||'');
    if(next.length<12||!/[a-z]/.test(next)||!/[A-Z]/.test(next)||!/[0-9]/.test(next)||!/[\^$*.\[\]{}()?"!@#%&\/\\,><':;|_~]/.test(next)){toast('Новый пароль: минимум 12 символов, строчная и заглавная буква, цифра и специальный символ.',true);return;}
    if(next!==confirm){toast('Новые пароли не совпадают.',true);return;}
    try{const ok=await reauthenticate(user);if(!ok)return;await user.updatePassword(next);$('wp20NewPassword').value='';$('wp20ConfirmPassword').value='';await recordEvent('password_changed');toast('Пароль изменён.');}
    catch(error){toast('Не удалось изменить пароль: '+(error.code||error.message),true);}
  }

  async function startTotp(){
    const user=current();if(!user){toast('Сначала войдите в аккаунт.',true);return;}
    if(!user.emailVerified){toast('Сначала подтвердите email. Firebase требует подтверждённую почту для MFA.',true);return;}
    const generator=firebase.auth?.TotpMultiFactorGenerator;
    if(!user.multiFactor||!generator){toast('TOTP API недоступен в подключённой версии Firebase SDK.',true);return;}
    if(mfaFactors(user).some(f=>f.factorId==='totp')){toast('Приложение-аутентификатор уже подключено.');return;}
    try{
      const ok=await reauthenticate(user);if(!ok)return;
      const session=await user.multiFactor.getSession();
      pendingTotpSecret=await generator.generateSecret(session);
      const panel=$('wp20TotpSetup');if(panel)panel.hidden=false;
      safeText($('wp20TotpSecret'),pendingTotpSecret.secretKey||'Секрет не получен');
      const qr=$('wp20TotpQr');if(qr){qr.replaceChildren();const url=pendingTotpSecret.generateQrCodeUrl(user.email||'Weather Pro','Weather Pro');if(window.QRCode)new QRCode(qr,{text:url,width:164,height:164,colorDark:'#111827',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});else qr.textContent='QR-библиотека недоступна. Используйте секретный ключ вручную.';}
      toast('Отсканируйте QR-код в приложении-аутентификаторе и введите 6-значный код.');
    }catch(error){pendingTotpSecret=null;toast('Не удалось начать настройку TOTP: '+(error.code||error.message)+'. Проверьте, что TOTP MFA включена в Firebase Authentication with Identity Platform.',true);}
  }
  async function finishTotp(){
    const user=current(),code=String($('wp20TotpCode')?.value||'').replace(/\s/g,'');
    if(!user||!pendingTotpSecret){toast('Сначала начните настройку приложения-аутентификатора.',true);return;}
    if(!/^\d{6}$/.test(code)){toast('Введите шестизначный код из приложения.',true);return;}
    try{
      const assertion=firebase.auth.TotpMultiFactorGenerator.assertionForEnrollment(pendingTotpSecret,code);
      await user.multiFactor.enroll(assertion,'Weather Pro Authenticator');pendingTotpSecret=null;
      if($('wp20TotpSetup'))$('wp20TotpSetup').hidden=true;if($('wp20TotpCode'))$('wp20TotpCode').value='';
      await recordEvent('mfa_enabled');await user.reload();updateStatus();await refreshLists();toast('Двухфакторная защита TOTP включена.');
    }catch(error){toast('Не удалось подтвердить код: '+(error.code||error.message),true);}
  }
  async function disableTotp(){
    const user=current();if(!user)return;const factor=mfaFactors(user).find(f=>f.factorId==='totp');if(!factor){toast('TOTP не подключена.');return;}
    if(!confirm('Отключить приложение-аутентификатор для этого аккаунта?'))return;
    try{const ok=await reauthenticate(user);if(!ok)return;await user.multiFactor.unenroll(factor.uid);await recordEvent('mfa_disabled');await user.reload();updateStatus();await refreshLists();toast('Двухфакторная защита отключена.');}
    catch(error){toast('Не удалось отключить TOTP: '+(error.code||error.message),true);}
  }

  async function completeMfaLogin(error){
    if(error?.code!=='auth/multi-factor-auth-required')return false;
    try{
      const result=await resolveTotpChallenge(error);
      if(typeof window.wpAuthActivateUser==='function')await window.wpAuthActivateUser(result.user,'Вход с двухфакторной проверкой выполнен.');
      await registerDevice(result.user,true);return true;
    }catch(mfaError){toast('Не удалось пройти двухфакторную проверку: '+(mfaError.code||mfaError.message),true);return true;}
  }
  window.wp20HandleMfaLoginError=completeMfaLogin;

  async function signOutCurrent(){const user=current();if(!user)return;try{const ref=db()?.collection('users').doc(user.uid).collection('securitySessions').doc(deviceId());await recordEvent('sign_out');if(ref)await ref.delete().catch(()=>{});await auth().signOut();toast('Вы вышли из Weather Pro на этом устройстве.');if(typeof window.showPage==='function')window.showPage('home');}catch(error){toast('Не удалось завершить текущую сессию: '+(error.code||error.message),true);}}

  async function refresh(){await refreshLists();}
  function init(){
    if(initialized)return;initialized=true;
    $('wp20SendVerification')?.addEventListener('click',sendVerification);
    $('wp20RefreshVerification')?.addEventListener('click',refreshVerification);
    $('wp20PasswordSave')?.addEventListener('click',changePassword);
    $('wp20MfaStart')?.addEventListener('click',startTotp);
    $('wp20MfaFinish')?.addEventListener('click',finishTotp);
    $('wp20MfaDisable')?.addEventListener('click',disableTotp);
    $('wp20SignOutCurrent')?.addEventListener('click',signOutCurrent);
    $('wp20SecurityRefresh')?.addEventListener('click',refresh);
    const baseShow=window.showPage;
    if(typeof baseShow==='function'&&!window.wp20SecurityPageWrapped){window.showPage=function(id){const result=baseShow.apply(this,arguments);if(id==='security')setTimeout(refresh,60);return result;};window.wp20SecurityPageWrapped=true;}
    if(auth()?.onAuthStateChanged){auth().onAuthStateChanged(async user=>{
      updateStatus();
      if(!user){lastUserUid=null;return;}
      const newAuth=lastUserUid!==user.uid;lastUserUid=user.uid;
      await registerDevice(user,newAuth);
      if($('security-page')?.classList.contains('active'))refreshLists();
    });}
    updateStatus();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  window.wp20RefreshSecurity=refresh;
})();
