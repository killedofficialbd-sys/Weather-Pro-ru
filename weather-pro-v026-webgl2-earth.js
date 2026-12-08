/* Weather Pro v0.026 — Native WebGL 2 Earth renderer.
 * No Three.js/CDN JavaScript dependency. The renderer owns a dedicated WebGL2 canvas.
 * A genuine 2D fallback is used only when WebGL2 context/shader setup fails.
 */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let startPromise=null;
  const state = {
    gl:null, canvas:null, program:null, cloudProgram:null, atmosphereProgram:null,
    markerProgram:null, flatProgram:null, earth:{}, clouds:{}, grid:{}, axis:{},
    stars:{}, markers:{}, texture:null, cloudTexture:null,
    rotationX:-0.08, rotationY:-0.42, zoom:3.45, autoSpin:true,
    cloudsOn:true, atmosphereOn:true, gridOn:false, axisOn:true,
    active:false, lost:false, raf:0, lastFrame:0, frameCount:0, fps:0, fpsAt:0,
    resizeObserver:null, intersectionObserver:null, inViewport:true, pauseOffscreen:true, dragging:false, pointer:null, pointers:new Map(), pinchDistance:0,
    textureLabel:'локальная текстура', markerRows:[], prefs:window.WP025_PREFS||{}
  };
  const VERT = `#version 300 es
    precision highp float;
    in vec3 aPosition; in vec3 aNormal; in vec2 aUv;
    uniform mat4 uMvp; uniform mat4 uModelView; uniform float uRadius;
    out vec2 vUv; out vec3 vNormal; out vec3 vViewPos;
    void main(){ vec3 p=aPosition*uRadius; vec4 mv=uModelView*vec4(p,1.0); vUv=aUv; vNormal=mat3(uModelView)*aNormal; vViewPos=mv.xyz; gl_Position=uMvp*vec4(p,1.0); }
  `;
  const EARTH_FRAG = `#version 300 es
    precision highp float; in vec2 vUv; in vec3 vNormal; in vec3 vViewPos;
    uniform sampler2D uTexture; out vec4 outColor;
    void main(){ vec4 tex=texture(uTexture,vUv); vec3 n=normalize(vNormal); vec3 l=normalize(vec3(-0.45,0.42,0.88)); float diffuse=max(dot(n,l),0.0); float day=0.20+0.88*diffuse; float ocean=1.0-smoothstep(0.30,0.43,tex.g); vec3 color=tex.rgb*day; color+=vec3(0.025,0.075,0.13)*ocean*diffuse; float spec=pow(max(dot(reflect(-l,n),normalize(-vViewPos)),0.0),36.0)*ocean*0.22; color+=vec3(0.30,0.52,0.78)*spec; outColor=vec4(color,1.0); }
  `;
  const CLOUD_FRAG = `#version 300 es
    precision highp float; in vec2 vUv; in vec3 vNormal; in vec3 vViewPos;
    uniform sampler2D uTexture; uniform float uOpacity; out vec4 outColor;
    void main(){ float a=texture(uTexture,vUv).r*uOpacity; vec3 n=normalize(vNormal); float lit=0.36+0.64*max(dot(n,normalize(vec3(-0.45,0.42,0.88))),0.0); a*=smoothstep(-0.22,0.55,n.z); if(a<0.015)discard; outColor=vec4(vec3(0.79,0.88,0.98)*lit,a); }
  `;
  const ATMO_FRAG = `#version 300 es
    precision highp float; in vec2 vUv; in vec3 vNormal; in vec3 vViewPos; out vec4 outColor;
    void main(){ vec3 n=normalize(vNormal); vec3 v=normalize(-vViewPos); float f=pow(1.0-max(dot(n,v),0.0),2.65); float day=0.25+0.75*max(dot(n,normalize(vec3(-0.35,0.38,0.88))),0.0); outColor=vec4(0.19,0.54,1.0,f*(0.62+0.25*day)); }
  `;
  const MARKER_VERT = `#version 300 es
    precision highp float; in vec3 aPosition; in vec4 aColor; in float aSize; uniform mat4 uMvp; out vec4 vColor;
    void main(){ vec4 p=uMvp*vec4(aPosition,1.0); gl_Position=p; gl_PointSize=clamp(aSize*(3.4/max(1.0,p.w)),3.0,28.0); vColor=aColor; }
  `;
  const MARKER_FRAG = `#version 300 es
    precision highp float; in vec4 vColor; out vec4 outColor;
    void main(){ vec2 p=gl_PointCoord-vec2(0.5); float d=length(p); if(d>0.5)discard; float edge=1.0-smoothstep(0.36,0.5,d); outColor=vec4(vColor.rgb,vColor.a*edge); }
  `;
  const FLAT_VERT = `#version 300 es
    precision highp float; in vec3 aPosition; uniform mat4 uMvp; uniform float uPointSize; void main(){gl_Position=uMvp*vec4(aPosition,1.0);gl_PointSize=uPointSize;}
  `;
  const FLAT_FRAG = `#version 300 es
    precision highp float; uniform vec4 uColor; uniform bool uRound; out vec4 outColor; void main(){if(uRound){vec2 p=gl_PointCoord-vec2(.5);if(length(p)>.5)discard;}outColor=uColor;}
  `;

  function setText(id, value){ const el=$(id); if(el)el.textContent=String(value??''); }
  function compile(gl,type,source){
    const sh=gl.createShader(type); gl.shaderSource(sh,source); gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){const msg=gl.getShaderInfoLog(sh)||'unknown shader error';gl.deleteShader(sh);throw new Error('Ошибка шейдера WebGL 2: '+msg.slice(0,320));}
    return sh;
  }
  function program(gl,vs,fs){
    const p=gl.createProgram(),v=compile(gl,gl.VERTEX_SHADER,vs),f=compile(gl,gl.FRAGMENT_SHADER,fs);
    gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)){const msg=gl.getProgramInfoLog(p)||'unknown link error';gl.deleteProgram(p);throw new Error('Ошибка компоновки WebGL 2: '+msg.slice(0,320));}
    return p;
  }
  function buffer(gl,data,target=gl.ARRAY_BUFFER,usage=gl.STATIC_DRAW){const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,usage);return b;}
  function bindMesh(gl,prog,mesh){
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.vertex); const stride=8*4;
    for(const [name,size,offset] of [['aPosition',3,0],['aNormal',3,3*4],['aUv',2,6*4]]){const loc=gl.getAttribLocation(prog,name);if(loc>=0){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,stride,offset);}}
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.index);
  }
  function sphereData(rows,cols){
    const verts=[],indices=[];
    for(let y=0;y<=rows;y++){
      const v=y/rows,lat=Math.PI/2-v*Math.PI,cl=Math.cos(lat),sl=Math.sin(lat);
      for(let x=0;x<=cols;x++){
        const u=x/cols,lon=u*Math.PI*2-Math.PI,sn=Math.sin(lon),cs=Math.cos(lon);
        const px=cl*sn,py=sl,pz=cl*cs;
        verts.push(px,py,pz,px,py,pz,u,1-v);
      }
    }
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
      const a=y*(cols+1)+x,b=a+cols+1;indices.push(a,b,a+1,b,b+1,a+1);
    }
    return {vertices:new Float32Array(verts),indices:new Uint16Array(indices)};
  }
  function makeSphere(gl,rows,cols){const d=sphereData(rows,cols);return {vertex:buffer(gl,d.vertices),index:buffer(gl,d.indices,gl.ELEMENT_ARRAY_BUFFER),count:d.indices.length};}
  function makeLatLon(lat,lon,r=1.025){const a=lat*Math.PI/180,b=lon*Math.PI/180,c=Math.cos(a);return [c*Math.sin(b)*r,Math.sin(a)*r,c*Math.cos(b)*r];}
  function ident(){return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);}
  function mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;}
  function translate(z){const m=ident();m[14]=z;return m;}
  function rotX(a){const m=ident(),c=Math.cos(a),s=Math.sin(a);m[5]=c;m[6]=s;m[9]=-s;m[10]=c;return m;}
  function rotY(a){const m=ident(),c=Math.cos(a),s=Math.sin(a);m[0]=c;m[2]=-s;m[8]=s;m[10]=c;return m;}
  function rotZ(a){const m=ident(),c=Math.cos(a),s=Math.sin(a);m[0]=c;m[1]=s;m[4]=-s;m[5]=c;return m;}
  function perspective(fov,aspect,near,far){const f=1/Math.tan(fov/2),nf=1/(near-far),o=new Float32Array(16);o[0]=f/aspect;o[5]=f;o[10]=(far+near)*nf;o[11]=-1;o[14]=2*far*near*nf;return o;}
  function matrices(){
    const w=state.canvas.width||900,h=state.canvas.height||700;
    const model=mul(rotZ(-23.44*Math.PI/180),mul(rotX(state.rotationX),rotY(state.rotationY)));
    const view=translate(-state.zoom),mv=mul(view,model),proj=perspective(37*Math.PI/180,w/Math.max(1,h),.1,50);
    return {model,mv,mvp:mul(proj,mv),viewMvp:mul(proj,view)};
  }
  const LAND = [
    [[-168,70],[-150,72],[-137,65],[-130,55],[-124,50],[-127,42],[-123,32],[-117,29],[-110,23],[-105,20],[-98,17],[-92,14],[-87,9],[-82,8],[-78,15],[-81,23],[-80,29],[-75,35],[-70,43],[-62,48],[-58,54],[-65,59],[-78,62],[-88,69],[-105,73],[-125,72],[-145,70]],
    [[-53,60],[-45,61],[-38,70],[-42,81],[-52,83],[-60,77],[-65,69]],
    [[-81,12],[-75,8],[-73,-2],[-70,-10],[-67,-18],[-65,-25],[-60,-35],[-57,-43],[-63,-53],[-70,-55],[-75,-44],[-78,-25],[-80,-8]],
    [[-11,36],[-9,44],[-4,49],[2,51],[8,55],[17,56],[24,60],[31,59],[35,54],[28,49],[24,45],[18,40],[11,37],[2,36],[-5,35]],
    [[-17,36],[-7,37],[3,36],[12,32],[22,31],[32,30],[35,22],[43,12],[50,11],[51,2],[44,-11],[40,-18],[34,-25],[28,-34],[18,-35],[12,-28],[8,-18],[1,-10],[-4,4],[-10,13],[-16,22]],
    [[30,70],[42,69],[55,72],[72,70],[90,72],[110,68],[125,60],[140,55],[151,48],[160,53],[166,61],[155,66],[144,72],[125,75],[110,72],[96,78],[78,79],[60,75],[48,78],[37,75]],
    [[30,59],[42,55],[53,52],[62,50],[70,55],[80,54],[89,51],[98,55],[108,51],[119,48],[128,42],[135,35],[130,27],[121,22],[111,20],[105,9],[99,4],[104,-2],[114,-7],[122,-5],[130,-3],[140,-8],[147,-7],[153,-4],[150,5],[141,10],[137,17],[128,22],[121,31],[114,37],[105,40],[99,47],[87,48],[78,44],[70,39],[62,34],[54,29],[48,28],[42,36],[36,43],[30,48]],
    [[67,24],[75,30],[83,29],[88,22],[85,15],[80,7],[76,6],[72,14]],
    [[95,20],[101,18],[107,12],[111,5],[108,-5],[103,-7],[99,4]],
    [[112,-11],[124,-12],[136,-15],[151,-24],[153,-35],[145,-41],[131,-39],[116,-31]],
    [[47,-13],[50,-17],[49,-25],[45,-26],[43,-18]],
    [[-180,-70],[-150,-72],[-120,-73],[-90,-72],[-60,-73],[-30,-72],[0,-72],[30,-72],[60,-73],[90,-72],[120,-73],[150,-72],[180,-70],[180,-90],[-180,-90]]
  ];
  function textureCanvas(w=1536,h=768){
    const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{alpha:false});
    const sea=x.createLinearGradient(0,0,w,h);sea.addColorStop(0,'#1b4a70');sea.addColorStop(.48,'#0e3152');sea.addColorStop(1,'#071d38');x.fillStyle=sea;x.fillRect(0,0,w,h);
    const seed=3491;let z=seed;const rand=()=>{z=(z*1664525+1013904223)>>>0;return z/4294967296;};
    for(let i=0;i<2400;i++){const xx=rand()*w,yy=rand()*h,r=rand()*2.2+.35;x.fillStyle=`rgba(108,158,192,${rand()*.035})`;x.beginPath();x.arc(xx,yy,r,0,Math.PI*2);x.fill();}
    x.fillStyle='#47755f';x.strokeStyle='rgba(173,205,177,.55)';x.lineWidth=Math.max(1,w/1600);
    for(const poly of LAND){x.beginPath();poly.forEach(([lon,lat],i)=>{const xx=(lon+180)/360*w,yy=(90-lat)/180*h;if(i)x.lineTo(xx,yy);else x.moveTo(xx,yy);});x.closePath();x.fill();x.stroke();}
    // Terrain tint and polar ice caps.
    x.fillStyle='rgba(202,225,222,.78)';x.beginPath();x.ellipse(w/2,h*.045,w*.48,h*.035,0,0,Math.PI*2);x.fill();x.beginPath();x.ellipse(w/2,h*.96,w*.5,h*.04,0,0,Math.PI*2);x.fill();
    const landGlow=x.createLinearGradient(0,h*.25,0,h*.76);landGlow.addColorStop(0,'rgba(230,197,131,.08)');landGlow.addColorStop(.5,'rgba(235,219,169,.02)');landGlow.addColorStop(1,'rgba(56,102,79,.10)');x.fillStyle=landGlow;x.fillRect(0,0,w,h);
    return c;
  }
  function cloudCanvas(w=1024,h=512){
    const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.clearRect(0,0,w,h);let s=811;const r=()=>{s=(s*1103515245+12345)>>>0;return s/4294967296;};
    for(let i=0;i<560;i++){const xx=r()*w,yy=r()*h,rx=12+r()*60,ry=5+r()*18,g=x.createRadialGradient(xx,yy,1,xx,yy,rx);g.addColorStop(0,`rgba(255,255,255,${.12+r()*.28})`);g.addColorStop(.65,`rgba(255,255,255,${.06+r()*.09})`);g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.beginPath();x.ellipse(xx,yy,rx,ry,r()*.3,0,Math.PI*2);x.fill();}
    return c;
  }
  function drawWorldGeometry(countries,canvas){
    try{const d=window.d3;if(!d||!countries)return false;const ctx=canvas.getContext('2d');const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);const sea=ctx.createLinearGradient(0,0,w,h);sea.addColorStop(0,'#1a4b70');sea.addColorStop(1,'#071d38');ctx.fillStyle=sea;ctx.fillRect(0,0,w,h);const projection=d.geoEquirectangular().scale(w/(2*Math.PI)).translate([w/2,h/2]);const path=d.geoPath(projection,ctx);ctx.beginPath();path(countries);ctx.fillStyle='#567c63';ctx.fill();ctx.strokeStyle='rgba(191,216,195,.48)';ctx.lineWidth=1;ctx.stroke();const ice=ctx.createLinearGradient(0,0,0,h);ice.addColorStop(0,'rgba(220,237,235,.72)');ice.addColorStop(.08,'rgba(220,237,235,0)');ice.addColorStop(.92,'rgba(220,237,235,0)');ice.addColorStop(1,'rgba(220,237,235,.8)');ctx.fillStyle=ice;ctx.fillRect(0,0,w,h);return true;}catch(e){console.warn('[WP026] World geometry render fallback',e);return false;}
  }
  function uploadTexture(gl,canvas,old){if(old)gl.deleteTexture(old);const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);return t;}
  async function tryExternalTexture(){
    const sources=['https://cdn.jsdelivr.net/npm/three@0.168.0/examples/textures/planets/earth_atmos_2048.jpg','https://unpkg.com/three@0.168.0/examples/textures/planets/earth_atmos_2048.jpg'];
    for(const url of sources){try{const image=await new Promise((resolve,reject)=>{const img=new Image();img.crossOrigin='anonymous';const timer=setTimeout(()=>reject(new Error('texture timeout')),5500);img.onload=()=>{clearTimeout(timer);resolve(img);};img.onerror=()=>{clearTimeout(timer);reject(new Error('texture load failed'));};img.src=url;});if(!state.gl||state.lost)return false;const c=document.createElement('canvas');c.width=2048;c.height=1024;const ctx=c.getContext('2d');ctx.drawImage(image,0,0,c.width,c.height);state.texture=uploadTexture(state.gl,c,state.texture);state.textureLabel='спутниковая текстура 2K';setText('wp15GlobeQuality',`WebGL 2 · ${state.textureLabel} · ${state.gl.getParameter(state.gl.MAX_TEXTURE_SIZE)}px`);return true;}catch(e){console.info('[WP026] External Earth texture unavailable; local texture stays active.',url,e.message);}}
    return false;
  }
  function makeGridVertices(){const a=[];for(let lat=-75;lat<=75;lat+=15){for(let lon=-180;lon<180;lon+=2)a.push(...makeLatLon(lat,lon,1.006),...makeLatLon(lat,lon+2,1.006));}for(let lon=-180;lon<180;lon+=15){for(let lat=-90;lat<90;lat+=2)a.push(...makeLatLon(lat,lon,1.006),...makeLatLon(lat+2,lon,1.006));}return new Float32Array(a);}
  function makeAxisVertices(){const a=[];for(let i=0;i<100;i++){const y=-1.16+i*2.32/100,y2=-1.16+(i+1)*2.32/100;a.push(0,y,0,0,y2,0);}return new Float32Array(a);}
  function makeStars(count){let seed=202605;const r=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};const a=[];for(let i=0;i<count;i++){const z=r()*2-1,t=r()*Math.PI*2,s=Math.sqrt(1-z*z),rad=3.2+r()*8;a.push(Math.cos(t)*s*rad,z*rad,Math.sin(t)*s*rad);}return new Float32Array(a);}
  function createBuffers(gl){
    const q=window.wp025GetGlobeProfile?.()||{segments:76,stars:900};const low=window.__WP026_BATTERY_LOW||window.WP025_PREFS?.lowDataMode||q.segments<=48;const cols=low?64:q.segments>=100?128:96,rows=Math.max(32,Math.round(cols*.62));
    state.earth=makeSphere(gl,rows,cols);state.clouds=makeSphere(gl,Math.max(24,Math.round(rows*.68)),Math.max(48,Math.round(cols*.68)));
    const gridVertices=makeGridVertices();state.grid={buffer:buffer(gl,gridVertices),count:gridVertices.length/3};const axis=makeAxisVertices();state.axis={buffer:buffer(gl,axis),count:axis.length/3};const stars=makeStars(low?300:(q.stars||900));state.stars={buffer:buffer(gl,stars),count:stars.length/3};
    state.markers={buffer:gl.createBuffer(),count:0};
  }
  function makeEarthTexture(gl){const c=textureCanvas(window.WP025_PREFS?.lowDataMode?1024:1536,window.WP025_PREFS?.lowDataMode?512:768);state.texture=uploadTexture(gl,c,null);state.textureLabel='локальная текстура Земли';state._textureCanvas=c;}
  function shaderLocations(gl,p){return {mvp:gl.getUniformLocation(p,'uMvp'),mv:gl.getUniformLocation(p,'uModelView'),radius:gl.getUniformLocation(p,'uRadius'),texture:gl.getUniformLocation(p,'uTexture'),opacity:gl.getUniformLocation(p,'uOpacity'),pos:gl.getAttribLocation(p,'aPosition'),color:gl.getAttribLocation(p,'aColor'),size:gl.getAttribLocation(p,'aSize'),pointSize:gl.getUniformLocation(p,'uPointSize'),flatColor:gl.getUniformLocation(p,'uColor'),round:gl.getUniformLocation(p,'uRound')};}
  function createPrograms(gl){state.program=program(gl,VERT,EARTH_FRAG);state.cloudProgram=program(gl,VERT,CLOUD_FRAG);state.atmosphereProgram=program(gl,VERT,ATMO_FRAG);state.markerProgram=program(gl,MARKER_VERT,MARKER_FRAG);state.flatProgram=program(gl,FLAT_VERT,FLAT_FRAG);state.locations={earth:shaderLocations(gl,state.program),cloud:shaderLocations(gl,state.cloudProgram),atmo:shaderLocations(gl,state.atmosphereProgram),marker:shaderLocations(gl,state.markerProgram),flat:shaderLocations(gl,state.flatProgram)};}
  function setMat(gl,locs,mats,radius){gl.uniformMatrix4fv(locs.mvp,false,mats.mvp);gl.uniformMatrix4fv(locs.mv,false,mats.mv);gl.uniform1f(locs.radius,radius);}
  function drawSphere(gl,p,loc,mesh,mats,radius,texture,blend=false){gl.useProgram(p);bindMesh(gl,p,mesh);setMat(gl,loc,mats,radius);if(texture){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(loc.texture,0);}if(blend){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);}gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);if(blend){gl.depthMask(true);gl.disable(gl.BLEND);}}
  function flatDraw(gl,mesh,mats,color,mode=gl.LINES,pointSize=1){gl.useProgram(state.flatProgram);const loc=state.locations.flat;gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);gl.enableVertexAttribArray(loc.pos);gl.vertexAttribPointer(loc.pos,3,gl.FLOAT,false,0,0);gl.uniformMatrix4fv(loc.mvp,false,mats.mvp);gl.uniform4fv(loc.flatColor,color);gl.uniform1i(loc.round,mode===gl.POINTS?1:0);gl.uniform1f(loc.pointSize,pointSize);gl.drawArrays(mode,0,mesh.count);}
  function collectMarkers(){
    const out=[];let weather=null,city='Город';try{weather=typeof lastWeatherData!=='undefined'?lastWeatherData:(window.lastWeatherData||null);}catch(_){}try{city=typeof currentCity!=='undefined'?currentCity:(window.currentCity||weather?.name||'Город');}catch(_){}
    if(weather?.coord&&Number.isFinite(Number(weather.coord.lat))&&Number.isFinite(Number(weather.coord.lon)))out.push({lat:+weather.coord.lat,lon:+weather.coord.lon,color:[1,.78,.26,1],size:18,label:city,type:'city'});
    try{(typeof getFavs==='function'?getFavs():[]).forEach(name=>{const c=typeof cacheGet==='function'?cacheGet(name):null;const p=c?.current?.coord;if(p&&Number.isFinite(+p.lat)&&Number.isFinite(+p.lon)&&String(name)!==String(city))out.push({lat:+p.lat,lon:+p.lon,color:[.35,.67,1,.95],size:11,label:name,type:'favorite'});});}catch(_){}
    const scan=window.__wp25LastStormScan;const scanMatches=scan&&String(scan.city||'')===String(weather?.name||city);
    if($('wp25GlobeRiskToggle')?.checked!==false&&scanMatches&&Array.isArray(scan.points))scan.points.slice(0,30).forEach(p=>{const lat=Number(p.lat),lon=Number(p.lon),score=Number(p.score);if(!Number.isFinite(lat)||!Number.isFinite(lon)||!Number.isFinite(score))return;const color=score>=65?[1,.30,.42,.98]:score>=42?[1,.69,.20,.98]:score>=22?[.22,.84,.59,.98]:[.35,.65,1,.9];out.push({lat,lon,color,size:12+Math.min(score,100)*.10,label:`Риск ${Math.round(score)}`,type:'risk'});});
    if($('wp25GlobeStationToggle')?.checked!==false){try{const local=JSON.parse(localStorage.getItem('wp25LocalStations_v1')||'[]');if(Array.isArray(local))local.slice(-80).forEach(s=>{if(Number.isFinite(+s.lat)&&Number.isFinite(+s.lon))out.push({lat:+s.lat,lon:+s.lon,color:[.28,.92,.78,.98],size:11,label:s.name||'Моя станция',type:'station'});});}catch(_){};(Array.isArray(window.__wp25PublicStations)?window.__wp25PublicStations:[]).slice(-80).forEach(s=>{if(Number.isFinite(+s.lat)&&Number.isFinite(+s.lon))out.push({lat:+s.lat,lon:+s.lon,color:[.76,.55,1,.98],size:11,label:s.name||'Публичная станция',type:'public'});});}
    return out.slice(0,180);
  }
  function uploadMarkers(){const rows=collectMarkers();state.markerRows=rows;const data=[];rows.forEach(p=>{data.push(...makeLatLon(p.lat,p.lon,1.035),...p.color,p.size);});const gl=state.gl;gl.bindBuffer(gl.ARRAY_BUFFER,state.markers.buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);state.markers.count=rows.length;setText('wp026GlobeMarkerCount',`${rows.length} точек`);}
  function drawMarkers(gl,mats){const l=state.locations.marker,p=state.markerProgram;gl.useProgram(p);gl.bindBuffer(gl.ARRAY_BUFFER,state.markers.buffer);const stride=8*4;gl.enableVertexAttribArray(l.pos);gl.vertexAttribPointer(l.pos,3,gl.FLOAT,false,stride,0);gl.enableVertexAttribArray(l.color);gl.vertexAttribPointer(l.color,4,gl.FLOAT,false,stride,3*4);gl.enableVertexAttribArray(l.size);gl.vertexAttribPointer(l.size,1,gl.FLOAT,false,stride,7*4);gl.uniformMatrix4fv(l.mvp,false,mats.mvp);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.drawArrays(gl.POINTS,0,state.markers.count);gl.disable(gl.BLEND);}
  function draw(){
    const gl=state.gl;if(!gl||state.lost||!state.active)return;const w=state.canvas.width,h=state.canvas.height;gl.viewport(0,0,w,h);gl.clearColor(.008,.025,.052,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);
    const mats=matrices(),identity=ident(),starMats={mvp:mul(perspective(37*Math.PI/180,w/Math.max(1,h),.1,50),translate(-state.zoom)),mv:translate(-state.zoom)};
    gl.disable(gl.CULL_FACE);flatDraw(gl,state.stars,starMats,[.54,.70,.9,.72],gl.POINTS,2);gl.enable(gl.CULL_FACE);
    drawSphere(gl,state.program,state.locations.earth,state.earth,mats,1,state.texture,false);
    if(state.cloudsOn&&state.cloudTexture){gl.disable(gl.CULL_FACE);drawSphere(gl,state.cloudProgram,state.locations.cloud,state.clouds,mats,1.012,state.cloudTexture,true);gl.enable(gl.CULL_FACE);}
    if(state.atmosphereOn){gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);drawSphere(gl,state.atmosphereProgram,state.locations.atmo,state.earth,mats,1.065,null,true);gl.disable(gl.BLEND);gl.enable(gl.CULL_FACE);}
    if(state.gridOn){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);flatDraw(gl,state.grid,mats,[.42,.69,.93,.27],gl.LINES,1);gl.disable(gl.BLEND);}
    if(state.axisOn){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);flatDraw(gl,state.axis,mats,[.75,.82,1,.42],gl.LINES,1);gl.disable(gl.BLEND);}
    if(state.markerRows.length)drawMarkers(gl,mats);
  }
  function resize(){if(!state.canvas||!state.gl)return;const rect=state.canvas.getBoundingClientRect();const dpr=window.wp025GetGlobePixelRatio?.()||Math.min(devicePixelRatio||1,1.2);const w=Math.max(280,Math.floor(rect.width||760)),h=Math.max(260,Math.floor(rect.height||w*.78));const bw=Math.min(1800,Math.floor(w*dpr)),bh=Math.min(1400,Math.floor(h*dpr));if(state.canvas.width!==bw||state.canvas.height!==bh){state.canvas.width=bw;state.canvas.height=bh;}state.gl.viewport(0,0,bw,bh);draw();}
  function frame(t){if(!state.active||state.lost||document.hidden||!$('globe-page')?.classList.contains('active')||(state.pauseOffscreen&&!state.inViewport)){state.raf=0;return;}state.raf=requestAnimationFrame(frame);const prefs=window.WP025_PREFS||{};const conn=navigator.connection||{};const save=!!(prefs.lowDataMode||prefs.gpuMode==='battery'||window.__WP026_BATTERY_LOW||conn.saveData||['slow-2g','2g'].includes(conn.effectiveType));const limit=prefs.globeFps==='auto'? (save?24:40):Math.max(15,Math.min(60,Number(prefs.globeFps)||40));if(t-state.lastFrame<1000/limit)return;const dt=Math.min(.06,(t-state.lastFrame)/1000||.016);state.lastFrame=t;if(state.autoSpin&&!state.dragging)state.rotationY+=dt*.10*(prefs.reduceMotion?.25:1);draw();state.frameCount++;if(!state.fpsAt)state.fpsAt=t;if(t-state.fpsAt>=1000){state.fps=state.frameCount*1000/(t-state.fpsAt);state.frameCount=0;state.fpsAt=t;setText('wp026GlobeTelemetry',`WebGL 2 · ${Math.round(state.fps)} FPS · ${state.textureLabel} · ${state.markerRows.length} точек`);}}
  function startLoop(){if(!state.gl||state.lost)return;if(state.pauseOffscreen&&!state.inViewport){state.active=true;return;}if(state.raf)cancelAnimationFrame(state.raf);state.active=true;state.lastFrame=0;state.raf=requestAnimationFrame(frame);}
  function stopLoopOnly(){if(state.raf)cancelAnimationFrame(state.raf);state.raf=0;}
  function stop(){state.active=false;stopLoopOnly();}
  function setPauseOffscreen(value){state.pauseOffscreen=!!value;if(!state.pauseOffscreen||state.inViewport){if(state.gl&&$('globe-page')?.classList.contains('active')&&!document.hidden)startLoop();}else stopLoopOnly();}
  function bindInput(){
    const c=state.canvas;if(!c||c.dataset.wp026Pointer==='1')return;c.dataset.wp026Pointer='1';c.style.touchAction='none';c.style.cursor='grab';
    const distance=()=>{const p=[...state.pointers.values()];if(p.length<2)return 0;return Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);};
    c.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;c.setPointerCapture?.(e.pointerId);state.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(state.pointers.size===1){state.dragging=true;state.pointer={id:e.pointerId,x:e.clientX,y:e.clientY};c.style.cursor='grabbing';}else if(state.pointers.size===2){state.dragging=false;state.pointer=null;state.pinchDistance=distance();}});
    c.addEventListener('pointermove',e=>{if(!state.pointers.has(e.pointerId))return;state.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(state.pointers.size>=2){const next=distance();if(state.pinchDistance>0&&next>0)state.zoom=clamp(state.zoom-(next-state.pinchDistance)*.009,2.4,6.8);state.pinchDistance=next;draw();return;}if(!state.dragging||!state.pointer||state.pointer.id!==e.pointerId)return;const dx=e.clientX-state.pointer.x,dy=e.clientY-state.pointer.y;state.pointer={id:e.pointerId,x:e.clientX,y:e.clientY};state.rotationY+=dx*.008;state.rotationX=clamp(state.rotationX+dy*.006,-1.25,1.25);draw();});
    const end=e=>{if(e?.pointerId!=null)state.pointers.delete(e.pointerId);if(state.pointers.size===1){const [id,p]=[...state.pointers.entries()][0];state.dragging=true;state.pointer={id,x:p.x,y:p.y};state.pinchDistance=0;c.style.cursor='grabbing';}else{state.dragging=false;state.pointer=null;state.pinchDistance=0;c.style.cursor='grab';}};
    c.addEventListener('pointerup',end);c.addEventListener('pointercancel',end);c.addEventListener('lostpointercapture',end);c.addEventListener('wheel',e=>{e.preventDefault();state.zoom=clamp(state.zoom+e.deltaY*.0025,2.4,6.8);draw();},{passive:false});c.addEventListener('dblclick',()=>window.wp15ResetGlobe?.());
  }
  function disposeGpuResources(){const gl=state.gl;if(!gl||state.lost||gl.isContextLost?.())return;try{[state.program,state.cloudProgram,state.atmosphereProgram,state.markerProgram,state.flatProgram].forEach(p=>{if(p)gl.deleteProgram(p);});[state.earth?.vertex,state.earth?.index,state.clouds?.vertex,state.clouds?.index,state.grid?.buffer,state.axis?.buffer,state.stars?.buffer,state.markers?.buffer].forEach(b=>{if(b)gl.deleteBuffer(b);});[state.texture,state.cloudTexture].forEach(t=>{if(t)gl.deleteTexture(t);});}catch(e){console.info('[WP026] GPU resource cleanup skipped',e);}}
  async function setFallback(reason){
    stop();disposeGpuResources();state.program=null;state.cloudProgram=null;state.atmosphereProgram=null;state.markerProgram=null;state.flatProgram=null;state.texture=null;state.cloudTexture=null;state.earth={};state.clouds={};state.grid={};state.axis={};state.stars={};state.markers={};const wrap=$('globe-page')?.querySelector('.wp6-globe-wrap');const webgl=$('wp6GlobeCanvas'),fallback=$('wp6GlobeFallbackCanvas');if(wrap)wrap.classList.add('wp025-globe-fallback');if(webgl){webgl.style.display='none';webgl.hidden=true;}if(fallback){fallback.hidden=false;fallback.style.display='block';}
    setText('wp15GlobeQuality','2D-резерв · WebGL 2 не запущен');setText('wp6GlobeStatus',`3D-движок не запустился: ${reason}. Включён отдельный 2D-глобус; проверьте WebGL 2 в настройках браузера.`);window.wp025SetWebGLStatus?.(`WebGL 2 не запущен: ${reason}`,false);setText('wp026GlobeTelemetry',`Резервный режим · ${reason}`);try{const fallbackOwner=window.wp026LegacyD3Globe||window.wp15LegacyGlobe;const fallbackStart=fallbackOwner?.start;if(typeof fallbackStart==='function')await fallbackStart.call(fallbackOwner);else throw new Error('D3/Canvas 2D резервный движок не найден');}catch(e){console.warn('[WP026] 2D fallback failed',e);setText('wp6GlobeStatus',`Не удалось запустить резервную карту: ${e.message||e}`);}
  }
  async function init(){
    if(state.gl&&!state.lost&&!state.gl.isContextLost?.()&&state.program&&state.texture&&state.earth?.vertex&&state.markers?.buffer){const fallback=$('wp6GlobeFallbackCanvas');if(fallback)fallback.hidden=true;state.canvas.hidden=false;state.canvas.style.display='block';$('globe-page')?.querySelector('.wp6-globe-wrap')?.classList.remove('wp025-globe-fallback');uploadMarkers();startLoop();setText('wp6GlobeStatus','3D-планета запущена на WebGL 2 · перетаскивайте одним пальцем, увеличивайте двумя пальцами.');return true;}
    stop();try{(window.wp026LegacyD3Globe?.stop||window.wp15LegacyGlobe?.stop)?.call(window.wp026LegacyD3Globe||window.wp15LegacyGlobe);}catch(_){}const canvas=$('wp6GlobeCanvas');if(!canvas)throw new Error('Не найден Canvas планеты');state.canvas=canvas;state.prefs=window.WP025_PREFS||{};const attr=window.wp025GetWebGLContextAttributes?.()||{alpha:false,antialias:false,depth:true,stencil:false,powerPreference:'low-power',preserveDrawingBuffer:false};
    let gl=null;try{gl=canvas.getContext('webgl2',attr);}catch(e){throw new Error('Браузер отклонил WebGL 2: '+e.message);}
    if(!gl)throw new Error('Браузер или драйвер не предоставил WebGL 2. Проверьте аппаратное ускорение.');
    state.gl=gl;state.lost=false;
    try{createPrograms(gl);createBuffers(gl);makeEarthTexture(gl);const clouds=cloudCanvas();state.cloudTexture=uploadTexture(gl,clouds,null);gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);state.locations={earth:shaderLocations(gl,state.program),cloud:shaderLocations(gl,state.cloudProgram),atmo:shaderLocations(gl,state.atmosphereProgram),marker:shaderLocations(gl,state.markerProgram),flat:shaderLocations(gl,state.flatProgram)};state.pauseOffscreen=window.WP026_SETTINGS?.pause3DOffscreen!==false;state.inViewport=true;state.autoSpin=window.WP025_PREFS?.autoRotate!==false;state.cloudsOn=window.WP025_PREFS?.clouds!==false;state.atmosphereOn=window.WP025_PREFS?.atmosphere!==false;state.gridOn=!!window.WP025_PREFS?.grid;state.axisOn=$('wp15GlobeAxis')?.checked!==false;state.canvas.hidden=false;state.canvas.style.display='block';const fallback=$('wp6GlobeFallbackCanvas');if(fallback)fallback.hidden=true;$('globe-page')?.querySelector('.wp6-globe-wrap')?.classList.remove('wp025-globe-fallback');
      const spin=$('wp6GlobeSpin');if(spin)spin.checked=state.autoSpin;[['wp15GlobeClouds',state.cloudsOn],['wp15GlobeAtmosphere',state.atmosphereOn],['wp15GlobeGrid',state.gridOn],['wp15GlobeAxis',state.axisOn]].forEach(([id,v])=>{if($(id))$(id).checked=v;});
      bindInput();if(state.resizeObserver)state.resizeObserver.disconnect();if('ResizeObserver'in window){state.resizeObserver=new ResizeObserver(resize);state.resizeObserver.observe(canvas);}else window.addEventListener('resize',resize,{passive:true});if(state.intersectionObserver)state.intersectionObserver.disconnect();if('IntersectionObserver'in window){state.intersectionObserver=new IntersectionObserver(entries=>{const visible=!!entries[0]?.isIntersecting;state.inViewport=visible;if(visible&&state.active&&!document.hidden&&$('globe-page')?.classList.contains('active'))startLoop();else if(!visible&&state.pauseOffscreen)stopLoopOnly();},{threshold:.02});state.intersectionObserver.observe(canvas);}else state.inViewport=true;resize();uploadMarkers();
      state.active=true;startLoop();const renderer=String(gl.getParameter(gl.RENDERER)||'GPU'),version=String(gl.getParameter(gl.VERSION)||'WebGL 2');setText('wp15GlobeQuality',`Native WebGL 2 · ${gl.getParameter(gl.MAX_TEXTURE_SIZE)}px`);setText('wp6GlobeStatus','3D-планета запущена на WebGL 2 · вращайте одним пальцем, увеличивайте двумя пальцами.');setText('wp026GlobeTelemetry',`WebGL 2 · ${version} · ${renderer} · локальная текстура`);window.wp025SetWebGLStatus?.(`3D-планета работает на нативном WebGL 2 · ${renderer}`,true);
      window.wp026RenderGlobeMarkers=uploadMarkers;
      try{const countries=await window.wp026LoadEarthCountries?.();if(countries&&drawWorldGeometry(countries,state._textureCanvas)){state.texture=uploadTexture(gl,state._textureCanvas,state.texture);state.textureLabel='Natural Earth · локальная карта';setText('wp15GlobeQuality','Native WebGL 2 · географическая текстура загружена');draw();}}catch(e){console.info('[WP026] Keeping local geographic texture',e);}
      // A real raster texture is optional; the globe remains fully 3D without any CDN module.
      tryExternalTexture().then(ok=>{if(ok&&state.active)draw();});
      return true;
    }catch(error){state.active=false;throw error;}
  }
  function reset(){state.rotationX=-.08;state.rotationY=-.42;state.zoom=3.45;draw();}
  function toggle(layer,on){const v=!!on;if(layer==='clouds')state.cloudsOn=v;else if(layer==='atmosphere')state.atmosphereOn=v;else if(layer==='grid')state.gridOn=v;else if(layer==='axis')state.axisOn=v;draw();}
  function updateMarkers(){if(state.gl&&!state.lost&&!state.gl.isContextLost?.()){uploadMarkers();draw();}else{try{window.wp026LegacyD3Globe?.draw?.();}catch(_){}}}
  async function start(){if(startPromise)return startPromise;startPromise=(async()=>{try{return await init();}catch(e){console.error('[WeatherPro/v0.026 Native WebGL2]',e);await setFallback(e.message||String(e));return false;}})();try{return await startPromise;}finally{startPromise=null;}}
  async function recreate(){if(startPromise)try{await startPromise;}catch(_){}stop();try{state.resizeObserver?.disconnect();state.intersectionObserver?.disconnect();}catch(_){}disposeGpuResources();state.gl=null;state.program=null;state.cloudProgram=null;state.atmosphereProgram=null;state.markerProgram=null;state.flatProgram=null;state.texture=null;state.cloudTexture=null;state.active=false;state.lost=false;return start();}
  const scene={get gl(){return state.gl;},get active(){return state.active;},get autoSpin(){return state.autoSpin;},set autoSpin(v){state.autoSpin=!!v;},renderer:{setPixelRatio(){resize();}},clouds:{},atmosphere:{},grid:{},equator:{},axis:{},spin:{rotation:{get x(){return state.rotationX;},set x(v){state.rotationX=v;},get y(){return state.rotationY;},set y(v){state.rotationY=v;}}},wp25WeatherGroup:null};
  for(const [obj,key] of [[scene.clouds,'cloudsOn'],[scene.atmosphere,'atmosphereOn'],[scene.grid,'gridOn'],[scene.equator,'gridOn'],[scene.axis,'axisOn']])Object.defineProperty(obj,'visible',{get:()=>state[key],set:v=>{state[key]=!!v;draw();}});
  window.wp15Scene=scene;if(window.wp026LegacyD3Globe)window.wp15LegacyGlobe=window.wp026LegacyD3Globe;try{wp15Scene=scene;wp15Running=true;}catch(_){}
  const stopAll=()=>{stop();try{window.wp026LegacyD3Globe?.stop?.();}catch(_){}};
  window.wp15StartGlobe=start;window.wp15StartRealGlobe=start;window.wp6StartGlobe=start;window.wp15RecreateGlobe=recreate;window.wp15StopGlobe=stopAll;window.wp15StopRealGlobe=stopAll;window.wp6StopGlobe=stopAll;window.wp15UpdateGlobeMarkers=updateMarkers;window.wp026RenderGlobeMarkers=updateMarkers;window.wp15ResetGlobe=()=>{if(!state.gl||state.lost){window.wp026LegacyD3Globe?.reset?.();return;}reset();};window.wp6GlobeReset=window.wp15ResetGlobe;window.wp15SetGlobeSpin=on=>{state.autoSpin=!!on;const p=window.WP025_PREFS||{};p.autoRotate=state.autoSpin;if(!state.gl||state.lost)window.wp026LegacyD3Globe?.setSpin?.(state.autoSpin);draw();};window.wp6SetGlobeSpin=window.wp15SetGlobeSpin;window.wp15ToggleGlobeLayer=toggle;
  window.wp15ResizeGlobe=resize;window.wp15AnimateGlobe=()=>{if(!state.raf&&state.active)startLoop();};window.wp026SetGlobeBackgroundPause=setPauseOffscreen;
  const canvas=$('wp6GlobeCanvas');if(canvas){canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();state.lost=true;stop();setText('wp6GlobeStatus','GPU потерял графический контекст. Пока браузер восстанавливает его, показываем резервный глобус.');setText('wp15GlobeQuality','WebGL 2 · контекст потерян');setFallback('графический контекст временно потерян').catch(()=>{});});canvas.addEventListener('webglcontextrestored',()=>{state.lost=false;setTimeout(recreate,300);});}
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stopLoopOnly();try{window.wp026LegacyD3Globe?.stop?.();}catch(_){}}else if($('globe-page')?.classList.contains('active')){if(state.gl&&!state.lost&&(!state.pauseOffscreen||state.inViewport))startLoop();else if(!state.gl||state.lost){const spin=$('wp6GlobeSpin');if(spin?.checked)window.wp026LegacyD3Globe?.setSpin?.(true);}}});
  window.addEventListener('resize',()=>{if(state.gl)resize();},{passive:true});window.addEventListener('wp25:storm-scan-updated',updateMarkers);window.addEventListener('wp25:stations-updated',updateMarkers);
  window.addEventListener('storage',e=>{if(e.key==='wp25LocalStations_v1')updateMarkers();});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{if($('globe-page')?.classList.contains('active'))start();},{once:true});
  else if($('globe-page')?.classList.contains('active'))setTimeout(start,0);
})();
