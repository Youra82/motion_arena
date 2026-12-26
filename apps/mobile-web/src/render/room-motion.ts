import { QualityGuard } from "../arena/quality-guard";
/**
 * Bewegte Stellen in den Raumbildern: ein kleiner Shader. Feuer und Wasserfall verformen ihren kleinen Ausschnitt des
 * Fotos; große Flächen (Lava, Meer, Schneefall, Unterwasserlicht) bekommen nur bewegtes Licht darüber – das Foto
 * darunter bleibt dadurch scharf und Geländer, Palmen und Felsen stehen still. Das Ergebnis liegt als durchsichtige Leinwand über dem Raumbild und hinter den
 * Figuren – dieselbe Leinwand für gezeichnete Ansichten (drawImage) und die 3D-Arena (Textur).
 */
type Rect = [x: number, y: number, w: number, h: number];
export interface MotionSpot {
  kind: "fire" | "water" | "lava" | "sea" | "snow" | "deep";
  /** Bewegter Bereich (Anteile des Raumbilds, von oben links). */
  area: Rect;
  /** Bereich der Leinwand: `area` plus Umgebung für Lichtschein bzw. Gischt. */
  region: Rect;
  /** Meer hinter schrägem Geländer: so viel tiefer liegt die Unterkante am rechten Bildrand. */
  slope?: number;
}

/** Schlüssel wie in der 3D-Arena: Raumnummer = Querbild, negativ = Hochformat-Bild. */
export const ROOM_MOTION: Record<number, MotionSpot> = {
  12: { kind: "fire", area: [0.108, 0.565, 0.096, 0.135], region: [0, 0.42, 0.44, 0.58] },
  [-12]: { kind: "fire", area: [0.04, 0.452, 0.158, 0.076], region: [0, 0.36, 0.72, 0.44] },
  16: { kind: "water", area: [0.412, 0.07, 0.172, 0.6], region: [0.36, 0.05, 0.28, 0.66] },
  [-16]: { kind: "water", area: [0.45, 0.07, 0.25, 0.53], region: [0.36, 0.05, 0.44, 0.58] },
  5: { kind: "water", area: [0.585, 0.28, 0.1, 0.33], region: [0.56, 0.26, 0.15, 0.38] },
  [-5]: { kind: "water", area: [0.6, 0.205, 0.15, 0.3], region: [0.53, 0.2, 0.29, 0.34] },
  8: { kind: "lava", area: [0, 0.05, 1, 0.58], region: [0, 0, 1, 0.66] },
  [-8]: { kind: "lava", area: [0, 0.02, 1, 0.57], region: [0, 0, 1, 0.62] },
  3: { kind: "sea", area: [0.17, 0.612, 0.8, 0.165], region: [0.17, 0.6, 0.8, 0.19] },
  [-3]: { kind: "sea", area: [0, 0.454, 1, 0.135], region: [0, 0.44, 1, 0.16] },
  20: { kind: "sea", area: [0, 0.476, 1, 0.25], region: [0, 0.46, 1, 0.42], slope: 0.13 },
  [-20]: { kind: "sea", area: [0, 0.382, 1, 0.135], region: [0, 0.37, 1, 0.23], slope: 0.06 },
  17: { kind: "snow", area: [0, 0, 1, 1], region: [0, 0, 1, 1] },
  [-17]: { kind: "snow", area: [0, 0, 1, 1], region: [0, 0, 1, 1] },
  10: { kind: "deep", area: [0.07, 0, 0.79, 0.56], region: [0.07, 0, 0.79, 0.56] },
  [-10]: { kind: "deep", area: [0, 0, 0.9, 0.42], region: [0, 0, 0.9, 0.42] },
};
const KINDS: MotionSpot["kind"][] = ["fire", "water", "lava", "sea", "snow", "deep"];

/**
 * Bewegung im Bildschirmtakt (60/s) – jede gröbere Taktung sieht man als Ruckeln. Nur auf Bildschirmen mit
 * 120 Bildern/s und mehr wird jedes zweite Bild ausgelassen.
 */
const STEP_MS = 10;
/** Kommt ein Gerät nicht mit (unter ~45 Bilder/s), wird die Leinwand gröber gezeichnet, nicht seltener. */
const SLOW_MS = 22;
/** Längste Seite der Leinwand: fein genug für Flocken und Glitzern auf scharfen Bildschirmen. */
const MAX_SIDE = 960;

const VERTEX = `attribute vec2 p; varying vec2 v; void main(){ v=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.); }`;
const FRAGMENT = `precision highp float;
varying vec2 v; uniform sampler2D img; uniform vec4 region, area; uniform float t, aspect, slope;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return noise(p)*.55+noise(p*2.1+7.)*.3+noise(p*4.3+3.)*.15; }
float box(vec2 q, vec2 e){ vec2 a=smoothstep(vec2(0.),e,q)*smoothstep(vec2(0.),e,1.-q); return a.x*a.y; }
#if KIND > 1
// Licht über dem Foto: b > 0 hellt mit der Farbe auf, b < 0 dunkelt ab
vec4 light(vec3 tint, float b){ return b>0.?vec4(tint*min(b,1.),min(b,1.)):vec4(0.,0.,0.,min(-b,1.)); }
#if KIND == 2
vec4 effect(vec2 uv, vec2 q, vec3 base){
  float hot=smoothstep(.30,.75,base.r-base.b*.9)*box(q,vec2(.001,.05));
  float glut=smoothstep(.35,.75,base.g+base.r*.2)*hot;
  vec2 n=vec2(uv.x*aspect,uv.y);
  float bend=fbm(n*5.+vec2(0.,-t*.10));
  float flow=fbm(vec2(n.x*17.+bend*3.,n.y*9.-t*.75))*.65+fbm(vec2(n.x*34.,n.y*18.-t*1.5))*.35;
  float breath=fbm(n*2.2+vec2(t*.13,t*.21))-.45;
  float b=hot*((flow-.47)*2.3+breath*.8);
  vec4 o=light(mix(vec3(1.,.27,.05),vec3(1.,.74,.26),glut),b);
  if(b<0.) o.rgb=vec3(.62,.09,.0)*glut*o.a;   // abkühlende Stellen glühen rot statt schwarz zu werden
  // Glutfunken steigen auf
  for(int i=0;i<2;i++){ float k=float(i);
    vec2 g=vec2(n.x*(11.+k*7.)+sin(t*.6+n.y*7.+k)*.35,n.y*(11.+k*7.)+t*(.8+k*.5)); vec2 id=floor(g); float h=hash(id+k*17.);
    vec2 d=fract(g)-vec2(.3+.4*hash(id+3.),.5);
    float e=step(.86,h)*smoothstep(.10,.0,length(d))*(.5+.5*sin(t*5.+h*40.))*smoothstep(1.,.75,q.y)*smoothstep(0.,.3,q.y);
    o=vec4(mix(o.rgb,vec3(1.,.62,.22),e),max(o.a,e)); }
  return o;
}
#elif KIND == 3
vec4 effect(vec2 uv, vec2 q, vec3 base){
  float lum=dot(base,vec3(.3,.5,.2));
  float d=max(q.y,.0)+.07;                 // Tiefe: am Horizont eng, vorne weit
  float wet=smoothstep(.16,.32,lum)*smoothstep(.05,-.01,base.g-max(base.r,base.b))*box(q,vec2(.001,.05));
  vec2 w=vec2((uv.x-.5)*aspect*3.2/d,2.6/d);
  float swell=fbm(vec2(w.x*.35+t*.05,w.y*1.1+t*.42))-.46;
  float ripple=noise(vec2(w.x*1.6-t*.22,w.y*4.+t*1.25))*.6+noise(vec2(w.x*3.1+t*.3,w.y*7.+t*1.9))*.4;
  float sun=smoothstep(.55,.92,lum);
  float b=swell*.42+(ripple-.5)*.34;
  b+=sun*smoothstep(.62,.86,ripple)*.75;   // Glitzern auf der Sonnenbahn
  return light(mix(base*1.25+.08,vec3(1.,.93,.74),sun),wet*b);
}
#elif KIND == 4
vec4 effect(vec2 uv, vec2 q, vec3 base){
  float a=0.;
  for(int i=0;i<4;i++){ float k=float(i), size=30.-k*6.5;  // hinten fein und langsam, vorne groß und schneller
    vec2 g=vec2(uv.x*aspect,uv.y)*size; g.y-=t*(1.5+k*.42); g.x+=sin(t*.35+k*2.+uv.y*3.)*.55-t*.16;
    vec2 id=floor(g); float h=hash(id+k*31.);
    vec2 d=fract(g)-vec2(.25+.5*hash(id+5.+k),.25+.5*hash(id+9.+k)); d.x+=sin(t*1.1+h*30.)*.09;
    float r=.055+.06*hash(id+13.+k);
    a=max(a,step(.42,h)*smoothstep(r,r*.25,length(d))*(.45+k*.14)); }
  return vec4(vec3(.96,.98,1.)*a,a)*smoothstep(1.,.86,uv.y);
}
#else
vec4 effect(vec2 uv, vec2 q, vec3 base){
  float blue=smoothstep(.10,.35,base.b)*smoothstep(.0,.14,base.b-base.r)*box(q,vec2(.03,.001))*smoothstep(1.,.8,q.y);
  vec2 n=vec2(uv.x*aspect,uv.y);
  // Lichtstrahlen fächern von oben auf
  float x=(n.x-aspect*.5)/(.55+n.y*.9);
  float rays=noise(vec2(x*13.+t*.16,t*.20))*.55+noise(vec2(x*27.-t*.22,t*.33+4.))*.45;
  float b=smoothstep(.48,.85,rays)*(1.-q.y*.75)*.36;
  // Wellenlicht an der Oberfläche
  vec2 c=n*vec2(15.,34.); c+=vec2(fbm(c*.35+t*.35),fbm(c*.35+9.-t*.3))*3.4;
  float net=1.-abs(noise(c+vec2(t*.3,-t*.4))*2.-1.);
  b+=pow(net,3.)*smoothstep(.40,.0,q.y)*.20;
  b+=(fbm(n*3.+vec2(t*.14,-t*.1))-.46)*.22;
  vec4 o=light(min(base*1.7+vec3(.05,.16,.18),1.),b*blue*1.25);
  // Luftblasen
  vec2 g=vec2(n.x*15.+sin(t*.9+n.y*11.)*.25,n.y*15.+t*.9); vec2 id=floor(g); float h=hash(id);
  vec2 d=fract(g)-vec2(.3+.4*hash(id+3.),.5); float l=length(d), rad=.05+.07*hash(id+8.);
  float e=step(.93,h)*(smoothstep(.035,.0,abs(l-rad))*.55+smoothstep(rad,.0,l)*.12)*blue;
  return vec4(mix(o.rgb,vec3(.85,.98,1.)*max(o.a,e),step(o.a,e)),max(o.a,e));
}
#endif
#endif
void main(){
  vec2 uv=region.xy+v*region.zw;
  vec2 q=(uv-area.xy)/vec2(area.z,area.w+slope*uv.x);   // 0..1 im bewegten Bereich, y nach unten
#if KIND > 1
  gl_FragColor=effect(uv,q,texture2D(img,uv).rgb);
#else
  float shape=area.z*aspect/area.w;       // Breite/Höhe des Bereichs im Bild
  vec3 c; float a;
#if KIND == 0
    float up=clamp(1.-q.y,0.,1.);          // Flammenspitzen bewegen sich stärker als die Glut
    vec2 n=vec2(q.x*shape,q.y)*vec2(4.5,3.2);
    float n1=fbm(n+vec2(0.,t*1.9))-.5, n2=fbm(n*1.7+vec2(5.,t*2.7))-.5;
    vec2 d=vec2((n1*.30+n2*.16)*(.15+up)/max(shape,.5),(n2*.34+n1*.20)*(.12+up));
    vec2 s=clamp(q+d,vec2(.02),vec2(.98));
    c=texture2D(img,area.xy+s*area.zw).rgb;
    float hot=smoothstep(.25,.8,c.r);
    c*=1.+hot*(.55*(fbm(n*1.3+vec2(2.,t*2.4))-.42));
    a=box(q,vec2(.08,.08));
    // Funken
    vec2 g=vec2(q.x*shape*9.,q.y*9.+t*2.2); vec2 id=floor(g); vec2 o=fract(g)-vec2(.5+.3*sin(t*3.+hash(id)*6.),.5);
    c+=vec3(1.,.55,.18)*step(.93,hash(id))*smoothstep(.13,.0,length(o))*smoothstep(1.,.4,q.y)*.9;
    // Lichtschein in den Raum: atmet unregelmäßig mit
    vec2 m=(uv-(area.xy+area.zw*vec2(.5,.75)))*vec2(aspect,1.)/(area.w*vec2(3.1,2.1));
    float flick=.55+.75*(fbm(vec2(t*1.7,3.))-.3)+.18*sin(t*7.3)*noise(vec2(t*2.,9.));
    float glow=pow(max(0.,1.-length(m)),2.)*clamp(flick,0.,1.)*.34;
    vec2 rim=smoothstep(vec2(0.),vec2(.12),1.-v); glow*=rim.x*rim.y*smoothstep(0.,.12,v.y);
    float all=a+glow*(1.-a);
    c=(c*a+vec3(1.,.50,.16)*glow*(1.-a))/max(all,1e-4); a=all;
#else
    // Fließen: zwei versetzte Verschiebungen desselben Bilds, weich überblendet – ohne sichtbare Naht
    float sp=1.2, p0=fract(t*sp), p1=fract(t*sp+.5), k=abs(1.-2.*p0);
    // Oberkante und Wasserlinie bleiben stehen: dort läuft die Verschiebung aus
    float len=.15*smoothstep(.10,.30,q.y)*smoothstep(.93,.74,q.y);
    float w=(noise(vec2(q.x*14.,q.y*3.-t*3.))-.5)*.012;
    vec3 c0=texture2D(img,area.xy+clamp(vec2(q.x+w,q.y-p0*len+len*.5),0.,1.)*area.zw).rgb;
    vec3 c1=texture2D(img,area.xy+clamp(vec2(q.x-w,q.y-p1*len+len*.5),0.,1.)*area.zw).rgb;
    c=mix(c0,c1,k);
    // Blätter, Stämme und Felsen vor dem Wasser bleiben stehen (und tauchen auch nicht verschoben auf)
    vec3 b0=texture2D(img,uv).rgb;
    float leaf=smoothstep(.02,.09,max(b0.g-max(b0.r,b0.b),c.g-max(c.r,c.b)));
    float still=max(leaf,1.-smoothstep(.13,.24,dot(b0,vec3(.3,.5,.2))));
    c=mix(c,b0,still);
    float lum=dot(c,vec3(.3,.5,.2)), wet=smoothstep(.22,.55,lum)*(1.-still)*smoothstep(.04,.20,q.y)*smoothstep(.97,.80,q.y);
    float st=noise(vec2(q.x*70.,q.y*5.-t*7.5))*.6+noise(vec2(q.x*130.,q.y*9.-t*11.))*.4;
    c*=1.+wet*(st-.5)*.75; c+=wet*smoothstep(.72,.95,st)*.16;
    a=box(q,vec2(.10,.05));
    // Gischt am Fuß
    vec2 m=(uv-(area.xy+area.zw*vec2(.5,.97)))*vec2(aspect,1.)/vec2(area.z*aspect*.75,area.w*.17);
    float mist=pow(max(0.,1.-length(m)),1.6)*(.25+.75*fbm(vec2(uv.x*aspect*22.+t*.25,uv.y*22.+t*.9)))*.55*smoothstep(1.,.9,v.y);
    float all=a+mist*(1.-a);
    c=mix(c,vec3(.80,.93,.98),mist*a); c=(c*a+vec3(.80,.93,.98)*mist*(1.-a))/max(all,1e-4); a=all;
#endif
  gl_FragColor=vec4(clamp(c,0.,1.)*a,a);
#endif
}`;

class MotionPainter {
  readonly canvas = document.createElement("canvas");
  private readonly gl: WebGLRenderingContext;
  /** Ein kleines Programm je Effekt, erst bei Bedarf übersetzt (ein großes für alle hielte das Bild spürbar an). */
  private readonly programs = new Map<MotionSpot["kind"], WebGLProgram>();
  private program: WebGLProgram | null = null;
  private shown = "";
  private paintedAt = -Infinity;
  private readonly guard = new QualityGuard(SLOW_MS);
  /** Zählt gezeichnete Bilder – die 3D-Arena lädt ihre Textur nur bei einem neuen. */
  version = 0;

  constructor() {
    const gl = this.canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error("WebGL fehlt");
    this.gl = gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const)
      gl.texParameteri(gl.TEXTURE_2D, key, value);
  }

  private use(kind: MotionSpot["kind"]): void {
    const { gl } = this;
    let program = this.programs.get(kind);
    if (!program) {
      program = gl.createProgram()!;
      for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, `#define KIND ${KINDS.indexOf(kind)}\n${FRAGMENT}`]] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "Shader");
        gl.attachShader(program, shader);
      }
      gl.bindAttribLocation(program, 0, "p");
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "Programm");
      this.programs.set(kind, program);
    }
    gl.useProgram(program);
    this.program = program;
  }

  private uniform(name: string): WebGLUniformLocation | null {
    return this.gl.getUniformLocation(this.program!, name);
  }

  get lost(): boolean {
    return this.gl.isContextLost();
  }

  paint(image: HTMLImageElement, spot: MotionSpot, now: number): void {
    const { gl } = this;
    if (this.guard.frame(now)) this.shown = "";
    if (this.shown !== image.src) {
      this.shown = image.src;
      this.paintedAt = -Infinity;
      const w = spot.region[2] * image.naturalWidth;
      const h = spot.region[3] * image.naturalHeight;
      const k = Math.min(1, (MAX_SIDE * this.guard.scale) / Math.max(w, h));
      this.canvas.width = Math.round(w * k);
      this.canvas.height = Math.round(h * k);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      this.use(spot.kind);
      gl.uniform4fv(this.uniform("region"), spot.region);
      gl.uniform4fv(this.uniform("area"), spot.area);
      gl.uniform1f(this.uniform("slope"), spot.slope ?? 0);
      gl.uniform1f(this.uniform("aspect"), image.naturalWidth / image.naturalHeight);
    }
    if (now - this.paintedAt < STEP_MS && now >= this.paintedAt) return;
    this.paintedAt = now;
    gl.uniform1f(this.uniform("t"), (now / 1000) % 600);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.version++;
  }
}

let painter: MotionPainter | null = null;
let unavailable = false;

/** Bewegter Ausschnitt für dieses Raumbild oder `null` (Raum ohne Bewegung, Bild lädt noch, kein WebGL, ruhige Darstellung). */
export function roomMotion(key: number, image: HTMLImageElement, now: number, calm: boolean): { canvas: HTMLCanvasElement; region: Rect; version: number } | null {
  const spot = ROOM_MOTION[key];
  if (!spot || calm || unavailable || !image.complete || !image.naturalWidth) return null;
  try {
    if (painter?.lost) painter = null;
    painter ??= new MotionPainter();
    painter.paint(image, spot, now);
    return { canvas: painter.canvas, region: spot.region, version: painter.version };
  } catch (error) {
    unavailable = true; // Raum bleibt dann einfach ein stehendes Bild
    console.warn("Raumbewegung nicht verfügbar", error);
    return null;
  }
}
