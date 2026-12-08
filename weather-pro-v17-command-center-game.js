/* Weather Pro V17.1.1 — standalone browser Command Center + playable Storm Runner. */
(function(){
  'use strict';
  const $ = id => document.getElementById(id);
  const FOUNDER_EMAIL = 'killedofficialbd@gmail.com';

  function currentAuthUser(){
    try {
      if(typeof fbAuth==='undefined' || !fbAuth) return null;
      // Wait for Firebase's first auth-state callback. Never trust a cached profile/fbUser.
      if(typeof fbAuthReady!=='undefined' && !fbAuthReady) return null;
      return fbAuth.currentUser || null;
    } catch(_) { return null; }
  }
  function isFounder(){ const u=currentAuthUser(); return !!u && String(u.email||'').trim().toLowerCase()===FOUNDER_EMAIL; }

  // Founder marker is presentation-only and is based on the active Firebase Auth identity,
  // never on editable profile text or a cached localStorage value.
  window.wp17UpdateFounderBadge = function(){
    const badge=$('wp17FounderBadge');
    const visible=isFounder();
    if(badge){ badge.hidden=!visible; badge.setAttribute('aria-hidden',String(!visible)); }
  };
  window.wp17UpdateFounderBadge();
  try {
    if(typeof fbAuth!=='undefined' && fbAuth?.onAuthStateChanged)
      fbAuth.onAuthStateChanged(()=>window.wp17UpdateFounderBadge());
  } catch(error) { console.warn('[WeatherPro/Foundation] Не удалось подписаться на состояние входа:',error); }

  function setText(id,value){const el=$(id);if(el)el.textContent=String(value??'—');}
  function status(label,ok,detail){return {label,ok,detail};}
  function buildChecks(){
    const user=currentAuthUser();
    let storageOk=false;
    try{const key='wp17_storage_probe';localStorage.setItem(key,'1');localStorage.removeItem(key);storageOk=true;}catch(_){storageOk=false;}
    const weather=typeof lastWeatherData!=='undefined'&&!!lastWeatherData;
    const checks=[
      status('JavaScript runtime',true,'Интерфейс и игровые модули загружены'),
      status('Firebase SDK',typeof fbReady!=='undefined'&&!!fbReady,typeof fbReady!=='undefined'&&fbReady?'Клиент инициализирован':'SDK не инициализирован'),
      status('Аккаунт',!!user, user ? (isFounder()?'Вход выполнен · Основатель':'Вход выполнен') : 'Гостевой режим'),
      status('Firestore',typeof fbDb!=='undefined'&&!!fbDb,typeof fbDb!=='undefined'&&fbDb?'Клиент Firestore готов':'Клиент Firestore недоступен'),
      status('Сеть',navigator.onLine===true,navigator.onLine?'Браузер сообщает: онлайн':'Нет сетевого соединения'),
      status('PWA / Service Worker','serviceWorker' in navigator,('serviceWorker' in navigator)?(navigator.serviceWorker.controller?'Service Worker управляет страницей':'Поддержка есть; контроллер может появиться после перезагрузки'):'Не поддерживается'),
      status('Локальное хранилище',storageOk,storageOk?'LocalStorage доступен':'Запись в LocalStorage заблокирована'),
      status('Погодные данные',weather,weather?`Последний загруженный город: ${lastWeatherData.name||currentCity||'выбранный город'}`:'Данные появятся после загрузки прогноза')
    ];
    return checks;
  }
  function renderCommandCenter(){
    const checks=buildChecks();
    const healthy=checks.filter(x=>x.ok).length;
    const score=Math.round(healthy/checks.length*100);
    setText('wp17SystemScore',`${score}%`);
    setText('wp17SystemScoreMeta',`${healthy} из ${checks.length} проверок доступны`);
    setText('wp17SystemState',score>=75?'Система в рабочем состоянии':score>=50?'Есть ограничения':'Требуется внимание');
    setText('wp17SystemCheckedAt',new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',second:'2-digit'}));
    setText('wp17CurrentVersion','v0.027 · Static Web · Native WebGL 2');
    const auth=checks.find(x=>x.label==='Аккаунт');
    setText('wp17AccountState',auth.ok?(isFounder()?'Основатель':'Подключён'):'Гость');
    setText('wp17NetworkState',navigator.onLine?'Онлайн':'Офлайн');
    setText('wp17WeatherState',checks.find(x=>x.label==='Погодные данные').ok?'Данные загружены':'Ожидает загрузки');
    const list=$('wp17SystemChecks');
    if(list)list.innerHTML=checks.map(c=>`<div class="wp17-scan-row"><span>${c.label}</span><strong style="color:${c.ok?'#34d399':'#fbbf24'}">${c.ok?'ДОСТУПНО':'ОГРАНИЧЕНО'} · ${c.detail.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))}</strong></div>`).join('');
    const led=$('wp17SystemLed');if(led){led.classList.toggle('warn',score<75);}
    window.wp17LastSystemReport={product:'Weather Pro',version:'v0.027',createdAt:new Date().toISOString(),score,checks:checks.map(c=>({name:c.label,available:c.ok,detail:c.detail})),runtime:{online:navigator.onLine,standalone:!!(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches),serviceWorkerSupported:'serviceWorker' in navigator,serviceWorkerControlled:!!navigator.serviceWorker?.controller,language:navigator.language,viewport:{width:innerWidth,height:innerHeight}},weather:{loaded:!!(typeof lastWeatherData!=='undefined'&&lastWeatherData),city:(typeof lastWeatherData!=='undefined'&&lastWeatherData?.name)||null}};
    return window.wp17LastSystemReport;
  }
  window.wp17RefreshCommandCenter=renderCommandCenter;
  window.wp17ExportSystemReport=function(){
    const report=renderCommandCenter();
    try{const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='weather-pro-system-report-v18.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);if(typeof showNotification==='function')showNotification('Отчёт Command Center сохранён');}
    catch(error){console.error('[WeatherPro/V17] Report export failed',error);if(typeof showNotification==='function')showNotification('Не удалось экспортировать отчёт',true);}
  };
  window.wp17CommandCenterOpened=function(){renderCommandCenter();};
  window.addEventListener('online',()=>{if($('command-center-page')?.classList.contains('active'))renderCommandCenter();});
  window.addEventListener('offline',()=>{if($('command-center-page')?.classList.contains('active'))renderCommandCenter();});

  /* Storm Runner 3D — Three.js client-side WebGL game; no Node.js or server dependency. */
  const gameCanvas=$('wp18StormCanvas3D');
  const fallbackWrap=$('wp18LegacyFallback');
  let gameActive=false,gameState='idle',gameRaf=0,gameLast=0,gameScene=null,gameRenderer=null,gameCamera=null,gameTHREE=null;
  let gameScore=0,gameBest=0,gameElapsed=0,gameSpeed=22,gameSpawn=0,orbSpawn=0,gameObjects=[],gameKeys={left:false,right:false,up:false,down:false,boost:false},gameThreeInitPromise=null,gameFallbackLoaded=false,gameFallbackPromise=null;
  const gameBounds={x:7.2,y:3.1};
  try{gameBest=Number(localStorage.getItem('wp17_storm_runner_best')||0)||0;}catch(_){gameBest=0;}
  function gameText(id,value){const el=$(id);if(el)el.textContent=String(value??'—');}
  function gameOverlay(title,copy,button){gameText('wp17GameOverlayTitle',title);gameText('wp17GameOverlayCopy',copy);gameText('wp17GameOverlayButton',button);const el=$('wp17GameOverlay');if(el)el.hidden=false;}
  function gameHideOverlay(){const el=$('wp17GameOverlay');if(el)el.hidden=true;}
  function gameStats(){gameText('wp17GameScore',gameScore);gameText('wp17GameBest',gameBest);gameText('wp17GameTime',Math.floor(gameElapsed)+'с');gameText('wp18GameSpeed',(gameKeys.boost?'1.8':'1.0')+'×');}
  function authGameUser(){try{return typeof fbAuth!=='undefined'&&fbAuthReady!==false?fbAuth?.currentUser||null:null;}catch(_){return null;}}
  async function saveGameRecord(){
    const user=authGameUser();
    if(!user||typeof fbDb==='undefined'||!fbDb||gameScore<=0)return;
    try{
      await fbDb.collection('wpGameRecords').add({uid:user.uid,displayName:String((typeof currentUser!=='undefined'&&currentUser?.name)||user.displayName||user.email?.split('@')[0]||'Игрок').slice(0,80),score:Math.min(100000,Math.max(0,Math.floor(gameScore))),duration:Math.min(3600,Math.max(0,Math.floor(gameElapsed))),createdAt:firebase.firestore.FieldValue.serverTimestamp()});
      if(typeof showNotification==='function')showNotification('Результат отправлен в таблицу рекордов Storm Runner.');
    }catch(error){console.warn('[WeatherPro/StormRunner] Рекорд не синхронизирован:',error.code||error.message);}
  }
  function v3CreateDrone(THREE){
    const root=new THREE.Group();
    const hullMat=new THREE.MeshStandardMaterial({color:0x182b43,metalness:.82,roughness:.24});
    const edgeMat=new THREE.MeshStandardMaterial({color:0x69cfff,metalness:.55,roughness:.22,emissive:0x073b68,emissiveIntensity:1.4});
    const glassMat=new THREE.MeshPhysicalMaterial({color:0x78d9ff,metalness:.2,roughness:.08,transmission:.18,transparent:true,opacity:.9,emissive:0x0b385a,emissiveIntensity:.7});
    const body=new THREE.Mesh(new THREE.CapsuleGeometry(.48,.95,5,12),hullMat);body.rotation.x=Math.PI/2;body.scale.set(.72,.8,1.35);body.castShadow=true;root.add(body);
    const nose=new THREE.Mesh(new THREE.ConeGeometry(.38,.95,8),edgeMat);nose.rotation.x=-Math.PI/2;nose.position.z=-1.03;root.add(nose);
    const cockpit=new THREE.Mesh(new THREE.SphereGeometry(.34,18,12),glassMat);cockpit.scale.set(.9,.62,1.32);cockpit.position.set(0,.31,-.12);root.add(cockpit);
    const wing=new THREE.Mesh(new THREE.BoxGeometry(3.35,.12,.58),hullMat);wing.position.set(0,-.04,.24);wing.castShadow=true;root.add(wing);
    const wingEdge=new THREE.Mesh(new THREE.BoxGeometry(3.12,.035,.07),edgeMat);wingEdge.position.set(0,.04,.12);root.add(wingEdge);
    const tail=new THREE.Mesh(new THREE.BoxGeometry(1.25,.1,.34),hullMat);tail.position.set(0,.32,.95);root.add(tail);
    const rotorMat=new THREE.MeshStandardMaterial({color:0x9acbdf,metalness:.82,roughness:.2,emissive:0x0b304d,emissiveIntensity:.45});
    const rotors=[];
    for(const x of [-1.48,1.48])for(const z of [-.12,.7]){
      const mount=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,.34,12),hullMat);mount.position.set(x,.02,z);root.add(mount);
      const r=new THREE.Group();r.position.set(x,.22,z);
      const hub=new THREE.Mesh(new THREE.CylinderGeometry(.105,.13,.13,16),edgeMat);r.add(hub);
      const blades=new THREE.Group();
      for(let b=0;b<3;b++){const blade=new THREE.Mesh(new THREE.BoxGeometry(.105,.025,.78),rotorMat);blade.position.z=.37;blade.rotation.y=b*Math.PI*2/3;blades.add(blade);}
      r.add(blades);r.userData.blades=blades;root.add(r);rotors.push(r);
    }
    // Landing skids, camera gimbal, sensor and navigation lamps add a more believable aircraft silhouette.
    const skidMat=new THREE.MeshStandardMaterial({color:0x101b2b,metalness:.72,roughness:.32});
    for(const x of [-.72,.72]){const strut=new THREE.Mesh(new THREE.CylinderGeometry(.045,.06,.48,8),skidMat);strut.position.set(x,-.48,.22);strut.rotation.z=x*.35;root.add(strut);const skid=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,1.05,8),skidMat);skid.rotation.z=Math.PI/2;skid.position.set(x,-.7,.28);root.add(skid);}
    const cameraPod=new THREE.Mesh(new THREE.SphereGeometry(.19,16,12),new THREE.MeshPhysicalMaterial({color:0x07111f,metalness:.3,roughness:.08}));cameraPod.position.set(0,-.24,-.92);cameraPod.scale.set(1,.8,1.2);root.add(cameraPod);
    const lens=new THREE.Mesh(new THREE.SphereGeometry(.085,14,10),new THREE.MeshBasicMaterial({color:0x35c9ff}));lens.position.set(0,-.25,-1.08);root.add(lens);
    const glow=new THREE.PointLight(0x20bfff,3.4,9);glow.position.set(0,-.3,1.45);root.add(glow);
    const navLight=new THREE.Mesh(new THREE.SphereGeometry(.075,10,8),new THREE.MeshBasicMaterial({color:0xff4d6d}));navLight.position.set(-1.7,.05,.23);root.add(navLight);
    const navLight2=navLight.clone();navLight2.material=new THREE.MeshBasicMaterial({color:0x55ffb7});navLight2.position.x=1.7;root.add(navLight2);
    root.userData.rotors=rotors;return root;
  }
  function v3Cloud(THREE,x,y,z,scale,dark=false){
    const group=new THREE.Group();group.position.set(x,y,z);group.scale.setScalar(scale);
    const mat=new THREE.MeshStandardMaterial({color:dark?0x202d40:0x8799ad,roughness:1,metalness:0,transparent:true,opacity:dark?.82:.58});
    const count=dark?11:8;
    for(let i=0;i<count;i++){
      const r=.72+Math.random()*.92;const mesh=new THREE.Mesh(new THREE.SphereGeometry(r,14,10),mat);
      mesh.position.set((Math.random()-.5)*4.8,(Math.random()-.5)*1.65,(Math.random()-.5)*3.3);
      mesh.scale.set(1.25,.72+Math.random()*.35,1.05);group.add(mesh);
    }
    // darker rain curtains under the storm cells
    if(dark){const veil=new THREE.Mesh(new THREE.CylinderGeometry(1.6,2.8,5.5,12,1,true),new THREE.MeshBasicMaterial({color:0x253b55,transparent:true,opacity:.13,side:THREE.DoubleSide,depthWrite:false}));veil.position.y=-3.1;group.add(veil);}
    return group;
  }
  function v3Bolt(THREE){
    const group=new THREE.Group();const points=[new THREE.Vector3(0,2,0),new THREE.Vector3(.25,1.25,.02),new THREE.Vector3(-.12,.75,.07),new THREE.Vector3(.28,.1,0),new THREE.Vector3(-.2,-.55,.06),new THREE.Vector3(.05,-1.35,0)];
    const curve=new THREE.CatmullRomCurve3(points);const core=new THREE.Mesh(new THREE.TubeGeometry(curve,22,.055,7,false),new THREE.MeshBasicMaterial({color:0xfff4c1}));group.add(core);
    const glow=new THREE.Mesh(new THREE.TubeGeometry(curve,22,.14,7,false),new THREE.MeshBasicMaterial({color:0xffb52e,transparent:true,opacity:.48,blending:THREE.AdditiveBlending,depthWrite:false}));group.add(glow);
    const light=new THREE.PointLight(0xffbb55,3,9);light.position.set(0,0,0);group.add(light);group.userData.radius=1.05;return group;
  }
  function v3Orb(THREE){
    const group=new THREE.Group();const core=new THREE.Mesh(new THREE.IcosahedronGeometry(.34,2),new THREE.MeshStandardMaterial({color:0x7eeaff,metalness:.35,roughness:.12,emissive:0x20bfff,emissiveIntensity:2.4}));group.add(core);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.58,.045,9,40),new THREE.MeshBasicMaterial({color:0x9bf4ff,transparent:true,opacity:.92}));ring.rotation.x=.85;group.add(ring);
    const aura=new THREE.PointLight(0x29caff,2,7);group.add(aura);group.userData.core=core;group.userData.ring=ring;return group;
  }
  let thunderAudio=null,thunderMuted=false;
  function playThunder(){
    if(thunderMuted)return;
    try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;thunderAudio=thunderAudio||new AC();if(thunderAudio.state==='suspended')thunderAudio.resume();
      const ctx=thunderAudio,now=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();osc.type='sawtooth';osc.frequency.setValueAtTime(58,now);osc.frequency.exponentialRampToValueAtTime(28,now+1.8);filter.type='lowpass';filter.frequency.value=115;gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.16,now+.08);gain.gain.exponentialRampToValueAtTime(.0001,now+2.6);osc.connect(filter);filter.connect(gain);gain.connect(ctx.destination);osc.start(now);osc.stop(now+2.7);
    }catch(_){/* audio is optional; visual storm remains fully playable */}
  }
  function gameResize(){if(!gameRenderer||!gameCamera||!gameCanvas)return;const box=gameCanvas.getBoundingClientRect();const w=Math.max(280,box.width||gameCanvas.clientWidth||900),h=Math.max(180,box.height||w*.5625);gameRenderer.setSize(w,h,false);gameCamera.aspect=w/h;gameCamera.updateProjectionMatrix();}
  function init3DGame(THREE){
    gameTHREE=THREE;const lowPowerDevice=matchMedia('(pointer:coarse)').matches||(Number(navigator.deviceMemory||8)<=4);const gameContextAttributes=window.wp025GetWebGLContextAttributes?.(true)||{alpha:false,antialias:!lowPowerDevice,depth:true,stencil:false,powerPreference:lowPowerDevice?'low-power':'high-performance',preserveDrawingBuffer:false};const gameGL=gameCanvas?.getContext('webgl2',gameContextAttributes);if(!gameGL)throw new Error('Storm Runner: WebGL 2 недоступен. Запускается 2D-резерв.');const gameGLVersion=String(gameGL.getParameter(gameGL.VERSION)||'');if(!/WebGL 2/i.test(gameGLVersion))throw new Error('Storm Runner получил не WebGL 2: '+gameGLVersion);const renderer=new THREE.WebGLRenderer({canvas:gameCanvas,context:gameGL,...gameContextAttributes});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,lowPowerDevice?1.1:1.5));renderer.setSize(gameCanvas.clientWidth||960,540,false);renderer.shadowMap.enabled=!lowPowerDevice;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;gameRenderer=renderer;
    const scene=new THREE.Scene();scene.background=new THREE.Color(0x08162b);scene.fog=new THREE.FogExp2(0x0a1a30,.012);gameScene=scene;
    const camera=new THREE.PerspectiveCamera(58,1,.1,190);camera.position.set(0,5.2,13.5);camera.lookAt(0,.3,-18);gameCamera=camera;
    scene.add(new THREE.HemisphereLight(0x9bcfff,0x101a2b,1.4));const sun=new THREE.DirectionalLight(0xc3ddff,2.35);sun.position.set(-7,13,8);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.near=1;sun.shadow.camera.far=48;scene.add(sun);
    const fill=new THREE.PointLight(0x1d91db,65,65);fill.position.set(8,3,-25);scene.add(fill);
    const horizon=new THREE.Mesh(new THREE.SphereGeometry(110,32,20),new THREE.MeshBasicMaterial({color:0x0c2138,side:THREE.BackSide}));scene.add(horizon);
    const starsGeo=new THREE.BufferGeometry(),starPos=[];for(let i=0;i<620;i++)starPos.push((Math.random()-.5)*150,Math.random()*75+5,-Math.random()*145);starsGeo.setAttribute('position',new THREE.Float32BufferAttribute(starPos,3));scene.add(new THREE.Points(starsGeo,new THREE.PointsMaterial({color:0xb8dfff,size:.16,transparent:true,opacity:.8,sizeAttenuation:true})));
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(38,190),new THREE.MeshStandardMaterial({color:0x142b42,roughness:.88,metalness:.14,transparent:true,opacity:.65}));floor.rotation.x=-Math.PI/2;floor.position.set(0,-5.2,-62);floor.receiveShadow=true;scene.add(floor);
    const grid=new THREE.GridHelper(42,42,0x2c91c4,0x28415e);grid.position.set(0,-5.05,-55);grid.scale.set(1,1,3.5);const gm=grid.material;gm.transparent=true;gm.opacity=.2;scene.add(grid);
    const trackMat=new THREE.MeshBasicMaterial({color:0x25a9e0,transparent:true,opacity:.27});for(const x of [-gameBounds.x,gameBounds.x]){const line=new THREE.Mesh(new THREE.BoxGeometry(.035,.03,170),trackMat);line.position.set(x,-4.92,-65);scene.add(line);}
    const cloudGroups=[];for(let i=0;i<30;i++){const dark=i%3!==0;const c=v3Cloud(THREE,(Math.random()-.5)*39,-1.8+Math.random()*5,-Math.random()*125,1.55+Math.random()*2.5,dark);scene.add(c);cloudGroups.push(c);}
    // Rain is a single lightweight point cloud, so mobile devices avoid thousands of draw calls.
    const rainCount=matchMedia('(pointer:coarse)').matches?650:1250;const rainPositions=new Float32Array(rainCount*3);for(let i=0;i<rainCount;i++){rainPositions[i*3]=(Math.random()-.5)*42;rainPositions[i*3+1]=Math.random()*25-2;rainPositions[i*3+2]=-Math.random()*105;}
    const rainGeo=new THREE.BufferGeometry();rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPositions,3));const rain=new THREE.Points(rainGeo,new THREE.PointsMaterial({color:0xa9d9ff,size:.075,transparent:true,opacity:.43,depthWrite:false,sizeAttenuation:true}));scene.add(rain);
    const stormFlash=new THREE.PointLight(0xb9dcff,0,95);stormFlash.position.set(0,12,-32);scene.add(stormFlash);
    const drone=v3CreateDrone(THREE);drone.position.set(0,.1,3);drone.scale.setScalar(.92);scene.add(drone);
    gameScene.userData={drone,cloudGroups,obstacles:[],floor,grid,trackMat,stormLights:[],rain,rainGeo,stormFlash,flashTimer:4+Math.random()*5,flashStrength:0};
    gameResize();window.addEventListener('resize',gameResize,{passive:true});
    const ro=window.ResizeObserver?new ResizeObserver(gameResize):null;if(ro)ro.observe(gameCanvas.parentElement);gameScene.userData.resizeObserver=ro;
    gameText('wp18GameEngineState','3D ENGINE · ГОТОВ · WebGL 2');
    return scene;
  }
  function gameAddObject(type){
    if(!gameTHREE||!gameScene)return;const THREE=gameTHREE;const x=(Math.random()-.5)*12.6,y=type==='orb'?.1+Math.random()*2.2:-.1+Math.random()*2.6,z=-72;
    const object=type==='orb'?v3Orb(THREE):v3Bolt(THREE);object.position.set(x,y,z);if(type==='bolt'){object.rotation.z=(Math.random()-.5)*.22;object.scale.set(.86+Math.random()*.3,.86+Math.random()*.4,.86);}gameScene.add(object);gameObjects.push({type,object,x,y,z,passed:false});
  }
  function gameDisposeObject(item){gameScene?.remove(item.object);item.object.traverse?.(node=>{if(node.geometry)node.geometry.dispose();if(node.material){if(Array.isArray(node.material))node.material.forEach(m=>m.dispose());else node.material.dispose();}});}
  function gameStep(dt){
    if(!gameScene)return;const data=gameScene.userData,drone=data.drone;gameElapsed+=dt;
    gameSpeed=22+Math.min(12,gameElapsed*.12);const speed=gameSpeed*(gameKeys.boost?1.55:1);gameText('wp18GameSpeed',(gameKeys.boost?'1.6':'1.0')+'×');
    const mx=(gameKeys.right?1:0)-(gameKeys.left?1:0),my=(gameKeys.up?1:0)-(gameKeys.down?1:0);
    drone.position.x=THREEClamp(drone.position.x+mx*8.4*dt,-gameBounds.x,gameBounds.x);drone.position.y=THREEClamp(drone.position.y+my*5.4*dt,-.25,gameBounds.y);
    drone.rotation.z+=(Math.max(-.24,Math.min(.24,-mx*.28))-drone.rotation.z)*Math.min(1,dt*6);drone.rotation.x+=(my*.1-drone.rotation.x)*Math.min(1,dt*4);
    drone.userData.rotors.forEach((r,i)=>{r.userData.blades.rotation.y+=dt*(gameKeys.boost?52:38)*(i%2?1:-1);});
    gameSpawn-=dt;orbSpawn-=dt;if(gameSpawn<=0){gameAddObject('bolt');gameSpawn=Math.max(.5,1.25-gameElapsed*.006)+Math.random()*.45;}if(orbSpawn<=0){gameAddObject('orb');orbSpawn=1.05+Math.random()*1.1;}
    for(let i=gameObjects.length-1;i>=0;i--){const item=gameObjects[i];item.z+=speed*dt;item.object.position.z=item.z;if(item.type==='orb'){item.object.rotation.y+=dt*1.8;item.object.rotation.x+=dt*.7;item.object.userData.ring.rotation.z+=dt*1.2;}else item.object.rotation.y+=dt*.22;
      const dx=item.x-drone.position.x,dy=item.y-drone.position.y,dz=item.z-drone.position.z;const dist=Math.sqrt(dx*dx+dy*dy+dz*dz);
      if(dist<(item.type==='orb'?1.35:1.15)){if(item.type==='orb'){gameScore+=15;gameDisposeObject(item);gameObjects.splice(i,1);continue;}gameOver();return;}
      if(item.z>7){if(item.type==='bolt')gameScore+=1;gameDisposeObject(item);gameObjects.splice(i,1);}
    }
    data.cloudGroups.forEach(c=>{c.position.z+=speed*.22*dt;c.position.x+=Math.sin(gameElapsed*.12+c.position.z*.03)*.012;if(c.position.z>15){c.position.z=-120-Math.random()*25;c.position.x=(Math.random()-.5)*39;}});
    const rainAttr=data.rainGeo.attributes.position;for(let i=0;i<rainAttr.count;i++){let y=rainAttr.getY(i)-speed*1.05*dt,z=rainAttr.getZ(i)+speed*.72*dt;if(y< -7){y=19+Math.random()*8;z=-Math.random()*105;}if(z>15)z=-105-Math.random()*20;rainAttr.setY(i,y);rainAttr.setZ(i,z);}rainAttr.needsUpdate=true;
    data.grid.position.z+=speed*.32*dt;if(data.grid.position.z>8)data.grid.position.z=-65;
    data.flashTimer-=dt;if(data.flashTimer<=0){data.flashStrength=1;data.flashTimer=5+Math.random()*8;data.stormFlash.intensity=18+Math.random()*22;playThunder();}
    data.flashStrength=Math.max(0,data.flashStrength-dt*3.8);data.stormFlash.intensity=Math.max(0,data.stormFlash.intensity-dt*42);
    const t=gameElapsed;drone.position.y+=Math.sin(t*3.2)*.018;gameStats();
  }
  function THREEClamp(v,min,max){return Math.max(min,Math.min(max,v));}
  function gameRender(dt){if(!gameRenderer||!gameScene)return;const t=performance.now()*.001;const drone=gameScene.userData.drone;if(drone){const targetX=drone.position.x*.2;gameCamera.position.x+=(targetX-gameCamera.position.x)*.035;const shake=(gameScene.userData.flashStrength||0)*.055;gameCamera.position.y=5.2+(Math.random()-.5)*shake;gameCamera.lookAt(drone.position.x*.25,.45+drone.position.y*.12,-18);}
    const lights=gameScene.userData.stormLights;if(lights){lights.forEach((l,i)=>{l.intensity=2+Math.max(0,Math.sin(t*3+i*2))*1.8;});}
    gameRenderer.render(gameScene,gameCamera);
  }
  function gameFrame(ts){gameRaf=0;if(!gameActive||!gameRenderer)return;const dt=gameLast?Math.min((ts-gameLast)/1000,.035):0;gameLast=ts;if(gameState==='running')gameStep(dt);gameRender(dt);if(gameActive)gameRaf=requestAnimationFrame(gameFrame);}
  function gameStartLoop(){if(gameActive&&gameRenderer&&!gameRaf){gameLast=0;gameRaf=requestAnimationFrame(gameFrame);}}
  function gameReset(){gameScore=0;gameElapsed=0;gameSpawn=.6;orbSpawn=1.2;gameSpeed=22;gameKeys={left:false,right:false,up:false,down:false,boost:false};gameObjects.forEach(gameDisposeObject);gameObjects=[];if(gameScene?.userData?.drone){gameScene.userData.drone.position.set(0,.1,3);gameScene.userData.drone.rotation.set(0,0,0);}gameState='running';gameHideOverlay();gameStats();gameStartLoop();}
  async function gameOver(){gameState='over';if(gameScore>gameBest){gameBest=gameScore;try{localStorage.setItem('wp17_storm_runner_best',String(gameBest));}catch(_){}}gameStats();gameOverlay('Полёт завершён',`Счёт: ${gameScore} · Рекорд: ${gameBest}. Продолжай маневрировать и используй ускорение в подходящий момент.`,'Новый полёт');await saveGameRecord();}
  window.wp17GameStart=function(){gameReset();};
  window.wp17GamePause=function(){if(gameState==='running'){gameState='paused';gameText('wp17GamePauseButton','Продолжить');}else if(gameState==='paused'){gameState='running';gameText('wp17GamePauseButton','Пауза');gameStartLoop();}};
  window.wp17GameReset=function(){gameReset();};
  window.wp17GamePageOpened=async function(){gameActive=true;if(gameState==='idle')gameOverlay('Storm Runner 3D','Пилотируй дрон над грозовым фронтом. Уклоняйся от разрядов, собирай голубые энергетические ядра.','Начать полёт');await start3D();if(gameRenderer){gameStartLoop();gameStats();}};
  window.wp17GamePageClosed=function(){gameActive=false;Object.keys(gameKeys).forEach(k=>gameKeys[k]=false);if(gameRaf){cancelAnimationFrame(gameRaf);gameRaf=0;}};
  function bindGameControl(id,key){const button=$(id);if(!button)return;const set=(value,e)=>{e?.preventDefault();gameKeys[key]=value;button.classList.toggle('pressed',value);};button.addEventListener('pointerdown',e=>{set(true,e);try{button.setPointerCapture(e.pointerId);}catch(_){}});['pointerup','pointercancel','pointerleave','lostpointercapture'].forEach(type=>button.addEventListener(type,e=>set(false,e)));}
  bindGameControl('wp17GameLeft','left');bindGameControl('wp17GameRight','right');bindGameControl('wp18GameUp','up');bindGameControl('wp18GameDown','down');bindGameControl('wp18GameBoost','boost');
  $('wp18GameStart')?.addEventListener('click',()=>window.wp17GameStart());$('wp18GameSound')?.addEventListener('click',()=>{thunderMuted=!thunderMuted;const b=$('wp18GameSound');if(b){b.innerHTML=thunderMuted?'<i class="fa-solid fa-volume-xmark"></i> Звук выключен':'<i class="fa-solid fa-volume-high"></i> Звук включён';b.setAttribute('aria-pressed',String(!thunderMuted));}});$('wp17GamePauseButton')?.addEventListener('click',()=>window.wp17GamePause());$('wp17GameResetButton')?.addEventListener('click',()=>window.wp17GameReset());$('wp17GameOverlayButton')?.addEventListener('click',()=>window.wp17GameStart());
  window.addEventListener('keydown',e=>{if(!gameActive||gameState!=='running')return;const k=e.key.toLowerCase();const map={arrowleft:'left',a:'left',arrowright:'right',d:'right',arrowup:'up',w:'up',arrowdown:'down',s:'down',shift:'boost'};if(map[k]){gameKeys[map[k]]=true;e.preventDefault();}});
  window.addEventListener('keyup',e=>{const k=e.key.toLowerCase();const map={arrowleft:'left',a:'left',arrowright:'right',d:'right',arrowup:'up',w:'up',arrowdown:'down',s:'down',shift:'boost'};if(map[k])gameKeys[map[k]]=false;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){Object.keys(gameKeys).forEach(k=>gameKeys[k]=false);if(gameState==='running'){gameState='paused';gameText('wp17GamePauseButton','Продолжить');}}});
  async function start3D(){
    if(gameRenderer)return true;
    if(gameThreeInitPromise)return gameThreeInitPromise;
    gameThreeInitPromise=(async()=>{
      try{
        gameText('wp18GameEngineState','WEBGL 2 · ЗАГРУЗКА');
        let THREE=null,lastError=null;
        for(const url of ['https://cdn.jsdelivr.net/npm/three@0.168.0/build/three.module.js','https://unpkg.com/three@0.168.0/build/three.module.js']){
          try{THREE=await import(url);if(THREE?.WebGLRenderer)break;}catch(e){lastError=e;}
        }
        if(!THREE?.WebGLRenderer)throw lastError||new Error('Не удалось загрузить Three.js');
        init3DGame(THREE);
        if(gameActive)gameStartLoop();
        return true;
      }catch(error){
        console.warn('[WeatherPro/StormRunner] WebGL 2 недоступен, включаем 2D fallback:',error);
        gameText('wp18GameEngineState','WEBGL 2 НЕДОСТУПЕН · 2D');
        if(gameCanvas)gameCanvas.style.display='none';
        if(fallbackWrap)fallbackWrap.hidden=false;
        if(!gameFallbackPromise){
          gameFallbackPromise=new Promise(resolve=>{
            const script=document.createElement('script');
            script.src='./weather-pro-v17-game-fallback.js?v=0.027';
            script.onload=()=>{
              gameFallbackLoaded=true;
              resolve(false);
              // The fallback module replaces wp17GamePageOpened; call that new handler once loaded.
              if(gameActive&&typeof window.wp17GamePageOpened==='function')window.wp17GamePageOpened();
            };
            script.onerror=()=>{
              gameOverlay('Игра недоступна','Не удалось загрузить 3D-движок и резервный режим. Проверь соединение и обнови страницу.','Повторить');
              resolve(false);
            };
            document.body.appendChild(script);
          });
        }
        await gameFallbackPromise;
        return false;
      }
    })().finally(()=>{gameThreeInitPromise=null;});
    return gameThreeInitPromise;
  }
})();
