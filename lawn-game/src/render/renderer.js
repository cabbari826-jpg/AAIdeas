// render/renderer.js — WebGL2 backend. Reads game state, never changes it.
// Rust: the same passes map to wgpu render passes (shadow, ground, objects, grass, particles).
B.Renderer = class {
  constructor(gl, cfg = {}) {
    this.gl = gl; this.gfx = { shadows: true, wind: true, fx: true };   // graphics settings (platform/web.js)
    this.cfg = Object.assign({ mark: 0.06, grassH: 0.42, shells: 7 }, cfg);
    this.sun = B.math.norm3([-0.55, 0.62, -0.56]);   // direction towards the sun
    const S = B.buildShaders(this.cfg);
    this.P = { obj: this.compile(S.OBJ_VS, S.OBJ_FS), ground: this.compile(S.GROUND_VS, S.GROUND_FS),
      grass: this.compile(S.GRASS_VS, S.GRASS_FS), part: this.compile(S.PART_VS, S.PART_FS) };
    this.marks = this.tex(512, B.paint.paintMarks(512, 4242), gl.NEAREST);
    this.regions = this.tex(128, B.paint.paintRegions(128, 99), gl.LINEAR);
    this.bodies = new Map();   // mower bodies by model + paint + stickers + spoiler + dirt step
    this.riders = { starter: this.upload(B.meshes.rider('starter')), deluxe: this.upload(B.meshes.rider('deluxe')) };
    this.walkerMesh = this.upload(B.meshes.walker()); this.catMesh = this.upload(B.meshes.cat()); this.leafMeshes = B.LEAF_COLORS.map(c => this.upload(B.meshes.leaf(c)));
    this.pileMeshes = [0, 1, 2].map(n => this.upload(B.meshes.pile(n))); this.bagMesh = this.upload(B.meshes.bag());
    this.uncleMesh = this.upload(B.meshes.uncle());
    this.waterMeshes = {}; for (const k of ['tap', 'hoseSeg', 'nozzle', 'sprinkler', 'sprinklerHead', 'rover', 'roverArm']) this.waterMeshes[k] = this.upload(B.meshes[k]());
    this.toolMeshes = { blower: this.upload(B.meshes.blower()), rake: this.upload(B.meshes.rake()), shovel: this.upload(B.meshes.shovel()) }; this.ploughMesh = this.upload(B.meshes.plough());
    this.kittenMeshes = [0.8, 1.05, 1.3].map(s => this.upload(B.meshes.cat({ ginger: true, size: s }))); this.treatMesh = this.upload(B.meshes.treat()); this.catSleepMesh = this.upload(B.meshes.catSleep()); this.tongueMesh = this.upload(B.meshes.tongue()); this.scytheMesh = this.upload(B.meshes.scythe());
    this.legMesh = this.upload(B.meshes.walkerLeg()); this.armMesh = this.upload(B.meshes.walkerArm()); this.armsFwdMesh = this.upload(B.meshes.walkerArmsFwd()); this.scytheBackMesh = this.upload(B.meshes.scytheBack()); this.walkPh = 0; this.lastT = 0;
    this.ground = this.upload(B.meshes.plane(-45, -35, 45, 45), true);
    this.sh1 = this.shadowTarget(1024); this.sh2 = this.shadowTarget(256);
    this.tint = [1, 1, 1]; this.sky = [0.23, 0.27, 0.34]; this.shadowSun = null;
    this.sunVP1 = this.sunVP(0, 0, 30, 45); this.sunVP2 = this.sunVP(0, 0, 2.6, 12);
    this.ident = B.math.modelMat(0, 0, 0, 0);
    this.pMax = 400; this.pBuf = new Float32Array(this.pMax * 10);
    this.pVao = gl.createVertexArray(); gl.bindVertexArray(this.pVao);
    this.pGL = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.pGL);
    gl.bufferData(gl.ARRAY_BUFFER, this.pBuf.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 40, 24);
    gl.bindVertexArray(null);
    this.levelVersion = -1; this.w = 1; this.h = 1;
  }
  compile(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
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
  tex(N, data, filter, w = N, h = N) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  upload(v, posOnly) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    const stride = posOnly ? 12 : 40;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    if (!posOnly) {
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 40, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 40, 24);
    }
    gl.bindVertexArray(null);
    return { vao, b, n: v.length / (posOnly ? 3 : 10) };
  }
  free(m) { if (m) { this.gl.deleteVertexArray(m.vao); this.gl.deleteBuffer(m.b); } }
  shadowTarget(size) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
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
  sunVP(cx, cz, half, dist) {
    const M = B.math, s = this.shadowDir || this.sun, e = [cx + s[0] * dist, s[1] * dist, cz + s[2] * dist];
    return M.mul(M.ortho(-half, half, -half, half, 0.5, dist * 2), M.lookAt(e, [cx, 0, cz], [0, 1, 0]));
  }
  resize(w, h) { this.w = w; this.h = h; }
  // (re)build everything that depends on the level
  setLevel(g) {
    const gl = this.gl, L = g.level;
    this.free(this.world); this.free(this.lawnQ);
    this.world = this.upload(B.meshes.world(L));
    this.lawnQ = this.upload(B.meshes.plane(-L.lawn.hx, -L.lawn.hz, L.lawn.hx, L.lawn.hz), true);
    if (this.mask) gl.deleteTexture(this.mask);
    this.mask = this.tex(0, null, gl.NEAREST, g.grass.nx, g.grass.nz);
    g.grass.dirty = true;
    // the tall-grass pass only covers the knee-high patches
    this.free(this.tallQ);
    const tq = [];
    for (const p of L.growth.patches) tq.push(...B.meshes.plane(Math.max(-L.lawn.hx, p.x - p.r), Math.max(-L.lawn.hz, p.z - p.r), Math.min(L.lawn.hx, p.x + p.r), Math.min(L.lawn.hz, p.z + p.r)));
    this.tallQ = tq.length ? this.upload(tq, true) : null;
    const G = L.growth.style;
    this.lean = G === 'laid' ? L.growth.lean : [0, 0];
    this.flowers = G === 'meadow' ? 0.06 : 0.016;
    this.pond = L.pond ? [L.pond.x, L.pond.z, L.pond.rx, L.pond.rz] : [0, -999, 0.01, 0.01];
    this.staticShadowFrames = 0; this.levelVersion = g.levelVersion;
  }
  bindCommon(P, vp, g) {
    const gl = this.gl, u = P.u;
    gl.useProgram(P.p);
    if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, vp);
    if (u.uSun) gl.uniform3fv(u.uSun, this.sun);
    if (u.uTint) gl.uniform3fv(u.uTint, this.tint);
    if (u.uCam) gl.uniform3fv(u.uCam, g.camera.pos);
    if (u.uTime) gl.uniform1f(u.uTime, g.time);
    if (u.uLamp) {   // the headlights shine where the mower faces; on foot, a head torch where you look
      const n = g.day && g.day.lamp, foot = g.control === 'foot', b = foot ? g.walker : g.mower, fx = b.fx == null ? Math.cos(b.a) : b.fx, fz = b.fz == null ? Math.sin(b.a) : b.fz;
      gl.uniform4f(u.uLamp, b.x + fx * (foot ? 0.2 : 0.7), b.z + fz * (foot ? 0.2 : 0.7), foot ? 4 : 6.5, n || 0); if (u.uLampD) gl.uniform2f(u.uLampD, fx, fz);
    }
    if (u.uPattern) gl.uniform2f(u.uPattern, g.level.pitch ? 1 : 0, g.inv && g.inv.roller && (g.modeName === 'mow' || g.modeName === 'yard') ? 1 : 0);
    if (u.uStarry) gl.uniform1f(u.uStarry, g.level.starry && g.day && g.day.night ? 1 : 0);
    if (u.uDrift) { const L = g.level; gl.uniform2f(u.uDrift, L.kind === 'leaves' ? 1 : L.kind === 'snow' ? 2 : 0, L.kind === 'snow' ? 1 : 0); }
    if (u.uGfx) { const o = this.gfx; gl.uniform3f(u.uGfx, o.shadows ? 1 : 0, o.wind ? 1 : 0, o.fx ? 1 : 0); }
    if (u.uMarks) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.marks); gl.uniform1i(u.uMarks, 3); }
    if (u.uRegion) { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.regions); gl.uniform1i(u.uRegion, 4); }
    if (u.uPond) gl.uniform4fv(u.uPond, this.pond);
    if (u.uMower) { const b = g.control === 'foot' ? g.walker : g.mower; gl.uniform3f(u.uMower, b.x, 0, b.z); }
    if (u.uShadow) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.sh1.t); gl.uniform1i(u.uShadow, 1); gl.uniformMatrix4fv(u.uSunVP, false, this.sunVP1); }
    if (u.uShadow2) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.sh2.t); gl.uniform1i(u.uShadow2, 2); gl.uniformMatrix4fv(u.uSunVP2, false, this.sunVP2); }
    if (u.uMask) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.mask); gl.uniform1i(u.uMask, 0); }
    if (u.uLawn) gl.uniform2f(u.uLawn, g.level.lawn.hx, g.level.lawn.hz);
  }
  drawShadow(target, vp, items) {
    const gl = this.gl, P = this.P.obj;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.f);
    gl.viewport(0, 0, target.size, target.size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
    gl.colorMask(false, false, false, false);
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uVP, false, vp);
    gl.uniform3fv(P.u.uSun, this.sun);
    gl.uniform1f(P.u.uDepthOnly, 1); gl.uniform1f(P.u.uLocal, 0);
    gl.uniform1i(P.u.uMarks, 3); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.marks);
    // the shadow pass must not sample its own target
    gl.uniform1i(P.u.uShadow, 1); gl.uniform1i(P.u.uShadow2, 2);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
    for (const [mesh, model] of items) {
      gl.uniformMatrix4fv(P.u.uModel, false, model);
      gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
    }
    gl.colorMask(true, true, true, true);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  render(g, shells) {
    const gl = this.gl, M = B.math, P = this.P;
    if (g.levelVersion !== this.levelVersion) this.setLevel(g);
    if (g.grass.dirty) {
      gl.bindTexture(gl.TEXTURE_2D, this.mask);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, g.grass.nx, g.grass.nz, gl.RGBA, gl.UNSIGNED_BYTE, g.grass.cells);
      g.grass.dirty = false;
    }
    // follow the sun; the big static shadow map is redrawn only when the sun has moved a little
    const st = g.day.state; this.sun = st.light; this.shadowDir = st.dir; this.tint = st.tint; this.sky = st.sky;
    if (g.level.home) {   // indoors: halfway between the low sun through the door and a warm lamp overhead
      const L = B.math.lerp, d = st.dir, o = [-0.25, 0.92, 0.32], k = 0.3;
      this.sun = this.shadowDir = B.math.norm3([L(d[0], o[0], k), L(d[1], o[1], k), L(d[2], o[2], k)]);
      this.tint = [L(st.tint[0], 1.04, k) * 0.96, L(st.tint[1], 0.92, k) * 0.96, L(st.tint[2], 0.78, k) * 0.96]; this.sky = [0.16, 0.13, 0.12];
    }
    if (!this.shadowSun || B.math.dot3(this.shadowSun, this.shadowDir) < 0.99995) {
      this.shadowSun = this.shadowDir; this.sunVP1 = this.sunVP(0, 0, 30, 45); this.staticShadowFrames = 0;
    }
    const L0 = g.mower.look || {}, bk = [g.mower.model, L0.paint | 0, L0.sticker | 0, L0.spoiler | 0, Math.round((L0.dirt || 0) * 4)].join();
    if (!this.bodies.has(bk)) { if (this.bodies.size > 12) { for (const v of this.bodies.values()) this.free(v); this.bodies.clear(); } this.bodies.set(bk, this.upload(B.meshes.mowerBody(g.mower.model, L0))); }
    this.mowerMesh = this.bodies.get(bk);
    const pushing = g.control !== 'foot' && g.mower.kind === 'push';   // a walk-behind mower: the gardener walks behind it
    const m = g.mower, model = M.modelMat(m.x, 0, m.z, m.a);
    const fb = g.control === 'foot' ? g.walker : m;
    this.sunVP2 = this.sunVP((m.x + fb.x) / 2, (m.z + fb.z) / 2, 2.6 + Math.hypot(m.x - fb.x, m.z - fb.z) / 2, 12);
    const onFoot = g.control === 'foot' || pushing, w = g.walker;
    if (!onFoot) this.lastT = g.time;
    const items = [[this.mowerMesh, model]];
    let wModel = null, sModel = null;
    if (onFoot && g.modeName !== 'catplay') {   // playing with the cat the view is the gardener's own
      // a stride: legs and arms swing with the distance walked; the step bob follows the stride
      const dt = Math.max(0, Math.min(0.1, g.time - this.lastT)), sp = Math.min(1, w.v / w.speed); this.lastT = g.time;
      this.walkPh += dt * w.v * 7.5;
      const sw = Math.sin(this.walkPh) * 0.55 * sp, bob = Math.abs(Math.cos(this.walkPh)) * 0.035 * sp;
      wModel = M.modelMat(w.x, bob, w.z, w.a);
      const limb = (px, py, pz, ang) => { const c = Math.cos(ang), s = Math.sin(ang); return M.mul(wModel, new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, px, py, pz, 1])); };
      if (g.modeName !== 'treat' && g.modeName !== 'tune') {   // in the treat close-up the gardener is the player's hand
        const D = g.job && g.job.drift, tool = D && g.modeName === 'mow' ? w.tool : null, WA = g.modeName === 'mow' && g.job && g.job.phase === 'water' && g.job.water;
        const cutting = g.modeName === 'mow' && w.swing > 0 && !pushing && !D, scythe = g.modeName === 'mow' && !pushing && !D;
        if (WA) {   // watering: the hose in both hands, or the sprinkler carried in front
          const WM = this.waterMeshes, Dv = WA.dev;
          if (!Dv) items.push([this.armsFwdMesh, wModel], [WM.nozzle, wModel]);
          else if (Dv.state === 'carried') { const hold = M.mul(wModel, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, Dv && WA.tool === 'rover' ? 0.18 : 0.42, 0.5, 1])); items.push([this.armsFwdMesh, wModel], [WA.tool === 'rover' ? WM.rover : WM.sprinkler, hold]); if (WA.tool !== 'rover') items.push([WM.sprinklerHead, hold]); else items.push([WM.roverArm, hold]); }
        }
        else if (tool && this.toolMeshes[tool]) items.push([this.armsFwdMesh, wModel], [this.toolMeshes[tool], wModel]);
        else if (D && D.carry) items.push([this.armsFwdMesh, wModel], [this.bagMesh, M.mul(wModel, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0.45, 0.42, 1]))]);
        items.push([this.walkerMesh, wModel], [this.legMesh, limb(-0.1, 0.67, 0, sw)], [this.legMesh, limb(0.1, 0.67, 0, -sw)]);
        if (pushing) items.push([this.armsFwdMesh, wModel]);   // both hands on the handle
        else if (tool || (D && D.carry) || (WA && (!WA.dev || WA.dev.state === 'carried'))) { }
        else if (cutting && !WA) {   // the scythe in both hands only while it is cutting tall grass
          sModel = M.modelMat(w.x, bob, w.z, w.a + Math.sin(w.swing * Math.PI) * 1.6 - 0.8);
          items.push([this.armsFwdMesh, wModel], [this.scytheMesh, sModel]);
        } else {
          items.push([this.armMesh, limb(-0.25, 1.04, 0, -sw * 0.8)], [this.armMesh, limb(0.25, 1.04, 0, sw * 0.8)]);
          if (scythe && !WA) items.push([this.scytheBackMesh, wModel]);   // on the job it rides on the back
        }
      }
    } else items.push([this.riders[g.mower.model] || this.riders.starter, model]);
    if ((g.modeName === 'home' || g.modeName === 'treat' || g.modeName === 'catplay') && g.cat) {   // the cat: a little hop while walking
      const c = g.cat, P = g.catPlay, y = Math.abs(Math.sin(g.time * 12)) * 0.025 * Math.min(1, c.v) + (P ? P.jump - P.crouch * 0.05 : 0), wig = P ? Math.sin(g.time * 26) * 0.12 * P.crouch : 0;
      items.push([c.asleep ? this.catSleepMesh : this.catMesh, M.modelMat(c.x, y, c.z, c.a + wig)]);
      if (g.kit && g.kitten && g.modeName === 'home') { const k = g.kit; items.push([this.kittenMeshes[B.modes.home.kitAge(g)], M.modelMat(k.x, Math.abs(Math.sin(g.time * 14)) * 0.03 * Math.min(1, k.v), k.z, k.a)]); }
      if (g.treatGame && g.treatGame.licking && Math.sin(g.time * 14) > -0.2) items.push([this.tongueMesh, M.modelMat(c.x, 0, c.z, c.a)]);
      if (c.eat > 0.3 && !g.treatGame) items.push([this.treatMesh, M.modelMat(c.x + Math.sin(c.a) * 0.5, 0, c.z + Math.cos(c.a) * 0.5, c.a + 1.57)]);
    }
    // leaves and snow: the piles on their tarps, the bags, the plough, the kitten under the snow
    const D = g.modeName !== 'home' && g.modeName !== 'yard' && g.job && g.job.drift;
    if (D) {
      for (const p of D.piles) if (p.amt > 0.2) items.push([this.pileMeshes[p.amt < D.bag ? 0 : p.amt < D.bag * 2.5 ? 1 : 2], M.modelMat(p.x, 0, p.z, 0)]);
      D.bags.forEach((b, i) => items.push([this.bagMesh, M.modelMat(b.x, 0, b.z, i * 0.7)]));
      if (D.kind === 'snow') items.push([this.ploughMesh, model]);
      if (D.kitten) { const k = D.kitten, sh = D.kitten.found ? Math.sin(g.time * 40) * 0.015 : 0; if (D.kitten.found || B.drift.amountAt(g, k.x, k.z) < 0.7) items.push([this.kittenMeshes[0], M.modelMat(k.x + sh, 0, k.z, 0.3)]); }
    }
    // the uncle, his first week: at home by the workbench, in the yard by his sign; in the City at the fence (core/meeting.js); turned to you
    { const u = (g.modeName === 'home' || g.modeName === 'yard') ? B.story.spot(g) : g.modeName === 'mow' && B.meeting.spot(g); if (u) { const b = g.control === 'foot' ? g.walker : g.mower; items.push([this.uncleMesh, M.modelMat(u.x, 0, u.z, Math.atan2(b.x - u.x, b.z - u.z))]); } }
    // watering: the tap at the gate, the hose along its trail to its head, the sprinkler where it stands
    const WT = g.modeName === 'mow' && g.job && g.job.phase === 'water' && g.job.water;
    if (WT) {
      const WM = this.waterMeshes, H = WT.hose, hd = B.water.head(g), pts = H.concat([{ x: hd.x, z: hd.z }]);
      items.push([WM.tap, M.modelMat(WT.tap.x, 0, WT.tap.z, Math.PI)]);
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz); if (len < 0.02) continue;
        const c = dz / len, sn = dx / len;
        items.push([WM.hoseSeg, new Float32Array([c, 0, -sn, 0, 0, 1, 0, 0, sn * len, 0, c * len, 0, (a.x + b.x) / 2, 0, (a.z + b.z) / 2, 1])]);
      }
      const Dv = WT.dev;
      if (Dv && Dv.state !== 'carried') {
        if (WT.tool === 'rover') items.push([WM.rover, M.modelMat(Dv.x, 0, Dv.z, Dv.a)], [WM.roverArm, M.modelMat(Dv.x, 0, Dv.z, Dv.spin)]);
        else items.push([WM.sprinkler, M.modelMat(Dv.x, 0, Dv.z, Dv.a)], [WM.sprinklerHead, M.modelMat(Dv.x, 0, Dv.z, Dv.spin)]);
      }
    }
    if (g.level.pool && g.job && g.job.poolLeaves) for (const l of g.job.poolLeaves) items.push([this.leafMeshes[l.c], M.modelMat(l.x, B.POOL_Y + 0.008, l.z, l.a)]);
    if (this.gfx.shadows) this.drawShadow(this.sh2, this.sunVP2, items);   // shadows off in Settings: no shadow passes at all
    if (this.gfx.shadows && this.staticShadowFrames < 2) { this.drawShadow(this.sh1, this.sunVP1, [[this.world, this.ident]]); this.staticShadowFrames++; }

    gl.viewport(0, 0, this.w, this.h);
    gl.clearColor(this.sky[0], this.sky[1], this.sky[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    const cam = g.camera, vp = M.mul(M.perspective(cam.fov, this.w / this.h, 0.5, 120), M.lookAt(cam.pos, cam.target, [0, 1, 0]));
    this.vp = vp;   // kept so the HUD can pin a gauge beside something in the world

    this.bindCommon(P.ground, vp, g);
    gl.bindVertexArray(this.ground.vao); gl.drawArrays(gl.TRIANGLES, 0, this.ground.n);

    this.bindCommon(P.obj, vp, g);
    gl.uniform1f(P.obj.u.uDepthOnly, 0); gl.uniform1f(P.obj.u.uLocal, 0);
    {   // where the player is on screen, for the see-through window in tree crowns
      const b = g.control === 'foot' ? g.walker : g.mower, wp = [b.x, 0.8, b.z, 1], c = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) c[i] = vp[i] * wp[0] + vp[4 + i] * wp[1] + vp[8 + i] * wp[2] + vp[12 + i];
      const sx = (c[0] / c[3] * 0.5 + 0.5) * this.w, sy = (c[1] / c[3] * 0.5 + 0.5) * this.h;
      gl.uniform4f(P.obj.u.uFocus, sx, sy, this.h * 0.16, Math.hypot(cam.pos[0] - b.x, cam.pos[1] - 0.8, cam.pos[2] - b.z));
    }
    gl.uniformMatrix4fv(P.obj.u.uModel, false, this.ident);
    gl.bindVertexArray(this.world.vao); gl.drawArrays(gl.TRIANGLES, 0, this.world.n);
    gl.uniform1f(P.obj.u.uLocal, 1);
    gl.uniformMatrix4fv(P.obj.u.uModel, false, model);
    for (const [mesh, mm] of items) {
      gl.uniformMatrix4fv(P.obj.u.uModel, false, mm);
      gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
    }

    this.bindCommon(P.grass, vp, g);
    gl.uniform1f(P.grass.u.uGrow, g.job ? g.job.grow : 1);
    gl.uniform1f(P.grass.u.uHMax, B.GRASS_HMAX);
    gl.uniform2fv(P.grass.u.uLean, this.lean); gl.uniform1f(P.grass.u.uFlowers, this.flowers);
    // pass 1: the whole lawn up to the ordinary grass height; pass 2: tall patches above it
    const gr = g.grass, h0 = Math.min(gr.tallMax, Math.max(0.42, gr.baseMax));
    const n1 = Math.round(shells * Math.max(1, h0 / 0.5));
    gl.uniform2f(P.grass.u.uY, 0, h0);
    gl.bindVertexArray(this.lawnQ.vao);
    for (let i = 1; i <= n1; i++) { gl.uniform1f(P.grass.u.uLayer, i / n1); gl.drawArrays(gl.TRIANGLES, 0, 6); }
    if (this.tallQ && gr.tallMax > h0 + 0.04) {
      const n2 = Math.min(18, Math.max(2, Math.ceil(shells * (gr.tallMax - h0) / 0.42), gr.tallMax > 0.9 ? Math.ceil((gr.tallMax - h0) / 0.07) : 0));   // person-high grass: shells close enough not to read as stripes
      gl.uniform2f(P.grass.u.uY, h0, gr.tallMax);
      gl.bindVertexArray(this.tallQ.vao);
      for (let i = 1; i <= n2; i++) { gl.uniform1f(P.grass.u.uLayer, i / n2); gl.drawArrays(gl.TRIANGLES, 0, this.tallQ.n); }
    }

    const parts = g.particles.list;
    if (parts.length && this.gfx.fx) {
      const n = Math.min(parts.length, this.pMax), b = this.pBuf;
      for (let i = 0; i < n; i++) {
        const p = parts[i], o = i * 10;
        b[o] = p.x; b[o + 1] = p.y; b[o + 2] = p.z;
        b[o + 6] = p.c[0]; b[o + 7] = p.c[1]; b[o + 8] = p.c[2]; b[o + 9] = p.s;
      }
      gl.useProgram(P.part.p);
      gl.uniformMatrix4fv(P.part.u.uVP, false, vp);
      gl.uniform1f(P.part.u.uPx, Math.max(2, Math.round(this.h / 260)));
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pGL);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, b, 0, n * 10);
      gl.bindVertexArray(this.pVao); gl.drawArrays(gl.POINTS, 0, n);
    }
    gl.bindVertexArray(null);
  }
};
