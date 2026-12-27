/* FPV STRIKE — native WebGL 2 game module for Weather Pro. Static hosting only. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const canvas = $('wp18StormCanvas3D');
  if (!canvas) return;

  const ui = {
    score: $('wp17GameScore'), best: $('wp17GameBest'), time: $('wp17GameTime'), speed: $('wp18GameSpeed'),
    state: $('wp18GameEngineState'), overlay: $('wp17GameOverlay'), overlayTitle: $('wp17GameOverlayTitle'),
    overlayCopy: $('wp17GameOverlayCopy'), overlayButton: $('wp17GameOverlayButton'), pause: $('wp17GamePauseButton'),
    weather: $('wp30Weather'), sound: $('wp18GameSound'), ammo: $('fpvAmmo'), altitude: $('fpvAltitude'),
    battery: $('fpvBattery'), heading: $('fpvHeading'), target: $('fpvTarget'), radar: $('fpvRadar'),
    quality: $('fpvQuality'), fullscreen: $('fpvFullscreen'), mouse: $('fpvMouseLock'), mission: $('fpvMissionStatus'),
    fire: $('fpvFireButton')
  };

  let THREE = null, renderer = null, scene = null, camera = null, gameRAF = 0, lastFrame = 0;
  let gameActive = false, gameState = 'idle', initPromise = null, score = 0, best = 0, elapsed = 0;
  let weather = 'clear', soundEnabled = true, pointerLocked = false, dragLook = false;
  let audio = null, audioNodes = null, player = null, targetList = [], rockets = [], effects = [], clouds = [], rain = null, rainPositions = null;
  let roadGroup = null, roadMeshes = [], buildingColliders = [], worldBounds = {x: 560, zMin: -1320, zMax: 180};
  let fireCooldown = 0, reloadClock = 0, ammo = 8, battery = 100, lightningClock = 8, lightningFlash = 0;
  let cameraShake = 0, targetLock = null, missionKills = 0, frameCounter = 0;
  const keys = Object.create(null);
  const keyMap = {w:'pitchForward',s:'pitchBack',a:'rollLeft',d:'rollRight',q:'yawLeft',e:'yawRight',arrowleft:'yawLeft',arrowright:'yawRight',arrowup:'climb',arrowdown:'descend',shift:'boost', ' ':'fire'};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a,b,t) => a+(b-a)*t;
  const rand = (a,b) => a + Math.random()*(b-a);
  const fmt = n => String(Math.round(n));

  try { best = Number(localStorage.getItem('wp_fpv_strike_best') || 0) || 0; } catch (_) {}
  if (ui.best) ui.best.textContent = best;

  function text(el, value) { if (el) el.textContent = String(value); }
  function overlay(title, copy, button) {
    text(ui.overlayTitle, title); text(ui.overlayCopy, copy); text(ui.overlayButton, button);
    if (ui.overlay) ui.overlay.hidden = false;
  }
  function hideOverlay() { if (ui.overlay) ui.overlay.hidden = true; }
  function setState(value) {
    gameState = value;
    if (ui.pause) ui.pause.innerHTML = value === 'paused' ? '<i class="fa-solid fa-play"></i> Продолжить' : '<i class="fa-solid fa-pause"></i> Пауза';
    text(ui.state, value === 'running' ? 'FPV LINK · ACTIVE' : value === 'paused' ? 'FLIGHT PAUSED' : value === 'over' ? 'FLIGHT ENDED' : 'WEBGL 2 · READY');
  }

  function updateStats() {
    text(ui.score, score); text(ui.best, best); text(ui.time, `${Math.floor(elapsed)}с`);
    text(ui.speed, `${Math.round(player ? player.velocity.length() * 3.6 : 0)} км/ч`);
    text(ui.ammo, `${ammo} / 8`); text(ui.altitude, `${Math.max(0,Math.round(player ? player.position.y : 0))} м`);
    text(ui.battery, `${Math.max(0,Math.round(battery))}%`);
    text(ui.heading, `${Math.round(((player?.yaw || 0) * 180/Math.PI + 360) % 360)}°`);
    text(ui.target, targetLock ? 'ЦЕЛЬ В ПРИЦЕЛЕ' : 'ПОИСК ЦЕЛИ');
  }

  function makeNoiseBuffer(ctx, seconds = 2) {
    const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * seconds)), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i=0;i<data.length;i++) { const white = Math.random()*2-1; last = last*.86 + white*.14; data[i] = last*.72 + white*.28; }
    return buffer;
  }
  function initAudio() {
    if (audio || !soundEnabled) { audio?.resume?.().catch(()=>{}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      const ctx = new AC();
      const master = ctx.createGain(); master.gain.value = .72; master.connect(ctx.destination);
      const engineFilter = ctx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 850; engineFilter.connect(master);
      const engineGain = ctx.createGain(); engineGain.gain.value = .045; engineGain.connect(engineFilter);
      const motorA = ctx.createOscillator(); motorA.type = 'sawtooth'; motorA.frequency.value = 92; motorA.connect(engineGain); motorA.start();
      const motorB = ctx.createOscillator(); motorB.type = 'triangle'; motorB.frequency.value = 184; motorB.detune.value = 7; motorB.connect(engineGain); motorB.start();
      const windSource = ctx.createBufferSource(); windSource.buffer = makeNoiseBuffer(ctx, 3); windSource.loop = true;
      const windFilter = ctx.createBiquadFilter(); windFilter.type = 'lowpass'; windFilter.frequency.value = 420;
      const windGain = ctx.createGain(); windGain.gain.value = .018; windSource.connect(windFilter); windFilter.connect(windGain); windGain.connect(master); windSource.start();
      const rainSource = ctx.createBufferSource(); rainSource.buffer = makeNoiseBuffer(ctx, 3); rainSource.loop = true;
      const rainFilter = ctx.createBiquadFilter(); rainFilter.type = 'bandpass'; rainFilter.frequency.value = 1500; rainFilter.Q.value = .55;
      const rainGain = ctx.createGain(); rainGain.gain.value = 0; rainSource.connect(rainFilter); rainFilter.connect(rainGain); rainGain.connect(master); rainSource.start();
      audio = ctx; audioNodes = {master,engineFilter,engineGain,motorA,motorB,windFilter,windGain,rainFilter,rainGain};
      ctx.resume().catch(()=>{}); syncAudio();
    } catch (e) { console.warn('[FPV STRIKE] Audio unavailable:', e); }
  }
  function syncAudio() {
    if (!audioNodes || !audio) return;
    const n = audioNodes, now = audio.currentTime;
    const active = gameActive && gameState === 'running' && soundEnabled;
    n.master.gain.setTargetAtTime(soundEnabled ? .72 : 0, now, .12);
    n.engineGain.gain.setTargetAtTime(active ? .035 + Math.min(.09, (player?.velocity.length()||0)*.0015) : .008, now, .18);
    n.engineFilter.frequency.setTargetAtTime(600 + Math.min(1500,(player?.velocity.length()||0)*12), now, .2);
    n.windGain.gain.setTargetAtTime(active ? .012 + Math.min(.09,(player?.velocity.length()||0)*.0016) : .004, now, .3);
    n.windFilter.frequency.setTargetAtTime(280 + Math.min(900,(player?.velocity.length()||0)*7), now, .3);
    n.rainGain.gain.setTargetAtTime(active && weather !== 'clear' ? (weather === 'snow' ? .025 : .075) : 0, now, .4);
    n.rainFilter.frequency.setTargetAtTime(weather === 'snow' ? 700 : 1700, now, .35);
    const motorFreq = 78 + (player?.velocity.length()||0)*1.25 + (keys.boost?35:0);
    n.motorA.frequency.setTargetAtTime(motorFreq, now, .08); n.motorB.frequency.setTargetAtTime(motorFreq*2.02, now, .08);
  }
  function transient({freq=180,duration=.18,type='sine',volume=.12,slide=0,filter=2400}={}) {
    if (!audio || !soundEnabled) return;
    const ctx=audio, now=ctx.currentTime, osc=ctx.createOscillator(), gain=ctx.createGain(), f=ctx.createBiquadFilter();
    osc.type=type; osc.frequency.setValueAtTime(Math.max(20,freq),now); if(slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20,freq+slide),now+duration);
    f.type='lowpass'; f.frequency.value=filter; gain.gain.setValueAtTime(.0001,now); gain.gain.exponentialRampToValueAtTime(volume,now+.012); gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    osc.connect(f); f.connect(gain); gain.connect(audioNodes?.master||ctx.destination); osc.start(now); osc.stop(now+duration+.02);
  }
  function noiseBurst(duration=.8, volume=.15, cutoff=500) {
    if (!audio || !soundEnabled) return;
    const ctx=audio, src=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain(), now=ctx.currentTime;
    src.buffer=makeNoiseBuffer(ctx,Math.max(.5,duration)); filter.type='lowpass'; filter.frequency.value=cutoff;
    gain.gain.setValueAtTime(.0001,now); gain.gain.exponentialRampToValueAtTime(volume,now+.025); gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    src.connect(filter);filter.connect(gain);gain.connect(audioNodes?.master||ctx.destination);src.start(now);src.stop(now+duration+.03);
  }
  function thunderSound() { noiseBurst(3.2,.23,145); transient({freq:48,duration:2.8,type:'sawtooth',volume:.12,slide:-22,filter:115}); }

  function makeCanvasTexture(THREE, base, night=false) {
    const c=document.createElement('canvas');c.width=256;c.height=512;const x=c.getContext('2d');
    const g=x.createLinearGradient(0,0,256,512);g.addColorStop(0,base);g.addColorStop(1,'#1c2b3a');x.fillStyle=g;x.fillRect(0,0,256,512);
    for(let row=0;row<13;row++) for(let col=0;col<6;col++) {
      const px=13+col*40, py=12+row*38; const lit=Math.random()<(night?.62:.24);
      x.fillStyle=lit?'#e7cf9b':'#23394b';x.fillRect(px,py,22,25);
      x.fillStyle=lit?'rgba(255,230,174,.22)':'rgba(125,170,205,.14)';x.fillRect(px+2,py+2,18,3);
    }
    x.fillStyle='rgba(8,15,24,.7)';x.fillRect(0,0,256,12);x.fillRect(0,498,256,14);
    const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;return tex;
  }
  function addMesh(THREE, parent, geo, mat, pos, scale, rot) {
    const m=new THREE.Mesh(geo,mat);m.position.set(...pos);if(scale)m.scale.set(...scale);if(rot)m.rotation.set(...rot);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
  }
  function createWorld(THREE) {
    scene=new THREE.Scene();scene.background=new THREE.Color(0x86a9c5);scene.fog=new THREE.Fog(0x8ba9bf,420,1500);
    const hemi=new THREE.HemisphereLight(0xdcecff,0x59645f,2.1);scene.add(hemi);
    const sun=new THREE.DirectionalLight(0xffe7c1,3.0);sun.position.set(-340,520,260);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-420;sun.shadow.camera.right=420;sun.shadow.camera.top=420;sun.shadow.camera.bottom=-420;sun.shadow.camera.far=1300;sun.shadow.bias=-.0002;scene.add(sun);
    const fill=new THREE.DirectionalLight(0xa6c9e8,.75);fill.position.set(280,160,-500);scene.add(fill);
    const groundMat=new THREE.MeshStandardMaterial({color:0x66765f,roughness:1});
    const ground=addMesh(THREE,scene,new THREE.PlaneGeometry(1500,1900,90,90),groundMat,[0,-2,-620],[1,1,1],[-Math.PI/2,0,0]);
    const gpos=ground.geometry.attributes.position;
    for(let i=0;i<gpos.count;i++){const x=gpos.getX(i),z=gpos.getY(i);gpos.setZ(i,Math.sin(x*.007)*1.8+Math.cos(z*.009)*1.3+Math.sin((x+z)*.015)*.6);}
    ground.geometry.computeVertexNormals();

    const asphalt=new THREE.MeshStandardMaterial({color:0x303b43,roughness:.92,metalness:.02});
    const wetAsphalt=new THREE.MeshStandardMaterial({color:0x26343e,roughness:.43,metalness:.16});
    const lineMat=new THREE.MeshStandardMaterial({color:0xd9d4b8,roughness:.8});
    const sidewalkMat=new THREE.MeshStandardMaterial({color:0x8b918e,roughness:.9});
    const roadRoot=new THREE.Group();scene.add(roadRoot);roadGroup=roadRoot;roadMeshes=[];
    const roadGeo=new THREE.PlaneGeometry(22,1700);const crossGeo=new THREE.PlaneGeometry(1500,21);
    for(let x=-520;x<=520;x+=130){const road=addMesh(THREE,roadRoot,roadGeo,asphalt,[x,-1.65,-640],null,[-Math.PI/2,0,0]);roadMeshes.push(road);const walk1=addMesh(THREE,roadRoot,new THREE.PlaneGeometry(3,1700),sidewalkMat,[x-13,-1.52,-640],null,[-Math.PI/2,0,0]);const walk2=walk1.clone();walk2.position.x=x+13;roadRoot.add(walk2);}
    for(let z=70;z>=-1300;z-=110){const road=addMesh(THREE,roadRoot,crossGeo,asphalt,[0,-1.62,z],null,[-Math.PI/2,0,0]);roadMeshes.push(road);}
    // Dashed centre markings, short enough to stay cheap.
    const dashGeo=new THREE.PlaneGeometry(.32,8);
    const dashCountA=9*62, dashA=new THREE.InstancedMesh(dashGeo,lineMat,dashCountA), dashDummy=new THREE.Object3D();let dashIndex=0;
    for(let x=-520;x<=520;x+=130) for(let z=45;z>=-1300;z-=22){dashDummy.position.set(x,-1.48,z);dashDummy.rotation.set(-Math.PI/2,0,0);dashDummy.scale.set(1,1,1);dashDummy.updateMatrix();dashA.setMatrixAt(dashIndex++,dashDummy.matrix);}
    dashA.count=dashIndex;dashA.instanceMatrix.needsUpdate=true;roadRoot.add(dashA);
    const crossGeoMarks=new THREE.PlaneGeometry(8,.28), dashCountB=13*42, dashB=new THREE.InstancedMesh(crossGeoMarks,lineMat,dashCountB);dashIndex=0;
    for(let z=70;z>=-1300;z-=110) for(let x=-700;x<=700;x+=34){dashDummy.position.set(x,-1.47,z);dashDummy.rotation.set(-Math.PI/2,0,0);dashDummy.scale.set(1,1,1);dashDummy.updateMatrix();dashB.setMatrixAt(dashIndex++,dashDummy.matrix);}
    dashB.count=dashIndex;dashB.instanceMatrix.needsUpdate=true;roadRoot.add(dashB);

    const palette=['#526273','#596a78','#687a84','#7a817f','#6c7279','#596b70'];
    const tex=makeCanvasTexture(THREE,palette[0],false);
    const buildingMat=new THREE.MeshStandardMaterial({map:tex,color:0xffffff,roughness:.84,metalness:.08});
    const buildingGeo=new THREE.BoxGeometry(1,1,1);
    const inst=new THREE.InstancedMesh(buildingGeo,buildingMat,520);inst.castShadow=true;inst.receiveShadow=true;
    const dummy=new THREE.Object3D();let idx=0;
    buildingColliders=[];
    for(let gx=-4;gx<4;gx++) for(let gz=0;gz<12;gz++) {
      const blockX=gx*130+65, blockZ=15-gz*110;
      for(let j=0;j<3;j++) {
        if(Math.random()<.14) continue;
        let x=blockX+rand(-43,43),z=blockZ+rand(-42,42);
        if(x>255 && x<440) continue; // river corridor
        const w=rand(17,34),d=rand(17,34),h=rand(12,82);
        dummy.position.set(x,-2+h/2,z);dummy.scale.set(w,h,d);dummy.rotation.y=rand(-.08,.08);dummy.updateMatrix();inst.setMatrixAt(idx,dummy.matrix);
        const shade=new THREE.Color(palette[Math.floor(Math.random()*palette.length)]);inst.setColorAt(idx,shade);
        buildingColliders.push({x,z,halfX:w/2,halfZ:d/2,height:h});idx++;
      }
    }
    inst.count=idx;inst.instanceMatrix.needsUpdate=true;if(inst.instanceColor)inst.instanceColor.needsUpdate=true;scene.add(inst);

    // Low-rise housing and industrial sheds create a varied skyline.
    const smallGeo=new THREE.BoxGeometry(1,1,1);const smallMat=new THREE.MeshStandardMaterial({color:0x938d80,roughness:.9});
    const houses=new THREE.InstancedMesh(smallGeo,smallMat,300);let hi=0;
    for(let i=0;i<230;i++){
      const x=rand(-525,525),z=rand(-1260,100);if(x>245&&x<445)continue;
      if(Math.abs(x%130)<21||Math.abs((z-70)%110)<18)continue;
      const w=rand(11,21),d=rand(12,24),h=rand(5,13);dummy.position.set(x,-2+h/2,z);dummy.scale.set(w,h,d);dummy.rotation.y=rand(-.2,.2);dummy.updateMatrix();houses.setMatrixAt(hi++,dummy.matrix);
      buildingColliders.push({x,z,halfX:w/2,halfZ:d/2,height:h});
    }
    houses.count=hi;houses.instanceMatrix.needsUpdate=true;scene.add(houses);

    // Rooftop structures and water tanks.
    const rooftopGeo=new THREE.CylinderGeometry(1.3,1.3,2,12);const roofMat=new THREE.MeshStandardMaterial({color:0x737f86,metalness:.55,roughness:.55});
    for(let i=0;i<85;i++){const b=buildingColliders[Math.floor(Math.random()*buildingColliders.length)];const tank=addMesh(THREE,scene,rooftopGeo,roofMat,[b.x+rand(-b.halfX*.4,b.halfX*.4),-2+b.height+1,b.z+rand(-b.halfZ*.4,b.halfZ*.4)],[1,rand(.7,1.8),1]);tank.castShadow=true;}

    // River, banks and bridges.
    const bankMat=new THREE.MeshStandardMaterial({color:0x8b958c,roughness:.93});
    const waterMat=new THREE.MeshStandardMaterial({color:0x3e7184,roughness:.22,metalness:.35,transparent:true,opacity:.94});
    addMesh(THREE,scene,new THREE.PlaneGeometry(66,1600),waterMat,[350,-1.6,-620],null,[-Math.PI/2,0,0]);
    addMesh(THREE,scene,new THREE.PlaneGeometry(5,1600),bankMat,[312,-1.3,-620],null,[-Math.PI/2,0,0]);
    addMesh(THREE,scene,new THREE.PlaneGeometry(5,1600),bankMat,[388,-1.3,-620],null,[-Math.PI/2,0,0]);
    for(let z=-180;z>-1200;z-=260){const deck=addMesh(THREE,scene,new THREE.BoxGeometry(95,5,16),new THREE.MeshStandardMaterial({color:0x677780,roughness:.75}),[350,2,z]);for(const x of [310,390])addMesh(THREE,scene,new THREE.BoxGeometry(2,5,5),roofMat,[x,4,z]);}

    // Park trees: instanced trunks and crowns.
    const treePositions=[];for(let i=0;i<460;i++){const x=rand(-540,540),z=rand(-1280,100);if(x>270&&x<425)continue;if(Math.abs(x%130)<17||Math.abs((z-70)%110)<13)continue;treePositions.push([x,z,rand(.75,1.5)]);}
    const trunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(.55,.8,5,7),new THREE.MeshStandardMaterial({color:0x594638,roughness:1}),treePositions.length);
    const crown=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(3.5,1),new THREE.MeshStandardMaterial({color:0x3c674c,roughness:1}),treePositions.length);
    treePositions.forEach((p,i)=>{dummy.position.set(p[0],.5,p[1]);dummy.scale.setScalar(p[2]);dummy.updateMatrix();trunk.setMatrixAt(i,dummy.matrix);dummy.position.y=4.2*p[2];dummy.scale.set(1.2*p[2],1.3*p[2],1.2*p[2]);dummy.updateMatrix();crown.setMatrixAt(i,dummy.matrix);});scene.add(trunk,crown);

    // Moving city traffic and street lamps add scale cues to the FPV view.
    const carCount=48, carBodyGeo=new THREE.BoxGeometry(3.15,1.05,6.1), carCabinGeo=new THREE.BoxGeometry(2.35,.9,3.05);
    const carBodyMat=new THREE.MeshStandardMaterial({color:0xffffff,metalness:.48,roughness:.36});
    const carCabinMat=new THREE.MeshStandardMaterial({color:0x263e50,metalness:.38,roughness:.22});
    const carBodies=new THREE.InstancedMesh(carBodyGeo,carBodyMat,carCount),carCabins=new THREE.InstancedMesh(carCabinGeo,carCabinMat,carCount);
    const traffic=[];for(let i=0;i<carCount;i++){
      const laneIndex=Math.floor(rand(0,9)),laneX=-520+laneIndex*130+rand(-5,5),direction=Math.random()<.5?-1:1;
      traffic.push({x:laneX,z:rand(-1280,120),direction,speed:rand(8,19),color:new THREE.Color(['#b9c3c6','#a24e3d','#294f69','#c7b58d','#34404a','#d7dce0'][Math.floor(Math.random()*6)])});
      carBodies.setColorAt(i,traffic[i].color);
    }
    function updateCarMatrices(){traffic.forEach((car,i)=>{dummy.position.set(car.x,-.92,car.z);dummy.rotation.set(0,car.direction<0?0:Math.PI,0);dummy.scale.set(1,1,1);dummy.updateMatrix();carBodies.setMatrixAt(i,dummy.matrix);dummy.position.y=-.05;dummy.updateMatrix();carCabins.setMatrixAt(i,dummy.matrix);});carBodies.instanceMatrix.needsUpdate=true;carCabins.instanceMatrix.needsUpdate=true;}
    updateCarMatrices();scene.add(carBodies,carCabins);
    const poleCount=234,poleGeo=new THREE.CylinderGeometry(.11,.17,7,7),lampGeo=new THREE.BoxGeometry(.8,.22,.38);
    const poleMat=new THREE.MeshStandardMaterial({color:0x46525b,metalness:.72,roughness:.42});
    const lampMat=new THREE.MeshStandardMaterial({color:0xe9ddb7,emissive:0xffd68b,emissiveIntensity:.65,roughness:.35});
    const poles=new THREE.InstancedMesh(poleGeo,poleMat,poleCount),lamps=new THREE.InstancedMesh(lampGeo,lampMat,poleCount);let poleIndex=0;
    for(let x=-520;x<=520;x+=130)for(let z=50;z>=-1260;z-=110){for(const side of [-1,1]){if(poleIndex>=poleCount)break;dummy.position.set(x+side*15,1.9,z+8);dummy.scale.set(1,1,1);dummy.rotation.set(0,0,0);dummy.updateMatrix();poles.setMatrixAt(poleIndex,dummy.matrix);dummy.position.set(x+side*15,5.55,z+8);dummy.updateMatrix();lamps.setMatrixAt(poleIndex,dummy.matrix);poleIndex++;}}
    poles.count=poleIndex;lamps.count=poleIndex;poles.instanceMatrix.needsUpdate=true;lamps.instanceMatrix.needsUpdate=true;scene.add(poles,lamps);
    scene.userData.traffic={cars:traffic,carBodies,carCabins,updateCarMatrices};

    // City edges and distant low hills.
    const hillMat=new THREE.MeshStandardMaterial({color:0x6a7c77,roughness:1});
    for(let i=0;i<42;i++){const h=rand(28,110);const hill=addMesh(THREE,scene,new THREE.ConeGeometry(rand(28,95),h,7),hillMat,[rand(-690,690),h/2-2,rand(-1450,-1120)]);hill.rotation.y=rand(0,Math.PI*2);}

    // Sparse cumulus clouds, kept high and around the horizon rather than filling the view.
    clouds=[];
    for(let i=0;i<15;i++){
      const group=new THREE.Group();group.position.set(rand(-620,620),rand(145,235),rand(-1320,170));
      const mat=new THREE.MeshStandardMaterial({color:0xe4edf2,roughness:1,transparent:true,opacity:weather==='storm'?.72:.82});
      const count=3+Math.floor(Math.random()*3);
      for(let j=0;j<count;j++){const s=new THREE.Mesh(new THREE.SphereGeometry(rand(10,21),12,9),mat);s.position.set(rand(-20,20),rand(-6,8),rand(-13,13));s.scale.set(1.35,.65,1);group.add(s);}
      scene.add(group);clouds.push(group);
    }

    // Sun disk and faint atmospheric halo.
    const sunDisk=new THREE.Mesh(new THREE.SphereGeometry(16,24,16),new THREE.MeshBasicMaterial({color:0xffe6bc}));sunDisk.position.set(-430,390,-1100);scene.add(sunDisk);
    const halo=new THREE.Mesh(new THREE.SphereGeometry(32,24,16),new THREE.MeshBasicMaterial({color:0xffe6bc,transparent:true,opacity:.07,side:THREE.BackSide,depthWrite:false}));halo.position.copy(sunDisk.position);scene.add(halo);

    const rainCount=weather==='snow'?750:1400;const rgeo=new THREE.BufferGeometry();rainPositions=new Float32Array(rainCount*3);
    for(let i=0;i<rainCount;i++){rainPositions[i*3]=rand(-90,90);rainPositions[i*3+1]=rand(-20,95);rainPositions[i*3+2]=rand(-150,45);}
    rgeo.setAttribute('position',new THREE.BufferAttribute(rainPositions,3));
    const rmat=new THREE.PointsMaterial({color:0xc9e7ff,size:.11,transparent:true,opacity:.52,depthWrite:false,sizeAttenuation:true});rain=new THREE.Points(rgeo,rmat);rain.frustumCulled=false;scene.add(rain);

    const flashLight=new THREE.PointLight(0xcfe8ff,0,700);flashLight.position.set(0,180,-450);scene.add(flashLight);
    const boltMat=new THREE.LineBasicMaterial({color:0xe9f8ff,transparent:true,opacity:.95});const boltGeo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,1,0)]);const lightningBolt=new THREE.Line(boltGeo,boltMat);lightningBolt.visible=false;scene.add(lightningBolt);
    scene.userData.flashLight=flashLight;scene.userData.lightningBolt=lightningBolt;scene.userData.lightningHold=0;scene.userData.weatherMaterials={asphalt,wetAsphalt};scene.userData.roadMeshes=roadMeshes;
    createPlayerRig(THREE);
    createTargets(THREE);
    setWeather(weather);
    gameResize();
    text(ui.state,'WEBGL 2 · CITY WORLD READY');
  }

  function createPlayerRig(THREE) {
    player={position:new THREE.Vector3(0,85,110),velocity:new THREE.Vector3(0,0,-32),yaw:0,pitch:0,roll:0,throttle:0,rotorSpin:0};
    camera=new THREE.PerspectiveCamera(88,1,.08,1800);camera.rotation.order='YXZ';scene.add(camera);
    // Tiny frame hints in the lower edge of the FPV view, not a chase camera.
    const frame=new THREE.Group();camera.add(frame);
    const carbon=new THREE.MeshStandardMaterial({color:0x111a22,metalness:.75,roughness:.38});
    const armGeo=new THREE.BoxGeometry(.035,.035,.68);
    for(const side of [-1,1]){
      const arm=new THREE.Mesh(armGeo,carbon);arm.position.set(side*.39,-.32,-.34);arm.rotation.z=side*.58;frame.add(arm);
      const hoop=new THREE.Mesh(new THREE.TorusGeometry(.14,.014,5,18),carbon);hoop.position.set(side*.52,-.30,-.27);frame.add(hoop);
    }
    const nose=new THREE.Mesh(new THREE.BoxGeometry(.23,.045,.36),carbon);nose.position.set(0,-.38,-.53);frame.add(nose);
  }

  function createTarget(THREE, pos) {
    const root=new THREE.Group();root.position.copy(pos);
    const ringMat=new THREE.MeshStandardMaterial({color:0xffb36b,metalness:.68,roughness:.25,emissive:0x7d310b,emissiveIntensity:1.35});
    const coreMat=new THREE.MeshStandardMaterial({color:0x72d9ff,metalness:.35,roughness:.18,emissive:0x158bc4,emissiveIntensity:2.2});
    const ring=new THREE.Mesh(new THREE.TorusGeometry(2.5,.12,9,36),ringMat);root.add(ring);
    const core=new THREE.Mesh(new THREE.IcosahedronGeometry(.85,1),coreMat);root.add(core);
    const armMat=new THREE.MeshStandardMaterial({color:0x263442,metalness:.8,roughness:.3});
    for(const sx of [-1,1]){const arm=new THREE.Mesh(new THREE.BoxGeometry(2.2,.15,.28),armMat);arm.position.x=sx*1.6;root.add(arm);const prop=new THREE.Mesh(new THREE.CylinderGeometry(.65,.65,.045,12),ringMat);prop.position.set(sx*2.6,.18,0);root.add(prop);}
    const light=new THREE.PointLight(0x4abdf0,2.4,22);root.add(light);
    root.userData={ring,core,base:pos.clone(),phase:Math.random()*6.28,alive:true};scene.add(root);targetList.push(root);return root;
  }
  function createTargets(THREE) {
    const spots=[[-95,62,-130],[120,78,-235],[-210,105,-360],[185,66,-480],[-45,130,-620],[235,94,-760],[-265,72,-900],[80,118,-1060]];
    targetList=[];spots.forEach(p=>createTarget(THREE,new THREE.Vector3(...p)));
  }

  function gameResize() {
    if(!renderer||!camera)return;
    const box=canvas.getBoundingClientRect();const w=Math.max(300,box.width||960),h=Math.max(200,box.height||540);
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  }
  function init3D() {
    if(renderer)return Promise.resolve(true);if(initPromise)return initPromise;
    initPromise=(async()=>{
      text(ui.state,'WEBGL 2 · LOADING');
      for(const src of ['https://cdn.jsdelivr.net/npm/three@0.168.0/build/three.module.js','https://unpkg.com/three@0.168.0/build/three.module.js']){
        try{THREE=await import(src);if(THREE?.WebGLRenderer)break;}catch(e){console.warn('[FPV STRIKE] Three.js CDN failed:',e);}
      }
      if(!THREE?.WebGLRenderer)throw new Error('Не удалось загрузить Three.js. Проверь подключение к CDN.');
      const mobile=matchMedia('(pointer:coarse)').matches||Number(navigator.deviceMemory||8)<=4;
      const attrs={alpha:false,antialias:!mobile,depth:true,stencil:false,powerPreference:mobile?'low-power':'high-performance',preserveDrawingBuffer:false};
      const gl=canvas.getContext('webgl2',attrs);if(!gl)throw new Error('Браузер или устройство не предоставляет WebGL 2.');
      if(!/^WebGL 2/i.test(String(gl.getParameter(gl.VERSION))))throw new Error('Созданный контекст не является WebGL 2.');
      renderer=new THREE.WebGLRenderer({canvas,context:gl,antialias:!mobile,alpha:false});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,mobile?1.15:1.65));renderer.shadowMap.enabled=!mobile;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
      renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
      createWorld(THREE);window.addEventListener('resize',gameResize,{passive:true});
      if(window.ResizeObserver){const ro=new ResizeObserver(gameResize);ro.observe(canvas.parentElement);}
      if(ui.quality)ui.quality.value=mobile?'medium':'high';
      return true;
    })().catch(err=>{
      if(renderer){try{renderer.dispose();}catch(_){}renderer=null;}
      scene=null;camera=null;player=null;
      text(ui.state,'WEBGL 2 · ERROR');
      overlay('Не удалось запустить 3D','Для FPV STRIKE нужен WebGL 2 и доступ к Three.js CDN. '+(err?.message||''),'Повторить запуск');
      console.error('[FPV STRIKE]',err);
      return false;
    }).finally(()=>{initPromise=null;});
    return initPromise;
  }

  function fireRocket() {
    if(gameState!=='running'||!scene||fireCooldown>0)return;
    if(ammo<=0){text(ui.mission,'БОЕЗАПАС ИСЧЕРПАН · ПЕРЕЗАРЯДКА');transient({freq:140,duration:.12,volume:.04});return;}
    ammo--;fireCooldown=.38;reloadClock=ammo===0?2.8:0;
    const direction=new THREE.Vector3();camera.getWorldDirection(direction);
    const origin=camera.position.clone().add(direction.clone().multiplyScalar(1.15));
    const rocket=new THREE.Group();
    const bodyMat=new THREE.MeshStandardMaterial({color:0x263b4b,metalness:.78,roughness:.25});
    const glowMat=new THREE.MeshBasicMaterial({color:0x7deaff});
    const body=new THREE.Mesh(new THREE.CylinderGeometry(.085,.12,.8,9),bodyMat);body.rotation.x=Math.PI/2;rocket.add(body);
    const tip=new THREE.Mesh(new THREE.ConeGeometry(.12,.28,9),glowMat);tip.rotation.x=-Math.PI/2;tip.position.z=-.53;rocket.add(tip);
    const plume=new THREE.PointLight(0x65cfff,2.4,8);plume.position.z=.48;rocket.add(plume);
    rocket.position.copy(origin);rocket.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),direction);scene.add(rocket);
    const ray=new THREE.Raycaster(camera.position,direction,0,950);const hits=ray.intersectObjects(targetList.filter(t=>t.userData.alive),true);
    let hitTarget=null;if(hits.length){for(const hit of hits){let p=hit.object;while(p&&p.parent!==scene)p=p.parent;if(p&&p.userData?.alive){hitTarget=p;break;}}}
    const maxDistance=hitTarget?camera.position.distanceTo(hitTarget.position):Math.min(650,worldBounds.zMax+Math.abs(player.position.z));
    rockets.push({mesh:rocket,direction:direction.clone(),distance:0,maxDistance:Math.max(25,maxDistance),target:hitTarget,speed:370});
    transient({freq:190,duration:.25,type:'sawtooth',volume:.13,slide:900,filter:2200});noiseBurst(.3,.06,1100);
    text(ui.mission,'УЧЕБНЫЙ ПУСК · ВИРТУАЛЬНАЯ ЦЕЛЬ');
    updateStats();
  }

  function spawnImpact(position, hit) {
    if(hit){score+=100;missionKills++;text(ui.mission,`ПОПАДАНИЕ · +100 · ЦЕЛЕЙ ${missionKills}`);}
    const group=new THREE.Group();group.position.copy(position);scene.add(group);
    const particles=[];const count=hit?34:18;
    for(let i=0;i<count;i++){
      const mat=new THREE.MeshBasicMaterial({color:i%3===0?0xffd18c:i%3===1?0x71dfff:0x8a9eae,transparent:true,opacity:.95});
      const size=rand(.08,.22);const mesh=new THREE.Mesh(new THREE.IcosahedronGeometry(size,0),mat);group.add(mesh);
      const vel=new THREE.Vector3(rand(-1,1),rand(-.4,1.2),rand(-1,1)).normalize().multiplyScalar(rand(5,22));particles.push({mesh,vel,life:rand(.35,.9)});
    }
    const flash=new THREE.Mesh(new THREE.SphereGeometry(hit?1.3:.55,12,10),new THREE.MeshBasicMaterial({color:hit?0xffa65e:0x91e8ff,transparent:true,opacity:.58}));group.add(flash);
    effects.push({group,particles,flash,life:.85});cameraShake=Math.max(cameraShake,.12);
    noiseBurst(hit?1.1:.35,hit?.16:.06,hit?480:1500);transient({freq:hit?82:220,duration:hit?.65:.12,type:'sine',volume:hit?.13:.045,slide:hit?-48:-120,filter:hit?210:1100});
    if(hit){const t=targetList.indexOf(hit);if(t>=0)targetList.splice(t,1);scene.remove(hit);hit.userData.alive=false;setTimeout(()=>{if(scene&&gameActive)createTarget(THREE,new THREE.Vector3(rand(-260,250),rand(55,145),rand(-1150,-180)));},2500);}
  }

  function setWeather(value) {
    weather=value;
    if(scene){
      const storm=weather==='storm',snow=weather==='snow',rainy=weather==='rain';
      scene.background.set(storm?0x536d83:snow?0xa9bbc8:rainy?0x738fa4:0x86a9c5);
      scene.fog.color.set(storm?0x536a7b:snow?0xa9bac3:rainy?0x7892a5:0x8ba9bf);
      scene.fog.near=storm?230:weather==='clear'?520:330;scene.fog.far=storm?1050:weather==='clear'?1750:1350;
      if(rainy){scene.fog.near=230;scene.fog.far=1050;}
      if(rain?.material){rain.material.color.set(snow?0xf0f7ff:0xc9e7ff);rain.material.size=snow ? .26 : .11;rain.material.opacity=snow ? .78 : ((rainy||storm) ? .52 : 0);}
      if(scene.userData.weatherMaterials){const roadMat=(rainy||storm)?scene.userData.weatherMaterials.wetAsphalt:scene.userData.weatherMaterials.asphalt;scene.userData.roadMeshes.forEach(m=>m.material=roadMat);}
      clouds.forEach(c=>c.children.forEach(m=>{m.material.opacity=storm ? .7 : snow ? .58 : .78;}));
      syncAudio();
    }
  }

  function updatePlayer(dt) {
    if(!player)return;
    const pitchInput=(keys.pitchForward?1:0)-(keys.pitchBack?1:0);
    const rollInput=(keys.rollRight?1:0)-(keys.rollLeft?1:0);
    const yawInput=(keys.yawRight?1:0)-(keys.yawLeft?1:0);
    const climbInput=(keys.climb?1:0)-(keys.descend?1:0);
    if(pitchInput) player.pitch=clamp(player.pitch+pitchInput*dt*1.05,-.62,.62);
    else player.pitch=lerp(player.pitch,0,dt*.055);
    player.roll=clamp(lerp(player.roll,rollInput*.62,dt*3.4),-.8,.8);
    player.yaw+=yawInput*dt*1.55;
    const forward=new THREE.Vector3(0,0,-1).applyEuler(new THREE.Euler(player.pitch,player.yaw,0,'YXZ'));
    const right=new THREE.Vector3(1,0,0).applyAxisAngle(new THREE.Vector3(0,1,0),player.yaw);
    const boost=keys.boost?1.55:1;
    const thrust=(keys.boost?76:48);
    player.velocity.addScaledVector(forward,thrust*boost*dt);
    player.velocity.addScaledVector(right,rollInput*22*dt);
    player.velocity.y+=climbInput*36*dt;
    const windScale=weather==='storm'?3.2:weather==='rain'?1.2:weather==='snow'?1.8:.35;
    player.velocity.x+=Math.sin(elapsed*.21+player.position.z*.002)*windScale*dt;player.velocity.z+=Math.cos(elapsed*.17+player.position.x*.002)*windScale*.65*dt;
    player.velocity.multiplyScalar(Math.pow(.984,dt*60));
    const maxSpeed=keys.boost?92:62;if(player.velocity.length()>maxSpeed)player.velocity.setLength(maxSpeed);
    player.position.addScaledVector(player.velocity,dt);
    player.position.y=clamp(player.position.y,4,270);
    player.position.x=clamp(player.position.x,-worldBounds.x,worldBounds.x);
    player.position.z=clamp(player.position.z,worldBounds.zMin,worldBounds.zMax);
    camera.position.copy(player.position);camera.rotation.set(player.pitch,player.yaw,-player.roll,'YXZ');
    const collision=buildingColliders.find(b=>Math.abs(player.position.x-b.x)<b.halfX+2.6&&Math.abs(player.position.z-b.z)<b.halfZ+2.6&&player.position.y<b.height+1.5);
    if(player.position.y<5.2||collision){endFlight(collision?'Столкновение с городской застройкой':'Потеря высоты');return;}
    battery=Math.max(0,battery-dt*(.13+(keys.boost?.42:0)+(weather==='storm'?.05:0)));
    if(battery<=0){endFlight('Аккумулятор разряжен');return;}
    cameraShake=Math.max(0,cameraShake-dt*.42);
    if(keys.fire)fireRocket();
  }

  function updateWorld(dt) {
    const t=elapsed;
    targetList.forEach((target,i)=>{
      target.position.x=target.userData.base.x+Math.sin(t*.38+target.userData.phase)*13;
      target.position.y=target.userData.base.y+Math.sin(t*.7+target.userData.phase)*4;
      target.position.z=target.userData.base.z+Math.cos(t*.25+target.userData.phase)*9;
      target.rotation.y=Math.sin(t*.5+target.userData.phase)*.24;target.userData.ring.rotation.z=t*.6+i;
    });
    if(scene.userData.traffic){const traffic=scene.userData.traffic;traffic.cars.forEach(car=>{car.z+=car.direction*car.speed*dt;if(car.direction<0&&car.z< -1325)car.z=135;if(car.direction>0&&car.z>145)car.z=-1315;});traffic.updateCarMatrices();}
    const aimRay=new THREE.Raycaster(camera.position,new THREE.Vector3().copy(camera.getWorldDirection(new THREE.Vector3())),0,900);const aimHits=aimRay.intersectObjects(targetList,true);targetLock=null;if(aimHits.length){for(const h of aimHits){let p=h.object;while(p&&p.parent!==scene)p=p.parent;if(p&&p.userData?.alive){targetLock=p;break;}}}
    for(let i=rockets.length-1;i>=0;i--){const r=rockets[i],step=r.speed*dt;r.distance+=step;r.mesh.position.addScaledVector(r.direction,step);
      if(r.distance>=r.maxDistance||r.distance>920){const p=r.mesh.position.clone();scene.remove(r.mesh);spawnImpact(p,r.target&&r.distance>=r.maxDistance-8?r.target:null);rockets.splice(i,1);continue;}
    }
    for(let i=effects.length-1;i>=0;i--){const e=effects[i];e.life-=dt;e.flash.scale.multiplyScalar(1+dt*6);e.flash.material.opacity=Math.max(0,e.life);e.particles.forEach(p=>{p.life-=dt;p.mesh.position.addScaledVector(p.vel,dt);p.vel.y-=13*dt;p.mesh.material.opacity=Math.max(0,p.life);});if(e.life<=0){scene.remove(e.group);e.group.traverse(o=>{o.geometry?.dispose();if(o.material)o.material.dispose();});effects.splice(i,1);}}
    if(rain&&player){rain.position.copy(player.position);const a=rain.geometry.attributes.position;const snow=weather==='snow';for(let i=0;i<a.count;i++){let x=a.getX(i),y=a.getY(i)-(snow?5:42)*dt,z=a.getZ(i)+(snow?2:17)*dt;if(y< -15){y=90+Math.random()*35;x=rand(-85,85);z=rand(-150,40);}if(z>48)z=-150;a.setXYZ(i,x,y,z);}a.needsUpdate=true;}
    clouds.forEach((c,i)=>{c.position.x+=Math.sin(t*.08+i)*dt*.42;c.position.z+=dt*(weather==='storm'?1.1:.35);if(c.position.z>250)c.position.z=-1350;});
    if(weather==='storm'){
      lightningClock-=dt;if(lightningClock<=0){lightningClock=rand(7,15);lightningFlash=1;scene.userData.flashLight.intensity=rand(70,130);const lx=player.position.x+rand(-190,190),lz=player.position.z-rand(160,420);scene.userData.flashLight.position.set(lx,180,lz);const pts=[];let bx=0,bz=0;for(let k=0;k<9;k++){pts.push(new THREE.Vector3(bx,150-k*18,bz));bx+=rand(-7,7);bz+=rand(-3,3);}const bolt=scene.userData.lightningBolt;bolt.geometry.dispose();bolt.geometry=new THREE.BufferGeometry().setFromPoints(pts);bolt.position.set(lx,0,lz);bolt.visible=true;scene.userData.lightningHold=.26;thunderSound();}
    }
    if(scene?.userData?.lightningHold>0){scene.userData.lightningHold-=dt;if(scene.userData.lightningHold<=0)scene.userData.lightningBolt.visible=false;}
    lightningFlash=Math.max(0,lightningFlash-dt*2.8);if(scene?.userData?.flashLight)scene.userData.flashLight.intensity=Math.max(0,scene.userData.flashLight.intensity-dt*75);
    fireCooldown=Math.max(0,fireCooldown-dt);if(reloadClock>0){reloadClock-=dt;if(reloadClock<=0){ammo=8;text(ui.mission,'БОЕЗАПАС ВОССТАНОВЛЕН');}}
  }

  const miniCtx=ui.radar?.getContext('2d');
  function drawRadar(){
    if(!miniCtx||!player)return;const c=ui.radar,w=c.width,h=c.height,ctx=miniCtx;ctx.clearRect(0,0,w,h);ctx.fillStyle='rgba(5,14,24,.92)';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='rgba(111,168,195,.25)';ctx.lineWidth=1;for(let i=0;i<=6;i++){ctx.beginPath();ctx.moveTo(i*w/6,0);ctx.lineTo(i*w/6,h);ctx.stroke();ctx.beginPath();ctx.moveTo(0,i*h/6);ctx.lineTo(w,i*h/6);ctx.stroke();}
    ctx.fillStyle='rgba(65,111,125,.55)';ctx.fillRect(w*.72,0,w*.09,h);ctx.fillStyle='rgba(70,130,150,.75)';ctx.fillRect(w*.75,0,w*.025,h);
    const px=w/2,py=h/2;targetList.forEach(t=>{const dx=(t.position.x-player.position.x)*.22,dz=(t.position.z-player.position.z)*.18;const x=clamp(px+dx,4,w-4),y=clamp(py+dz,4,h-4);ctx.fillStyle='#ffae69';ctx.beginPath();ctx.arc(x,y,3.2,0,Math.PI*2);ctx.fill();});
    ctx.save();ctx.translate(px,py);ctx.rotate(-player.yaw);ctx.fillStyle='#63e4ff';ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(6,7);ctx.lineTo(0,4);ctx.lineTo(-6,7);ctx.closePath();ctx.fill();ctx.restore();ctx.strokeStyle='rgba(99,228,255,.25)';ctx.beginPath();ctx.arc(px,py,24,0,Math.PI*2);ctx.stroke();
  }

  function render() {
    if(!renderer||!scene||!camera)return;
    if(cameraShake>.001&&player){camera.position.set(player.position.x+rand(-cameraShake,cameraShake),player.position.y+rand(-cameraShake,cameraShake),player.position.z);}
    renderer.render(scene,camera);frameCounter++;if(frameCounter%8===0){drawRadar();updateStats();}
  }
  function step(ts){gameRAF=0;if(!gameActive||!renderer)return;const dt=lastFrame?Math.min(.04,(ts-lastFrame)/1000):0;lastFrame=ts;if(gameState==='running'){elapsed+=dt;updatePlayer(dt);if(gameState==='running')updateWorld(dt);if(frameCounter%90===0)syncAudio();}render();if(gameActive)gameRAF=requestAnimationFrame(step);}
  function startLoop(){if(gameActive&&renderer&&!gameRAF){lastFrame=0;gameRAF=requestAnimationFrame(step);}}
  function clearDynamic(){rockets.forEach(r=>scene?.remove(r.mesh));rockets=[];effects.forEach(e=>scene?.remove(e.group));effects=[];}
  function resetFlight(){
    if(!player)return;score=0;elapsed=0;battery=100;ammo=8;fireCooldown=0;reloadClock=0;missionKills=0;clearDynamic();
    player.position.set(0,85,110);player.velocity.set(0,0,-32);player.yaw=0;player.pitch=0;player.roll=0;
    Object.keys(keys).forEach(k=>keys[k]=false);setState('running');hideOverlay();initAudio();syncAudio();updateStats();text(ui.mission,'ЗАДАНИЕ: ПОРАЗИТЬ УЧЕБНЫЕ ЦЕЛИ');startLoop();
  }
  async function saveRecord(){
    try{const user=typeof fbAuth!=='undefined'&&fbAuthReady!==false?fbAuth?.currentUser:null;if(!user||typeof fbDb==='undefined'||!fbDb||score<=0)return;
      await fbDb.collection('wpGameRecords').add({uid:user.uid,displayName:String((typeof currentUser!=='undefined'&&currentUser?.name)||user.displayName||user.email?.split('@')[0]||'Игрок').slice(0,80),score:Math.min(100000,Math.max(0,Math.floor(score))),duration:Math.min(3600,Math.max(0,Math.floor(elapsed))),createdAt:firebase.firestore.FieldValue.serverTimestamp()});
      if(typeof showNotification==='function')showNotification('Результат FPV STRIKE отправлен в таблицу рекордов.');
    }catch(e){console.warn('[FPV STRIKE] Record sync failed:',e?.code||e?.message);}
  }
  function endFlight(reason){
    if(gameState!=='running')return;setState('over');if(score>best){best=score;try{localStorage.setItem('wp_fpv_strike_best',String(best));}catch(_){}}
    syncAudio();text(ui.mission,reason);overlay('Полёт завершён',`${reason}. Очки: ${score}. Сбитых учебных целей: ${missionKills}.`,'Новый вылет');saveRecord();
  }
  function togglePause(){if(gameState==='running'){setState('paused');syncAudio();overlay('Полёт приостановлен','Текущая сессия сохранена. Можно продолжить с той же позиции.','Продолжить');}else if(gameState==='paused'){setState('running');hideOverlay();syncAudio();startLoop();}}
  async function onPageOpened(){
    gameActive=true;
    const ok=await init3D();
    if(!ok)return;
    if(gameState==='idle'){
      setState('idle');
      overlay('FPV STRIKE','Свободный FPV-полёт над большим процедурным городом. Освой управление, следи за высотой и выполняй виртуальные учебные задания.','Начать миссию');
    }else if(gameState==='paused'){
      overlay('Полёт приостановлен','Ты вернулся в незавершённую сессию. Продолжи полёт с сохранённой позиции или начни заново.','Продолжить');
    }else if(gameState==='over'){
      overlay('Предыдущий вылет завершён',`Результат: ${score} очков. Можно начать новую миссию.`,'Новый вылет');
    }
    startLoop();
  }
  function onPageClosed(){gameActive=false;dragLook=false;Object.keys(keys).forEach(k=>keys[k]=false);if(gameRAF){cancelAnimationFrame(gameRAF);gameRAF=0;}if(document.pointerLockElement===canvas)document.exitPointerLock();setState(gameState==='running'?'paused':gameState);syncAudio();}
  window.wp17GamePageOpened=onPageOpened;window.wp17GamePageClosed=onPageClosed;
  window.wp17GameStart=resetFlight;window.wp17GameReset=resetFlight;window.wp17GamePause=togglePause;

  function setButtonKey(id,key){const b=$(id);if(!b)return;const on=e=>{e.preventDefault();keys[key]=true;b.classList.add('pressed');try{b.setPointerCapture(e.pointerId);}catch(_){}};const off=e=>{e.preventDefault();keys[key]=false;b.classList.remove('pressed');};b.addEventListener('pointerdown',on);['pointerup','pointercancel','lostpointercapture'].forEach(ev=>b.addEventListener(ev,off));}
  setButtonKey('wp18GameUp','climb');setButtonKey('wp18GameDown','descend');setButtonKey('wp17GameLeft','rollLeft');setButtonKey('wp17GameRight','rollRight');setButtonKey('wp18GameBoost','boost');
  ui.fire?.addEventListener('pointerdown',e=>{e.preventDefault();fireRocket();});
  $('wp18GameStart')?.addEventListener('click',resetFlight);$('wp17GameOverlayButton')?.addEventListener('click',()=>{if(gameState==='paused'){setState('running');hideOverlay();syncAudio();startLoop();}else resetFlight();});
  ui.pause?.addEventListener('click',togglePause);$('wp17GameResetButton')?.addEventListener('click',resetFlight);
  ui.weather?.addEventListener('change',e=>setWeather(e.target.value));
  ui.sound?.addEventListener('click',()=>{soundEnabled=!soundEnabled;if(soundEnabled)initAudio();syncAudio();ui.sound.innerHTML=soundEnabled?'<i class="fa-solid fa-volume-high"></i> Звук включён':'<i class="fa-solid fa-volume-xmark"></i> Звук выключен';ui.sound.setAttribute('aria-pressed',String(soundEnabled));});
  ui.quality?.addEventListener('change',()=>{if(!renderer)return;const q=ui.quality.value;renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,q==='low'?1:q==='medium'?1.2:1.65));renderer.shadowMap.enabled=q==='high';gameResize();});
  ui.fullscreen?.addEventListener('click',()=>{const el=$('game-page');if(!document.fullscreenElement)el?.requestFullscreen?.().catch(()=>{});else document.exitFullscreen?.();});
  ui.mouse?.addEventListener('click',async()=>{try{if(canvas.requestPointerLock)await canvas.requestPointerLock({unadjustedMovement:true});else dragLook=true;}catch(_){try{canvas.requestPointerLock?.();}catch(__){dragLook=true;}}});
  document.addEventListener('pointerlockchange',()=>{pointerLocked=document.pointerLockElement===canvas;if(ui.mouse)ui.mouse.innerHTML=pointerLocked?'<i class="fa-solid fa-crosshairs"></i> Мышь активна':'<i class="fa-solid fa-computer-mouse"></i> Захват мыши';});
  canvas.addEventListener('click',()=>{if(gameState==='running'&&!pointerLocked&&canvas.requestPointerLock){try{canvas.requestPointerLock();}catch(_){}}});
  document.addEventListener('mousemove',e=>{if(!player||gameState!=='running')return;if(pointerLocked){player.yaw-=e.movementX*.0018;player.pitch=clamp(player.pitch-e.movementY*.0015,-.62,.62);}else if(dragLook&&e.buttons===1){player.yaw-=e.movementX*.003;player.pitch=clamp(player.pitch-e.movementY*.002,-.62,.62);}});
  let touchLookPointer=null,lastTouchX=0,lastTouchY=0;
  canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){if(gameState==='running'){touchLookPointer=e.pointerId;lastTouchX=e.clientX;lastTouchY=e.clientY;try{canvas.setPointerCapture(e.pointerId);}catch(_){}}return;}if(!pointerLocked)dragLook=true;});
  canvas.addEventListener('pointermove',e=>{if(e.pointerType==='touch'&&touchLookPointer===e.pointerId&&player&&gameState==='running'){const dx=e.clientX-lastTouchX,dy=e.clientY-lastTouchY;lastTouchX=e.clientX;lastTouchY=e.clientY;player.yaw-=dx*.004;player.pitch=clamp(player.pitch-dy*.003,-.62,.62);}});
  canvas.addEventListener('pointerup',e=>{if(touchLookPointer===e.pointerId)touchLookPointer=null;});canvas.addEventListener('pointercancel',e=>{if(touchLookPointer===e.pointerId)touchLookPointer=null;});
  window.addEventListener('pointerup',()=>{dragLook=false;});
  window.addEventListener('keydown',e=>{if(!gameActive||gameState!=='running')return;const k=e.key.toLowerCase();const action=keyMap[k];if(action){e.preventDefault();if(action==='fire')fireRocket();else keys[action]=true;}});
  window.addEventListener('keyup',e=>{const action=keyMap[e.key.toLowerCase()];if(action&&action!=='fire')keys[action]=false;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&gameState==='running')togglePause();});

  // Weather is initialized only after the scene has been created.
  setTimeout(()=>{if(ui.weather)weather=ui.weather.value||'clear';},0);
})();
