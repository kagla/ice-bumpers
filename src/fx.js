// 눈가루, 얼음 위의 썰매 자국, 내리는 눈
import * as THREE from 'three';

export class Powder {
  constructor(scene, max = 1500) {
    this.max = max; this.i = 0; this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.c = new Float32Array(max * 3).fill(1); this.a = new Float32Array(max * 2); this.life = new Float32Array(max); this.full = new Float32Array(max).fill(1); this.size = new Float32Array(max); this.g = new Float32Array(max);
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 3)); g.setAttribute('sa', new THREE.BufferAttribute(this.a, 2));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 } }, vertexShader: 'attribute vec3 color; attribute vec2 sa; varying vec4 c; uniform float h; void main(){ c=vec4(color,sa.y); vec4 m=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*m; gl_PointSize=min(180.0, sa.x*h/max(0.5,-m.z)); if(sa.y<=0.0) gl_Position=vec4(2.0,2.0,2.0,1.0); }', fragmentShader: 'varying vec4 c; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.25,d); gl_FragColor=vec4(c.rgb,c.a*a);\n#include <colorspace_fragment>\n }' });
    const m = new THREE.Points(g, this.mat); m.frustumCulled = false; m.renderOrder = 5; scene.add(m);
  }
  add(x, y, z, vx, vy, vz, { size = 0.3, life = 0.6, gravity = 6, color = null } = {}) { const i = this.i; this.i = (i + 1) % this.max; const k = i * 3; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; this.v[k] = vx; this.v[k + 1] = vy; this.v[k + 2] = vz; const c = color ?? this.dust ?? [1, 1, 1]; this.c[k] = c[0]; this.c[k + 1] = c[1]; this.c[k + 2] = c[2]; this.life[i] = this.full[i] = life; this.size[i] = size; this.g[i] = gravity; }
  burst(p, n, power, o = {}) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, u = Math.random(), r = power * (0.4 + Math.random() * 0.6); this.add(p.x + Math.cos(a) * 0.4, p.y + 0.2 + u * 0.6, p.z + Math.sin(a) * 0.4, (o.vx ?? 0) + Math.cos(a) * r * 0.8, r * (0.4 + u * 0.8), (o.vz ?? 0) + Math.sin(a) * r * 0.8, { size: 0.16 + Math.random() * 0.4, life: 0.5 + Math.random() * 0.6, ...o, color: o.colors ? o.colors[i % o.colors.length] : o.color }); } }
  update(dt) { for (let i = 0; i < this.max; i++) { if (this.life[i] <= 0) { this.a[i * 2 + 1] = 0; continue; } this.life[i] -= dt; const k = i * 3, u = Math.max(0, this.life[i] / this.full[i]); this.v[k + 1] -= this.g[i] * dt; const f = 1 - 1.6 * dt; this.v[k] *= f; this.v[k + 2] *= f; this.p[k] += this.v[k] * dt; this.p[k + 1] += this.v[k + 1] * dt; this.p[k + 2] += this.v[k + 2] * dt; this.a[i * 2] = this.size[i] * (1.5 - u * 0.5); this.a[i * 2 + 1] = Math.min(1, u * 1.6) * 0.9; } for (const n of ['position', 'color', 'sa']) this.geo.attributes[n].needsUpdate = true; }
}

// 얼음 위에 남는 썰매 날 자국
export class Trails {
  constructor(scene, count, len = 60) {
    this.len = len; this.rows = Array.from({ length: count }, () => ({ x: 999, z: 999 })); const v = count * 2 * len * 2; this.pos = new Float32Array(v * 3); this.al = new Float32Array(v); const idx = [];
    for (let t = 0; t < count * 2; t++) for (let i = 0; i < len - 1; i++) { const q = (t * len + i) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('al', new THREE.BufferAttribute(this.al, 1)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: 'attribute float al; varying float a; void main(){ a=al; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'varying float a; void main(){ gl_FragColor=vec4(0.36,0.55,0.80,a*0.42);\n#include <colorspace_fragment>\n }' })); m.frustumCulled = false; scene.add(m);
  }
  reset() { this.al.fill(0); this.rows.forEach((r) => { r.x = r.z = 999; }); this.geo.attributes.al.needsUpdate = true; }
  push(i, x, z, yaw, on) {
    const row = this.rows[i]; if (Math.hypot(x - row.x, z - row.z) < 0.34) return; const jump = Math.hypot(x - row.x, z - row.z) > 3; row.x = x; row.z = z; const L = this.len, up = on && !jump ? 1 : 0, c = Math.cos(yaw), s = Math.sin(yaw);
    for (let e = 0; e < 2; e++) { const b = (i * 2 + e) * L * 2; this.pos.copyWithin(b * 3 + 6, b * 3, (b + (L - 1) * 2) * 3); this.al.copyWithin(b + 2, b, b + (L - 1) * 2); for (let w = 0; w < 2; w++) { const d = (e ? 0.46 : -0.46) + (w ? 0.05 : -0.05), k = (b + w) * 3; this.pos[k] = x + c * d; this.pos[k + 1] = 0.022; this.pos[k + 2] = z - s * d; this.al[b + w] = up; } for (let k = 0; k < L; k++) { const f = 1 - k / L; this.al[b + k * 2] = Math.min(this.al[b + k * 2], f); this.al[b + k * 2 + 1] = Math.min(this.al[b + k * 2 + 1], f); } }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.al.needsUpdate = true;
  }
}

export function snowfall(scene, n = 900) {
  const p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = Math.random(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const u = { t: { value: 0 }, eye: { value: new THREE.Vector3() }, h: { value: 800 } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: 'uniform float t,h; uniform vec3 eye; varying float a; void main(){ vec3 b=vec3(46.0,26.0,46.0); vec3 q=position*b; q.y-=t*(1.6+position.x*1.4); q.x+=sin(t*0.8+position.z*30.0)*0.8; q=mod(q-eye+b*0.5,b)-b*0.5; vec4 m=modelViewMatrix*vec4(q+eye,1.0); gl_Position=projectionMatrix*m; gl_PointSize=h*(0.035+0.045*position.y)/max(1.0,-m.z); a=smoothstep(1.0,4.0,-m.z)*smoothstep(24.0,14.0,-m.z); }', fragmentShader: 'varying float a; void main(){ float d=length(gl_PointCoord-0.5)*2.0; gl_FragColor=vec4(1.0,1.0,1.0,a*smoothstep(1.0,0.3,d)*0.85); }' })); m.frustumCulled = false; m.renderOrder = 6; scene.add(m); return u;
}
