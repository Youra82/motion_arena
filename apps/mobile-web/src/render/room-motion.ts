/**
 * Bewegte Stellen in den Raumbildern (Kaminfeuer, Wasserfall): ein kleiner Shader verformt nur diesen Ausschnitt des
 * Fotos, der Rest bleibt stehen. Das Ergebnis liegt als durchsichtige Leinwand über dem Raumbild und hinter den
 * Figuren – dieselbe Leinwand für gezeichnete Ansichten (drawImage) und die 3D-Arena (Textur).
 */
type Rect = [x: number, y: number, w: number, h: number];
export interface MotionSpot {
  kind: "fire" | "water";
  /** Bewegter Bereich (Anteile des Raumbilds, von oben links). */
  area: Rect;
  /** Bereich der Leinwand: `area` plus Umgebung für Lichtschein bzw. Gischt. */
  region: Rect;
}

/** Schlüssel wie in der 3D-Arena: Raumnummer = Querbild, negativ = Hochformat-Bild. */
export const ROOM_MOTION: Record<number, MotionSpot> = {
  12: { kind: "fire", area: [0.108, 0.565, 0.096, 0.135], region: [0, 0.42, 0.44, 0.58] },
  [-12]: { kind: "fire", area: [0.04, 0.452, 0.158, 0.076], region: [0, 0.36, 0.72, 0.44] },
  16: { kind: "water", area: [0.412, 0.07, 0.172, 0.6], region: [0.36, 0.05, 0.28, 0.66] },
  [-16]: { kind: "water", area: [0.45, 0.07, 0.25, 0.53], region: [0.36, 0.05, 0.44, 0.58] },
};

/** Neues Bild höchstens alle … ms (rund 24/s reichen für Feuer und Wasser und schonen den Akku). */
const STEP_MS = 40;
const MAX_SIDE = 512;

const VERTEX = `attribute vec2 p; varying vec2 v; void main(){ v=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.); }`;
const FRAGMENT = `precision highp float;
varying vec2 v; uniform sampler2D img; uniform vec4 region, area; uniform float t, fire, aspect;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return noise(p)*.55+noise(p*2.1+7.)*.3+noise(p*4.3+3.)*.15; }
float box(vec2 q, vec2 e){ vec2 a=smoothstep(vec2(0.),e,q)*smoothstep(vec2(0.),e,1.-q); return a.x*a.y; }
void main(){
  vec2 uv=region.xy+v*region.zw;
  vec2 q=(uv-area.xy)/area.zw;            // 0..1 im bewegten Bereich, y nach unten
  float shape=area.z*aspect/area.w;       // Breite/Höhe des Bereichs im Bild
  vec3 c; float a;
  if(fire>.5){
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
  } else {
    // Fließen: zwei versetzte Verschiebungen desselben Bilds, weich überblendet – ohne sichtbare Naht
    float sp=1.2, p0=fract(t*sp), p1=fract(t*sp+.5), k=abs(1.-2.*p0), len=.15;
    float w=(noise(vec2(q.x*14.,q.y*3.-t*3.))-.5)*.012;
    vec3 c0=texture2D(img,area.xy+clamp(vec2(q.x+w,q.y-p0*len+len*.5),0.,1.)*area.zw).rgb;
    vec3 c1=texture2D(img,area.xy+clamp(vec2(q.x-w,q.y-p1*len+len*.5),0.,1.)*area.zw).rgb;
    c=mix(c0,c1,k);
    float lum=dot(c,vec3(.3,.5,.2)), wet=smoothstep(.22,.55,lum);
    float st=noise(vec2(q.x*70.,q.y*5.-t*7.5))*.6+noise(vec2(q.x*130.,q.y*9.-t*11.))*.4;
    c*=1.+wet*(st-.5)*.75; c+=wet*smoothstep(.72,.95,st)*.16;
    a=box(q,vec2(.10,.05));
    // Gischt am Fuß
    vec2 m=(uv-(area.xy+area.zw*vec2(.5,.97)))*vec2(aspect,1.)/(area.w*vec2(.42,.17));
    float mist=pow(max(0.,1.-length(m)),1.6)*(.25+.75*fbm(vec2(uv.x*aspect*22.+t*.25,uv.y*22.+t*.9)))*.55*smoothstep(1.,.9,v.y);
    float all=a+mist*(1.-a);
    c=mix(c,vec3(.80,.93,.98),mist*a); c=(c*a+vec3(.80,.93,.98)*mist*(1.-a))/max(all,1e-4); a=all;
  }
  gl_FragColor=vec4(clamp(c,0.,1.)*a,a);
}`;

class MotionPainter {
  readonly canvas = document.createElement("canvas");
  private readonly gl: WebGLRenderingContext;
  private readonly uniform: (name: string) => WebGLUniformLocation | null;
  private shown = "";
  private paintedAt = -Infinity;
  /** Zählt gezeichnete Bilder – die 3D-Arena lädt ihre Textur nur bei einem neuen. */
  version = 0;

  constructor() {
    const gl = this.canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error("WebGL fehlt");
    this.gl = gl;
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "Shader");
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "Programm");
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(gl.getAttribLocation(program, "p"));
    gl.vertexAttribPointer(gl.getAttribLocation(program, "p"), 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const)
      gl.texParameteri(gl.TEXTURE_2D, key, value);
    this.uniform = (name) => gl.getUniformLocation(program, name);
  }

  get lost(): boolean {
    return this.gl.isContextLost();
  }

  paint(image: HTMLImageElement, spot: MotionSpot, now: number): void {
    const { gl } = this;
    if (this.shown !== image.src) {
      this.shown = image.src;
      this.paintedAt = -Infinity;
      const w = spot.region[2] * image.naturalWidth;
      const h = spot.region[3] * image.naturalHeight;
      const k = Math.min(1, MAX_SIDE / Math.max(w, h));
      this.canvas.width = Math.round(w * k);
      this.canvas.height = Math.round(h * k);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      gl.uniform4fv(this.uniform("region"), spot.region);
      gl.uniform4fv(this.uniform("area"), spot.area);
      gl.uniform1f(this.uniform("fire"), spot.kind === "fire" ? 1 : 0);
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
