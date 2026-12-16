// render/shaders.js — GLSL ES 3.00 sources. Kept as plain strings so they can be
// moved to .glsl files and fed to wgpu/naga in a Rust build unchanged.
B.buildShaders = function (cfg) {
  const P = B.PALETTE;
  const hx = h => { const n = parseInt(h.slice(1), 16); return `vec3(${((n >> 16 & 255) / 255).toFixed(3)},${((n >> 8 & 255) / 255).toFixed(3)},${((n & 255) / 255).toFixed(3)})`; };
  const ramp = (name, list) => `const vec3 ${name}[${list.length}]=vec3[${list.length}](${list.map(hx).join(',')});`;

  const COMMON = `#version 300 es
  precision highp float;
  precision highp int;
  precision highp sampler2D;
  uniform vec3 uSun; uniform vec3 uTint; uniform vec3 uCam; uniform float uTime;
  uniform vec3 uGfx;   // graphics settings: x shadows, y wind and motion, z painterly effects (1 on, 0 off)
  uniform vec4 uLamp;  // a warm light at night: x, z, reach (m), strength (0 = day)
  uniform vec2 uLampD; // which way it shines (the mower's headlights, the gardener's head torch)
  uniform float uStarry; // the Starry Night: stars in the grass, swirling light
  uniform vec2 uPattern; // x: a football pitch (white lines), y: the striping roller (strong stripes)
  uniform vec2 uDrift; // x: what lies on the lawn (0 nothing, 1 leaves, 2 snow), y: snow over the whole world (winter jobs)
  uniform sampler2D uShadow; uniform mat4 uSunVP;
  uniform sampler2D uShadow2; uniform mat4 uSunVP2;
  uniform sampler2D uMarks;   // painted cluster maps: r,g,b = marks, a = tuft height
  uniform sampler2D uRegion;  // broad regions: r = soil, g = detail density, b = dry
  const float MARK=${cfg.mark.toFixed(3)};
  ${ramp('FOL', P.FOL)}
  ${ramp('GRS', P.GRS)}
  ${ramp('LAWN', P.LAWN)}
  ${ramp('MEAD', P.MEAD)}
  ${ramp('EARTH', P.EARTH)}
  ${ramp('WATER', P.WATER)}
  ${ramp('BARK', P.BARK)}
  ${ramp('STONE', P.STONE)}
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
    float a=dot(p,vec2(.86,.5))*.32-uTime*.7, b=dot(p,vec2(.6,-.8))*.21-uTime*.4;
    return uGfx.y*pow(max(0.,sin(a)),4.)*(.55+.45*sin(b));
  }
  vec4 marks(ivec2 c){ return texelFetch(uMarks, c & 511, 0); }
  // the whole world sits on a woven canvas: faint crossing threads in screen space
  vec3 canvas(vec3 c){
    if(uGfx.z<.5) return c*uTint;
    vec2 f=gl_FragCoord.xy;
    float wv=abs(sin(f.x*.85+sin(f.y*.19)*1.3))*abs(sin(f.y*.85+sin(f.x*.17)*1.3));
    return c*uTint*(.955+.075*wv);
  }
  // canvas, plus the headlamp's warm pool of light at night
  vec3 lit(vec3 c, vec3 p){
    vec3 o=canvas(c);
    if(uStarry>0.){   // Van Gogh's sky poured over the ground: rolling blue swirls with gold eddies that glow on their own
      vec2 q=p.xz*.42, e=q-vec2(1.,.5), f=q-vec2(-2.6,-1.8);
      float a1=length(e)*3.4-atan(e.y,e.x)*2., a2=length(f)*3.-atan(f.y,f.x)*2.;
      float sw=sin(mix(a1,a2,smoothstep(-1.,1.,q.x+q.y+1.))+sin(q.x*1.7+q.y*1.1)*1.4-uTime*.3*uGfx.y)*.5+.5;
      vec3 g=mix(vec3(.08,.14,.46),vec3(.3,.48,.95),sw); float gold=smoothstep(.9,.99,sw);
      o=mix(o,g*(.5+.5*o/max(uTint,vec3(.01))),.55*uStarry)+vec3(1.,.74,.22)*gold*.4*uStarry;
    }
    if(uLamp.w>0.){   // a beam ahead, widening and fading with distance, and a faint glow right at the lamp
      vec2 v=p.xz-uLamp.xy; float al=dot(v,uLampD), lat=abs(v.x*uLampD.y-v.y*uLampD.x);
      float beam=smoothstep(-.2,.5,al)*smoothstep(uLamp.z,uLamp.z*.3,al)*smoothstep(.55+al*.5,.2+al*.28,lat);
      float f=uLamp.w*max(beam*.9,smoothstep(1.6,0.,length(v))*.35); o+=c*vec3(1.05,.84,.52)*f*1.35;
    }
    return o;
  }
  // the painted lines of a football pitch on a lawn of half-size L (1 on a line)
  float pitchLine(vec2 p, vec2 L){
    vec2 B=L-.35, a=abs(p); float w=.06, l=0.;
    l+=step(abs(a.x-B.x),w)*step(a.y,B.y+w)+step(abs(a.y-B.y),w)*step(a.x,B.x+w);   // touch and goal lines
    l+=step(a.x,w)*step(a.y,B.y)+step(abs(length(p)-2.2),w)+step(length(p),.13);     // halfway, centre circle and spot
    for(int i=0;i<2;i++){ float d=i==0?2.6:1., h=i==0?3.2:1.7;                     // penalty and goal boxes
      l+=step(abs(a.x-(B.x-d)),w)*step(a.y,h)+step(abs(a.y-h),w)*step(B.x-d,a.x)*step(a.x,B.x); }
    l+=step(length(vec2(a.x-(B.x-1.8),a.y)),.11);                                    // penalty spots
    return min(l,1.);
  }
  float mk(vec4 m, int ch){ return (m[ch]-.5)*2.; }           // -1..1, clustered
  float sm(sampler2D t, mat4 vp, vec3 wp, float bias){
    vec4 p=vp*vec4(wp,1.); vec3 c=p.xyz/p.w*.5+.5;
    if(c.x<0.||c.y<0.||c.x>1.||c.y>1.||c.z>1.) return 1.;
    return c.z-bias>texture(t,c.xy).r ? 0. : 1.; }
  // fresh snow: blue-lilac in the shade, warm white in the sun, broken by the marks
  vec3 snowCol(float v, vec4 m){ float t=clamp(v*1.05+.12*(m.r-.5)+.06*(m.g-.5),0.,1.); return t<.35 ? vec3(.56,.6,.78) : t<.55 ? vec3(.74,.78,.9) : t<.8 ? vec3(.9,.92,.98) : vec3(1.,.98,.93); }
  float shadowAt(vec3 wp){ if(uGfx.x<.5) return 1.; return min(sm(uShadow,uSunVP,wp,.0012), sm(uShadow2,uSunVP2,wp,.004)); }
  vec3 snap(vec3 p){ return (floor(p/MARK)+.5)*MARK; }
  // light value 0..1: lit tops warm and bright, faces away and shadows cool and dark
  float lightV(vec3 N, float sh){ float d=max(dot(N,uSun),0.); return .27+.62*d*sh+.08*N.y; }
  vec4 regionAt(vec2 p){ return texture(uRegion, (p+vec2(48.,40.))/vec2(96.,96.)); }
  `;
  // ---- objects. aCol.a = material: 0 painted colour, 1 foliage, 2 bark, 3 wood, 4 stone, 5 glow, 6 indoor paint
  const OBJ_VS = `#version 300 es
  in vec3 aPos; in vec3 aNrm; in vec4 aCol;
  uniform mat4 uVP; uniform mat4 uModel;
  out vec3 vW; out vec3 vN; out vec4 vC; out vec3 vL;
  void main(){ vec4 w=uModel*vec4(aPos,1.); vW=w.xyz; vL=aPos; vN=mat3(uModel)*aNrm; vC=aCol; gl_Position=uVP*w; }`;
  const OBJ_FS = COMMON + `
  in vec3 vW; in vec3 vN; in vec4 vC; in vec3 vL; out vec4 o;
  uniform float uDepthOnly; uniform float uLocal;
  uniform vec4 uFocus;   // player on screen: xy pixels, z radius px, w distance from camera
  ivec2 cellOf(vec3 p, vec3 N){
    vec3 c=floor(p/MARK); vec3 a=abs(N);
    return a.y>a.x&&a.y>a.z ? ivec2(c.xz) : (a.x>a.z ? ivec2(c.zy)+ivec2(211,0) : ivec2(c.xy)+ivec2(0,307));
  }
  // a soft window in crowns and trunks when they hide the gardener: pixel-dithered edge
  bool seeThrough(vec3 w){
    float fd=length(gl_FragCoord.xy-uFocus.xy)/uFocus.z;
    if(fd>=1. || length(uCam-w)>=uFocus.w-.6) return false;
    ivec2 q=ivec2(gl_FragCoord.xy)/2;
    float bayer=float(((q.x&1)*2+(q.y&1)*3)&3)/4.;
    return fd<.75 || bayer>(fd-.75)*4.;
  }
  void main(){
    vec3 N=normalize(vN);
    vec3 P = uLocal>.5 ? vL : vW;                 // the mower is painted in its own space
    ivec2 cc=cellOf(P,N);
    vec4 m=marks(cc);
    int mat=int(vC.a+.5);
    if(mat==1){
      float g=0.;
      if(uDepthOnly<.5){ g=gust(vW.xz); cc+=ivec2(int(floor(uGfx.y*sin(uTime*.5+vW.y*1.3+vW.x*.4)*(.8+1.6*g)+.5)),int(floor(g*2.+.5))); m=marks(cc); }
      // foliage: clustered leaf groups eat into the silhouette
      vec3 V = uDepthOnly>.5 ? uSun : normalize(uCam-vW);
      float rim=dot(N,V);
      if(rim < .7*m.b+.06) discard;
      if(uDepthOnly>.5){ o=vec4(0.); return; }
      if(seeThrough(vW)) discard;
      vec3 s=snap(vW);
      float sh=shadowAt(s+N*.12);
      float v=lightV(N,sh) + .2*mk(m,0) + .12*(vC.g-.5) - .14*(1.-rim) + .14*g;
      vec3 c=brk(PICK(FOL,7,v*.95+.06),m,sh*max(dot(N,uSun),0.)*2.,1.);
      if(uDrift.y>0. && N.y>.25-.3*m.r) c=mix(c,snowCol(v,m),uDrift.y);
      o=vec4(lit(c,vW),1.); return;
    }
    if(uDepthOnly>.5){ o=vec4(0.); return; }
    if(mat==5){   // glow: fire, lamps, fairy lights; unlit and flickering a little
      float f=.88+.12*sin(uTime*9.+vW.x*7.+vW.z*5.)*sin(uTime*5.3+vW.y*11.);
      o=vec4(vC.rgb*f,1.); return;
    }
    if(mat==7){   // pool water: the colour comes from the mesh (murky or clear), ripples drift with the wind
      float wt=uTime*(.3+.7*uGfx.y); vec2 fp=vW.xz+vec2(wt*.06,sin(wt*.4+vW.x*1.7)*.05);
      vec4 m2=marks(ivec2(floor(fp/MARK))); float sh=shadowAt(snap(vW)+N*.03);
      vec3 c=vC.rgb*(.72+.3*sh+.12*(m2.r-.5));
      if(m2.b>.9) c=mix(c,vec3(.92,.97,1.),.45); else if(m2.b<.05 && sh>.5) c=mix(c,vec3(.99,.93,.72),.6);
      o=vec4(canvas(c),1.); return;
    }
    if(mat==2 && seeThrough(vW)) discard;
    vec3 s = uLocal>.5 ? vW : snap(vW);
    float sh=shadowAt(s+N*.03);
    float v=lightV(N,sh);
    vec3 c;
    if(mat==2) c=PICK(BARK,5,v+.12*mk(m,1)+.05);
    else if(mat==3) c=PICK(EARTH,6,v*.9+.08*mk(m,1)+.12);
    else if(mat==4) c=PICK(STONE,5,v+.1*mk(m,2));
    else {
      // painted colour: 4 tones per hue, shadows lean to cool green-charcoal
      float t=v+(mat==6 ? .065 : .1)*mk(m,1);   // 6: indoor paint, calmer brushwork
      vec3 b=vC.rgb;
      c = t<.36 ? mix(b*.55,vec3(.3,.28,.45),.45) : t<.52 ? mix(b*.78,vec3(.42,.4,.58),.25) : t<.74 ? b : mix(b,vec3(.98,.88,.6),.3);
    }
    if(uDrift.y>0. && uLocal<.5 && N.y>.7 && mat!=7) c=mix(c,snowCol(v,m),uDrift.y*.9);   // a cap of snow on everything flat
    o=vec4(lit(c,vW),1.);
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
    if(length(pq)<1.1){ float wt=uTime*uGfx.y; vec2 fp=p+vec2(wt*.09,sin(wt*.25+p.x*.3)*.12); cc=ivec2(floor(fp/MARK)); m=marks(cc); }
    float pd=length(pq)+.22*(rg.r-.5)+.06*mk(m,2);
    if(lawn){
      vec4 mm=texture(uMask,(s.xz+uLawn)/(2.*uLawn));
      if(mm.b>.5) c=PICK(EARTH,6,v*.95+.13*mk(m,0)+.02);
      else if(mm.r>.5){
        float t=v*1.02+(.11+.12*uPattern.y)*(uDrift.x>.5 ? 0. : mm.g-.5)+.07*mk(m,1)*(.35+dens)+.03;
        c=brk(PICK(LAWN,7,t),m,sh,.75);
        if(m.g>.9 && rg.b>.55 && uDrift.x<.5) c=mix(c,vec3(.85,.72,.45),.55*sh+.2);  // dry clippings
        float a=mm.g*4.;
        if(uDrift.x>.5 && uDrift.x<1.5 && m.r<smoothstep(.02,.8,a)){   // fallen leaves, each mark a leaf
          int li=int(m.b*4.99);
          vec3 lc = li==0 ? vec3(.62,.48,.2) : li==1 ? vec3(.72,.4,.17) : li==2 ? vec3(.5,.52,.22) : li==3 ? vec3(.8,.6,.24) : vec3(.6,.28,.16);
          c=lc*(.5+.6*v)+.06*mk(m,1)+(a>1.2 ? .05 : 0.);
        }
        float wet=clamp((1.-mm.r)*2.32,0.,1.);   // watered (core/water.js): darker, cooler, a few glints of water
        if(wet>0.){ c=mix(c,c*vec3(.64,.76,.8)+vec3(0.,.012,.03),wet); if(m.a>.975 && sh>.4) c=mix(c,vec3(.86,.93,.97),.55*wet); }
        if(uDrift.x>1.5) c=mix(c,vec3(.52,.54,.44)*(.62+.45*v)+.04*mk(m,0),.6);   // frozen winter turf where it is cleared
        if(uDrift.x>1.5) c=mix(c,snowCol(v+.08*min(a-1.,1.),m),smoothstep(.04,.4+.2*m.a,a));   // snow, ridges brighter
      } else c=PICK(GRS,7,v*.3+.03*mk(m,0));
      if(uPattern.x>0. && mm.b<.5 && pitchLine(s.xz,uLawn)>0.) c=mix(c,vec3(.95,.94,.88)*(.7+.35*v),.85);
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
      if(uDrift.y>0. && m.a<.93) c=mix(c,snowCol(v,m),uDrift.y);
    }
    if(uStarry>0.){   // Starry Night: the ground glows in swirls of blue and gold, stars caught in the grass
            if(m.a>.985) c=mix(vec3(.98,.86,.38),vec3(1.,.97,.7),m.r)*(1.6+.4*sin(uTime*3.+m.g*20.));
    }
    o=vec4(lit(c,s),1.);
  }`;

  // ---- tall grass: stacked shells, each mark a tuft of its own height
  const GRASS_VS = `#version 300 es
  in vec3 aPos; uniform mat4 uVP; uniform float uLayer; uniform vec2 uY; out vec3 vW;
  void main(){ vec3 w=aPos; w.y=mix(uY.x,uY.y,uLayer); vW=w; gl_Position=uVP*vec4(w,1.); }`;
  // each 10 cm cell has its own height (mask alpha), each mark its own tuft within it
  const GRASS_FS = COMMON + `
  in vec3 vW; out vec4 o;
  uniform sampler2D uMask; uniform vec2 uLawn; uniform vec3 uMower; uniform float uGrow;
  uniform vec2 uLean; uniform float uFlowers; uniform float uHMax;
  float tallH(vec4 c){ return c.r>.5||c.b>.5 ? 0. : c.a; }   // a cell's standing height (0 once cut)
  void main(){
    vec2 p=vW.xz; float y=vW.y;
    vec4 m0=texture(uMask,(p+uLawn)/(2.*uLawn));
    float H=max(m0.a*uHMax,.05), k=clamp(y/H,0.,1.); k*=k;
    float tall=min(H/.42,1.5), g=gust(p);
    // sway, gust push, wind-laid lean and parting around the mower; tops move in whole marks
    p += vec2(sin(uTime*.7+p.y*.45+p.x*.2), cos(uTime*.55+p.x*.4-p.y*.15)*.6)*.045*k*tall*uGfx.y;
    p += vec2(.86,.5)*g*.11*k*tall + uLean*.3*k*tall;
    vec2 d=p-uMower.xz; float dl=length(d);
    if(dl<1.2) p+=d/max(dl,.01)*(1.2-dl)*.28*k;
    ivec2 cc=ivec2(floor(p/MARK));
    vec2 sp=(vec2(cc)+.5)*MARK;
    vec4 mm=texture(uMask,(sp+uLawn)/(2.*uLawn));
    if(mm.r>.5||mm.b>.5) discard;
    // wind-laid lawns: look the marks up along long straight streaks instead of swirls
    vec4 m = dot(uLean,uLean)>.1 ? marks(ivec2(floor(vec2(dot(sp,uLean)*.22, dot(sp,vec2(-uLean.y,uLean.x)))/MARK))) : marks(cc);
    float th=mm.a*uHMax*(.55+.45*m.a)*uGrow;          // this tuft's height
    if(mm.a*uHMax>.9){                                // person-high grass: lower at the rim, so a cut edge is a slope, not a wall
      vec2 T=1./(2.*uLawn), q=(sp+uLawn)*T; float a1=.2, a2=.45;
      #define STAND(o) tallH(texture(uMask,q+(o)*T))
      float n1=min(min(STAND(vec2(a1,0)),STAND(vec2(-a1,0))),min(STAND(vec2(0,a1)),STAND(vec2(0,-a1))));
      float n2=min(min(STAND(vec2(a2,0)),STAND(vec2(-a2,0))),min(STAND(vec2(0,a2)),STAND(vec2(0,-a2))));
      th*=mix(.5,1.,smoothstep(.25,.95,(n1*.5+n2*.5)/max(mm.a,.01)))*(.8+.2*m.r);   // and ragged tops
    }
    if(th<y) discard;
    float rel=y/max(th,.01);
    float sh=shadowAt(vec3(sp.x,y,sp.y));
    float lv=min(1.,y/.42)*.75+rel*.25;               // short tufts stay darker, as before
    if(H>.9){                                       // grass as tall as a person: thinning tips, shaded depths
      if(m.g>mix(1.,.72,smoothstep(.55,1.,rel))) discard;
      lv=.45+.55*rel;
    }
    float v=lightV(vec3(0,1,0),sh)*(.3+.82*lv*lv)+.12*mk(m,0)+.1*(th/.42-.7)+.05+.2*g*lv;
    vec3 c=brk(PICK(GRS,7,v),m,sh*lv*1.3,1.);
    // poppies, cornflowers and pale seed heads at the tips of long grass
    if(m.a>1.-uFlowers && rel>.86) c = m.r>.66 ? vec3(.86,.36,.3) : (m.r>.33 ? vec3(.55,.56,.86) : vec3(.93,.86,.62));
    else if(H>.6 && rel>.93 && m.g>.75) c=mix(c,vec3(.9,.82,.56),.6);
    if(H>.9){                                       // the same lawn grasses, only taller: shaded at the roots, straw seed heads on top
      c=mix(c*.62,c,smoothstep(.1,.9,rel));
      if(rel>.88 && m.b>.55) c=mix(vec3(.86,.76,.48),vec3(.95,.88,.6),m.r);
    }
    if(uPattern.x>0. && pitchLine(sp,uLawn)>0.) c=mix(c,vec3(.93,.93,.86)*(.6+.4*rel),.75);   // the lines are painted on the blades
    if(uStarry>0. && rel>.9 && m.a>.97) c=vec3(1.,.9,.45)*1.5;   // fireflies resting on the tips
    o=vec4(lit(c,vec3(sp.x,y,sp.y)),1.);
  }`;

  // ---- particles: grass clippings
  const PART_VS = `#version 300 es
  in vec3 aPos; in vec3 aNrm; in vec4 aCol; uniform mat4 uVP; uniform float uPx; out vec3 vC;
  void main(){ vC=aCol.rgb; gl_Position=uVP*vec4(aPos,1.); gl_PointSize=uPx*aCol.a; }`;
  const PART_FS = `#version 300 es
  precision mediump float; in vec3 vC; out vec4 o; void main(){ o=vec4(vC,1.); }`;

  return { OBJ_VS, OBJ_FS, GROUND_VS, GROUND_FS, GRASS_VS, GRASS_FS, PART_VS, PART_FS };
};
