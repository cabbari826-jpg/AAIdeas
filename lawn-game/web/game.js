'use strict';
// Biçin — a calm lawn-mowing prototype. 3D scene rendered at low resolution,
// toon-shaded with pixel-snapped noise, upscaled with nearest-neighbour.

(function () {
// ---------------------------------------------------------------- settings
const LAWN_X = 12, LAWN_Z = 8;          // lawn half-size, metres
const CELL = 0.2;                         // one grass clump / mask cell
const NX = Math.round(LAWN_X * 2 / CELL), NZ = Math.round(LAWN_Z * 2 / CELL);
const BLADES = 4;                         // blades per clump
const CUT_R = 0.62;                       // cutting radius
const MAX_SPEED = 3.4;                    // m/s
const SUN = norm3([-0.55, 0.62, -0.56]);  // direction towards the sun
const TARGET_ROWS = 184;                  // low-res framebuffer height
const FINISH_AT = 0.985;                  // the rest gets mown automatically

const Q = new URLSearchParams(location.hash.slice(1));

// ---------------------------------------------------------------- strings
const LANG = (Q.get('lang') || navigator.language || 'en').slice(0, 2).toLowerCase();
const STR = {
  az: { hint: 'Barmağınızı ekranda sürüşdürün', done: 'Qazon biçildi!', sub: 'Gözəl iş. Vaxt: ', again: 'Yenidən' },
  ru: { hint: 'Ведите пальцем по экрану', done: 'Газон скошен!', sub: 'Красота. Время: ', again: 'Ещё раз' },
  en: { hint: 'Drag anywhere to drive', done: 'Lawn mowed!', sub: 'Lovely work. Time: ', again: 'Again' },
}[LANG === 'az' || LANG === 'ru' ? LANG : 'en'];

// ---------------------------------------------------------------- math
function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}
function perspective(fovy, asp, n, f) {
  const t = 1 / Math.tan(fovy / 2), o = new Float32Array(16);
  o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f);
  return o;
}
function ortho(l, r, b, t, n, f) {
  const o = new Float32Array(16);
  o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n);
  o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); o[15] = 1;
  return o;
}
function lookAt(e, c, up) {
  const z = norm3(sub3(e, c)), x = norm3(cross(up, z)), y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
    -dot3(x, e), -dot3(y, e), -dot3(z, e), 1]);
}
function modelMat(x, y, z, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, y, z, 1]);
}
let seed = 7;
function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------- GL setup
const cv = document.getElementById('gl');
const ui = document.getElementById('ui');
const gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: true, powerPreference: 'low-power', preserveDrawingBuffer: !!Q.get('shot') });
if (!gl) { document.body.innerHTML = '<p style="color:#fff;padding:20px">WebGL2 is not available</p>'; return; }
const ctx = ui.getContext('2d');
let W = 0, H = 0, SCALE = 4;

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const pw = Math.round(innerWidth * dpr), ph = Math.round(innerHeight * dpr);
  SCALE = Math.max(2, Math.round(ph / TARGET_ROWS));
  W = Math.ceil(pw / SCALE); H = Math.ceil(ph / SCALE);
  for (const c of [cv, ui]) {
    c.width = W; c.height = H;
    c.style.width = (W * SCALE / dpr) + 'px'; c.style.height = (H * SCALE / dpr) + 'px';
  }
  uiDirty = true;
}

const COMMON = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec3 uSun; uniform vec3 uCam; uniform vec2 uRes;
uniform sampler2D uShadow; uniform mat4 uSunVP;
uniform sampler2D uShadow2; uniform mat4 uSunVP2;
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float hash13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec3 hash33(vec3 p){ p=fract(p*vec3(.1031,.103,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
float sm(sampler2D t, mat4 vp, vec3 wp, float bias){
  vec4 p=vp*vec4(wp,1.); vec3 c=p.xyz/p.w*.5+.5;
  if(c.x<0.||c.y<0.||c.x>1.||c.y>1.||c.z>1.) return 1.;
  return c.z-bias>texture(t,c.xy).r ? 0. : 1.; }
float shadowAt(vec3 wp){ return min(sm(uShadow,uSunVP,wp,.0012), sm(uShadow2,uSunVP2,wp,.004)); }
vec3 toon(vec3 alb, float l){
  float b = l>.55 ? 1. : (l>.16 ? .58 : 0.);
  vec3 amb = alb*vec3(.34,.42,.62)+vec3(.015,.025,.07);
  vec3 sun = alb*vec3(1.04,1.,.9);
  return mix(amb, sun, b);
}
vec3 finish(vec3 c){
  vec2 q = gl_FragCoord.xy/uRes - .5;
  c *= 1. - dot(q,q)*.26;
  c = mix(vec3(dot(c,vec3(.3,.55,.15))), c, .88);
  return floor(c*22.+.5)/22.;
}
`;

function compile(vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) + '\n' + s);
    gl.attachShader(p, sh);
  }
  gl.bindAttribLocation(p, 0, 'aPos'); gl.bindAttribLocation(p, 1, 'aNrm'); gl.bindAttribLocation(p, 2, 'aCol');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}

// ---- static objects (trees, fence, mower): per-vertex colour, a = 1 marks foliage
const OBJ_VS = `#version 300 es
in vec3 aPos; in vec3 aNrm; in vec4 aCol;
uniform mat4 uVP; uniform mat4 uModel;
out vec3 vW; out vec3 vN; out vec4 vC;
void main(){ vec4 w=uModel*vec4(aPos,1.); vW=w.xyz; vN=mat3(uModel)*aNrm; vC=aCol; gl_Position=uVP*w; }`;
const OBJ_FS = COMMON + `
in vec3 vW; in vec3 vN; in vec4 vC; out vec4 o;
uniform float uDepthOnly;
void main(){
  vec3 N=normalize(vN);
  vec3 V = uDepthOnly>.5 ? uSun : normalize(uCam-vW);
  if(vC.a>.5){
    // ragged leaf edges: pixel-snapped noise eats the silhouette
    float rim=dot(N,V);
    float h=hash13(floor(vW*7.));
    if(rim < .62*h) discard;
    if(uDepthOnly>.5){ o=vec4(0.); return; }
    vec3 j=hash33(floor(vW*5.5))-.5;
    N=normalize(N+j*1.25);
    float l=max(dot(N,uSun),0.)*shadowAt(vW);
    vec3 alb=vC.rgb*(.9+.22*hash13(floor(vW*4.)));
    vec3 c=toon(alb,l);
    if(l>.82) c=mix(c,vec3(.86,.84,.6),.18);
    o=vec4(finish(c),1.); return;
  }
  if(uDepthOnly>.5){ o=vec4(0.); return; }
  float l=max(dot(N,uSun),0.)*shadowAt(vW+N*.02);
  vec3 alb=vC.rgb*(.94+.1*hash13(floor(vW*10.)));
  o=vec4(finish(toon(alb,l)),1.);
}`;

// ---- ground: lawn (reads the cut mask), meadow, path, flower bed
const GROUND_VS = `#version 300 es
in vec3 aPos; uniform mat4 uVP; out vec3 vW;
void main(){ vW=aPos; gl_Position=uVP*vec4(aPos,1.); }`;
const GROUND_FS = COMMON + `
in vec3 vW; out vec4 o;
uniform sampler2D uMask; uniform vec2 uLawn;
void main(){
  vec2 p=vW.xz;
  vec2 sp=floor(p*5.)/5.;                 // pixel-snapped world position
  float n1=vnoise(sp*.9), n2=hash12(floor(p*5.)), n3=vnoise(sp*.35+7.);
  vec3 alb;
  bool lawn = abs(p.x)<uLawn.x && abs(p.y)<uLawn.y;
  if(lawn){
    vec2 uv=(p+uLawn)/(2.*uLawn);
    vec4 m=texture(uMask,uv);
    if(m.b>.5){ // flower bed soil
      alb=mix(vec3(.36,.24,.17),vec3(.45,.31,.2),step(.55,n2));
    } else if(m.r>.5){
      vec3 a=vec3(.35,.55,.29), b=vec3(.43,.61,.32);
      alb=mix(a,b,m.g);
      alb*=.93+.12*step(.5,n1)+.05*(n2-.5);
      float sp3=hash12(floor(p*5.)+9.7);
      if(sp3>.975) alb=mix(alb,vec3(.86,.76,.46),.7);
    } else {
      alb=mix(vec3(.19,.33,.2),vec3(.23,.38,.22),step(.55,n1));
    }
  } else {
    // meadow outside the fence with sandy patches and a path to the gate
    float path = step(abs(p.x+sin(p.y*.35)*.4),1.05)*step(uLawn.y+.15,p.y);
    float dirt = step(.62, n3+.18*(n1-.5));
    vec3 mg = mix(vec3(.33,.52,.27),vec3(.39,.57,.3),step(.5,n1));
    mg = mix(mg, vec3(.8,.7,.45), dirt);
    vec3 pd = mix(vec3(.78,.68,.5),vec3(.7,.6,.45),step(.6,n2));
    alb = mix(mg, pd, path);
    float sp2=hash12(floor(p*5.)+3.1);
    if(path<.5 && sp2>.985) alb=mix(vec3(.95,.93,.85),vec3(.98,.82,.36),step(.993,sp2));
  }
  float l=uSun.y*shadowAt(vW);
  o=vec4(finish(toon(alb,l)),1.);
}`;

// ---- grass: one instanced clump per mask cell
const GRASS_VS = `#version 300 es
in vec3 aPos;          // x: side offset, y: 0..1 height, z: blade index
uniform mat4 uVP; uniform sampler2D uMask; uniform ivec2 uN; uniform float uCell; uniform vec2 uLawn;
uniform float uTime; uniform vec3 uMower; uniform float uGrow;
out vec3 vW; out float vH; out float vT;
float h1(float n){ return fract(sin(n)*43758.5453); }
void main(){
  int id=gl_InstanceID; ivec2 c=ivec2(id%uN.x, id/uN.x);
  vec4 m=texelFetch(uMask,c,0);
  float r=float(id)*.618+aPos.z*1.7;
  vec2 base=-uLawn+(vec2(c)+.5+vec2(h1(r)-.5,h1(r+3.)-.5)*.9)*uCell;
  float hgt = m.b>.5 ? 0. : (m.r>.5 ? 0. : (.38+.3*h1(r+9.))*uGrow);
  float ang=h1(r+11.)*6.283;
  vec2 dir=vec2(cos(ang),sin(ang));
  vec3 w=vec3(base.x+dir.x*aPos.x*.1, aPos.y*hgt, base.y+dir.y*aPos.x*.1);
  // tip sway + lean away from the mower
  float k=aPos.y*aPos.y;
  w.x+=sin(uTime*1.6+base.x*.7+base.y*.4)*.07*k*hgt*2.;
  w.z+=cos(uTime*1.3+base.x*.5)*.03*k*hgt*2.;
  vec2 d=base-uMower.xz; float dl=length(d);
  if(dl<1.1) w.xz+=d/max(dl,.01)*(1.1-dl)*.35*k;
  w.x+=(h1(r+13.)-.5)*.12*k;
  vW=w; vH=aPos.y; vT=h1(float(id)*.37);
  gl_Position = hgt<.01 ? vec4(2.,2.,2.,1.) : uVP*vec4(w,1.);
}`;
const GRASS_FS = COMMON + `
in vec3 vW; in float vH; in float vT; out vec4 o;
void main(){
  vec3 base=mix(vec3(.18,.32,.2),vec3(.23,.37,.22),step(.5,vT));
  vec3 tip=mix(vec3(.42,.6,.31),vec3(.66,.64,.38),step(.78,vT));
  vec3 alb=mix(base,tip,smoothstep(.15,1.,vH));
  float l=(.45+.55*vH)*shadowAt(vW);
  o=vec4(finish(toon(alb,l)),1.);
}`;

// ---- particles: grass clippings
const PART_VS = `#version 300 es
in vec3 aPos; in vec3 aNrm; in vec4 aCol; uniform mat4 uVP; uniform float uPx; out vec3 vC;
void main(){ vC=aCol.rgb; gl_Position=uVP*vec4(aPos,1.); gl_PointSize=uPx*aCol.a; }`;
const PART_FS = `#version 300 es
precision mediump float; in vec3 vC; out vec4 o; void main(){ o=vec4(vC,1.); }`;

const P_OBJ = compile(OBJ_VS, OBJ_FS);
const P_GROUND = compile(GROUND_VS, GROUND_FS);
const P_GRASS = compile(GRASS_VS, GRASS_FS);
const P_PART = compile(PART_VS, PART_FS);

// ---------------------------------------------------------------- mesh building
function Mesh() { this.v = []; }
Mesh.prototype.tri = function (a, b, c, n, col, f) {
  for (const p of [a, b, c]) this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], f);
};
Mesh.prototype.triN = function (a, b, c, na, nb, nc, col, f) {
  const P = [a, b, c], N = [na, nb, nc];
  for (let i = 0; i < 3; i++) this.v.push(P[i][0], P[i][1], P[i][2], N[i][0], N[i][1], N[i][2], col[0], col[1], col[2], f);
};
Mesh.prototype.quad = function (a, b, c, d, col, f) {
  const n = norm3(cross(sub3(b, a), sub3(c, a)));
  this.tri(a, b, c, n, col, f); this.tri(a, c, d, n, col, f);
};
Mesh.prototype.box = function (cx, cy, cz, sx, sy, sz, col, rot = 0) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const P = (x, y, z) => { x *= sx / 2; y *= sy / 2; z *= sz / 2; return [cx + x * c + z * s, cy + y, cz - x * s + z * c]; };
  const f = [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
    [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
    [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]];
  for (const q of f) this.quad(P(...q[0]), P(...q[1]), P(...q[2]), P(...q[3]), col, 0);
};
Mesh.prototype.trunk = function (x, z, h, r0, r1, col) {
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
    const p = (a, r, y) => [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
    this.quad(p(a0, r0, 0), p(a0, r1, h), p(a1, r1, h), p(a1, r0, 0), col, 0);
  }
};
// icosphere blob with noisy displacement and smooth normals (foliage)
const ICO = (() => {
  const t = (1 + Math.sqrt(5)) / 2;
  let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm3);
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const levels = [{ V, F }];
  for (let s = 0; s < 2; s++) {
    const cache = {}, V2 = V.slice(), F2 = [];
    const mid = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (cache[k] === undefined) { cache[k] = V2.length; V2.push(norm3([(V2[a][0] + V2[b][0]) / 2, (V2[a][1] + V2[b][1]) / 2, (V2[a][2] + V2[b][2]) / 2])); } return cache[k]; };
    for (const [a, b, c] of F) { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); F2.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    V = V2; F = F2; levels.push({ V, F });
  }
  return levels;
})();
Mesh.prototype.blob = function (cx, cy, cz, r, sy, col, lvl = 2) {
  const { V, F } = ICO[lvl];
  const ph = rnd() * 10;
  const P = V.map(v => {
    const d = 1 + 0.16 * Math.sin(v[0] * 4.1 + ph) * Math.cos(v[2] * 3.7 - ph) + 0.08 * Math.sin(v[1] * 6 + ph * 2);
    return [cx + v[0] * r * d, cy + v[1] * r * sy * d, cz + v[2] * r * d];
  });
  const N = V.map(v => norm3([v[0], v[1] / sy, v[2]]));
  for (const [a, b, c] of F) this.triN(P[a], P[b], P[c], N[a], N[b], N[c], col, 1);
};
function upload(mesh) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.v), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 40, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 40, 24);
  gl.bindVertexArray(null);
  return { vao, n: mesh.v.length / 10 };
}

// ---------------------------------------------------------------- world
const TREE_TONES = [[0.34, 0.54, 0.28], [0.42, 0.58, 0.3], [0.62, 0.62, 0.34], [0.28, 0.46, 0.32], [0.72, 0.56, 0.34]];
const obstacles = []; // circles {x,z,r}
const BED_R = 1.55;

function tree(m, x, z, s, tone, inLawn) {
  const h = (1.7 + rnd() * 0.6) * s;
  m.trunk(x, z, h + 0.6 * s, 0.22 * s, 0.13 * s, [0.42, 0.32, 0.27]);
  const col = TREE_TONES[tone % TREE_TONES.length];
  m.blob(x, h + 0.8 * s, z, 1.85 * s, 0.8, col, 2);
  const k = 3 + Math.floor(rnd() * 2);
  for (let i = 0; i < k; i++) {
    const a = i / k * 6.283 + rnd(), d = 1.2 * s;
    const c2 = col.map(v => v * (0.9 + rnd() * 0.2));
    m.blob(x + Math.cos(a) * d, h + 0.35 * s + rnd() * 0.6 * s, z + Math.sin(a) * d, (1.0 + rnd() * 0.35) * s, 0.8, c2, 2);
  }
  m.blob(x, h + 1.8 * s, z, 1.1 * s, 0.75, col.map(v => v * 1.08), 1);
  if (inLawn) obstacles.push({ x, z, r: 0.42 });
}

function buildWorld() {
  seed = 11;
  const m = new Mesh();
  // fence around the lawn
  const wood = [0.58, 0.41, 0.27], woodD = [0.47, 0.33, 0.22];
  const fx = LAWN_X + 0.15, fz = LAWN_Z + 0.15;
  const posts = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 1.5);
    for (let i = 0; i <= n; i++) { const t = i / n; m.box(lerp(x0, x1, t), 0.36, lerp(z0, z1, t), 0.12, 0.72, 0.12, wood); }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rot = Math.atan2(x1 - x0, z1 - z0);
    m.box(cx, 0.32, cz, 0.05, 0.07, L, woodD, rot);
    m.box(cx, 0.58, cz, 0.05, 0.07, L, woodD, rot);
  };
  posts(-fx, -fz, fx, -fz);
  posts(-fx, -fz, -fx, fz);
  posts(fx, -fz, fx, fz);
  posts(-fx, fz, -1.0, fz);
  posts(1.0, fz, fx, fz);
  // gate (closed) with two taller posts
  for (const sx of [-1, 1]) m.box(sx * 1.0, 0.48, fz, 0.16, 0.96, 0.16, wood);
  for (let i = 0; i < 7; i++) m.box(-0.78 + i * 0.26, 0.4, fz, 0.18, 0.6, 0.05, i % 2 ? wood : woodD);
  m.box(0, 0.62, fz + 0.02, 1.9, 0.08, 0.05, woodD);

  // two shade trees inside the lawn (mirror-symmetric)
  tree(m, -6.5, -3.6, 1.0, 0, true);
  tree(m, 6.5, -3.6, 1.0, 1, true);

  // flower bed in the middle: stone ring + flowers
  obstacles.push({ x: 0, z: 0, r: BED_R + 0.1 });
  const stones = 26;
  for (let i = 0; i < stones; i++) {
    const a = i / stones * 6.283;
    const g = 0.62 + rnd() * 0.12;
    m.box(Math.cos(a) * BED_R, 0.07, Math.sin(a) * BED_R, 0.32, 0.16, 0.22, [g, g, g * 1.04], -a);
  }
  const fl = [[0.92, 0.32, 0.3], [0.97, 0.93, 0.86], [0.98, 0.78, 0.28], [0.62, 0.45, 0.78]];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * 6.283 + 0.3, d = 0.45 + (i % 2) * 0.55;
    m.blob(Math.cos(a) * d, 0.18, Math.sin(a) * d, 0.24, 0.8, [0.3, 0.52, 0.24], 1);
  }
  m.blob(0, 0.3, 0, 0.42, 1.0, [0.27, 0.5, 0.24], 1);
  for (let i = 0; i < 46; i++) {
    const a = rnd() * 6.283, d = Math.sqrt(rnd()) * (BED_R - 0.3);
    const c = fl[i % fl.length];
    m.box(Math.cos(a) * d, 0.3 + rnd() * 0.15, Math.sin(a) * d, 0.1, 0.1, 0.1, c, rnd());
  }

  // tree line behind and at the sides
  for (let i = 0; i < 11; i++) {
    const x = -22 + i * 4.4 + (rnd() - 0.5) * 1.2;
    tree(m, x, -11.8 - rnd() * 1.6, 1.05 + rnd() * 0.35, i, false);
    if (i % 2 === 0) tree(m, x + 2, -15.5 - rnd(), 1.2 + rnd() * 0.3, i + 2, false);
  }
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 4; i++) tree(m, sx * (15.6 + rnd() * 1.5), -6 + i * 4.6, 1.0 + rnd() * 0.3, i + (sx > 0 ? 3 : 1), false);
    // bushes along the bottom fence, either side of the path
    for (let i = 0; i < 5; i++) m.blob(sx * (3 + i * 2.1 + rnd() * 0.4), 0.45, fz + 1.2 + rnd() * 0.5, 0.75 + rnd() * 0.2, 0.75, TREE_TONES[(i + 2) % 5], 2);
    for (let i = 0; i < 4; i++) m.blob(sx * (fx + 1.0 + rnd() * 0.3), 0.45, -6 + i * 4 + rnd(), 0.7 + rnd() * 0.2, 0.75, TREE_TONES[(i + 1) % 5], 1);
  }
  return upload(m);
}

function buildMower() {
  const m = new Mesh();
  const red = [0.84, 0.27, 0.2], dark = [0.16, 0.16, 0.17], deck = [0.3, 0.33, 0.31];
  m.box(0, 0.2, 0.12, 0.98, 0.14, 1.1, deck);
  m.box(0, 0.44, 0.38, 0.78, 0.3, 0.58, red);
  m.box(0, 0.41, -0.3, 0.86, 0.24, 0.62, red);
  m.box(0, 0.6, 0.38, 0.6, 0.06, 0.4, [0.92, 0.36, 0.26]);
  m.box(0, 0.5, 0.68, 0.3, 0.09, 0.04, [1, 0.92, 0.55]);
  m.box(0, 0.6, -0.3, 0.46, 0.1, 0.42, [0.2, 0.16, 0.14]);
  m.box(0, 0.8, -0.52, 0.46, 0.34, 0.08, [0.2, 0.16, 0.14]);
  m.box(0, 0.72, 0.16, 0.06, 0.34, 0.06, dark);
  m.box(0, 0.88, 0.12, 0.3, 0.04, 0.2, dark);
  for (const s of [-1, 1]) {
    m.box(s * 0.46, 0.16, 0.44, 0.12, 0.32, 0.32, dark);
    m.box(s * 0.48, 0.21, -0.38, 0.16, 0.42, 0.42, dark);
    m.box(s * 0.49, 0.21, -0.38, 0.17, 0.14, 0.14, [0.85, 0.8, 0.6]);
  }
  // gardener with a straw hat
  const blue = [0.3, 0.42, 0.68], skin = [0.94, 0.75, 0.6], straw = [0.93, 0.8, 0.45], shirt = [0.95, 0.93, 0.86];
  m.box(0, 0.72, -0.08, 0.34, 0.13, 0.36, blue);
  m.box(0, 0.98, -0.28, 0.38, 0.38, 0.24, blue);
  for (const s of [-1, 1]) m.box(s * 0.22, 0.95, -0.06, 0.1, 0.1, 0.36, shirt);
  m.box(0, 1.29, -0.27, 0.26, 0.26, 0.26, skin);
  m.box(0, 1.43, -0.27, 0.54, 0.04, 0.54, straw);
  m.box(0, 1.5, -0.27, 0.28, 0.12, 0.28, straw);
  m.box(0, 1.47, -0.27, 0.3, 0.04, 0.3, [0.85, 0.35, 0.3]);
  return upload(m);
}

function buildGround() {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
  const a = -45, c = 45, z0 = -35, z1 = 45;
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([a, 0, z0, a, 0, z1, c, 0, z1, a, 0, z0, c, 0, z1, c, 0, z0]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return { vao, n: 6 };
}

function buildClump() {
  const v = [];
  for (let b = 0; b < BLADES; b++) {
    const off = (b - (BLADES - 1) / 2) * 0.7;
    v.push(off - 0.5, 0, b, off + 0.5, 0, b, off + (b % 2 ? 0.6 : -0.6), 1, b);
  }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return { vao, n: BLADES * 3 };
}

const WORLD = buildWorld();
const MOWER = buildMower();
const GROUND = buildGround();
const CLUMP = buildClump();

// ---- cut mask: R = cut, G = stripe direction, B = no grass (bed / trunk)
const mask = new Uint8Array(NX * NZ * 4);
const maskTex = gl.createTexture();
let cuttable = 0, cutCount = 0;
function cellCenter(i, j) { return [-LAWN_X + (i + 0.5) * CELL, -LAWN_Z + (j + 0.5) * CELL]; }
function resetMask() {
  cuttable = 0; cutCount = 0;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = (j * NX + i) * 4, [x, z] = cellCenter(i, j);
    let blocked = Math.hypot(x, z) < BED_R + 0.12;
    for (const o of obstacles) if (o.r < 1 && Math.hypot(x - o.x, z - o.z) < 0.3) blocked = true;
    mask[k] = 0; mask[k + 1] = 0; mask[k + 2] = blocked ? 255 : 0; mask[k + 3] = 255;
    if (!blocked) cuttable++;
  }
  maskDirty = true;
}
let maskDirty = true;
gl.bindTexture(gl.TEXTURE_2D, maskTex);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, NX, NZ, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

// ---- shadow maps: static (drawn once) + a small one that follows the mower
function shadowTarget(size) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0);
  const c = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, c);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, size, size);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { t, f, size };
}
const SH1 = shadowTarget(1024), SH2 = shadowTarget(256);
function sunVP(cx, cz, half, dist) {
  const c = [cx, 0, cz], e = [cx + SUN[0] * dist, SUN[1] * dist, cz + SUN[2] * dist];
  return mul(ortho(-half, half, -half, half, 0.5, dist * 2), lookAt(e, c, [0, 1, 0]));
}
const SUNVP1 = sunVP(0, 0, 30, 45);
let SUNVP2 = sunVP(0, 0, 2.6, 12);
const IDENT = modelMat(0, 0, 0, 0);

function setCommon(P, vp) {
  gl.useProgram(P.p);
  if (P.u.uVP) gl.uniformMatrix4fv(P.u.uVP, false, vp);
  if (P.u.uSun) gl.uniform3fv(P.u.uSun, SUN);
  if (P.u.uCam) gl.uniform3fv(P.u.uCam, camPos);
  if (P.u.uRes) gl.uniform2f(P.u.uRes, W, H);
  if (P.u.uShadow) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, SH1.t); gl.uniform1i(P.u.uShadow, 1); gl.uniformMatrix4fv(P.u.uSunVP, false, SUNVP1); }
  if (P.u.uShadow2) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, SH2.t); gl.uniform1i(P.u.uShadow2, 2); gl.uniformMatrix4fv(P.u.uSunVP2, false, SUNVP2); }
  if (P.u.uMask) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, maskTex); gl.uniform1i(P.u.uMask, 0); }
  if (P.u.uLawn) gl.uniform2f(P.u.uLawn, LAWN_X, LAWN_Z);
}

function drawShadow(target, vp, items) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, target.f);
  gl.viewport(0, 0, target.size, target.size);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
  gl.colorMask(false, false, false, false);
  gl.useProgram(P_OBJ.p);
  gl.uniformMatrix4fv(P_OBJ.u.uVP, false, vp);
  gl.uniform3fv(P_OBJ.u.uSun, SUN);
  gl.uniform1f(P_OBJ.u.uDepthOnly, 1);
  // shadow-pass shader must not sample its own target
  gl.uniform1i(P_OBJ.u.uShadow, 1); gl.uniform1i(P_OBJ.u.uShadow2, 2);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
  for (const [mesh, model] of items) {
    gl.uniformMatrix4fv(P_OBJ.u.uModel, false, model);
    gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
  }
  gl.colorMask(true, true, true, true);
  gl.disable(gl.POLYGON_OFFSET_FILL);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

// ---------------------------------------------------------------- particles
const PMAX = 400;
const parts = [];
const pBuf = new Float32Array(PMAX * 10);
const pVao = gl.createVertexArray(); gl.bindVertexArray(pVao);
const pGL = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pGL);
gl.bufferData(gl.ARRAY_BUFFER, pBuf.byteLength, gl.DYNAMIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0);
gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 40, 24);
gl.bindVertexArray(null);
const CLIP = [[0.4, 0.56, 0.3], [0.55, 0.6, 0.36], [0.3, 0.45, 0.26], [0.8, 0.72, 0.46]];
function spawn(x, z, vx, vz, sparkle) {
  if (parts.length >= PMAX) return;
  const c = sparkle && Math.random() < 0.35 ? [1, 0.96, 0.7] : CLIP[(Math.random() * 4) | 0];
  parts.push({ x, y: 0.25, z, vx: vx + (Math.random() - 0.5) * 1.6, vy: 1.6 + Math.random() * 2, vz: vz + (Math.random() - 0.5) * 1.6, life: 0.6 + Math.random() * 0.5, c, s: Math.random() < 0.25 ? 2 : 1 });
}

// ---------------------------------------------------------------- game state
const START = { x: 0, z: LAWN_Z - 1.0, a: Math.PI };
const mower = { x: START.x, z: START.z, a: START.a, v: 0 };
let state = 'play', doneT = 0, playT = 0, grow = 1, moved = false, milestone = 0;
let camPos = [0, 10, 10], camT = [0, 0, 0], zoom = 1;
const input = { active: false, ox: 0, oy: 0, x: 0, y: 0, id: null };
const keys = {};

function cutAt(x, z, fx, fz) {
  const i0 = Math.floor((x - CUT_R + LAWN_X) / CELL), i1 = Math.floor((x + CUT_R + LAWN_X) / CELL);
  const j0 = Math.floor((z - CUT_R + LAWN_Z) / CELL), j1 = Math.floor((z + CUT_R + LAWN_Z) / CELL);
  const stripe = Math.abs(fz) >= Math.abs(fx) ? (fz < 0 ? 255 : 0) : (fx > 0 ? 255 : 0);
  let n = 0;
  for (let j = Math.max(0, j0); j <= Math.min(NZ - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(NX - 1, i1); i++) {
    const k = (j * NX + i) * 4;
    if (mask[k] || mask[k + 2]) continue;
    const [cx, cz] = cellCenter(i, j);
    if ((cx - x) ** 2 + (cz - z) ** 2 > CUT_R * CUT_R) continue;
    mask[k] = 255; mask[k + 1] = stripe; n++;
    if (n % 2 === 0) spawn(cx, cz, -fx * 1.5 + fz * 1.2, -fz * 1.5 - fx * 1.2, false);
  }
  if (n) { cutCount += n; maskDirty = true; }
}

function collide() {
  const r = 0.62;
  mower.x = clamp(mower.x, -LAWN_X + r, LAWN_X - r);
  mower.z = clamp(mower.z, -LAWN_Z + r, LAWN_Z - r);
  for (const o of obstacles) {
    const dx = mower.x - o.x, dz = mower.z - o.z, d = Math.hypot(dx, dz), m = o.r + r * 0.8;
    if (d < m && d > 1e-4) { mower.x = o.x + dx / d * m; mower.z = o.z + dz / d * m; }
  }
}

function buzz(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } }

function update(dt) {
  if (state === 'play' || state === 'finishing') playT += state === 'play' ? dt : 0;
  grow = Math.min(1, grow + dt * 0.8);
  // steering: drag vector in screen space -> desired heading in world (camera looks along -z)
  let dx = 0, dy = 0;
  if (input.active) { dx = input.x - input.ox; dy = input.y - input.oy; }
  if (keys.ArrowLeft) dx -= 30; if (keys.ArrowRight) dx += 30; if (keys.ArrowUp) dy -= 30; if (keys.ArrowDown) dy += 30;
  const len = Math.hypot(dx, dy), dead = 2, full = 26;
  let target = 0;
  if (state === 'play' && len > dead) {
    const want = Math.atan2(dx, dy); // heading where forward = (sin a, cos a)
    let d = want - mower.a; d = Math.atan2(Math.sin(d), Math.cos(d));
    mower.a += clamp(d, -dt * 7, dt * 7);
    target = MAX_SPEED * clamp((len - dead) / (full - dead), 0, 1) * (Math.abs(d) > 2.2 ? 0.3 : 1);
    if (!moved) { moved = true; uiDirty = true; }
  }
  mower.v = lerp(mower.v, target, 1 - Math.exp(-dt * 6));
  const fx = Math.sin(mower.a), fz = Math.cos(mower.a);
  mower.x += fx * mower.v * dt; mower.z += fz * mower.v * dt;
  collide();
  if (state === 'play') {
    cutAt(mower.x + fx * 0.15, mower.z + fz * 0.15, fx, fz);
    const pct = cutCount / cuttable;
    const ms = Math.floor(pct * 4);
    if (ms > milestone && ms < 4) { milestone = ms; buzz(12); }
    if (pct >= FINISH_AT) { state = 'finishing'; doneT = 0; }
  } else if (state === 'finishing') {
    // gently mow the last tufts with a little sparkle
    let left = 0;
    const per = Math.max(12, Math.ceil(cuttable / 150));
    for (let k = 0, n = 0; k < mask.length && n < per; k += 4) {
      if (mask[k] || mask[k + 2]) continue;
      left++;
      const c = k / 4, [x, z] = cellCenter(c % NX, (c / NX) | 0);
      mask[k] = 255; mask[k + 1] = (((c / NX) | 0) >> 3) & 1 ? 255 : 0; cutCount++; n++; maskDirty = true;
      if (n % 3 === 0) spawn(x, z, 0, 0, true);
    }
    if (!left) { state = 'done'; doneT = 0; buzz(30); uiDirty = true; }
  } else if (state === 'done') doneT += dt;
  // particles
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt; if (p.life <= 0 || p.y < 0) { parts.splice(i, 1); continue; }
    p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vx *= 1 - dt * 1.5; p.vz *= 1 - dt * 1.5;
  }
  // camera follows; zooms out to admire the finished lawn
  const wantZoom = state === 'play' ? 1 : 1.55;
  zoom = lerp(zoom, wantZoom, 1 - Math.exp(-dt * 1.2));
  const zt = (zoom - 1) / 0.55;
  const tx = lerp(clamp(mower.x, -5.5, 5.5), 0, zt), tz = lerp(clamp(mower.z, -5.5, 4.0), -0.4, zt);
  const k = 1 - Math.exp(-dt * 4);
  camT[0] = lerp(camT[0], tx, k); camT[2] = lerp(camT[2], tz, k);
  camPos = [camT[0], 8.6 * zoom, camT[2] + 9.2 * zoom];
}

// ---------------------------------------------------------------- render
let time = 0, staticShadowFrames = 0;
function render() {
  if (maskDirty) {
    gl.bindTexture(gl.TEXTURE_2D, maskTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NX, NZ, gl.RGBA, gl.UNSIGNED_BYTE, mask);
    maskDirty = false;
  }
  const model = modelMat(mower.x, 0, mower.z, mower.a);
  SUNVP2 = sunVP(mower.x, mower.z, 2.6, 12);
  drawShadow(SH2, SUNVP2, [[MOWER, model]]);
  if (staticShadowFrames < 2) { drawShadow(SH1, SUNVP1, [[WORLD, IDENT]]); staticShadowFrames++; }

  gl.viewport(0, 0, W, H);
  gl.clearColor(0.16, 0.24, 0.18, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  const vp = mul(perspective(40 * Math.PI / 180, W / H, 0.5, 120), lookAt(camPos, camT, [0, 1, 0]));

  setCommon(P_GROUND, vp);
  gl.bindVertexArray(GROUND.vao); gl.drawArrays(gl.TRIANGLES, 0, GROUND.n);

  setCommon(P_OBJ, vp);
  gl.uniform1f(P_OBJ.u.uDepthOnly, 0);
  gl.uniformMatrix4fv(P_OBJ.u.uModel, false, IDENT);
  gl.bindVertexArray(WORLD.vao); gl.drawArrays(gl.TRIANGLES, 0, WORLD.n);
  gl.uniformMatrix4fv(P_OBJ.u.uModel, false, model);
  gl.bindVertexArray(MOWER.vao); gl.drawArrays(gl.TRIANGLES, 0, MOWER.n);

  setCommon(P_GRASS, vp);
  gl.uniform2i(P_GRASS.u.uN, NX, NZ);
  gl.uniform1f(P_GRASS.u.uCell, CELL);
  gl.uniform1f(P_GRASS.u.uTime, time);
  gl.uniform1f(P_GRASS.u.uGrow, grow);
  gl.uniform3f(P_GRASS.u.uMower, mower.x, 0, mower.z);
  gl.bindVertexArray(CLUMP.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, CLUMP.n, NX * NZ);

  if (parts.length) {
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i], o = i * 10;
      pBuf[o] = p.x; pBuf[o + 1] = p.y; pBuf[o + 2] = p.z;
      pBuf[o + 6] = p.c[0]; pBuf[o + 7] = p.c[1]; pBuf[o + 8] = p.c[2]; pBuf[o + 9] = p.s;
    }
    gl.useProgram(P_PART.p);
    gl.uniformMatrix4fv(P_PART.u.uVP, false, vp);
    gl.uniform1f(P_PART.u.uPx, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, pGL);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, pBuf, 0, parts.length * 10);
    gl.bindVertexArray(pVao); gl.drawArrays(gl.POINTS, 0, parts.length);
  }
  gl.bindVertexArray(null);
}

// ---------------------------------------------------------------- pixel UI
const FONT = window.FONT;
function textW(s, sc) { let w = 0; for (const ch of s) { const g = FONT[ch] || FONT['?']; w += (g[0] + 1) * sc; } return w - sc; }
function drawText(s, x, y, sc, col, shadow) {
  if (shadow) drawText(s, x + sc, y + sc, sc, shadow, null);
  ctx.fillStyle = col;
  for (const ch of s) {
    const g = FONT[ch] || FONT['?'];
    const rows = g[1];
    for (let r = 0; r < rows.length; r++) {
      const bits = rows[r]; if (!bits) continue;
      for (let i = 0; i < g[0]; i++) if (bits >> i & 1) ctx.fillRect(x + i * sc, y + r * sc, sc, sc);
    }
    x += (g[0] + 1) * sc;
  }
}
// 11 font rows: cap top at row 1, baseline after row 7
function textC(s, cx, top, sc, col, shadow) { drawText(s, Math.round(cx - textW(s, sc) / 2), Math.round(top - 1 * sc), sc, col, shadow); }
function panel(x, y, w, h, fill, line) {
  ctx.fillStyle = fill;
  ctx.fillRect(x + 1, y, w - 2, h); ctx.fillRect(x, y + 1, w, h - 2);
  ctx.fillStyle = line;
  ctx.fillRect(x + 1, y, w - 2, 1); ctx.fillRect(x + 1, y + h - 1, w - 2, 1);
  ctx.fillRect(x, y + 1, 1, h - 2); ctx.fillRect(x + w - 1, y + 1, 1, h - 2);
}
function ring(cx, cy, r, col) {
  ctx.fillStyle = col;
  for (let a = 0; a < 360; a += 3) {
    const t = a * Math.PI / 180;
    ctx.fillRect(Math.round(cx + Math.cos(t) * r), Math.round(cy + Math.sin(t) * r), 1, 1);
  }
}
function disc(cx, cy, r, col) {
  ctx.fillStyle = col;
  for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); ctx.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1); }
}
const INK = '#f2efe6', SHADE = 'rgba(22,20,36,0.85)', PANEL = 'rgba(26,24,42,0.78)', LINE = '#c9c5e6';
let uiDirty = true, lastPct = -1, button = null;
function fmtTime(t) { t = Math.round(t); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
function drawUI() {
  const pct = Math.min(100, Math.floor(cutCount / cuttable * 100));
  if (!uiDirty && pct === lastPct && !input.active && state !== 'done') return;
  lastPct = pct; uiDirty = false;
  ctx.clearRect(0, 0, W, H);
  // progress pill, top centre
  const label = pct + '%';
  const pw = 86, ph = 24, px = Math.round(W / 2 - pw / 2), py = 6;
  panel(px, py, pw, ph, PANEL, LINE);
  textC(label, W / 2, py + 5, 2, INK, null);
  const bw = pw - 12, fill = Math.round(bw * pct / 100);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(px + 6, py + ph - 4, bw, 1);
  ctx.fillStyle = '#e2b84a'; ctx.fillRect(px + 6, py + ph - 4, fill, 1);

  if (!moved && state === 'play') textC(STR.hint, W / 2, H - 20, 1, INK, SHADE);

  if (input.active && state === 'play') {
    ring(input.ox, input.oy, 22, 'rgba(244,241,230,0.55)');
    let dx = input.x - input.ox, dy = input.y - input.oy; const l = Math.hypot(dx, dy);
    if (l > 22) { dx *= 22 / l; dy *= 22 / l; }
    disc(input.ox + dx, input.oy + dy, 7, 'rgba(244,241,230,0.8)');
  }

  button = null;
  if (state === 'done' && doneT > 1.0) {
    const a = Math.min(1, (doneT - 1.0) * 3);
    ctx.globalAlpha = a;
    const sub = STR.sub + fmtTime(playT);
    const cw = Math.max(textW(STR.done, 2), textW(sub, 1)) + 32, chh = 86, cx = Math.round(W / 2 - cw / 2), cy = H - chh - 12;
    panel(cx, cy, cw, chh, 'rgba(26,24,42,0.86)', LINE);
    textC(STR.done, W / 2, cy + 12, 2, INK, null);
    textC(sub, W / 2, cy + 36, 1, '#d6d2e6', null);
    const bw2 = 84, bh = 20, bx = Math.round(W / 2 - bw2 / 2), by = cy + chh - bh - 10;
    panel(bx, by, bw2, bh, '#e2b84a', '#f3dc9a');
    textC(STR.again, W / 2, by + 7, 1, '#2a2438', null);
    button = { x: bx, y: by, w: bw2, h: bh };
    ctx.globalAlpha = 1;
  }
}

function restart() {
  resetMask(); parts.length = 0;
  mower.x = START.x; mower.z = START.z; mower.a = START.a; mower.v = 0;
  state = 'play'; playT = 0; grow = 0; milestone = 0; uiDirty = true;
}

// ---------------------------------------------------------------- input
function toLow(e) { const r = ui.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; }
ui.addEventListener('pointerdown', e => {
  const [x, y] = toLow(e);
  if (state === 'done') {
    if (button && x >= button.x - 4 && x <= button.x + button.w + 4 && y >= button.y - 4 && y <= button.y + button.h + 4) restart();
    return;
  }
  if (input.active) return;
  input.active = true; input.id = e.pointerId; input.ox = input.x = x; input.oy = input.y = y;
  try { ui.setPointerCapture(e.pointerId); } catch (err) { }
  uiDirty = true;
});
ui.addEventListener('pointermove', e => {
  if (!input.active || e.pointerId !== input.id) return;
  const [x, y] = toLow(e); input.x = x; input.y = y;
  // the joystick base follows the finger if it is dragged far
  const dx = x - input.ox, dy = y - input.oy, l = Math.hypot(dx, dy);
  if (l > 30) { input.ox = x - dx / l * 30; input.oy = y - dy / l * 30; }
});
const end = e => { if (e.pointerId === input.id) { input.active = false; uiDirty = true; } };
ui.addEventListener('pointerup', end); ui.addEventListener('pointercancel', end);
addEventListener('keydown', e => { keys[e.key] = true; });
addEventListener('keyup', e => { keys[e.key] = false; });
addEventListener('resize', resize);

// ---------------------------------------------------------------- boot
resize();
resetMask();

// demo hooks for screenshots: #demo=0.45 pre-mows in stripes, #done shows the result
if (Q.get('demo')) {
  const f = parseFloat(Q.get('demo'));
  const rows = Math.ceil(LAWN_Z * 2 / 1.1);
  let n = Math.round(rows * f);
  outer: for (let r = 0; r < rows; r++) {
    const z = -LAWN_Z + 0.6 + r * 1.1, dir = r % 2 ? -1 : 1;
    for (let s = 0; s <= 240; s++) {
      const xx = dir > 0 ? -LAWN_X + 0.6 + s * 0.095 : LAWN_X - 0.6 - s * 0.095;
      cutAt(xx, z, dir, 0);
    }
    if (--n <= 0) break outer;
  }
  parts.length = 0;
  if (Q.get('mx')) { mower.x = parseFloat(Q.get('mx')); mower.z = parseFloat(Q.get('mz')); mower.a = parseFloat(Q.get('ma') || '1.57'); }
  moved = true;
}
if (Q.get('done')) { state = 'finishing'; playT = 154; moved = true; }
if (Q.get('stick')) { input.active = true; input.ox = W * 0.72; input.oy = H * 0.66; input.x = input.ox + 14; input.y = input.oy - 8; }

let last = performance.now(), frames = 0, fpsT = 0;
window.__fps = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
  update(dt);
  if (Q.get('stick') && state === 'play') { input.active = true; }
  render();
  drawUI();
  frames++; fpsT += dt; if (fpsT > 1) { window.__fps = frames / fpsT; frames = 0; fpsT = 0; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__state = () => ({ state, pct: cutCount / cuttable, W, H, SCALE, parts: parts.length });
})();
