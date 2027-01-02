import { LO, RES, SPAN, type Land } from "./land";
import type { Frame, Painter } from "./paint";
import type { Region } from "./textures";
import { TH, TW } from "./types";

// The map in WebGL2: the ground is one rectangle painted by a shader, everything else one run of pictures in the order given.
// Never write `flat` in a shader: iOS before 18.5 loses the context over it.

const PAGE = 2048, PAD = 4, MAX = 2048, FLOATS = 12;
/** Four pages of 2048 px with their halves are 80 MB; a phone with little memory gets three. */
const LAYERS = typeof navigator !== "undefined" && ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 3 ? 3 : 4;
const F = (v: number) => (Number.isInteger(v) ? `(${v}.)` : `(${v})`);

const LIGHT = `
uniform vec3 mulA, addA, mulB, addB; uniform vec3 wave;
// how far the morning has come to this place, and the bright rim of it
vec2 woken(vec2 p){ if(wave.z<0.) return vec2(1.,0.); float d=length((p-wave.xy)*vec2(1.,1.732)); return vec2(1.-smoothstep(wave.z-90.,wave.z,d), smoothstep(wave.z-210.,wave.z-40.,d)*(1.-smoothstep(wave.z-40.,wave.z+10.,d))); }
vec3 lit(vec3 c, float a, vec2 k){ vec3 w=c*mulA+addA*a; vec3 s=mix(vec3(dot(c,vec3(.3,.55,.15))),c,.72)*mulB+addB*a; vec3 o=mix(s,w,k.x); return o+(o*.5+vec3(.2)*a)*vec3(1.,.66,.28)*k.y*.62; }`;

const GROUND_V = `#version 300 es
uniform vec4 view; out vec2 w;
void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1); w=view.xy+view.zw*q; gl_Position=vec4(q.x*2.-1.,1.-q.y*2.,0.,1.); }`;

const GROUND_F = `#version 300 es
precision highp float; precision mediump sampler2DArray;
uniform sampler2D sa, sb; uniform sampler2DArray g; uniform float lod, time, dusk, own; in vec2 w; out vec4 o;
${LIGHT}
vec3 t(vec2 uv, float n, float l){ return textureLod(g, vec3(uv,n), l).rgb; }
void main(){
  vec2 c=vec2(w.x/${F(TW)}+w.y/${F(TH)}, w.y/${F(TH)}-w.x/${F(TW)});
  vec2 uv=(c-${F(LO)})/${F(SPAN)};
  vec4 A=texture(sa,uv);
  vec3 n=t(w/520.,7.,lod+.1), big=t(w.yx/1900.+.37,7.,lod*.4);
  float r=n.g-.5;
  // grass: one carpet at two sizes, so the eye finds no pattern, with sunny and shady places
  vec3 gr=mix(t(w/270.,0.,lod+.9), t(w/vec2(-431.,431.)+.4,0.,lod+.3), .22);
  float sun=(big.r-.5)*1.5+(n.r-.5)*.5;
  gr*=mix(vec3(.90,.92,.80), vec3(1.09,1.02,.90), clamp(sun+.5,0.,1.));
  float lawn=smoothstep(.28,.72,A.b+r*.7);
  if(lawn<.999){
    vec2 mw=w+vec2(sin(time*.9+w.y*.02)*1.1,0.); vec3 m=mix(t(mw/340.,1.,lod+.6), t(mw/vec2(-390.,390.)+.37,1.,lod+.4), smoothstep(.44,.54,big.r+r*.1));
    m*=mix(vec3(.92,.94,.82), vec3(1.07,1.02,.90), clamp(sun+.5,0.,1.));
    gr=mix(m,gr,lawn);
  }
  // the railway: a bed of stones, sleepers, two rails
  float rj=c.y-11.5, ra=abs(rj);
  if(ra<.62){
    float bed=1.-smoothstep(.40,.50,ra+r*.12);
    vec3 b=t(c/2.2,3.,lod+2.2)*vec3(.80,.78,.80)*(.9+.35*n.g);
    gr*=1.-.22*(1.-smoothstep(.44,.60,ra+r*.1));
    gr=mix(gr,b,bed);
    float s=fract(c.x*3.), sl=smoothstep(.16,.20,s)*(1.-smoothstep(.56,.60,s))*(1.-smoothstep(.335,.35,ra));
    gr=mix(gr*(1.-.25*smoothstep(.10,.2,s)*(1.-smoothstep(.62,.76,s))*(1.-smoothstep(.34,.4,ra))), vec3(.52,.33,.20)*(1.05-.35*smoothstep(.24,.56,s))+r*.06, sl);
    float q=abs(ra-.19), rail=1.-smoothstep(.026,.038,q);
    gr*=1.-.35*(1.-smoothstep(.02,.085,abs(ra-.19-.03*sign(rj))));
    gr=mix(gr, mix(vec3(.50,.47,.50),vec3(.93,.93,.96),1.-smoothstep(.0,.016,abs(ra-.19+.010*sign(rj)))), rail);
  }
  // roads
  float v=A.r;
  if(v>.18){
    vec4 B=texture(sb,uv); B/=max(.001,B.r+B.g+B.b+B.a);
    float hard=1.-B.r, e=v+r*mix(.16,.035,hard);
    float lim=mix(.55,.50,hard), px=mix(.075,.03,hard)+lod*.012, k=smoothstep(lim-px,lim+px,e);
    gr*=1.-.30*smoothstep(lim-.26,lim,e)*(1.-k);
    vec3 road=vec3(0.);
    if(B.r>.01) road+=B.r*t(c/2.6,3.,lod+2.2)*(1.02+.05*n.r);
    if(B.g>.01) road+=B.g*t(c/2.5,4.,lod+2.2)*(.94+.16*n.r);
    if(B.b>.01) road+=B.b*t(c,5.,lod+3.4);
    if(B.a>.01) road+=B.a*t(c.yx/2.5+.3,4.,lod+2.2)*vec3(1.04,1.0,.93);
    // light falls from the upper left: the near edge is in the shade, the far one shines
    float v2=texture(sa,uv+vec2(-.16,-.16)/${F(SPAN)}).r, slope=clamp((v-v2)*3.2,-1.,1.);
    float rim=1.-smoothstep(lim+.02,lim+.20,e);
    // kerb stones of a hard road
    float kb=(1.-smoothstep(lim+.20,lim+.23,v))*hard;
    float j=min(abs(fract(c.x*2.5+.02)-.5),abs(fract(c.y*2.5+.02)-.5));
    vec3 kerb=vec3(.93,.87,.78)*(.93+.14*n.g)*(1.-.30*(1.-smoothstep(.02,.05,j)));
    road=mix(road*(1.-.22*hard*(1.-smoothstep(lim+.20,lim+.36,v))),kerb*(1.+.10*slope),kb);
    road*=1.-rim*(.14*(1.-hard)+.10*slope);
    gr=mix(gr,road,k);
  }
  // the river: bank of sand, wet sand, foam, shallow and deep water
  float d=(A.g-.5)*4.;
  if(d>-.95){
    float e=d+r*.16;
    float sand=smoothstep(-.62,-.46,d+r*.42);
    gr*=1.-.18*smoothstep(-.95,-.6,d+r*.4)*(1.-sand);
    vec3 s=t(w/300.,8.,lod+.77)*vec3(1.0,.97,.90); s*=1.-.22*smoothstep(-.24,.02,e);
    gr=mix(gr,s,sand);
    float wa=smoothstep(-.02,.035,e);
    if(wa>0.){
      vec2 fl=vec2(-time*9.,-time*5.2);
      vec3 a=t((w*vec2(1.,1.25)+fl)/360.,6.,lod+.5), b=t((w.xy*vec2(-1.,1.1)+fl*vec2(-.6,1.5))/290.,6.,lod+.8);
      vec3 deep=mix(a,b,.5);
      deep*=mix(vec3(1.18,1.22,1.06),vec3(.78,.86,.95),smoothstep(.12,1.25,e));
      deep=mix(deep,vec3(.56,.86,.86),.45*(1.-smoothstep(.0,.42,e)));
      float f=.07+.035*sin(time*1.3+c.x*2.1)+.02*sin(time*2.1-c.x*5.3);
      float fo=.55+.45*n.g; deep=mix(deep,vec3(.93,.98,.97),fo*(.72*(1.-smoothstep(.0,.075,abs(e-f*.45+r*.05)))+.34*(1.-smoothstep(.0,.06,abs(e-f*2.1-.10+r*.28)))));
      float gl=t((w+fl*.7)/260.,7.,lod).b*t((w*1.3-fl*.9)/310.+.3,7.,lod).b;
      deep+=vec3(1.,.98,.88)*smoothstep(.10,.55,gl)*.9*smoothstep(.1,.4,e);
      gr=mix(gr,deep,wa);
    }
  }
  // something is being placed: the land one owns shows its squares, all the rest steps back
  if(own>.002){
    float f=A.a, in_=smoothstep(.44,.56,f);
    vec3 far=mix(vec3(dot(gr,vec3(.3,.55,.15))),gr,.86)*vec3(.87,.895,.90);
    vec3 near=gr; vec2 q=abs(fract(c)-.5); float ln=smoothstep(.5-.022-lod*.012,.5-.004,max(q.x,q.y)); near+=vec3(1.,1.,.8)*.15*ln;
    vec3 x=mix(far,near,in_); x=mix(x,vec3(1.,.97,.80),.85*(1.-smoothstep(.07,.17,abs(f-.5))));
    gr=mix(gr,x,own);
  }
  // slow shadows of clouds
  float cl=t((w+vec2(time*11.,time*4.))/2300.,7.,1.).r;
  gr*=1.-.13*smoothstep(.56,.74,cl)*(1.-dusk);
  o=vec4(lit(gr,1.,woken(w)),1.);
}`;

const PIC_V = `#version 300 es
layout(location=0) in vec4 m; layout(location=1) in vec4 p; layout(location=2) in vec4 uv; layout(location=3) in vec4 tint; layout(location=4) in vec4 ex;
uniform vec4 cam; out vec2 v; out vec4 c; out vec2 f; out vec3 e;
void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1); v=(uv.xy+uv.zw*q)/${F(PAGE * 16)}; c=tint; f=p.zw; e=vec3(ex.x*255.,ex.y,ex.z);
  vec2 s=(p.xy+m.xy*q.x+m.zw*q.y)*cam.xy+cam.zw; gl_Position=vec4(s,0.,1.); }`;
const PIC_F = `#version 300 es
precision mediump float; precision mediump sampler2DArray;
uniform sampler2DArray t; in vec2 v; in vec4 c; in highp vec2 f; in vec3 e; out vec4 o;
${LIGHT.replace("uniform vec3 wave;", "uniform highp vec3 wave;").replace("woken(vec2 p)", "woken(highp vec2 p)")}
void main(){ vec4 x=texture(t,vec3(v,e.x)); float a=x.a*c.a; vec3 k=x.rgb*c.rgb; k=mix(lit(k,a,woken(f)),k,e.y); k=mix(k,vec3(a),e.z); o=vec4(k,a); }`;

export class GlPainter implements Painter {
  readonly kind = "gl";
  lost = false;
  dpr = 2;
  private gl: WebGL2RenderingContext;
  private pics!: WebGLTexture;
  private tiles!: WebGLTexture;
  private sa!: WebGLTexture;
  private sb!: WebGLTexture;
  private pg!: WebGLProgram;
  private pp!: WebGLProgram;
  private ug: Record<string, WebGLUniformLocation | null> = {};
  private up: Record<string, WebGLUniformLocation | null> = {};
  private vao!: WebGLVertexArrayObject;
  private none!: WebGLVertexArrayObject;
  private vbo!: WebGLBuffer;
  private ab = new ArrayBuffer(MAX * FLOATS * 4);
  private f = new Float32Array(this.ab);
  private u = new Uint32Array(this.ab);
  private s = new Uint16Array(this.ab);
  private b = new Uint8Array(this.ab);
  private n = 0;
  private half = document.createElement("canvas");
  /** The upper edge of what is packed, page by page: pieces from left to right. */
  private edge: { x: number; y: number; w: number }[][] = [];
  private landed = false;
  private grounded = false;
  private view = [0, 0, 1, 1];
  /** Draw calls and pictures of the last frame. */
  stat = { calls: 0, pics: 0 };

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: "default" });
    if (!gl) throw new Error("no webgl2");
    this.gl = gl;
    this.build();
  }
  private shader(type: number, src: string) {
    const gl = this.gl, s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  }
  private program(v: string, f: string, names: string[], to: Record<string, WebGLUniformLocation | null>) {
    const gl = this.gl, p = gl.createProgram()!, a = this.shader(gl.VERTEX_SHADER, v), b = this.shader(gl.FRAGMENT_SHADER, f);
    gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`${gl.getShaderInfoLog(a)} ${gl.getShaderInfoLog(b)} ${gl.getProgramInfoLog(p)}`);
    for (const n of names) to[n] = gl.getUniformLocation(p, n);
    return p;
  }
  /** Everything that lives on the graphics chip; called again after a loss. */
  build() {
    const gl = this.gl;
    this.pg = this.program(GROUND_V, GROUND_F, ["view", "sa", "sb", "g", "lod", "time", "dusk", "own", "mulA", "addA", "mulB", "addB", "wave"], this.ug);
    this.pp = this.program(PIC_V, PIC_F, ["cam", "t", "mulA", "addA", "mulB", "addB", "wave"], this.up);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    this.pics = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pics);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 2, gl.RGBA8, PAGE, PAGE, LAYERS);
    const wrap = (T: number, min: number, w: number) => { gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_WRAP_S, w); gl.texParameteri(T, gl.TEXTURE_WRAP_T, w); };
    wrap(gl.TEXTURE_2D_ARRAY, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAX_LEVEL, 1);
    gl.activeTexture(gl.TEXTURE1);
    this.tiles = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tiles);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 10, gl.RGBA8, 512, 512, 9);
    wrap(gl.TEXTURE_2D_ARRAY, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT);
    for (const k of ["sa", "sb"] as const) {
      gl.activeTexture(k === "sa" ? gl.TEXTURE2 : gl.TEXTURE3);
      this[k] = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, this[k]);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, RES, RES);
      wrap(gl.TEXTURE_2D, gl.LINEAR, gl.CLAMP_TO_EDGE);
    }
    this.none = gl.createVertexArray()!;
    this.vao = gl.createVertexArray()!;
    this.vbo = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.ab.byteLength, gl.DYNAMIC_DRAW);
    const S = FLOATS * 4;
    ([[0, 4, gl.FLOAT, false, 0], [1, 4, gl.FLOAT, false, 16], [2, 4, gl.UNSIGNED_SHORT, false, 32], [3, 4, gl.UNSIGNED_BYTE, true, 40], [4, 4, gl.UNSIGNED_BYTE, true, 44]] as [number, number, number, boolean, number][]).forEach(([l, n, t, norm, at]) => {
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, n, t, norm, S, at);
      gl.vertexAttribDivisor(l, 1);
    });
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.edge = Array.from({ length: LAYERS }, () => [{ x: 0, y: 0, w: PAGE }]);
    this.landed = this.grounded = false;
    this.lost = false;
  }
  resize(w: number, h: number, dpr: number) {
    this.dpr = dpr;
    const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
    if (this.canvas.width !== W) this.canvas.width = W;
    if (this.canvas.height !== H) this.canvas.height = H;
  }
  ground(pic: ImageBitmap | HTMLImageElement) {
    const gl = this.gl, c = document.createElement("canvas"), n = 512;
    gl.activeTexture(gl.TEXTURE1);
    for (let k = 0; k < 9; k++) {
      c.width = c.height = n;
      const g = c.getContext("2d")!;
      g.imageSmoothingQuality = "high"; g.drawImage(pic, 0, k * pic.width, pic.width, pic.width, 0, 0, n, n);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, c);
    }
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    c.width = c.height = 1;
    this.grounded = true;
  }
  land(l: Land) {
    const d = l.dirty ?? (this.landed ? null : [0, 0, RES, RES]);
    if (!d) return;
    const gl = this.gl, [x, y, x1, y1] = this.landed ? d : [0, 0, RES, RES], w = x1 - x, h = y1 - y;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, RES);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y);
    gl.activeTexture(gl.TEXTURE2);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, l.a);
    gl.activeTexture(gl.TEXTURE3);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, l.b);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    l.dirty = null;
    this.landed = true;
  }
  /** The lowest place where it fits, page by page. */
  private room(w: number, h: number): [number, number, number] | null {
    for (let l = 0; l < LAYERS; l++) {
      const e = this.edge[l];
      let at = -1, top = PAGE, waste = Infinity;
      for (let k = 0; k < e.length; k++) {
        if (e[k].x + w > PAGE) break;
        let y = 0, left = w, gap = 0;
        for (let m = k; left > 0; m++) { y = Math.max(y, e[m].y); left -= e[m].w; }
        left = w;
        for (let m = k; left > 0; m++) { gap += (y - e[m].y) * Math.min(left, e[m].w); left -= e[m].w; }
        if (y + h <= PAGE && y * 64 + gap / 64 < top * 64 + waste) { at = k; top = y; waste = gap / 64; }
      }
      if (at < 0) continue;
      const x = e[at].x, next: typeof e = [...e.slice(0, at), { x, y: top + h, w }];
      let left = w;
      for (let m = at; m < e.length; m++) {
        if (left >= e[m].w) { left -= e[m].w; continue; }
        next.push({ x: e[m].x + left, y: e[m].y, w: e[m].w - left });
        left = 0;
      }
      this.edge[l] = next.filter((p) => p.w > 0);
      return [l, x, top];
    }
    return null;
  }
  put(file: string, pic: ImageBitmap | HTMLImageElement, small: boolean, into: Region): boolean {
    const gl = this.gl, k = small ? 0.5 : 1, w = Math.ceil(into.w * k), h = Math.ceil(into.h * k);
    const at = this.room((w + PAD * 2 + 1) & ~1, (h + PAD * 2 + 1) & ~1);
    if (!at) return small ? false : this.put(file, pic, true, into);
    const [layer, x0, y0] = at, x = x0 + PAD, y = y0 + PAD, c = this.half, g = c.getContext("2d")!;
    const scaled = (q: number) => { c.width = Math.ceil((w + PAD) * q); c.height = Math.ceil((h + PAD) * q); g.imageSmoothingQuality = "high"; g.drawImage(pic, 0, 0, w * q, h * q); return c; };
    gl.activeTexture(gl.TEXTURE0);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, x, y, layer, small ? Math.ceil(w + PAD) : pic.width, small ? Math.ceil(h + PAD) : pic.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, small ? scaled(1) : pic);
    scaled(0.5);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 1, x >> 1, y >> 1, layer, c.width, c.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, c);
    into.layer = layer; into.x = x; into.y = y; into.k = k;
    return true;
  }
  wipe() {
    // what lay there before would show as hairlines along the new pictures
    const gl = this.gl, b = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, b);
    gl.clearColor(0, 0, 0, 0);
    for (let l = 0; l < LAYERS; l++) for (let m = 0; m < 2; m++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.pics, m, l); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(b);
    this.edge = Array.from({ length: LAYERS }, () => [{ x: 0, y: 0, w: PAGE }]);
  }
  begin(f: Frame) {
    const gl = this.gl, { cam } = f, W = this.canvas.width, H = this.canvas.height, z = cam.zoom;
    this.n = 0;
    this.stat.calls = this.stat.pics = 0;
    gl.viewport(0, 0, W, H);
    const light = (u: Record<string, WebGLUniformLocation | null>) => {
      gl.uniform3fv(u.mulA, f.awake.mul); gl.uniform3fv(u.addA, f.awake.add); gl.uniform3fv(u.mulB, f.asleep.mul); gl.uniform3fv(u.addB, f.asleep.add); gl.uniform3fv(u.wave, f.wave);
    };
    this.view = [cam.toWorldX(0), cam.toWorldY(0), cam.w / z, cam.h / z];
    if (this.grounded && this.landed) {
      gl.disable(gl.BLEND);
      gl.useProgram(this.pg);
      gl.uniform4fv(this.ug.view, this.view);
      gl.uniform1i(this.ug.g, 1); gl.uniform1i(this.ug.sa, 2); gl.uniform1i(this.ug.sb, 3);
      // texels of a 512 px square laid 512 world px wide, to one pixel of the screen
      gl.uniform1f(this.ug.lod, Math.max(0, Math.log2(1 / (z * this.dpr))));
      gl.uniform1f(this.ug.time, f.time % 3600); gl.uniform1f(this.ug.dusk, f.dusk); gl.uniform1f(this.ug.own, f.own);
      light(this.ug);
      gl.bindVertexArray(this.none);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      this.stat.calls++;
    } else { gl.clearColor(0.47, 0.72, 0.24, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.enable(gl.BLEND);
    gl.useProgram(this.pp);
    gl.uniform1i(this.up.t, 0);
    light(this.up);
    gl.uniform4f(this.up.cam, 2 / this.view[2], -2 / this.view[3], -1 - (2 * this.view[0]) / this.view[2], 1 + (2 * this.view[1]) / this.view[3]);
  }
  quad(r: Region, sx: number, sy: number, sw: number, sh: number, x: number, y: number, ax: number, ay: number, bx: number, by: number, col: number, own: number, white: number, fx: number, fy: number) {
    if (this.n >= MAX) this.flush();
    const i = this.n++ * FLOATS, { f, s, b } = this, q = i * 2, p = i * 4, k = r.k * 16;
    f[i] = ax; f[i + 1] = ay; f[i + 2] = bx; f[i + 3] = by; f[i + 4] = x; f[i + 5] = y; f[i + 6] = fx; f[i + 7] = fy;
    s[q + 16] = r.x * 16 + sx * k; s[q + 17] = r.y * 16 + sy * k; s[q + 18] = sw * k; s[q + 19] = sh * k;
    this.u[i + 10] = col;
    b[p + 44] = r.layer; b[p + 45] = own * 255; b[p + 46] = white * 255; b[p + 47] = 0;
  }
  private flush() {
    if (!this.n) return;
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.ab.byteLength, gl.DYNAMIC_DRAW);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.f, 0, this.n * FLOATS);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n);
    this.stat.calls++;
    this.stat.pics += this.n;
    this.n = 0;
  }
  end() { this.flush(); }
  free() {
    const gl = this.gl;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    this.canvas.width = this.canvas.height = 1;
    this.half.width = this.half.height = 1;
  }
}
