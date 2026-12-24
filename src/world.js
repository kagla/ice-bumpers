// 눈 언덕 세상: 땅, 길, 나무, 장애물을 코드로 만듭니다. 외부 모델이나 그림 파일을 쓰지 않습니다.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeRng } from './sim.js';
import { RAMP } from './course.js';
import { THEMES } from './themes.js';
import { sstep, noise, canvas, tint, join, lumpy, capColor, paint, iceMat as shardMat, propKit, makeProp } from './props.js';

// 햇빛을 받아 반짝이는 눈
export function snowMaterial(o = {}, groom = false) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82, vertexColors: true, ...o });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; ${groom ? 'attribute float gm; varying float vG;' : ''}`).replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix*vec4(transformed,1.0)).xyz;' + (groom ? ' vG = gm;' : ''));
    // 다져 놓은 줄무늬는 길 안쪽에만, 멀어질수록 옅게 나타납니다.
    if (groom) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb *= mix(vec3(1.0), texture2D(map, vMapUv).rgb, vG*mix(0.25, 0.6, smoothstep(60.0, 8.0, length(vViewPosition))));').replace('#include <common>', '#include <common>\nvarying float vG;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; float h3(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }`)
      .replace('#include <opaque_fragment>', `
      vec3 cell = floor(vW*13.0); float g = h3(cell), dist = length(vViewPosition);
      float tw = step(0.9925, g)*smoothstep(0.35, 0.0, length(fract(vW*13.0)-0.5))*smoothstep(38.0, 6.0, dist);
      outgoingLight += tw*max(0.0, sin(dot(cameraPosition, vec3(3.1,2.3,2.7))+g*900.0))*1.3;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (groom ? 'snowg' : 'snow'); return m;
}

export function buildWorld(scene, C, { trees = 1 } = {}) {
  const T = THEMES[C.def.theme], S = T.sky, dir = new THREE.Vector3(...T.dir).normalize(), root = new THREE.Group(); scene.add(root); const rng = makeRng(77), live = {}, tick = [];
  const { n, x: X, y: Y, z: Z } = C;

  // ── 하늘과 빛 ──
  const look = new THREE.Vector3(...(S.look ?? T.dir)).normalize(), skyU = { a: { value: new THREE.Color(S.top) }, b: { value: new THREE.Color(S.mid) }, c: { value: new THREE.Color(S.low) }, f: { value: new THREE.Color(S.fog) }, g: { value: new THREE.Color(S.glow) }, s: { value: look }, k: { value: new THREE.Vector4(S.glowPower, S.disc, S.stars, S.aurora) }, t: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec3 d; uniform vec3 a,b,c,f,g,s; uniform vec4 k; uniform float t;
      float h1(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      void main(){ vec3 q=normalize(d); float h=q.y; vec3 col=mix(c,b,smoothstep(0.02,0.24,h)); col=mix(col,a,smoothstep(0.16,0.75,h)); col=mix(f,col,smoothstep(-0.12,0.07,h));
      float m=max(0.0,dot(q,s)); col+=g*(pow(m,9.0)*k.x+pow(m,900.0)*k.y);
      if(k.w>0.5){ float w=atan(q.x,-q.z); for(int i=0;i<3;i++){ float n=float(i), y0=0.17+0.075*n+0.05*sin(w*(2.0+n)+t*0.10+n*2.1)+0.02*sin(w*7.0-t*0.16+n); float y=h-y0; float v=smoothstep(0.0,0.02,y)*exp(-y*(9.0-n))*(0.62+0.38*sin(w*(38.0+n*9.0)+sin(w*9.0+t*0.3)*3.0))*(0.55+0.45*sin(w*2.0+t*0.07+n*1.9)); col+=mix(vec3(0.16,0.95,0.66),vec3(0.62,0.36,0.98),clamp(y*4.5+n*0.12,0.0,1.0))*max(0.0,v)*0.62; } }
      if(k.z>0.5){ vec3 u=q*95.0, e=floor(u); float r=h1(e); float z=step(0.965,r)*smoothstep(0.42,0.0,length(fract(u)-0.5)); col+=z*(0.55+0.45*sin(t*2.0+r*900.0))*smoothstep(0.04,0.25,h);
        float o=distance(q,s); col+=g*0.30*exp(-o*9.0); vec3 mo=vec3(1.0,0.96,0.80)-vec3(0.13,0.12,0.06)*(smoothstep(0.021,0.016,distance(q,s+vec3(0.022,0.018,0.0)))+smoothstep(0.014,0.010,distance(q,s+vec3(-0.026,-0.004,0.0)))+smoothstep(0.011,0.008,distance(q,s+vec3(0.006,-0.030,0.0)))); col=mix(col,mo,smoothstep(0.066,0.062,o)); }
      gl_FragColor=vec4(col,1.0);
      #include <colorspace_fragment>
      }` }));
  tick.push((t) => { skyU.t.value = t; });
  sky.renderOrder = -10; sky.frustumCulled = false; root.add(sky);
  live.fog = scene.fog = new THREE.Fog(S.fog, 70, 420);
  const hemi = new THREE.HemisphereLight(...T.hemi); root.add(hemi);
  const sun = new THREE.DirectionalLight(...T.sun); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -34; sc.right = 34; sc.top = 40; sc.bottom = -30; sc.near = 1; sc.far = 190; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; root.add(sun, sun.target);

  // 먼 산
  const range = (r, base, amp, seed, near, far) => {
    const seg = 160, p = [], c = [], idx = [], ca = new THREE.Color(near), cb = new THREE.Color(far);
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, u = i % seg; const ring = (r, q) => noise(Math.sin(a) * r + seed * 3 + 40, Math.cos(a) * r + q + 40), h = base + amp * (0.55 * ring(2.8, 3) + 0.3 * ring(7.9, 9) + 0.3 * Math.abs(ring(23, 5) - 0.5)); p.push(Math.sin(a) * r, -190, -Math.cos(a) * r, Math.sin(a) * r, h, -Math.cos(a) * r); c.push(cb.r, cb.g, cb.b, ca.r, ca.g, ca.b); if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, depthWrite: false })); m.frustumCulled = false; m.renderOrder = -9; root.add(m); return m;
  };
  const far = [range(840, 40, T.peaks[0], 2.3, T.near, S.fog), range(800, 0, T.peaks[1], 11.7, T.far, S.fog)];

  // 구름
  const puff = join([[0, 0, 0, 1], [1.1, -0.15, 0.1, 0.75], [-1.1, -0.2, 0, 0.7], [0.45, 0.45, -0.1, 0.7], [-0.5, 0.35, 0.1, 0.62], [1.9, -0.35, 0, 0.45], [-1.85, -0.38, 0, 0.42]].map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 3).scale(1, 0.72, 0.8).translate(x, y, z)));
  const clouds = new THREE.InstancedMesh(puff, new THREE.MeshLambertMaterial({ color: T.cloud[0], emissive: T.cloud[1], emissiveIntensity: T.cloud[2], fog: false }), 16); { const o = new THREE.Object3D(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + rng() * 0.3, r = 420 + rng() * 220; o.position.set(Math.sin(a) * r, 110 + rng() * 120, -Math.cos(a) * r); o.rotation.y = -a; const s = 16 + rng() * 22; o.scale.set(s * 1.2, s * 0.8, s); o.updateMatrix(); clouds.setMatrixAt(i, o.matrix); } } clouds.frustumCulled = false; root.add(clouds);

  // ── 땅 높이 ──
  const near = (px, pz) => { let best = 1e18, k = 0; for (let i = 0; i < n; i += 4) { const d = (X[i] - px) ** 2 + (Z[i] - pz) ** 2; if (d < best) { best = d; k = i; } } for (let i = Math.max(0, k - 4); i <= Math.min(n - 1, k + 4); i++) { const d = (X[i] - px) ** 2 + (Z[i] - pz) ** 2; if (d < best) { best = d; k = i; } } return [k, Math.sqrt(best)]; };
  const wild = (px, pz) => {
    let w = 0, y = 0; for (let i = 0; i < n; i += 6) { const d = (X[i] - px) ** 2 + (Z[i] - pz) ** 2, q = 1 / ((d + 30) * (d + 30)); w += q; y += q * Y[i]; } y /= w;
    const [k, D] = near(px, pz), e = D - C.half[k], hill = noise(px * 0.018 + 7, pz * 0.018) * 15 + noise(px * 0.05, pz * 0.05 + 4) * 4;
    return y + (sstep(8, 80, e) * (hill - 3) + sstep(20, 130, e) * 17) * T.hills + 0.4;
  };
  const snow = snowMaterial({ color: T.snow }), groomed = canvas(256, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) { g.fillStyle = i % 2 ? 'rgba(120,165,215,.17)' : 'rgba(255,255,255,.5)'; g.fillRect(i * 8, 0, 4, h); } for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(110,150,205,${Math.random() * 0.12})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 3 + Math.random() * 14); } });
  groomed.wrapS = groomed.wrapT = THREE.RepeatWrapping; const trackMat = snowMaterial({ color: T.snow, map: groomed }, true);

  // 길: 60m씩 끊어 만들어 화면에 보이는 조각만 그립니다.
  const cols = [-1, -0.86, -0.7, -0.5, -0.3, -0.1, 0.1, 0.3, 0.5, 0.7, 0.86, 1], outs = [0.5, 1.3, 2.3, 3.6, 5.5, 8, 11, 14];
  const line = (s) => { const h = C.half[s], a = []; for (let i = outs.length - 1; i >= 0; i--) a.push(-h - outs[i]); for (const c of cols) a.push(c * h); for (const o of outs) a.push(h + o); return a; };
  const p = {}, wildAt = [];
  for (let s0 = 0; s0 < n - 1; s0 += 60) {
    const s1 = Math.min(n - 1, s0 + 60), pos = [], uv = [], col = [], gm = [], idx = []; let W = 0;
    for (let s = s0; s <= s1; s++) {
      const L = line(s), h = C.half[s]; W = L.length; const a = C.yaw[s], ca = Math.cos(a), sa = Math.sin(a);
      wildAt[s] ??= L.map((d) => (Math.abs(d) > h + 3 ? wild(X[s] + ca * d, Z[s] + sa * d) : 0));
      L.forEach((d, i) => {
        const e = Math.abs(d) - h; let y = Y[s];
        if (e > 0) { const bank = 1.05 * Math.sin(Math.min(1, e / 3.6) * Math.PI) * (0.75 + 0.5 * noise(s * 0.16, Math.sign(d) * 5)); y += bank; if (e > 3) y += (wildAt[s][i] - y) * sstep(3, 13, e); }
        for (const [q0, q1] of C.streams) if (s >= q0 && s <= q1 && e < 0.2) y -= 0.7;
        pos.push(X[s] + ca * d, y, Z[s] + sa * d); uv.push(d / 4, s / 8);
        gm.push(e > 0 ? 0 : 1); const v = e > 0 ? 1 : 0.965; col.push(v * 0.97, v * 0.985, v);
      });
      if (s < s1) for (let i = 0; i < W - 1; i++) { const q = (s - s0) * W + i; idx.push(q, q + 1, q + W, q + 1, q + W + 1, q + W); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('gm', new THREE.Float32BufferAttribute(gm, 1)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, trackMat); m.receiveShadow = true; root.add(m);
  }
  // 들판
  { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < n; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
    const step = 5, pad = 150; x0 -= pad; x1 += pad; z0 -= pad; z1 += pad; const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step), chunks = new Map(), H = new Float32Array((nx + 1) * (nz + 1)), D = new Float32Array(H.length), K = new Int16Array(H.length);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const px = x0 + i * step, pz = z0 + j * step, [k, d] = near(px, pz), q = j * (nx + 1) + i, over = k === 0 ? (px - X[0]) * -Math.sin(C.yaw[0]) + (pz - Z[0]) * Math.cos(C.yaw[0]) : k === n - 1 ? (px - X[k]) * Math.sin(C.yaw[k]) - (pz - Z[k]) * Math.cos(C.yaw[k]) : 0; D[q] = d; K[q] = k; const e = d - C.half[k]; H[q] = d > 165 ? 0 : wild(px, pz) - (over > 2 ? 0.4 : (1 - sstep(6.5, 12.5, e)) * 4 + 0.05); }
    const nor = (i, j) => { const f = (a, b) => H[Math.max(0, Math.min(nz, b)) * (nx + 1) + Math.max(0, Math.min(nx, a))]; const v = new THREE.Vector3(f(i - 1, j) - f(i + 1, j), 2 * step, f(i, j - 1) - f(i, j + 1)); return v.normalize(); };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * (nx + 1) + i; if (D[q] > 150) continue; const key = `${(i / 20) | 0},${(j / 20) | 0}`; if (!chunks.has(key)) chunks.set(key, { pos: [], nor: [], col: [], idx: [], map: new Map() }); const c = chunks.get(key);
      const vid = (a, b) => { const t = b * (nx + 1) + a; if (!c.map.has(t)) { c.map.set(t, c.pos.length / 3); c.pos.push(x0 + a * step, H[t], z0 + b * step); const v = nor(a, b); c.nor.push(v.x, v.y, v.z); c.col.push(0.97, 0.985, 1); } return c.map.get(t); };
      const a = vid(i, j), b = vid(i + 1, j), d = vid(i, j + 1), e = vid(i + 1, j + 1); c.idx.push(a, d, b, b, d, e); }
    for (const c of chunks.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(c.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c.col, 3)); g.setIndex(c.idx); const m = new THREE.Mesh(g, snow); m.receiveShadow = true; root.add(m); } }

  // 길 위에 붙이는 얇은 판
  const strip = (s0, s1, l, r, lift, mat, { nd = 8, wave = 0, edge = 0.8, dy = 0 } = {}) => {
    const pos = [], uv = [], idx = [], o = {}, ns = Math.max(2, Math.round((s1 - s0) * 2));
    for (let i = 0; i <= ns; i++) { const u = i / ns, s = s0 + (s1 - s0) * u, end = wave ? Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u * 2 - 1), 6))) : 1, c = (l + r) / 2, w = ((r - l) / 2) * end; for (let j = 0; j <= nd; j++) { const v = j / nd, h = C.halfAt(s) - 0.05, d = Math.max(-h, Math.min(h, c + (v * 2 - 1) * w + (j === 0 || j === nd ? wave * (noise(s * 0.5, j + l) - 0.5) : 0))); C.pos(s, d, C.baseY(s) + dy + lift, o); pos.push(o.x, o.y, o.z); uv.push(v, s - s0); } }
    for (let i = 0; i < ns; i++) for (let j = 0; j < nd; j++) { const q = i * (nd + 1) + j; idx.push(q, q + 1, q + nd + 1, q + 1, q + nd + 2, q + nd + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; root.add(m); return m;
  };
  // 빙판
  const iceTex = canvas(256, 256, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#8fd3f5'); q.addColorStop(0.5, '#b9e8fb'); q.addColorStop(1, '#84c8ef'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 16; i++) { g.lineWidth = 1 + Math.random() * 2; g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (Math.random() - 0.5) * 80; y += (Math.random() - 0.5) * 80; g.lineTo(x, y); } g.stroke(); } g.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 8; i++) { g.save(); g.translate(Math.random() * w, Math.random() * h); g.rotate(-0.6); g.fillRect(-40, -4, 80, 8); g.restore(); } });
  iceTex.wrapS = iceTex.wrapT = THREE.RepeatWrapping; iceTex.repeat.set(1, 1 / 9); const iceMat = new THREE.MeshStandardMaterial({ map: iceTex, roughness: 0.12, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  for (const [a, b, l, r] of C.ice) { strip(a - 0.8, b + 0.8, l - 0.45, r + 0.45, 0.02, rimMat, { wave: 1.4 }); strip(a, b, l, r, 0.045, iceMat, { wave: 1.3 }); }
  // 깊은 눈: 울퉁불퉁하게 솟은 눈덩이들
  const lump = tint(new THREE.IcosahedronGeometry(1, 2), '#ffffff'), lumps = []; for (const [a, b, l, r] of C.powder) for (let i = 0; i < (b - a) * (r - l) * 0.85; i++) { const s = a + rng() * (b - a), d = l + rng() * (r - l); if (Math.abs(d) < C.halfAt(s)) lumps.push([s, d, 0.35 + rng() * 0.75]); }
  { const m = new THREE.InstancedMesh(lump, snowMaterial({ color: T.powder }), lumps.length), o = new THREE.Object3D(), q = {}; lumps.forEach(([s, d, r], i) => { C.pos(s, d, C.baseY(s) - r * 0.12, q); o.position.set(q.x, q.y, q.z); o.rotation.y = rng() * 6; o.scale.set(r * 1.3, r * 0.42, r * 1.2); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.receiveShadow = true; m.frustumCulled = false; root.add(m); }
  // 얼음 개울
  const water = new THREE.ShaderMaterial({ fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 } }]), vertexShader: '#include <fog_pars_vertex>\nvarying vec2 v; varying vec3 w; void main(){ v=uv; w=position; vec4 mvPosition=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}', fragmentShader: '#include <fog_pars_fragment>\nvarying vec2 v; varying vec3 w; uniform float t; void main(){ float a=sin(w.x*1.7+t*2.2+sin(w.z*1.3+t)*1.4)*sin(w.z*2.1-t*1.6+sin(w.x*0.9)*1.2); vec3 c=mix(vec3(0.10,0.42,0.72),vec3(0.22,0.66,0.88),0.5+0.5*a); c=mix(c,vec3(0.92,0.98,1.0),smoothstep(0.72,0.8,a)*0.8); gl_FragColor=vec4(c,1.0);\n#include <colorspace_fragment>\n#include <fog_fragment>\n}' });
  for (const [a, b] of C.streams) { strip(a - 0.4, b + 0.4, -12, 12, 0, water, { dy: -0.3 }); const o = {}, g = tint(new THREE.IcosahedronGeometry(1, 1), '#dff3ff'), list = []; for (const s of [a - 0.35, b + 0.35]) for (let d = -8.5; d < 8.5; d += 0.8) list.push([s + (rng() - 0.5) * 0.5, d, 0.35 + rng() * 0.3]); const m = new THREE.InstancedMesh(g, snow, list.length), q = new THREE.Object3D(); list.forEach(([s, d, r], i) => { C.pos(s, d, C.baseY(s) - r * 0.55, o); q.position.set(o.x, o.y, o.z); q.scale.set(r * 1.5, r * 0.7, r); q.rotation.y = rng() * 6; q.updateMatrix(); m.setMatrixAt(i, q.matrix); }); m.receiveShadow = true; root.add(m); }
  tick.push((t) => { water.uniforms.t.value = t; });

  // 도약대
  const rampTex = canvas(256, 256, (g, w, h) => { g.fillStyle = '#ff7a2f'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff3df'; for (let i = -1; i < 3; i++) { g.beginPath(); const y = i * 128; g.moveTo(0, y + 100); g.lineTo(w / 2, y + 20); g.lineTo(w, y + 100); g.lineTo(w, y + 150); g.lineTo(w / 2, y + 70); g.lineTo(0, y + 150); g.fill(); } });
  rampTex.wrapS = rampTex.wrapT = THREE.RepeatWrapping; const rampMat = new THREE.MeshStandardMaterial({ map: rampTex, roughness: 0.5 }), rampSide = new THREE.MeshStandardMaterial({ color: '#eaf4ff', roughness: 0.8, side: THREE.DoubleSide });
  for (const r of C.ramps) {
    const N = 14, top = [], uv = [], idx = [], side = [], si = [], o = {}, wide = Math.max(1, Math.round(r.hw / 1.6));
    for (let i = 0; i <= N; i++) { const s = r.s - RAMP.len + (RAMP.len - 0.01) * (i / N); for (const e of [-1, 1]) { C.pos(s, r.d + e * r.hw, C.baseY(s) + C.rampH(s, r.d) + 0.03, o); top.push(o.x, o.y, o.z); uv.push(((e + 1) / 2) * wide, (i / N) * 1.6); side.push(o.x, o.y, o.z, o.x, C.baseY(s) - 0.4, o.z); } if (i < N) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); const k = i * 4; si.push(k, k + 1, k + 4, k + 1, k + 5, k + 4, k + 2, k + 6, k + 3, k + 3, k + 6, k + 7); } }
    const k = N * 4; si.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(top, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, rampMat); m.receiveShadow = m.castShadow = true;
    const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(side, 3)); h.setIndex(si); const h2 = h.toNonIndexed(); h2.computeVertexNormals(); const sm = new THREE.Mesh(h2, rampSide); sm.castShadow = true; root.add(m, sm);
  }

  // 빨라지는 발판
  const padTex = canvas(128, 192, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#ffb020'; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 22); g.fill(); g.fillStyle = '#fff7dd'; for (let i = 0; i < 3; i++) { const y = 26 + i * 52; g.beginPath(); g.moveTo(22, y + 34); g.lineTo(w / 2, y); g.lineTo(w - 22, y + 34); g.lineTo(w - 22, y + 56); g.lineTo(w / 2, y + 22); g.lineTo(22, y + 56); g.fill(); } });
  const padMat = new THREE.MeshStandardMaterial({ map: padTex, transparent: true, emissive: '#ffffff', emissiveMap: padTex, emissiveIntensity: 0.4, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  for (const q of C.pads) { const m = strip(q.s - 1.9, q.s + 1.9, q.d - 1.35, q.d + 1.35, 0.06, padMat, { nd: 2 }); const u = m.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, u.getY(i) / 3.8); }
  tick.push((t) => { padMat.emissiveIntensity = 0.35 + 0.25 * Math.sin(t * 6); });

  // ── 나무 ──
  const fir = (seed, [dark, deep, cap]) => { const r = makeRng(seed), parts = [tint(new THREE.CylinderGeometry(0.16, 0.24, 1.2, 7).translate(0, 0.5, 0), '#6b4630')]; const layers = 4; for (let i = 0; i < layers; i++) { const y = 0.95 + i * 1.02, w = 1.62 - i * 0.36, h = 1.55 - i * 0.12, N = 14, make = (rad, height, dy, wob, col, drop) => { const g = new THREE.ConeGeometry(rad, height, N, 3); const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), v = 0.5 - p.getY(k) / height; const f = 1 + wob * Math.sin(a * 5 + i * 2 + seed) * v; p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * f); p.setY(k, p.getY(k) - drop * v * v * (0.7 + 0.5 * Math.sin(a * 5 + i * 2 + seed))); } g.computeVertexNormals(); g.translate(0, y + dy + height / 2, 0); return tint(g, col); }; parts.push(make(w, h, 0, 0.09, i % 2 ? dark : deep, 0.18), make(w * 0.86, h * 0.84, 0.32, 0.17, cap, 0.1)); } return join(parts); };
  const firs = [1, 5, 9].map((k, i) => fir(k, T.fir[i % T.fir.length])), treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), groups = new Map(), count = Math.round(T.trees * trees);
  for (let i = 0; i < count; i++) {
    const s = rng() * (n - 1), side = rng() < 0.5 ? -1 : 1, far2 = rng(), d = side * (C.halfAt(s) + 6.5 + far2 * far2 * 82), k = s | 0, a = C.yaw[k], px = X[k] + Math.cos(a) * d, pz = Z[k] + Math.sin(a) * d, [k2, D] = near(px, pz);
    if (D < C.half[k2] + 5.5 || noise(px * 0.03, pz * 0.03) < 0.36) continue;
    const key = `${rng() < 0.4 ? 0 : rng() < 0.5 ? 1 : 2}|${(k2 / 90) | 0}`; if (!groups.has(key)) groups.set(key, []); groups.get(key).push([px, wildY(px, pz, k2, D) - 0.15, pz, 0.85 + rng() * 1.0]);
  }
  function wildY(px, pz, k, D) { const e = D - C.half[k], w = wild(px, pz); return e > 13 ? w : Y[k] + (w - Y[k]) * sstep(3, 13, e); }
  for (const [key, list] of groups) { const m = new THREE.InstancedMesh(firs[+key[0]], treeMat, list.length), o = new THREE.Object3D(), c = new THREE.Color(); list.forEach(([x, y, z, s], i) => { o.position.set(x, y, z); o.rotation.set((rng() - 0.5) * 0.08, rng() * 6.3, (rng() - 0.5) * 0.08); o.scale.set(s, s * (0.95 + rng() * 0.3), s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); const v = 0.88 + rng() * 0.18; m.setColorAt(i, c.setRGB(v, v, v)); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); root.add(m); }

  // 길가 깃발
  { const pole = join([tint(new THREE.CylinderGeometry(0.045, 0.045, 1.9, 6).translate(0, 0.95, 0), '#ffffff')]), flagG = new THREE.BufferGeometry(); flagG.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.9, 0, 0, 1.3, 0, 0.75, 1.62, 0], 3)); flagG.computeVertexNormals(); const list = []; for (let s = 10; s < n - 6; s += 11) for (const e of [-1, 1]) list.push([s, e]); const pm = new THREE.InstancedMesh(pole, treeMat, list.length), fm = new THREE.InstancedMesh(flagG, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 }), list.length), o = new THREE.Object3D(), q = {}, c = new THREE.Color(); list.forEach(([s, e], i) => { C.pos(s, e * (C.halfAt(s) + 0.75), C.baseY(s) + 0.35, q); o.position.set(q.x, q.y, q.z); o.rotation.set(0, -C.yawAt(s) + (e > 0 ? 0 : Math.PI) + 0.35 * e, -0.05 * e); o.updateMatrix(); pm.setMatrixAt(i, o.matrix); fm.setMatrixAt(i, o.matrix); fm.setColorAt(i, c.set(['#ff5a3c', '#12a29a', '#ffb020'][((s / 11) | 0) % 3])); }); pm.castShadow = fm.castShadow = true; pm.frustumCulled = fm.frustumCulled = false; root.add(pm, fm); }

  // 산장
  const cabin = () => { const g = new THREE.Group(), wall = new THREE.MeshStandardMaterial({ color: '#b56a3c', roughness: 0.8 }), log = new THREE.MeshStandardMaterial({ color: '#96532c', roughness: 0.8 }), white = new THREE.MeshStandardMaterial({ color: '#f6fbff', roughness: 0.85 }), glow = new THREE.MeshStandardMaterial({ color: '#ffdf8f', emissive: '#ffb63d', emissiveIntensity: 1.1 }); const add = (geo, m, x, y, z, rz = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.z = rz; q.castShadow = q.receiveShadow = true; g.add(q); return q; };
    add(new THREE.BoxGeometry(6, 3.2, 5), wall, 0, 1.4, 0); for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.27, 0.27, 6.3, 8).rotateZ(Math.PI / 2), log, 0, 0.2 + i * 0.52, 2.5); const gable = new THREE.Shape([[-3, 0], [3, 0], [0, 2.5]].map((v) => new THREE.Vector2(...v))); add(new THREE.ExtrudeGeometry(gable, { depth: 5, bevelEnabled: false }).translate(0, 0, -2.5), wall, 0, 3, 0);
    for (const e of [-1, 1]) { add(new RoundedBoxGeometry(4.6, 0.55, 6.4, 3, 0.25), white, e * 1.75, 4.45, 0, -e * 0.695); add(new RoundedBoxGeometry(1.15, 1.15, 0.12, 2, 0.05), log, e * 1.75, 1.75, 2.78); add(new THREE.BoxGeometry(0.85, 0.85, 0.12), glow, e * 1.75, 1.75, 2.84); } add(new RoundedBoxGeometry(1.2, 2.1, 0.14, 2, 0.05), log, 0, 0.95, 2.8); add(new THREE.CylinderGeometry(0.4, 0.4, 0.14, 20).rotateX(Math.PI / 2), glow, 0, 3.75, 2.55); add(new THREE.BoxGeometry(0.8, 2, 0.8), new THREE.MeshStandardMaterial({ color: '#9aa7b5' }), 1.7, 5.3, -1); add(new RoundedBoxGeometry(1, 0.35, 1, 2, 0.15), white, 1.7, 6.35, -1); return g; };
  if (T === THEMES.morning) for (const [s, d, k] of [[52, -21, 1.1], [168, 20, 1], [322, -19, 1], [470, 21, 1.15], [655, -20, 1], [792, 19, 1], [935, -20, 1.1], [1075, 21, 1], [1262, -19, 1.2], [1290, 20, 1.2]]) { const g = cabin(), o = C.pos(s, d, 0, {}), [k2, D] = near(o.x, o.z); g.position.set(o.x, wildY(o.x, o.z, k2, D) - 0.3, o.z); g.rotation.y = -C.yawAt(s) + (d > 0 ? -Math.PI / 2 : Math.PI / 2) + (rng() - 0.5) * 0.5; g.scale.setScalar(k); root.add(g); }

  // 출발·도착 문
  const gate = (s, text, color) => {
    const g = new THREE.Group(), o = C.pos(s, 0, C.baseY(s), {}), w = C.halfAt(s) + 0.9, body = new THREE.MeshStandardMaterial({ color, roughness: 0.45 }), white = new THREE.MeshStandardMaterial({ color: '#f7fbff', roughness: 0.85 });
    const add = (geo, m, x, y, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; q.receiveShadow = true; g.add(q); return q; };
    for (const e of [-1, 1]) { add(new RoundedBoxGeometry(0.85, 6.4, 0.85, 3, 0.2), body, e * w, 3, 0); add(new THREE.SphereGeometry(0.85, 20, 12).scale(1, 0.55, 1), white, e * w, 6.3, 0); add(new THREE.SphereGeometry(1.3, 20, 12).scale(1.2, 0.55, 1.1), white, e * w, 0.1, 0); }
    const sign = canvas(1024, 192, (c, W, H) => { c.fillStyle = color; c.fillRect(0, 0, W, H); if (text === '도착') { for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#fff' : '#25344d'; c.fillRect(i * 48, j * 48, 48, 48); c.fillRect(W - 288 + i * 48, j * 48, 48, 48); } } c.fillStyle = '#fff'; c.font = '128px "Bagel Fat One", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W / 2, H / 2 + 6); });
    const face = new THREE.MeshStandardMaterial({ map: sign, roughness: 0.5 }); add(new RoundedBoxGeometry(w * 2 + 0.5, 1.75, 0.45, 3, 0.12), body, 0, 5.3, 0); add(new THREE.PlaneGeometry(w * 2 - 1, 1.5), face, 0, 5.3, 0.24); const back = add(new THREE.PlaneGeometry(w * 2 - 1, 1.5), face, 0, 5.3, -0.24); back.rotation.y = Math.PI; add(new RoundedBoxGeometry(w * 2 + 0.3, 0.4, 0.9, 3, 0.18), white, 0, 6.25, 0);
    g.position.set(o.x, o.y, o.z); g.rotation.y = -C.yawAt(s); root.add(g); return g;
  };
  gate(38, '출발', '#12a29a'); gate(C.finish, '도착', '#ff5a3c');
  // 줄에 매단 작은 전구
  { const bulbs = [], col = ['#ff6b4a', '#ffd04a', '#4ad3c4', '#ff8fc0', '#7db7ff'], pts = []; const swag = (s0, s1, d0, d1, h) => { const a = C.pos(s0, d0, C.baseY(s0) + h, {}), b = C.pos(s1, d1, C.baseY(s1) + h, {}), last = pts.length; for (let i = 0; i <= 14; i++) { const t = i / 14, y = a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 1.1; pts.push([a.x + (b.x - a.x) * t, y, a.z + (b.z - a.z) * t, i > 0]); if (i % 2) bulbs.push([a.x + (b.x - a.x) * t, y - 0.16, a.z + (b.z - a.z) * t]); } return last; };
    const posts = (list) => { for (const [s, d] of list) { const o = C.pos(s, d, C.baseY(s), {}), m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 6, 8).translate(0, 2.8, 0), new THREE.MeshStandardMaterial({ color: '#8a5a3a' })); m.position.set(o.x, o.y, o.z); m.castShadow = true; root.add(m); } };
    for (const base of [52, C.finish + 14]) { const P = [0, 14, 28, 42].map((k) => base + k); posts(P.flatMap((s) => [[s, -(C.halfAt(s) + 1.6)], [s, C.halfAt(s) + 1.6]])); P.forEach((s, i) => { const h = C.halfAt(s) + 1.6; swag(s, s, -h, h, 5.6); if (i < 3) for (const e of [-1, 1]) swag(s, P[i + 1], e * h, e * (C.halfAt(P[i + 1]) + 1.6), 5.6); }); }
    const lp = []; for (let i = 1; i < pts.length; i++) if (pts[i][3]) lp.push(...pts[i - 1].slice(0, 3), ...pts[i].slice(0, 3)); const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); root.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#4a5b70' })));
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 10, 8), new THREE.MeshBasicMaterial(), bulbs.length), o = new THREE.Object3D(), c = new THREE.Color(); bulbs.forEach((b, i) => { o.position.set(...b); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(col[i % 5])); }); m.frustumCulled = false; root.add(m); }

  // ── 장애물 ──
  const props = C.obstacles.map((o) => {
    const { root: m, rise } = makeProp(o.type, o.id, { snow }), q = C.pos(o.s, o.d, C.baseY(o.s), {}); m.position.set(q.x, q.y + (o.type === 'rock' ? 0.3 : 0), q.z); const slope = Math.atan(C.slopeAt(o.s, 99));
    m.rotation.order = 'YXZ'; m.rotation.set(['log', 'fence', 'stack', 'hole', 'mole'].includes(o.type) ? slope : 0, -C.yawAt(o.s) + (o.type === 'rock' ? rng() * 6 : o.type === 'crystal' ? rng() * 2 : 0), 0); root.add(m); return { o, m, rise, d: 0 };
  });
  live.props = props; const roll = new THREE.Quaternion(), axis = new THREE.Vector3(), tmp = {};
  live.placeObstacles = (race, dt, level = 1, t = 0) => {
    for (const p of props) {
      const gone = race?.broken.has(p.o.id) ? race.t - race.broken.get(p.o.id) : 99; p.m.visible = p.o.lv <= level && (gone > 6 || !!p.rise); if (p.rise) { p.rise.position.y = -1.15 + (gone > 6 ? C.up(p.o, race?.t ?? t) : 0) * 1.35; p.rise.visible = p.rise.position.y > -1.1; continue; } if (gone > 6 && gone < 6.4) p.m.scale.setScalar(sstep(6, 6.4, gone)); else p.m.scale.setScalar(1);
      if (p.o.type !== 'ball') continue; const d = C.obstacleD(p.o, race?.t ?? 0), a = C.yawAt(p.o.s); C.pos(p.o.s, d, C.baseY(p.o.s) + 1.2, tmp); p.m.position.set(tmp.x, tmp.y, tmp.z); axis.set(Math.sin(a), 0, -Math.cos(a)); roll.setFromAxisAngle(axis, (d - p.d) / 1.25); p.m.quaternion.premultiply(roll); p.d = d;
    }
  };

  // 눈 둑까지 더한 땅 높이
  const surf = (s, d) => { const e = Math.abs(d) - C.halfAt(s); let y = C.baseY(s); if (e > 0) y += 1.05 * Math.sin(Math.min(1, e / 3.6) * Math.PI) * (0.75 + 0.5 * noise(s * 0.16, Math.sign(d) * 5)); if (e > 3) { const q = C.pos(s, d, 0, {}); y += (wild(q.x, q.z) - y) * sstep(3, 13, e); } return y; };
  decorate({ C, T, root, rng, tick, wildY, near, surf, posts: treeMat, snow });

  // ── 붕어빵 ──
  const fish = new THREE.Shape(); fish.moveTo(0.52, 0.02); fish.bezierCurveTo(0.46, 0.26, 0.16, 0.36, -0.1, 0.27); fish.bezierCurveTo(-0.24, 0.22, -0.3, 0.12, -0.36, 0.09); fish.bezierCurveTo(-0.44, 0.2, -0.56, 0.27, -0.6, 0.24); fish.bezierCurveTo(-0.62, 0.14, -0.54, 0.06, -0.54, 0); fish.bezierCurveTo(-0.54, -0.06, -0.62, -0.14, -0.6, -0.24); fish.bezierCurveTo(-0.56, -0.27, -0.44, -0.2, -0.36, -0.09); fish.bezierCurveTo(-0.3, -0.14, -0.24, -0.24, -0.1, -0.29); fish.bezierCurveTo(0.16, -0.38, 0.46, -0.24, 0.52, 0.02);
  const bread = tint(new THREE.ExtrudeGeometry(fish, { depth: 0.1, bevelSize: 0.05, bevelThickness: 0.07, bevelSegments: 4, curveSegments: 10 }).translate(0, 0, -0.05), '#d98a35'), bits = [bread];
  for (const e of [-1, 1]) { const z = e * 0.125; bits.push(tint(new THREE.SphereGeometry(0.045, 8, 6).scale(1, 1, 0.5).translate(0.33, 0.08, z), '#5b2f12'), tint(new THREE.TorusGeometry(0.19, 0.018, 6, 14, 1.9).rotateZ(-0.95).translate(0.02, 0, z), '#a85c1c')); for (const [x, y] of [[-0.02, 0.1], [-0.02, -0.09], [-0.14, 0], [0.08, 0.0], [-0.24, 0.02]]) bits.push(tint(new THREE.TorusGeometry(0.065, 0.014, 5, 10, 2.6).rotateZ(1.8).translate(x, y, z), '#a85c1c')); for (const y of [-0.12, 0, 0.12]) bits.push(tint(new THREE.CapsuleGeometry(0.012, 0.1, 3, 6).rotateZ(Math.PI / 2 - y * 2).translate(-0.49, y, z * 0.95), '#a85c1c')); }
  const breadG = join(bits), breadMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: '#ff9a2e', emissiveIntensity: 0.22 });
  live.mats = { bread: breadG, breadMat, pad: padMat, ramp: rampMat, ice: iceMat };
  const halo = canvas(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 8, 64, 64, 62); q.addColorStop(0, 'rgba(255,206,92,.75)'); q.addColorStop(0.6, 'rgba(255,190,70,.2)'); q.addColorStop(1, 'rgba(255,190,70,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }), haloMat = new THREE.SpriteMaterial({ map: halo, depthWrite: false, transparent: true });
  const breads = C.snacks.map((a) => { const g = new THREE.Group(), m = new THREE.Mesh(breadG, breadMat); m.castShadow = true; m.scale.setScalar(1.15); const h = new THREE.Sprite(haloMat); h.scale.setScalar(2.1); g.add(h, m); C.pos(a.s, a.d, C.baseY(a.s) + a.h, tmp); g.position.set(tmp.x, tmp.y, tmp.z); root.add(g); return { a, g, m, y: tmp.y }; });
  live.placeSnacks = (race, t) => { for (const b of breads) { const last = race?.taken.get(b.a.id), ago = last === undefined ? 99 : race.t - last; b.g.visible = ago > 4; b.g.scale.setScalar(ago < 4.4 ? sstep(4, 4.4, ago) : 1); b.m.rotation.y = t * 2.4 + b.a.id * 0.5; b.g.position.y = b.y + Math.sin(t * 3 + b.a.id) * 0.1; } };

  live.follow = (pos, cam) => { sky.position.copy(cam); for (const f of far) f.position.set(cam.x, cam.y - 20, cam.z); clouds.position.set(cam.x, cam.y - 20, cam.z); const k = 1.5; sun.target.position.set(Math.round(pos.x / k) * k, Math.round(pos.y / k) * k, Math.round(pos.z / k) * k); sun.position.copy(sun.target.position).addScaledVector(dir, 95); };
  live.tick = (t) => { for (const f of tick) f(t); }; live.root = root; live.sun = sun; live.wildY = (x, z) => { const [k, D] = near(x, z); return wildY(x, z, k, D); };
  live.show = (on) => { root.visible = on; if (on) scene.fog = live.fog; };
  live.dispose = () => { scene.remove(root); const keep = new Set(Object.values(propKit()).flat()); root.traverse((o) => { if (o.geometry && !keep.has(o.geometry)) o.geometry.dispose(); for (const m of [o.material].flat()) if (m && m !== paint && m !== shardMat && !m.userData.shared) { m.map?.dispose(); m.dispose(); } }); sun.shadow.map?.dispose(); };
  return live;
}

// 맵마다 다른 길가 풍경
function decorate({ C, root, rng, tick, wildY, near, surf, posts, snow }) {
  const o = new THREE.Object3D(), q = {}, many = (geo, mat, list, shadow = true) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([x, y, z, ry = 0, s = 1, rx = 0, sy = s], i) => { o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.scale.set(s, sy, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = m.receiveShadow = shadow; m.frustumCulled = false; root.add(m); return m; };
  const beside = (s, d) => { C.pos(s, d, 0, q); const [k, D] = near(q.x, q.z); return [q.x, wildY(q.x, q.z, k, D), q.z, D - C.half[k]]; }, last = C.n - 8;

  if (C.def.theme === 'night') {
    // 길가의 등불과 눈 위에 번지는 빛
    const list = [], spots = []; for (let s = 24; s < last; s += 19) for (const e of [-1, 1]) { const a = s + (e > 0 ? 9 : 0), d = e * (C.halfAt(a) + 1.9); C.pos(a, d, surf(a, d) - 0.15, q); list.push([q.x, q.y, q.z, -C.yawAt(a)]); spots.push([a, d]); }
    many(join([tint(new THREE.CylinderGeometry(0.06, 0.08, 2, 7).translate(0, 0.8, 0), '#5b4a6b'), tint(new THREE.ConeGeometry(0.42, 0.34, 6).translate(0, 2.52, 0), '#f3f7ff'), tint(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 6).translate(0, 1.8, 0), '#5b4a6b')]), posts, list);
    many(new THREE.CylinderGeometry(0.24, 0.2, 0.5, 6).translate(0, 2.1, 0), new THREE.MeshBasicMaterial({ color: '#ffd27a' }), list, false);
    const pool = canvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 63); r.addColorStop(0, 'rgba(255,190,96,.85)'); r.addColorStop(0.45, 'rgba(255,170,80,.3)'); r.addColorStop(1, 'rgba(255,160,70,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    { const pos = [], uv = [], idx = [], N = 8, R = 3.6; for (const [s, d] of spots) { const k = pos.length / 3; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const a = s + (i / N * 2 - 1) * R, b = d + (j / N * 2 - 1) * R; C.pos(a, b, surf(a, b) + 0.05, q); pos.push(q.x, q.y, q.z); uv.push(i / N, j / N); if (i < N && j < N) { const v = k + i * (N + 1) + j; idx.push(v, v + 1, v + N + 1, v + 1, v + N + 2, v + N + 1); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.42, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -30 })); m.frustumCulled = false; root.add(m); }
    const halo = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(([x, y, z]) => [x, y + 2.1, z]), 3)), new THREE.PointsMaterial({ map: pool, size: 3.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 })); halo.frustumCulled = false; root.add(halo);
    // 얼음 아치
    for (const s of [214, 366, 540, 738, 925, 1098]) { const R = C.halfAt(s) + 1.7, parts = [tint(new THREE.TorusGeometry(R, 0.85, 6, 26, Math.PI).scale(1, 0.82, 1.15), '#a9e2fb')]; for (let i = 0; i < 17; i++) { const a = 0.35 + (i / 16) * (Math.PI - 0.7), len = 0.6 + ((i * 7) % 5) * 0.28; parts.push(tint(new THREE.ConeGeometry(0.17, len, 5).rotateX(Math.PI).translate(Math.cos(a) * (R - 0.55), Math.sin(a) * (R - 0.75) * 0.82 - len / 2, 0.2 - (i % 3) * 0.2), '#e9f9ff')); } const g = new THREE.Mesh(join(parts), shardMat); C.pos(s, 0, C.baseY(s) - 0.2, q); g.position.set(q.x, q.y, q.z); g.rotation.y = -C.yawAt(s); g.castShadow = true; root.add(g); }
    // 길 밖의 큰 얼음 기둥
    const big = [[], []]; for (let i = 0; i < 150; i++) { const s = rng() * last, d = (rng() < 0.5 ? -1 : 1) * (C.halfAt(s) + 6 + rng() * 34), [x, y, z, e] = beside(s, d); if (e > 5) big[i % 2].push([x, y - 0.3, z, rng() * 6, 1.3 + rng() * rng() * 3.4]); } big.forEach((l, i) => many(propKit().crystal[i], shardMat, l));
    // 이글루
    const brick = canvas(512, 256, (g, w, h) => { g.fillStyle = '#eef5ff'; g.fillRect(0, 0, w, h); g.strokeStyle = '#9db9ea'; g.lineWidth = 4; for (let j = 0; j < 7; j++) { const y = j * 37; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let i = 0; i < 13; i++) { const x = (i + (j % 2) * 0.5) * 42; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 37); g.stroke(); } } });
    const wall = new THREE.MeshStandardMaterial({ map: brick, roughness: 0.75 }), warm = new THREE.MeshBasicMaterial({ color: '#ffc257' });
    for (const [s, d, k] of [[58, -19, 1.25], [150, 20, 1], [310, -20, 1.1], [455, 21, 1.2], [610, 20, 1], [790, -22, 1.15], [960, 20, 1.1], [1120, -20, 1.2], [1270, 19, 1.3], [1295, -19, 1.2]]) { const [x, y, z] = beside(s, d), g = new THREE.Group(), put = (geo, m, px, py, pz) => { const w = new THREE.Mesh(geo, m); w.position.set(px, py, pz); w.castShadow = w.receiveShadow = true; g.add(w); }; put(new THREE.SphereGeometry(3, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), wall, 0, 0, 0); put(new THREE.CylinderGeometry(1.35, 1.35, 1.6, 20, 1, true, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).rotateZ(Math.PI), wall, 0, 0, 3.1); put(tint(new THREE.TorusGeometry(1.35, 0.17, 8, 22, Math.PI), '#ffffff'), snow, 0, 0, 3.9); put(new THREE.CircleGeometry(1.3, 22, 0, Math.PI), warm, 0, 0, 3.6); put(new THREE.BoxGeometry(0.7, 0.7, 0.1), warm, 0, 1.9, 2.42); g.position.set(x, y - 0.3, z); g.rotation.y = -C.yawAt(s) + (d > 0 ? -Math.PI / 2 : Math.PI / 2) + (rng() - 0.5) * 0.6; g.scale.setScalar(k); root.add(g); }
  }

  if (C.def.theme === 'sunset') {
    // 뾰족한 바위 봉우리
    const spire = [2, 7].map((k) => { const g = lumpy(1, 4, 0.3, k), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const h = Math.max(0, (p.getY(i) + 0.75) / 1.75), w = 1.35 * (1 - 0.82 * Math.pow(Math.min(1, h), 0.8)) + 0.12, a = Math.atan2(p.getZ(i), p.getX(i)); const f = w / Math.max(0.35, Math.hypot(p.getX(i), p.getZ(i))) * Math.min(1, Math.hypot(p.getX(i), p.getZ(i)) * 2.4) * (0.86 + 0.2 * Math.cos(a * 5 + k)); p.setXYZ(i, p.getX(i) * f + h * 0.12, h * 3.1 - 0.5, p.getZ(i) * f); } return capColor(toCreasedNormals(g, 0.55), '#a77f9c', '#fff6f1', 0.4); }), tall = [[], []]; for (let i = 0; i < 130; i++) { const s = rng() * last, d = (rng() < 0.5 ? -1 : 1) * (C.halfAt(s) + 8 + rng() * 46), [x, y, z, e] = beside(s, d); if (e > 7) { const k = 1 + rng() * rng() * 4 * Math.min(1, e / 18); tall[i % 2].push([x, y - 0.6, z, rng() * 6, k, 0, k * (0.9 + rng() * 0.7)]); } } tall.forEach((l, i) => many(spire[i], paint, l));
    // 오르내리는 케이블카
    const at = []; for (let s = 14; s < last; s += 96) { const [x, y, z] = beside(s, -(C.halfAt(s) + 10)); at.push(new THREE.Vector3(x, y, z)); } const high = 11.5;
    many(join([tint(new THREE.CylinderGeometry(0.2, 0.34, high + 1, 10).translate(0, high / 2 - 0.5, 0), '#5c6f94'), tint(new RoundedBoxGeometry(4.4, 0.34, 0.5, 2, 0.1).translate(0, high, 0), '#5c6f94'), tint(new RoundedBoxGeometry(4.6, 0.2, 0.7, 2, 0.08).translate(0, high + 0.25, 0), '#fff4ee'), tint(new THREE.SphereGeometry(1, 14, 8).scale(1.1, 0.45, 1.1), '#fff4ee')]), paint, at.map((p, i) => { const a = at[Math.max(0, i - 1)], b = at[Math.min(at.length - 1, i + 1)]; return [p.x, p.y, p.z, Math.atan2(b.x - a.x, b.z - a.z)]; }));
    const lanes = [-1, 1].map((e) => { const pts = []; at.forEach((p, i) => { const a = at[Math.max(0, i - 1)], b = at[Math.min(at.length - 1, i + 1)], w = Math.atan2(b.x - a.x, b.z - a.z), P = new THREE.Vector3(p.x + Math.cos(w) * e * 2, p.y + high, p.z - Math.sin(w) * e * 2); if (i) { const o0 = pts[pts.length - 1].clone(); for (let k = 1; k < 9; k++) { const v = o0.clone().lerp(P, k / 9); v.y -= Math.sin((k / 9) * Math.PI) * 2.6; pts.push(v); } } pts.push(P); }); return pts; });
    const wire = new THREE.BufferGeometry().setFromPoints(lanes.flatMap((l) => l.slice(1).flatMap((v, i) => [l[i], v]))); root.add(new THREE.LineSegments(wire, new THREE.LineBasicMaterial({ color: '#4c4a6b' })));
    const cars = 22, body = join([tint(new RoundedBoxGeometry(1.9, 1.7, 2.2, 4, 0.36).translate(0, -2.5, 0), '#ffffff'), tint(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 6).translate(0, -0.85, 0), '#3f4a68'), tint(new THREE.BoxGeometry(0.3, 0.16, 0.7), '#3f4a68')]), glass = join([tint(new RoundedBoxGeometry(1.96, 0.72, 1.7, 3, 0.16).translate(0, -2.25, 0), '#ffe9a8'), tint(new RoundedBoxGeometry(1.5, 0.72, 2.26, 3, 0.16).translate(0, -2.25, 0), '#ffe9a8')]);
    const cm = new THREE.InstancedMesh(body, paint, cars), gm = new THREE.InstancedMesh(glass, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, emissive: '#ffb84d', emissiveIntensity: 0.45 }), cars), c = new THREE.Color(), v = new THREE.Vector3(); for (let i = 0; i < cars; i++) cm.setColorAt(i, c.set(['#ff6b4a', '#ffc13d', '#2fb3a8'][i % 3])); cm.castShadow = true; cm.frustumCulled = gm.frustumCulled = false; root.add(cm, gm);
    tick.push((t) => { for (let i = 0; i < cars; i++) { const e = i % 2, l = lanes[e], seg = l.length - 1; let u = ((Math.floor(i / 2) / (cars / 2)) * seg + t * 0.42) % seg; if (e) u = seg - u; const k = Math.min(seg - 1, Math.floor(u)); v.copy(l[k]).lerp(l[k + 1], u - k); o.position.copy(v); o.rotation.set(0, Math.atan2(l[k + 1].x - l[k].x, l[k + 1].z - l[k].z), Math.sin(t * 1.3 + i) * 0.05); o.scale.setScalar(1); o.updateMatrix(); cm.setMatrixAt(i, o.matrix); gm.setMatrixAt(i, o.matrix); } cm.instanceMatrix.needsUpdate = gm.instanceMatrix.needsUpdate = true; });
  }

  // 옆바람: 길을 가로지르는 바람 줄기와 길가의 바람 자루
  for (const [s0, s1, f] of C.wind) {
    const n = Math.round((s1 - s0) * 1.5), pos = [], dirs = [], seed = [], idx = []; for (let i = 0; i < n; i++) { const s = s0 + 2 + rng() * (s1 - s0 - 4), a = C.yawAt(s); C.pos(s, 0, C.baseY(s) + 0.35 + rng() * rng() * 5.5, q); const r = [rng(), rng(), rng()]; for (let k = 0; k < 10; k++) { pos.push(q.x, q.y, q.z); dirs.push(Math.cos(a) * Math.sign(f), k >> 1, Math.sin(a) * Math.sign(f)); seed.push(r[0], r[1], k % 2 ? 1 : -1); if (k < 8 && k % 2 === 0) { const b = i * 10 + k; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('go', new THREE.Float32BufferAttribute(dirs, 3)); g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 3)); g.setIndex(idx); const u = { t: { value: 0 } };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u, vertexShader: 'attribute vec3 go, seed; uniform float t; varying float a; void main(){ float W=24.0, x=fract(seed.x+t*(0.55+seed.y*0.35))*W-W*0.5, k=go.y/4.0, X=x+(k-0.5)*(3.2+seed.y*2.4); vec3 p=position+vec3(go.x,0.0,go.z)*X; p.y+=sin(X*0.55+seed.y*20.0)*0.28; p.y+=seed.z*0.045*sin(k*3.1416); a=sin(k*3.1416)*smoothstep(W*0.5,W*0.3,abs(x))*(0.5+0.5*seed.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }', fragmentShader: 'varying float a; void main(){ gl_FragColor=vec4(1.0,1.0,1.0,a*0.95);\n#include <colorspace_fragment>\n }' })); m.frustumCulled = false; m.renderOrder = 4; root.add(m);
    const sock = join(Array.from({ length: 5 }, (_, i) => tint(new THREE.CylinderGeometry(0.4 - i * 0.055, 0.345 - i * 0.055, 0.62, 14, 1, true).rotateZ(Math.PI / 2).translate(0.35 + i * 0.6, 0, 0), i % 2 ? '#ffffff' : '#ff5a3c'))), socks = []; for (const s of [s0 - 3, (s0 + s1) / 2, s1 + 1]) for (const e of [-1, 1]) { C.pos(s, e * (C.halfAt(s) + 2.2), C.baseY(s) + 0.4, q); const p = new THREE.Mesh(join([tint(new THREE.CylinderGeometry(0.07, 0.09, 4.4, 8).translate(0, 2, 0), '#ffffff')]), posts), k = new THREE.Mesh(sock, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 })); p.position.set(q.x, q.y, q.z); k.position.set(q.x, q.y + 4.1, q.z); k.rotation.order = 'YXZ'; k.rotation.y = -C.yawAt(s) + (f > 0 ? 0 : Math.PI); p.castShadow = k.castShadow = true; root.add(p, k); socks.push(k); }
    tick.push((t) => { u.t.value = t; socks.forEach((k, i) => { k.rotation.z = -0.12 + Math.sin(t * 5 + i) * 0.07; k.rotation.x = Math.sin(t * 7 + i * 2) * 0.12; }); });
  }
}
