// Сфера недели на Three.js: дышащая стеклянная оболочка с ячейками, «жидкость» выполненных задач,
// светящаяся кромка, частицы внутри, орбита из точек и ореол. Состояние берётся из общего объекта ORB:
// ORB.target — доля выполненных задач недели (0..1), ORB.pulse — всплеск при новом XP / уровне.
import * as THREE from './vendor/three.module.min.js';

const NOISE = `
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;
  vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));}
// ячейки: расстояние до границы ближайшей ячейки Вороного
vec3 hash3(vec3 p){p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));return fract(sin(p)*43758.5453);}
vec2 cells(vec3 x,float t){vec3 n=floor(x),f=fract(x);float d1=8.,d2=8.;
  for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec3 g=vec3(i,j,k);vec3 o=hash3(n+g);o=.5+.45*sin(t*.6+6.2831*o);
    vec3 r=g+o-f;float d=dot(r,r);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}
  return vec2(sqrt(d2)-sqrt(d1),sqrt(d1));}
`;

const WAVE = `float wave(vec3 w,float t,float surge){
  return .055*sin(w.x*3.1+t*1.35)+.04*sin(w.z*3.7-t*1.05)+.025*snoise(vec3(w.xz*2.2,t*.35))
       +surge*.09*sin(length(w.xz)*11.-t*7.)*exp(-length(w.xz)*1.2);}`;

const THEMES = {
  night: { deep: '#3B1A2A', mid: '#7A4A3A', light: '#E2B98F', rim: '#F0D2AE', shell: '#F1EBE2', mote: '#FFF1DC', halo: '#B98D67', haloA: .55, shellA: 1 },
  day:   { deep: '#4A2C22', mid: '#8A5A3E', light: '#D9A877', rim: '#9C6E4A', shell: '#4A2C22', mote: '#FFF5E6', halo: '#D9B48F', haloA: .7,  shellA: .85 },
};

export function initOrbGL(canvas, ORB, isNight) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, .1, 50);
  camera.position.set(0, .55, 4.6); camera.lookAt(0, 0, 0);

  const U = {
    uTime: { value: 0 }, uFill: { value: 0 }, uSurge: { value: 0 }, uBreath: { value: 1 },
    cDeep: { value: new THREE.Color() }, cMid: { value: new THREE.Color() }, cLight: { value: new THREE.Color() },
    cRim: { value: new THREE.Color() }, cShell: { value: new THREE.Color() }, cMote: { value: new THREE.Color() },
    cHalo: { value: new THREE.Color() }, uHaloA: { value: .6 }, uShellA: { value: 1 }, uDay: { value: 0 },
  };
  let themeKey = '';
  function applyTheme() {
    const k = isNight() ? 'night' : 'day'; if (k === themeKey) return; themeKey = k; const T = THEMES[k];
    U.cDeep.value.set(T.deep); U.cMid.value.set(T.mid); U.cLight.value.set(T.light); U.cRim.value.set(T.rim);
    U.cShell.value.set(T.shell); U.cMote.value.set(T.mote); U.cHalo.value.set(T.halo); U.uHaloA.value = T.haloA; U.uShellA.value = T.shellA; U.uDay.value = k === 'day' ? 1 : 0;
  }
  applyTheme();

  // ── ореол за сферой ──
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uTime,uFill,uSurge,uHaloA;uniform vec3 cHalo;varying vec2 vUv;
      void main(){vec2 p=vUv-.5;float r=length(p)*2.;float breath=.5+.5*sin(uTime*.8);
        float a=smoothstep(1.,.25,r)*(.18+.32*uFill+.12*breath+.35*uSurge);
        float ring=smoothstep(.02,0.,abs(r-(.46+.03*breath)))*.25*(.4+uFill);
        gl_FragColor=vec4(cHalo,(a*a+ring)*uHaloA);}`,
  }));
  halo.position.z = -1.2; scene.add(halo);

  // ── «жидкость»: верхняя поверхность (диск на уровне заполнения, всегда горизонтальна) ──
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 96, 0, Math.PI * 2), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: NOISE + WAVE + `uniform float uTime,uSurge;varying vec3 vW;varying float vR;
      void main(){vec3 p=position;vR=length(p.xy);vec4 w=modelMatrix*vec4(p,1.);w.y+=wave(w.xyz,uTime,uSurge)*smoothstep(1.,.6,vR);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: NOISE + `uniform float uTime;uniform vec3 cMid,cLight,cRim;varying vec3 vW;varying float vR;
      void main(){float n=snoise(vec3(vW.xz*3.,uTime*.4));float caust=smoothstep(.35,.9,abs(snoise(vec3(vW.xz*5.5,uTime*.6))));
        vec3 c=mix(cMid,cLight,.55+.35*n)+cRim*caust*.35;float edge=smoothstep(1.,.86,vR);
        gl_FragColor=vec4(c,.82*edge);}`,
  }));
  disc.rotation.x = -Math.PI / 2; disc.renderOrder = 1; scene.add(disc);

  // ── оболочка: дышит шумом, ячейки, свечение по краю; ниже уровня — окрашена «жидкостью» ──
  const group = new THREE.Group(); scene.add(group);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 120), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: NOISE + `uniform float uTime,uBreath;varying vec3 vObj,vW,vN,vV;
      void main(){vec3 p=position;float n=snoise(p*1.7+vec3(0.,uTime*.22,uTime*.1));
        p+=normal*(.018*n*uBreath+.01*sin(uTime*.9));vObj=position;vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;
        vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: NOISE + WAVE + `uniform float uTime,uFill,uSurge,uShellA,uDay;uniform vec3 cDeep,cMid,cLight,cRim,cShell;varying vec3 vObj,vW,vN,vV;
      void main(){float fres=pow(1.-max(dot(vN,vV),0.),2.4);
        vec2 ce=cells(vObj*5.2,uTime);float line=smoothstep(.07,.0,ce.x);float core=smoothstep(.5,.0,ce.y);
        float level=-1.+2.*uFill;float lv=level+wave(vW,uTime,uSurge);float under=vW.y-lv;
        vec3 col;float a;
        if(under<0.){float sw=snoise(vObj*2.4+vec3(0.,uTime*.28,uTime*.12));float depth=clamp(-under*1.2,0.,1.);
          col=mix(cLight,mix(cMid,cDeep,depth),clamp(.35+.55*depth+.2*sw,0.,1.));
          float light=.6+.4*max(dot(vN,normalize(vec3(-.4,.8,.6))),0.);col*=light;
          col+=cRim*fres*.55+cLight*line*.18+cLight*core*.06*(1.-depth);a=.9+.1*fres;}
        else{col=cShell*(fres*.9+line*.55)+cRim*fres*.6;a=(.04+.5*fres+.28*line*(.4+.6*fres))*uShellA;
          float shimmer=.5+.5*sin(uTime*1.3+vObj.y*6.+vObj.x*3.);a+=line*.06*shimmer;}
        float men=smoothstep(.05,.0,abs(under));col=mix(col,cRim+.25,men*.85);a=max(a,men*.95);
        gl_FragColor=vec4(col,a);}`,
  }));
  shell.renderOrder = 2; group.add(shell);

  // ── частицы внутри «жидкости» ──
  const NP = 220, pos = new Float32Array(NP * 3), seed = new Float32Array(NP), spd = [];
  const rnd = () => Math.random();
  const spawn = (i, lv, anywhere) => {
    const a = rnd() * Math.PI * 2, y = anywhere ? -1 + rnd() * (lv + 1) : -.98 + rnd() * .1;
    const lim = Math.sqrt(Math.max(0, 1 - y * y)) * .88, r = Math.sqrt(rnd()) * lim;
    pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = y; pos[i * 3 + 2] = Math.sin(a) * r; spd[i] = .0012 + rnd() * .0035;
  };
  for (let i = 0; i < NP; i++) { seed[i] = rnd(); spawn(i, 0, true); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const motes = new THREE.Points(pg, new THREE.ShaderMaterial({
    uniforms: Object.assign({ uPR: { value: 1 } }, U), transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime,uPR,uFill;attribute float seed;varying float vA;
      void main(){vec4 mv=modelViewMatrix*vec4(position,1.);float tw=.55+.45*sin(uTime*2.+seed*30.);
        float lv=-1.+2.*uFill;vA=tw*smoothstep(lv+.02,lv-.12,position.y)*step(.0001,uFill);
        gl_PointSize=(2.2+5.*seed)*uPR*(3.2/-mv.z);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform vec3 cMote;varying float vA;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.0,d);gl_FragColor=vec4(cMote,a*a*vA*.9);}`,
  }));
  motes.renderOrder = 3; scene.add(motes);

  // ── орбита из точек ──
  const NO = 260, opos = new Float32Array(NO * 3), oseed = new Float32Array(NO);
  for (let i = 0; i < NO; i++) { const a = i / NO * Math.PI * 2, r = 1.42 + (rnd() - .5) * .06; opos[i * 3] = Math.cos(a) * r; opos[i * 3 + 1] = (rnd() - .5) * .03; opos[i * 3 + 2] = Math.sin(a) * r; oseed[i] = rnd(); }
  const og = new THREE.BufferGeometry(); og.setAttribute('position', new THREE.BufferAttribute(opos, 3)); og.setAttribute('seed', new THREE.BufferAttribute(oseed, 1));
  const orbit = new THREE.Points(og, new THREE.ShaderMaterial({
    uniforms: Object.assign({ uPR: { value: 1 } }, U), transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime,uPR,uFill;attribute float seed;varying float vA;
      void main(){vec4 mv=modelViewMatrix*vec4(position,1.);float ang=atan(position.z,position.x)/6.2831+.5;
        float lit=step(ang,uFill);vA=(.18+.6*lit)*(.6+.4*sin(uTime*1.5+seed*20.));
        gl_PointSize=(1.6+2.4*seed+2.*lit)*uPR*(3.2/-mv.z);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform vec3 cRim;varying float vA;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(cRim,smoothstep(.5,.1,d)*vA);}`,
  }));
  orbit.rotation.x = 1.18; orbit.rotation.z = .22; orbit.renderOrder = 0; scene.add(orbit);

  // ── размер, вращение пальцем, цикл ──
  let W = 0, H = 0;
  function resize() {
    const r = canvas.getBoundingClientRect(); const pr = Math.min(2, devicePixelRatio || 1);
    if (!r.width) return; W = r.width; H = r.width; renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
    camera.aspect = 1; camera.updateProjectionMatrix(); motes.material.uniforms.uPR.value = pr; orbit.material.uniforms.uPR.value = pr;
  }
  new ResizeObserver(resize).observe(canvas); resize();
  let yaw = .4, pitch = 0, vYaw = .0025, vPitch = 0, drag = null, visible = true, last = performance.now();
  canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; yaw += dx * .01; pitch = Math.max(-1.1, Math.min(1.1, pitch + dy * .008)); vYaw = dx * .008; vPitch = dy * .004; drag = [e.clientX, e.clientY]; });
  const up = () => { drag = null; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(canvas);

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || !visible) { last = now; return; }
    const dt = Math.min(.05, (now - last) / 1000); last = now; const t = now / 1000;
    applyTheme();
    if (!drag) { yaw += vYaw; pitch += vPitch; vYaw += (.0025 - vYaw) * .02; vPitch *= .93; pitch += (0 - pitch) * .01; }
    group.rotation.set(pitch, yaw, 0); orbit.rotation.y = t * .12;
    ORB.fill += (ORB.target - ORB.fill) * Math.min(1, dt * 1.6);
    ORB.pulse *= Math.pow(.25, dt);
    U.uTime.value = t; U.uFill.value = Math.max(.012, ORB.fill); U.uSurge.value = Math.min(1.5, ORB.pulse);
    U.uBreath.value = 1 + .6 * Math.sin(t * .8) * .5;
    const s = 1 + .018 * Math.sin(t * .8) + .03 * Math.min(1, ORB.pulse);
    group.scale.setScalar(s);
    const lv = -1 + 2 * U.uFill.value; const rr = Math.sqrt(Math.max(0, 1 - lv * lv)) * s * .995;
    disc.position.y = lv * s; disc.scale.setScalar(Math.max(.001, rr)); disc.visible = U.uFill.value > .02 && U.uFill.value < .985;
    for (let i = 0; i < NP; i++) {
      pos[i * 3 + 1] += spd[i] * (1 + ORB.pulse * 2);
      const a = Math.atan2(pos[i * 3 + 2], pos[i * 3]) + .004, r = Math.hypot(pos[i * 3], pos[i * 3 + 2]);
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 2] = Math.sin(a) * r;
      if (pos[i * 3 + 1] > lv - .03) spawn(i, lv, false);
    }
    pg.attributes.position.needsUpdate = true; motes.scale.setScalar(s);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
  return true;
}
