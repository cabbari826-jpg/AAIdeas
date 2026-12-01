'use strict';
// Biçin — a calm lawn-mowing prototype.
// The world is real 3D geometry rendered at screen resolution; the pixel look
// lives in the materials: every surface is shaded per world-space "mark"
// (a ~6 cm square) and coloured from hand-picked palette ramps, with painted
// cluster maps deciding how marks group. Foliage is dense, ground calmer,
// water quiet.

(function () {
// ---------------------------------------------------------------- settings
const LAWN_X = 12, LAWN_Z = 8;          // lawn half-size, metres
const CELL = 0.1;                         // cut-mask cell
const NX = Math.round(LAWN_X * 2 / CELL), NZ = Math.round(LAWN_Z * 2 / CELL);
const MARK = 0.06;                        // size of one painted mark, metres
const SHELLS = 7;                         // tall-grass layers
const GRASS_H = 0.42;
const CUT_R = 0.62;                       // cutting radius
const MAX_SPEED = 3.4;                    // m/s
const SUN = norm3([-0.55, 0.62, -0.56]);  // direction towards the sun
const UI_ROWS = 184;                      // pixel UI grid height
const FINISH_AT = 0.985;                  // the rest gets mown automatically
const POND = [0, -11.6, 4.4, 2.2];        // centre x, z, radii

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
const gl = cv.getContext('webgl2', { antialias: true, alpha: false, depth: true, powerPreference: 'low-power', preserveDrawingBuffer: !!Q.get('shot') });
if (!gl) { document.body.innerHTML = '<p style="color:#fff;padding:20px">WebGL2 is not available</p>'; return; }
const ctx = ui.getContext('2d');
let W = 0, H = 0, SCALE = 4, GW = 0, GH = 0;
// quality steps, lowered automatically if the phone cannot keep up
const QUALITY = [[1, 7], [1, 5], [1.5, 5], [2, 4]];
let qi = Math.min(QUALITY.length - 1, parseInt(Q.get('q') || '0', 10)), shells = QUALITY[qi][1];

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const pw = Math.round(innerWidth * dpr), ph = Math.round(innerHeight * dpr);
  // 3D at native resolution (halved only on very tall screens), UI on a pixel grid
  const gs = (ph > 1100 ? 2 : 1) * QUALITY[qi][0];
  GW = Math.round(pw / gs); GH = Math.round(ph / gs);
  cv.width = GW; cv.height = GH; cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
  SCALE = Math.max(2, Math.round(ph / UI_ROWS));
  W = Math.ceil(pw / SCALE); H = Math.ceil(ph / SCALE);
  ui.width = W; ui.height = H;
  ui.style.width = (W * SCALE / dpr) + 'px'; ui.style.height = (H * SCALE / dpr) + 'px';
  uiDirty = true;
}

const hx = h => { const n = parseInt(h.slice(1), 16); return `vec3(${((n >> 16 & 255) / 255).toFixed(3)},${((n >> 8 & 255) / 255).toFixed(3)},${((n & 255) / 255).toFixed(3)})`; };
const ramp = (name, list) => `const vec3 ${name}[${list.length}]=vec3[${list.length}](${list.map(hx).join(',')});`;

const COMMON = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec3 uSun; uniform vec3 uCam; uniform float uTime;
uniform sampler2D uShadow; uniform mat4 uSunVP;
uniform sampler2D uShadow2; uniform mat4 uSunVP2;
uniform sampler2D uMarks;   // painted cluster maps: r,g,b = marks, a = tuft height
uniform sampler2D uRegion;  // broad regions: r = soil, g = detail density, b = dry
const float MARK=${MARK.toFixed(3)};
${ramp('FOL', ['#2c3b46', '#3d5a48', '#4f7448', '#6f8f4c', '#9aa556', '#c8bf62', '#e6d27a'])}
${ramp('GRS', ['#33404a', '#405a44', '#56753f', '#74904a', '#97a650', '#c0bb5c', '#e2cd6e'])}
${ramp('LAWN', ['#3a4a55', '#4c6450', '#62804c', '#7d9a52', '#9fb05a', '#c2c065', '#dccf78'])}
${ramp('MEAD', ['#3b4456', '#56634e', '#7b8752', '#a09f5a', '#c4b468', '#e0cc80'])}
${ramp('EARTH', ['#4b4057', '#6e5a4a', '#9a7550', '#bf9a62', '#d8b878', '#ecd59a'])}
${ramp('WATER', ['#2f4f74', '#45719a', '#6f97bd', '#9fbad6', '#c9d3e6'])}
${ramp('BARK', ['#3a3550', '#55465a', '#6e5a52', '#8f7560', '#b09272'])}
${ramp('STONE', ['#5a5a78', '#80809a', '#a3a3a8', '#c8c2a8', '#e6dcb8'])}
#define PICK(A,N,v) A[clamp(int(floor((v)*float(N))),0,N-1)]
// broken colour, as in Impressionist painting: complementary dabs sit among the
// local colour - lilac and violet in shade, gold, peach and rose in the light
vec3 brk(vec3 c, vec4 m, float sh, float amt){
  float b=m.b;
  if(sh<.5){
    if(b>.78) return mix(c,vec3(.56,.52,.74),.42*amt);
    if(b<.1) return mix(c,vec3(.36,.44,.66),.38*amt);
  } else {
    if(b>.86) return mix(c,vec3(.95,.82,.42),.55*amt);
    if(b<.06) return mix(c,vec3(.9,.6,.5),.42*amt);
    if(b>.7&&m.g>.8) return mix(c,vec3(.98,.9,.62),.4*amt);
  }
  return c;
}
// gusts of wind roll across the scene as soft bands, like wind over a wheat field
float gust(vec2 p){
  float a=dot(p,vec2(.86,.5))*.32-uTime*1.5, b=dot(p,vec2(.6,-.8))*.21-uTime*.9;
  return pow(max(0.,sin(a)),4.)*(.55+.45*sin(b));
}
vec4 marks(ivec2 c){ return texelFetch(uMarks, c & 511, 0); }
// the whole world sits on a woven canvas: faint crossing threads in screen space
vec3 canvas(vec3 c){
  vec2 f=gl_FragCoord.xy;
  float wv=abs(sin(f.x*.85+sin(f.y*.19)*1.3))*abs(sin(f.y*.85+sin(f.x*.17)*1.3));
  return c*(.955+.075*wv);
}
float mk(vec4 m, int ch){ return (m[ch]-.5)*2.; }           // -1..1, clustered
float sm(sampler2D t, mat4 vp, vec3 wp, float bias){
  vec4 p=vp*vec4(wp,1.); vec3 c=p.xyz/p.w*.5+.5;
  if(c.x<0.||c.y<0.||c.x>1.||c.y>1.||c.z>1.) return 1.;
  return c.z-bias>texture(t,c.xy).r ? 0. : 1.; }
float shadowAt(vec3 wp){ return min(sm(uShadow,uSunVP,wp,.0012), sm(uShadow2,uSunVP2,wp,.004)); }
vec3 snap(vec3 p){ return (floor(p/MARK)+.5)*MARK; }
// light value 0..1: lit tops warm and bright, faces away and shadows cool and dark
float lightV(vec3 N, float sh){ float d=max(dot(N,uSun),0.); return .27+.62*d*sh+.08*N.y; }
vec4 regionAt(vec2 p){ return texture(uRegion, (p+vec2(48.,40.))/vec2(96.,96.)); }
`;

function compile(vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) + '\n' + s.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n'));
    gl.attachShader(p, sh);
  }
  gl.bindAttribLocation(p, 0, 'aPos'); gl.bindAttribLocation(p, 1, 'aNrm'); gl.bindAttribLocation(p, 2, 'aCol');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}

// ---- objects. aCol.a = material: 0 painted colour, 1 foliage, 2 bark, 3 wood, 4 stone
const OBJ_VS = `#version 300 es
in vec3 aPos; in vec3 aNrm; in vec4 aCol;
uniform mat4 uVP; uniform mat4 uModel;
out vec3 vW; out vec3 vN; out vec4 vC; out vec3 vL;
void main(){ vec4 w=uModel*vec4(aPos,1.); vW=w.xyz; vL=aPos; vN=mat3(uModel)*aNrm; vC=aCol; gl_Position=uVP*w; }`;
const OBJ_FS = COMMON + `
in vec3 vW; in vec3 vN; in vec4 vC; in vec3 vL; out vec4 o;
uniform float uDepthOnly; uniform float uLocal;
ivec2 cellOf(vec3 p, vec3 N){
  vec3 c=floor(p/MARK); vec3 a=abs(N);
  return a.y>a.x&&a.y>a.z ? ivec2(c.xz) : (a.x>a.z ? ivec2(c.zy)+ivec2(211,0) : ivec2(c.xy)+ivec2(0,307));
}
void main(){
  vec3 N=normalize(vN);
  vec3 P = uLocal>.5 ? vL : vW;                 // the mower is painted in its own space
  ivec2 cc=cellOf(P,N);
  vec4 m=marks(cc);
  int mat=int(vC.a+.5);
  if(mat==1){
    float g=0.;
    if(uDepthOnly<.5){ g=gust(vW.xz); cc+=ivec2(int(floor(sin(uTime*.9+vW.y*1.3+vW.x*.4)*(1.+2.5*g)+.5)),int(floor(g*2.+.5))); m=marks(cc); }
    // foliage: clustered leaf groups eat into the silhouette
    vec3 V = uDepthOnly>.5 ? uSun : normalize(uCam-vW);
    float rim=dot(N,V);
    if(rim < .7*m.b+.06) discard;
    if(uDepthOnly>.5){ o=vec4(0.); return; }
    vec3 s=snap(vW);
    float sh=shadowAt(s+N*.12);
    float v=lightV(N,sh) + .2*mk(m,0) + .12*(vC.g-.5) - .14*(1.-rim) + .14*g;
    vec3 c=brk(PICK(FOL,7,v*.95+.06),m,sh*max(dot(N,uSun),0.)*2.,1.);
    o=vec4(canvas(c),1.); return;
  }
  if(uDepthOnly>.5){ o=vec4(0.); return; }
  vec3 s = uLocal>.5 ? vW : snap(vW);
  float sh=shadowAt(s+N*.03);
  float v=lightV(N,sh);
  vec3 c;
  if(mat==2) c=PICK(BARK,5,v+.12*mk(m,1)+.05);
  else if(mat==3) c=PICK(EARTH,6,v*.9+.08*mk(m,1)+.12);
  else if(mat==4) c=PICK(STONE,5,v+.1*mk(m,2));
  else {
    // painted colour: 4 tones per hue, shadows lean to cool green-charcoal
    float t=v+.1*mk(m,1);
    vec3 b=vC.rgb;
    c = t<.36 ? mix(b*.55,vec3(.3,.28,.45),.45) : t<.52 ? mix(b*.78,vec3(.42,.4,.58),.25) : t<.74 ? b : mix(b,vec3(.98,.88,.6),.3);
  }
  o=vec4(canvas(c),1.);
}`;

// ---- ground: lawn (reads the cut mask), meadow, path, pond, flower bed
const GROUND_VS = `#version 300 es
in vec3 aPos; uniform mat4 uVP; out vec3 vW;
void main(){ vW=aPos; gl_Position=uVP*vec4(aPos,1.); }`;
const GROUND_FS = COMMON + `
in vec3 vW; out vec4 o;
uniform sampler2D uMask; uniform vec2 uLawn; uniform vec4 uPond; uniform vec3 uMower;
void main(){
  vec2 p=vW.xz;
  ivec2 cc=ivec2(floor(p/MARK));
  vec4 m=marks(cc);
  vec3 s=vec3((vec2(cc)+.5)*MARK,0.).xzy;
  float sh=shadowAt(s);
  float v=lightV(vec3(0,1,0),sh);
  vec4 rg=regionAt(s.xz);
  float dens=rg.g;                               // where the painting is busy or calm
  v += .06*gust(s.xz);
  // soft contact shade under the mower
  v -= .16*smoothstep(1.,.35,length(s.xz-uMower.xz));
  vec3 c;
  bool lawn = abs(p.x)<uLawn.x && abs(p.y)<uLawn.y;
  vec2 pq=(s.xz-uPond.xy)/uPond.zw;
  if(length(pq)<1.1){ vec2 fp=p+vec2(uTime*.09,sin(uTime*.25+p.x*.3)*.12); cc=ivec2(floor(fp/MARK)); m=marks(cc); }
  float pd=length(pq)+.22*(rg.r-.5)+.06*mk(m,2);
  if(lawn){
    vec4 mm=texture(uMask,(s.xz+uLawn)/(2.*uLawn));
    if(mm.b>.5) c=PICK(EARTH,6,v*.95+.13*mk(m,0)+.02);
    else if(mm.r>.5){
      float t=v*1.02+.11*(mm.g-.5)+.07*mk(m,1)*(.35+dens)+.03;
      c=brk(PICK(LAWN,7,t),m,sh,.75);
      if(m.g>.9 && rg.b>.55) c=mix(c,vec3(.85,.72,.45),.55*sh+.2);  // dry clippings
    } else c=PICK(GRS,7,v*.3+.03*mk(m,0));
  } else if(pd<1.){
    // water: broad and quiet, a few lighter marks catch the sky
    float t=.32+.22*sh+.14*(1.-pd)+.1*mk(m,0);
    c=PICK(WATER,5,t);
    if(m.b>.82) c=mix(c,vec3(.68,.62,.84),.5);           // lilac sky
    else if(m.b<.05 && sh>.5) c=mix(c,vec3(.96,.86,.56),.6); // sun glints
    if(rg.b>.55 && m.a>.6 && pd<.8) c=mix(vec3(.36,.52,.33),vec3(.55,.66,.38),step(.85,m.a)); // lily pads
    if(rg.b>.55 && m.a>.97 && pd<.8) c=vec3(.93,.7,.75);
  } else if(pd<1.2){
    c=PICK(EARTH,6,v*.9+.14*mk(m,0)+.08);       // muddy bank
  } else {
    float path=step(abs(p.x+sin(p.y*.35)*.4),1.0+.15*mk(m,2))*step(uLawn.y+.15,p.y);
    float soil=step(.6,rg.r+.12*mk(m,1));
    if(path>.5) c=PICK(EARTH,6,v*.95+.1*mk(m,0)*(.5+dens)+.12);
    else if(soil>.5) c=PICK(EARTH,6,v*.9+.12*mk(m,0)+.1);
    else {
      c=brk(PICK(MEAD,6,v*.95+.11*mk(m,0)*(.25+dens)+.03),m,sh,.9);
      if(m.a>.99) c = m.r>.5 ? vec3(.86,.36,.3) : vec3(.95,.9,.78);
      if(m.a>.96 && dens>.45) c=mix(c,vec3(.93,.82,.52),.7*sh+.15);      // pale dry grass accents
    }
  }
  o=vec4(canvas(c),1.);
}`;

// ---- tall grass: stacked shells, each mark a tuft of its own height
const GRASS_VS = `#version 300 es
in vec3 aPos; uniform mat4 uVP; uniform float uLayer; uniform float uH; out vec3 vW;
void main(){ vec3 w=aPos; w.y=uLayer*uH; vW=w; gl_Position=uVP*vec4(w,1.); }`;
const GRASS_FS = COMMON + `
in vec3 vW; out vec4 o;
uniform sampler2D uMask; uniform vec2 uLawn; uniform float uLayer; uniform vec3 uMower; uniform float uGrow;
void main(){
  vec2 p=vW.xz;
  float k=uLayer*uLayer;
  float g=gust(p);
  // sway, gust push and lean away from the mower; tops move in whole marks
  p += vec2(sin(uTime*1.3+p.y*.45+p.x*.2), cos(uTime*1.05+p.x*.4-p.y*.15)*.6)*.06*k;
  p += vec2(.86,.5)*g*.16*k;
  vec2 d=p-uMower.xz; float dl=length(d);
  if(dl<1.2) p+=d/max(dl,.01)*(1.2-dl)*.28*k;
  ivec2 cc=ivec2(floor(p/MARK));
  vec2 sp=(vec2(cc)+.5)*MARK;
  vec4 mm=texture(uMask,(sp+uLawn)/(2.*uLawn));
  if(mm.r>.5||mm.b>.5) discard;
  vec4 m=marks(cc);
  float h=m.a*uGrow;
  if(h<uLayer) discard;
  float sh=shadowAt(vec3(sp.x,vW.y,sp.y));
  float v=lightV(vec3(0,1,0),sh)*(.3+.82*uLayer*uLayer)+.12*mk(m,0)+.1*(h-.7)+.05+.2*g*uLayer;
  vec3 c=brk(PICK(GRS,7,v),m,sh*uLayer*1.3,1.);
  // poppies and cornflowers in the long grass
  if(m.a>.985 && uLayer>.8) c = m.r>.5 ? vec3(.86,.36,.3) : vec3(.55,.56,.86);
  o=vec4(canvas(c),1.);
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

// ---------------------------------------------------------------- painted cluster maps
// Marks are laid down like brush dabs: small irregular clumps of a value, some
// isolated, some merging, denser in some areas than others. No per-pixel noise.
function paintMarks(N, seedv) {
  // Brushstrokes laid along a swirling flow field (wrapping, so tiles meet):
  // each stroke is a short curved band of one tone, 1-2 marks wide.
  let s = seedv;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const TAU = Math.PI * 2, k = TAU / N;
  const vort = [];
  for (let i = 0; i < 14; i++) vort.push([r() * N, r() * N, (r() < 0.5 ? -1 : 1) * (0.6 + r()), 18 + r() * 40]);
  const flow = (x, y) => {
    let a = 0.9 * Math.sin(x * k * 2 + 1.3) + 0.7 * Math.cos(y * k * 3 + Math.sin(x * k * 2) * 1.5);
    let dx = Math.cos(a), dy = Math.sin(a);
    for (const [vx, vy, w, rad] of vort) {
      let ex = x - vx, ey = y - vy;
      ex -= Math.round(ex / N) * N; ey -= Math.round(ey / N) * N;
      const d2 = ex * ex + ey * ey, f = w * Math.exp(-d2 / (rad * rad)) * 1.6;
      const d = Math.sqrt(d2) + 1e-3;
      dx += -ey / d * f; dy += ex / d * f;
    }
    const l = Math.hypot(dx, dy) + 1e-6; return [dx / l, dy / l];
  };
  const out = new Uint8Array(N * N * 4);
  for (let ch = 0; ch < 4; ch++) {
    const f = new Float32Array(N * N).fill(ch === 3 ? 0.0 : 0.5);
    const strokes = N * N * (ch === 3 ? 0.11 : ch === 2 ? 0.05 : 0.085);
    for (let i = 0; i < strokes; i++) {
      let x = r() * N, y = r() * N;
      const zone = 0.5 + 0.5 * Math.sin(x * 0.045 + ch) * Math.cos(y * 0.037 - ch * 2);
      if (ch !== 3 && r() > 0.4 + 0.6 * zone) continue;
      let v;
      if (ch === 3) v = 0.45 + r() * 0.55;
      else { const t = r(); v = t < 0.16 ? 0.02 : t < 0.4 ? 0.27 : t < 0.68 ? 0.73 : t < 0.9 ? 0.92 : 0.99; }
      const len = 5 + (r() * 11 | 0), wide = r() < 0.55, dirS = r() < 0.5 ? 1 : -1;
      for (let st = 0; st < len; st++) {
        const [dx, dy] = flow(x, y);
        const put = (px, py, val) => {
          const id = ((Math.floor(py) % N + N) % N) * N + ((Math.floor(px) % N + N) % N);
          f[id] = ch === 3 ? Math.max(f[id], val) : val;
        };
        const tv = ch === 3 ? v - st * 0.015 : v;
        put(x, y, tv);
        if (wide) put(x - dy, y + dx, tv);
        x += dx * dirS; y += dy * dirS;
      }
    }
    for (let i = 0; i < N * N; i++) out[i * 4 + ch] = Math.round(Math.min(1, f[i]) * 255);
  }
  return out;
}
function paintRegions(N) {
  seed = 99;
  const f = [new Float32Array(N * N), new Float32Array(N * N).fill(0.35), new Float32Array(N * N)];
  for (let ch = 0; ch < 3; ch++) for (let i = 0; i < 90; i++) {
    const cx = rnd() * N, cy = rnd() * N, rx = 2 + rnd() * 7, ry = 2 + rnd() * 6, v = rnd(), a = rnd() * 3;
    for (let y = Math.floor(cy - 9); y < cy + 9; y++) for (let x = Math.floor(cx - 9); x < cx + 9; x++) {
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      const dx = x - cx, dy = y - cy, u = (dx * Math.cos(a) + dy * Math.sin(a)) / rx, w = (-dx * Math.sin(a) + dy * Math.cos(a)) / ry;
      const q = 1 - (u * u + w * w); if (q > 0) f[ch][y * N + x] = Math.max(f[ch][y * N + x], v * Math.min(1, q * 2));
    }
  }
  const out = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { out[i * 4] = f[0][i] * 255; out[i * 4 + 1] = f[1][i] * 255; out[i * 4 + 2] = f[2][i] * 255; out[i * 4 + 3] = 255; }
  return out;
}
function makeTex(N, data, filter) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
const MARKS_TEX = makeTex(512, paintMarks(512, 4242), gl.NEAREST);
const REGION_TEX = makeTex(128, paintRegions(128), gl.LINEAR);

// ---------------------------------------------------------------- mesh building
function Mesh() { this.v = []; }
Mesh.prototype.tri = function (a, b, c, n, col, mat) {
  for (const p of [a, b, c]) this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], mat);
};
Mesh.prototype.triN = function (P, N, col, mat) {
  for (let i = 0; i < 3; i++) this.v.push(P[i][0], P[i][1], P[i][2], N[i][0], N[i][1], N[i][2], col[0], col[1], col[2], mat);
};
Mesh.prototype.quad = function (a, b, c, d, col, mat) {
  const n = norm3(cross(sub3(b, a), sub3(c, a)));
  this.tri(a, b, c, n, col, mat); this.tri(a, c, d, n, col, mat);
};
Mesh.prototype.box = function (cx, cy, cz, sx, sy, sz, col, rot = 0, mat = 0) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const P = (x, y, z) => { x *= sx / 2; y *= sy / 2; z *= sz / 2; return [cx + x * c + z * s, cy + y, cz - x * s + z * c]; };
  const f = [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
    [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
    [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]];
  for (const q of f) this.quad(P(...q[0]), P(...q[1]), P(...q[2]), P(...q[3]), col, mat);
};
// slightly bent, tapering trunk with a couple of branches
Mesh.prototype.trunk = function (x, z, h, r0, r1, lean) {
  const n = 7, seg = 4;
  const ring = (t) => { const y = t * h, r = lerp(r0, r1, t), ox = lean[0] * t * t, oz = lean[1] * t * t; return [y, r, ox, oz]; };
  for (let j = 0; j < seg; j++) {
    const A = ring(j / seg), B = ring((j + 1) / seg);
    for (let i = 0; i < n; i++) {
      const a0 = i / n * 6.283, a1 = (i + 1) / n * 6.283;
      const p = (R, a) => [x + R[2] + Math.cos(a) * R[1] * (1 + 0.12 * Math.sin(a * 3 + x)), R[0], z + R[3] + Math.sin(a) * R[1]];
      this.quad(p(A, a0), p(B, a0), p(B, a1), p(A, a1), [0, 0, 0], 2);
    }
  }
};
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
// lumpy foliage mass; g channel carries "depth" so inner, lower lumps read darker
Mesh.prototype.blob = function (cx, cy, cz, r, sy, depth, lvl = 2) {
  const { V, F } = ICO[lvl];
  const ph = rnd() * 10, ph2 = rnd() * 10;
  const P = V.map(v => {
    const d = 1 + 0.2 * Math.sin(v[0] * 3.3 + ph) * Math.cos(v[2] * 2.9 - ph) + 0.1 * Math.sin(v[1] * 5 + ph2) + 0.06 * Math.sin(v[0] * 9 + v[2] * 7 + ph2);
    return [cx + v[0] * r * d, cy + v[1] * r * sy * d, cz + v[2] * r * d];
  });
  const N = V.map(v => norm3([v[0], v[1] / sy, v[2]]));
  for (const [a, b, c] of F) this.triN([P[a], P[b], P[c]], [N[a], N[b], N[c]], [0, depth, 0], 1);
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
const obstacles = []; // circles {x,z,r}
const BED_R = 1.55;

function tree(m, x, z, s, inLawn) {
  const h = (1.6 + rnd() * 0.6) * s;
  const lean = [(rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5];
  m.trunk(x, z, h + 0.7 * s, 0.24 * s, 0.12 * s, lean);
  const tx = x + lean[0], tz = z + lean[1], top = h + 0.9 * s;
  // an uneven crown: one main mass plus lumps of different sizes around it
  m.blob(tx, top, tz, 1.6 * s, 0.78, 0.5, 2);
  const k = 5 + Math.floor(rnd() * 3);
  for (let i = 0; i < k; i++) {
    const a = i / k * 6.283 + rnd() * 0.8, d = (1.0 + rnd() * 0.5) * s, up = (rnd() - 0.35) * 0.9 * s;
    m.blob(tx + Math.cos(a) * d, top + up, tz + Math.sin(a) * d, (0.65 + rnd() * 0.5) * s, 0.78, up > 0 ? 0.8 : 0.2, 2);
  }
  m.blob(tx + (rnd() - 0.5) * 0.6, top + 1.05 * s, tz + (rnd() - 0.5) * 0.6, 0.95 * s, 0.75, 0.9, 1);
  if (inLawn) obstacles.push({ x, z, r: 0.42 });
}
function bush(m, x, y, z, r) {
  m.blob(x, y, z, r, 0.72, 0.5, 2);
  for (let i = 0; i < 2; i++) m.blob(x + (rnd() - 0.5) * r * 1.3, y + rnd() * 0.2, z + (rnd() - 0.5) * r, r * (0.5 + rnd() * 0.3), 0.75, 0.7, 1);
}

function buildWorld() {
  seed = 11;
  const m = new Mesh();
  const wood = [0, 0, 0];
  const fx = LAWN_X + 0.15, fz = LAWN_Z + 0.15;
  const posts = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 1.5);
    for (let i = 0; i <= n; i++) { const t = i / n; m.box(lerp(x0, x1, t), 0.36, lerp(z0, z1, t), 0.12, 0.72, 0.12, wood, 0, 3); }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rot = Math.atan2(x1 - x0, z1 - z0);
    m.box(cx, 0.32, cz, 0.05, 0.07, L, wood, rot, 3);
    m.box(cx, 0.58, cz, 0.05, 0.07, L, wood, rot, 3);
  };
  posts(-fx, -fz, fx, -fz);
  posts(-fx, -fz, -fx, fz);
  posts(fx, -fz, fx, fz);
  posts(-fx, fz, -1.0, fz);
  posts(1.0, fz, fx, fz);
  for (const sx of [-1, 1]) m.box(sx * 1.0, 0.48, fz, 0.16, 0.96, 0.16, wood, 0, 3);
  for (let i = 0; i < 7; i++) m.box(-0.78 + i * 0.26, 0.4, fz, 0.18, 0.6, 0.05, wood, 0, 3);
  m.box(0, 0.62, fz + 0.02, 1.9, 0.08, 0.05, wood, 0, 3);

  // two shade trees inside the lawn (mirror-symmetric places)
  tree(m, -6.5, -3.6, 1.0, true);
  tree(m, 6.5, -3.6, 1.0, true);

  // flower bed: stone ring, low plants, flowers
  obstacles.push({ x: 0, z: 0, r: BED_R + 0.1 });
  const stones = 24;
  for (let i = 0; i < stones; i++) {
    const a = i / stones * 6.283;
    m.box(Math.cos(a) * BED_R, 0.08, Math.sin(a) * BED_R, 0.34 + rnd() * 0.08, 0.16 + rnd() * 0.05, 0.24, [0, 0, 0], -a + (rnd() - 0.5) * 0.3, 4);
  }
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + 0.3, d = 0.5 + (i % 2) * 0.5; bush(m, Math.cos(a) * d, 0.16, Math.sin(a) * d, 0.26); }
  bush(m, 0, 0.3, 0, 0.45);
  const fl = [[0.75, 0.33, 0.27], [0.88, 0.84, 0.72], [0.82, 0.66, 0.3], [0.5, 0.42, 0.6]];
  for (let i = 0; i < 40; i++) {
    const a = rnd() * 6.283, d = Math.sqrt(rnd()) * (BED_R - 0.35);
    m.box(Math.cos(a) * d, 0.34 + rnd() * 0.15, Math.sin(a) * d, 0.09, 0.09, 0.09, fl[i % 4], rnd(), 0);
  }

  // woods behind (leaving room for the pond) and at the sides
  for (let i = 0; i < 12; i++) {
    const x = -24 + i * 4.36 + (rnd() - 0.5) * 1.2;
    if (Math.abs(x) > 6) tree(m, x, -11.6 - rnd() * 1.4, 1.05 + rnd() * 0.35, false);
    tree(m, x + 1.5, -15.4 - rnd() * 1.2, 1.15 + rnd() * 0.35, false);
  }
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 4; i++) tree(m, sx * (15.6 + rnd() * 1.5), -6 + i * 4.6, 1.0 + rnd() * 0.3, false);
    for (let i = 0; i < 5; i++) bush(m, sx * (3 + i * 2.1 + rnd() * 0.4), 0.42, fz + 1.2 + rnd() * 0.5, 0.7 + rnd() * 0.2);
    for (let i = 0; i < 4; i++) bush(m, sx * (fx + 1.0 + rnd() * 0.3), 0.4, -6 + i * 4 + rnd(), 0.65 + rnd() * 0.2);
    // reeds and stones by the pond
    for (let i = 0; i < 3; i++) bush(m, sx * (POND[2] + 0.2 + rnd() * 0.6), 0.25, POND[1] + (rnd() - 0.5) * 2, 0.4 + rnd() * 0.15);
    m.box(sx * (POND[2] - 0.6), 0.1, POND[1] + 1.6, 0.5, 0.22, 0.4, [0, 0, 0], rnd(), 4);
  }
  return upload(m);
}

function buildMower() {
  const m = new Mesh();
  const red = [0.6, 0.27, 0.22], dark = [0.16, 0.17, 0.17], deck = [0.3, 0.33, 0.31];
  m.box(0, 0.2, 0.12, 0.98, 0.14, 1.1, deck);
  m.box(0, 0.44, 0.38, 0.78, 0.3, 0.58, red);
  m.box(0, 0.41, -0.3, 0.86, 0.24, 0.62, red);
  m.box(0, 0.6, 0.38, 0.6, 0.06, 0.4, [0.68, 0.32, 0.25]);
  m.box(0, 0.5, 0.68, 0.3, 0.09, 0.04, [0.83, 0.75, 0.5]);
  m.box(0, 0.6, -0.3, 0.46, 0.1, 0.42, [0.27, 0.22, 0.18]);
  m.box(0, 0.8, -0.52, 0.46, 0.34, 0.08, [0.27, 0.22, 0.18]);
  m.box(0, 0.72, 0.16, 0.06, 0.34, 0.06, dark);
  m.box(0, 0.88, 0.12, 0.3, 0.04, 0.2, dark);
  for (const s of [-1, 1]) {
    m.box(s * 0.46, 0.16, 0.44, 0.12, 0.32, 0.32, dark);
    m.box(s * 0.48, 0.21, -0.38, 0.16, 0.42, 0.42, dark);
    m.box(s * 0.49, 0.21, -0.38, 0.17, 0.14, 0.14, [0.66, 0.6, 0.46]);
  }
  const blue = [0.22, 0.38, 0.44], skin = [0.82, 0.66, 0.52], straw = [0.76, 0.68, 0.45], shirt = [0.8, 0.77, 0.66];
  m.box(0, 0.72, -0.08, 0.34, 0.13, 0.36, blue);
  m.box(0, 0.98, -0.28, 0.38, 0.38, 0.24, blue);
  for (const s of [-1, 1]) m.box(s * 0.22, 0.95, -0.06, 0.1, 0.1, 0.36, shirt);
  m.box(0, 1.29, -0.27, 0.26, 0.26, 0.26, skin);
  m.box(0, 1.43, -0.27, 0.54, 0.04, 0.54, straw);
  m.box(0, 1.5, -0.27, 0.28, 0.12, 0.28, straw);
  m.box(0, 1.47, -0.27, 0.3, 0.04, 0.3, [0.55, 0.3, 0.26]);
  return upload(m);
}

function planeVao(x0, z0, x1, z1) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return { vao, n: 6 };
}

const WORLD = buildWorld();
const MOWER = buildMower();
const GROUND = planeVao(-45, -35, 45, 45);
const LAWNQ = planeVao(-LAWN_X, -LAWN_Z, LAWN_X, LAWN_Z);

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
    for (const o of obstacles) if (o.r < 1 && Math.hypot(x - o.x, z - o.z) < 0.28) blocked = true;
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
  if (P.u.uMarks) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, MARKS_TEX); gl.uniform1i(P.u.uMarks, 3); }
  if (P.u.uRegion) { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, REGION_TEX); gl.uniform1i(P.u.uRegion, 4); }
  if (P.u.uPond) gl.uniform4fv(P.u.uPond, POND);
  if (P.u.uTime) gl.uniform1f(P.u.uTime, time);
  if (P.u.uMower) gl.uniform3f(P.u.uMower, mower.x, 0, mower.z);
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
  gl.uniform1f(P_OBJ.u.uDepthOnly, 1); gl.uniform1f(P_OBJ.u.uLocal, 0);
  gl.uniform1i(P_OBJ.u.uMarks, 3); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, MARKS_TEX);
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
const CLIP = [[0.443, 0.525, 0.29], [0.573, 0.588, 0.353], [0.322, 0.42, 0.247], [0.647, 0.541, 0.353]];
function spawn(x, z, vx, vz, sparkle) {
  if (parts.length >= PMAX) return;
  const c = sparkle && Math.random() < 0.35 ? [0.76, 0.71, 0.54] : CLIP[(Math.random() * 4) | 0];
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

  gl.viewport(0, 0, GW, GH);
  gl.clearColor(0.23, 0.27, 0.34, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  const vp = mul(perspective(40 * Math.PI / 180, GW / GH, 0.5, 120), lookAt(camPos, camT, [0, 1, 0]));

  setCommon(P_GROUND, vp);
  gl.bindVertexArray(GROUND.vao); gl.drawArrays(gl.TRIANGLES, 0, GROUND.n);

  setCommon(P_OBJ, vp);
  gl.uniform1f(P_OBJ.u.uDepthOnly, 0); gl.uniform1f(P_OBJ.u.uLocal, 0);
  gl.uniformMatrix4fv(P_OBJ.u.uModel, false, IDENT);
  gl.bindVertexArray(WORLD.vao); gl.drawArrays(gl.TRIANGLES, 0, WORLD.n);
  gl.uniform1f(P_OBJ.u.uLocal, 1);
  gl.uniformMatrix4fv(P_OBJ.u.uModel, false, model);
  gl.bindVertexArray(MOWER.vao); gl.drawArrays(gl.TRIANGLES, 0, MOWER.n);

  setCommon(P_GRASS, vp);
  gl.uniform1f(P_GRASS.u.uTime, time);
  gl.uniform1f(P_GRASS.u.uGrow, grow);
  gl.uniform1f(P_GRASS.u.uH, GRASS_H);
  gl.bindVertexArray(LAWNQ.vao);
  for (let i = 1; i <= shells; i++) { gl.uniform1f(P_GRASS.u.uLayer, i / shells); gl.drawArrays(gl.TRIANGLES, 0, 6); }

  if (parts.length) {
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i], o = i * 10;
      pBuf[o] = p.x; pBuf[o + 1] = p.y; pBuf[o + 2] = p.z;
      pBuf[o + 6] = p.c[0]; pBuf[o + 7] = p.c[1]; pBuf[o + 8] = p.c[2]; pBuf[o + 9] = p.s;
    }
    gl.useProgram(P_PART.p);
    gl.uniformMatrix4fv(P_PART.u.uVP, false, vp);
    gl.uniform1f(P_PART.u.uPx, Math.max(2, Math.round(GH / 260)));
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
if (Q.get('done') === '2') {
  for (let k = 0; k < mask.length; k += 4) if (!mask[k + 2] && !mask[k]) { mask[k] = 255; const j = (k / 4 / NX) | 0; mask[k + 1] = (j >> 4) & 1 ? 255 : 0; cutCount++; }
  maskDirty = true; state = 'done'; doneT = 2; zoom = 1.55; camT = [0, 0, -0.4];
}
if (Q.get('stick')) { input.active = true; input.ox = W * 0.72; input.oy = H * 0.66; input.x = input.ox + 14; input.y = input.oy - 8; }

let last = performance.now(), frames = 0, fpsT = 0;
window.__fps = 0;
function frame(now) {
  const dt = Q.get('rec') ? 1 / 12 : Math.min(0.05, (now - last) / 1000); last = now; time += dt;
  update(dt);
  if (Q.get('stick') && state === 'play') { input.active = true; }
  render();
  drawUI();
  frames++; fpsT += dt;
  if (fpsT > 2) {
    window.__fps = frames / fpsT; frames = 0; fpsT = 0;
    if (window.__fps < 42 && time > 3 && qi < QUALITY.length - 1 && !Q.get('shot')) { qi++; shells = QUALITY[qi][1]; resize(); }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__state = () => ({ state, pct: cutCount / cuttable, W, H, SCALE, parts: parts.length });
})();
