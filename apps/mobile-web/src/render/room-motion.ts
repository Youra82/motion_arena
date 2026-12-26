import { QualityGuard } from "../arena/quality-guard";
/**
 * Bewegte Stellen in den Raumbildern: ein kleiner Shader. Feuer und Wasserfall verformen ihren kleinen Ausschnitt des
 * Fotos; große Flächen (Lava, Meer, Regen, Unterwasserlicht) bekommen nur bewegtes Licht darüber – das Foto
 * darunter bleibt dadurch scharf und Geländer, Palmen und Felsen stehen still. Das Ergebnis liegt als durchsichtige Leinwand über dem Raumbild und hinter den
 * Figuren – dieselbe Leinwand für gezeichnete Ansichten (drawImage) und die 3D-Arena (Textur).
 */
type Rect = [x: number, y: number, w: number, h: number];
export interface MotionSpot {
  kind: "fire" | "water" | "lava" | "sea" | "deep" | "leaves" | "rain" | "cloth" | "bag";
  /** Bewegter Bereich (Anteile des Raumbilds, von oben links). */
  area: Rect;
  /** Bereich der Leinwand: `area` plus Umgebung für Lichtschein bzw. Gischt. */
  region: Rect;
  /** Meer hinter schrägem Geländer: so viel tiefer liegt die Unterkante am rechten Bildrand. */
  slope?: number;
  /** Fenster nach draußen: dahinter schneit es (nur auf den kühlen Bildstellen – Rahmen, Möbel und Wände bleiben frei). */
  window?: Rect;
  /** Bereich mit Palmwedeln, die sich im leichten Wind wiegen (über dem Meer). */
  palms?: Rect;
  /** Längste Seite der Leinwand, falls der Ausschnitt fast das ganze Querbild umfasst. */
  side?: number;
  /** Bild mit leerem Hintergrund (oben) und ausgeschnittenen Tieren (darunter), aus scripts/ocean-animals.py. */
  sprites?: string;
}

/** Schlüssel wie in der 3D-Arena: Raumnummer = Querbild, negativ = Hochformat-Bild. */
export const ROOM_MOTION: Record<number, MotionSpot> = {
  12: { kind: "fire", area: [0.108, 0.565, 0.096, 0.135], region: [0, 0.17, 1, 0.83], window: [0.295, 0.17, 0.705, 0.56], side: 1600 },
  [-12]: { kind: "fire", area: [0.04, 0.452, 0.158, 0.076], region: [0, 0.19, 1, 0.61], window: [0.33, 0.19, 0.67, 0.355] },
  16: { kind: "water", area: [0.412, 0.07, 0.172, 0.6], region: [0.36, 0.05, 0.28, 0.66] },
  [-16]: { kind: "water", area: [0.45, 0.07, 0.25, 0.53], region: [0.36, 0.05, 0.44, 0.58] },
  5: { kind: "water", area: [0.585, 0.28, 0.1, 0.33], region: [0.56, 0.26, 0.15, 0.38] },
  [-5]: { kind: "water", area: [0.6, 0.205, 0.15, 0.3], region: [0.53, 0.2, 0.29, 0.34] },
  6: { kind: "leaves", area: [0, 0, 1, 0.6], region: [0, 0, 1, 0.74], side: 1600 },
  [-6]: { kind: "leaves", area: [0, 0, 1, 0.47], region: [0, 0, 1, 0.59], side: 1280 },
  8: { kind: "lava", area: [0, 0.05, 1, 0.58], region: [0, 0, 1, 0.66] },
  [-8]: { kind: "lava", area: [0, 0.02, 1, 0.57], region: [0, 0, 1, 0.62] },
  3: { kind: "sea", area: [0.17, 0.612, 0.8, 0.165], region: [0, 0, 1, 0.79], palms: [0, 0, 1, 0.52], side: 1600 },
  [-3]: { kind: "sea", area: [0, 0.454, 1, 0.135], region: [0, 0, 1, 0.6], palms: [0, 0, 1, 0.42], side: 1280 },
  // nur der vordere Boxsack; `area` = Sack samt Kette, aufgehängt in der Mitte der Oberkante
  18: { kind: "bag", area: [0.246, 0.05, 0.077, 0.675], region: [0.22, 0.03, 0.14, 0.74] },
  [-18]: { kind: "bag", area: [0.09, 0.125, 0.112, 0.462], region: [0.05, 0.1, 0.2, 0.52] },
  20: { kind: "sea", area: [0, 0.476, 1, 0.25], region: [0, 0.46, 1, 0.42], slope: 0.13 },
  [-20]: { kind: "sea", area: [0, 0.382, 1, 0.135], region: [0, 0.37, 1, 0.23], slope: 0.06 },
  // Fenster gibt es nur im Querbild; hochkant zeigt der Raum keine Außenwelt
  11: { kind: "rain", area: [0, 0.15, 0.335, 0.46], region: [0, 0.15, 0.335, 0.46] },
  13: { kind: "cloth", area: [0, 0, 1, 0.38], region: [0, 0, 1, 0.38], side: 1600 },
  [-13]: { kind: "cloth", area: [0.24, 0, 0.76, 0.2], region: [0.24, 0, 0.76, 0.2] },
  10: { kind: "deep", area: [0.07, 0, 0.8, 0.56], region: [0.07, 0, 0.8, 0.56], side: 1500, sprites: "arena/concepts/live/10-tiere.webp" },
  [-10]: { kind: "deep", area: [0, 0, 0.9, 0.42], region: [0, 0, 0.9, 0.42], side: 1200, sprites: "arena/concepts/hoch/10-tiere.webp" },
};
const KINDS: MotionSpot["kind"][] = ["fire", "water", "lava", "sea", "deep", "leaves", "rain", "cloth", "bag"];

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
varying vec2 v; uniform sampler2D img; uniform vec4 region, area, window; uniform float t, aspect, slope;
uniform sampler2D animals; uniform float swim;   // Sekunden seit dem Losschwimmen, < 0 = Bilder noch nicht geladen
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
  float low=window.y+window.w;
  if(window.z>0.&&uv.y<low){   // Palmwedel: jeder wiegt sich für sich, zum Stamm hin läuft die Bewegung aus
    float w=aspect<1.?max(smoothstep(.20,.10,uv.x),smoothstep(.46,.62,uv.x)):max(smoothstep(.54,.47,uv.x),smoothstep(.725,.78,uv.x));
    w*=smoothstep(low,low-.17,uv.y);
    vec2 n=vec2(uv.x*aspect,uv.y);
    float ph=noise(n*6.)*4.5+n.x*2.5, gust=.45+.75*noise(vec2(n.x*1.2-t*.2,t*.12));
    vec2 d=vec2(sin(t*.95+ph)+.35*sin(t*1.9+ph*1.8),.7*sin(t*1.15+ph*1.3))*.0023*gust*w;
    float a=smoothstep(0.,.05,w);
    return vec4(texture2D(img,clamp(uv+d*vec2(1./aspect,1.),0.,1.)).rgb*a,a);
  }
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
#elif KIND == 5
float green(vec2 uv){ vec3 c=texture2D(img,uv).rgb; return smoothstep(.0,.07,c.g-max(c.r*.92,c.b)); }
vec4 effect(vec2 uv, vec2 q, vec3 base){
  vec2 n=vec2(uv.x*aspect,uv.y);
  // Laub: jede Blattgruppe wiegt sich für sich, ruhige Böen ziehen durch; Stämme und Pfosten (nicht grün) stehen still
  vec2 s=vec2(.012/aspect,.012);
  float leafy=(green(uv)+green(uv+s*vec2(1.,.4))+green(uv+s*vec2(-1.,-.4))+green(uv+s*vec2(.4,-1.))+green(uv+s*vec2(-.4,1.)))/5.;
  float gust=.45+.75*noise(vec2(n.x*1.6-t*.22,t*.13));
  float ph=noise(n*7.)*6.3+n.x*3.;
  vec2 d=vec2(sin(t*1.15+ph)+.45*sin(t*2.1+ph*1.7),.45*sin(t*1.4+ph*1.3))*.0021*gust*leafy;
  float a=smoothstep(1.,.8,q.y);
  vec3 c=texture2D(img,clamp(uv+d*a*vec2(1./aspect,1.),0.,1.)).rgb;
  vec4 o=vec4(c*a,a);
  // vereinzelt segelnde Blätter
  for(int i=0;i<2;i++){ float k=float(i), size=13.-k*4.5;
    vec2 g=n*size; g.y-=t*(.36+k*.05); g.x-=t*.07;
    vec2 id=floor(g); float h=hash(id+k*17.+2.);
    float w=t*(.55+.35*h)+h*40.;
    vec2 e=fract(g)-vec2(.5+.22*sin(w),.5+.07*cos(w*2.));
    float an=.6*sin(w+1.1)+h*6.3; e=mat2(cos(an),-sin(an),sin(an),cos(an))*e;
    e.y/=.30+.22*abs(cos(w*.8+h*9.));                     // dreht sich beim Fallen
    float len=.085+.02*hash(id+7.), x=e.x/len;
    float leaf=smoothstep(1.,.78,length(vec2(x,e.y/len*(1.+.55*x))))*step(.87,h);
    float rib=1.-.22*smoothstep(.12,.0,abs(e.y/len));
    vec3 tint=mix(vec3(.40,.56,.13),vec3(.80,.74,.24),hash(id+3.))*rib*(.72+.28*k);
    float al=leaf*(.72+.2*k)*smoothstep(0.,.16,uv.y)*smoothstep(1.,.86,(uv.y-region.y)/region.w);
    o=vec4(tint*al+o.rgb*(1.-al),al+o.a*(1.-al)); }
  return o;
}
#elif KIND == 6
// Leichter Regen draußen: feine schräge Fäden, nur auf den blauen Fensterflächen (Rahmen, Säule und Geräte bleiben frei)
vec4 effect(vec2 uv, vec2 q, vec3 base){
  float glass=smoothstep(.02,.10,base.b-base.r)*smoothstep(.16,.30,base.b)*box(q,vec2(.001,.02));
  glass*=(1.-smoothstep(.045,.048,uv.x)*smoothstep(.099,.096,uv.x))*(1.-smoothstep(.298,.300,uv.x)*smoothstep(.3115,.3095,uv.x))*smoothstep(.0,.006,uv.y-.186-.458*uv.x); // Oberkante der Fenster
  float a=0.;
  for(int i=0;i<3;i++){ float k=float(i);
    vec2 g=vec2(uv.x*aspect+uv.y*.10,uv.y)*vec2(190.-k*45.,11.-k*2.);
    float row=floor(g.x); g.y-=t*(6.+k*1.6)*(.85+.3*hash(vec2(row,k)))-hash(vec2(row,k+4.))*9.;
    float h=hash(vec2(row,floor(g.y))+k*13.); vec2 e=fract(g);
    a+=step(.66,h)*smoothstep(.5,.15,abs(e.x-.5)*(2.6-k*.4))*smoothstep(0.,.55,e.y)*smoothstep(1.,.9,e.y)*(.15+k*.09); }
  return vec4(vec3(.80,.90,1.),1.)*min(a,.5)*glass;
}
#elif KIND == 7
float pin(vec2 uv, vec2 p){ return smoothstep(.0,.13,length((uv-p)*vec2(min(aspect,1.),1.))); }
// Zeltbahnen: heben und senken sich ruhig, an Pfosten und Seilen bleiben sie fest
vec4 effect(vec2 uv, vec2 q, vec3 base){
  float w;
  if(aspect<1.) w=smoothstep(.29,.50,uv.x)*smoothstep(-.03,.08,uv.y)*smoothstep(.195,.145,uv.y)*pin(uv,vec2(.86,.137));
  else {
    float left=smoothstep(.37,.27,uv.x)*smoothstep(.375,.32,uv.y)*pin(uv,vec2(.36,.175))*pin(uv,vec2(.245,.30))*pin(uv,vec2(.165,.32))*pin(uv,vec2(.025,.26));
    float right=smoothstep(.54,.66,uv.x)*smoothstep(.975,.90,uv.x)*smoothstep(.25,.19,uv.y)*smoothstep(-.05,.10,uv.y)*pin(uv,vec2(.873,.18));
    w=max(left,right); }
  vec2 n=vec2(uv.x*aspect,uv.y);
  float gust=.55+.7*noise(vec2(t*.17,3.+uv.x));
  float u=n.x*9.+n.y*5., wave=sin(u-t*1.25)+.4*sin(u*1.9-t*1.9+1.);
  vec2 d=vec2(.0016*cos(u*.8-t*1.1),.0042*wave)*w*gust;
  vec3 c=texture2D(img,clamp(uv+d,0.,1.)).rgb;
  // Falten fangen das Licht: nur auf dem Stoff (warm), nicht auf dem Himmel
  c*=1.+.10*w*gust*cos(u-t*1.25)*smoothstep(.10,.25,c.r-c.b)*smoothstep(.8,.55,c.r);
  float a=smoothstep(0.,.06,w);
  return vec4(c*a,a);
}
#elif KIND == 8
// Boxsack pendelt kaum merklich aus, als hätte gerade jemand trainiert
vec4 effect(vec2 uv, vec2 q, vec3 base){
  vec2 rel=uv-vec2(area.x+area.z*.5,area.y);
  float margin=aspect<1.?.022:.0095;
  float w=smoothstep(area.z*.5+margin,area.z*.5,abs(rel.x))*smoothstep(-.01,.01,rel.y)*smoothstep(area.w+.028,area.w+.002,rel.y);
  float th=.0095*sin(t*1.75)*(.65+.35*sin(t*.19));
  vec2 d=th*vec2(rel.y/aspect,-rel.x*aspect)*w;
  float a=smoothstep(0.,.08,w);
  return vec4(texture2D(img,uv+d).rgb*a,a);
}
#else
// Tier aus dem Bogen: Lage im Raumbild (at), Ausschnitt im Bogen (cell); der Schwanz schlägt, der Kopf bleibt ruhig
vec4 animal(vec2 uv, vec4 at, vec4 cell, float tail, float amp, float speed){
  vec2 s=(uv-at.xy)/at.zw;
  float k=tail>.5?smoothstep(.35,1.05,s.x):smoothstep(.60,-.05,s.x);
  s.y+=amp*k*sin(swim*speed-k*2.2)*min(swim*.5,1.);
  if(s.x<0.||s.x>1.||s.y<0.||s.y>1.) return vec4(0.);
  vec4 c=texture2D(animals,cell.xy+s*cell.zw); c.a*=box(s,vec2(.012)); return vec4(c.rgb*c.a,c.a);
}
vec4 over(vec4 a, vec4 b){ return a+b*(1.-a.a); }
// kleiner Fisch am Riff: pendelt mit seinem Stück Wasser um seinen Platz
vec3 drift(vec2 uv, vec2 p, float seed){
  float b=smoothstep(.028,.0,length((uv-p)*vec2(1.,1./aspect))), w=swim*(.5+.3*fract(seed*.37));
  return vec3(b*vec2(.0075*sin(w+seed),.0022*sin(w*1.7+seed*2.))*min(swim*.3,1.),smoothstep(0.,.08,b));
}
vec4 life(vec2 uv, inout vec3 base){
  if(swim<0.) return vec4(0.);
  bool tall=aspect<1.;
  vec4 home=tall?vec4(.34,.08,.54,.25):vec4(.52,.08,.28,.24), sheet=tall?vec4(0.,0.,1.,0.50996):vec4(0.,0.,1.,0.63457);
  vec3 d=vec3(0.);
  if(tall){ d+=drift(uv,vec2(.737,.258),1.)+drift(uv,vec2(.782,.286),2.)+drift(uv,vec2(.722,.305),3.)+drift(uv,vec2(.247,.3205),4.)
    +drift(uv,vec2(.407,.3045),5.)+drift(uv,vec2(.546,.345),6.)+drift(uv,vec2(.692,.333),7.)+drift(uv,vec2(.838,.336),8.); }
  vec2 u=uv-d.xy, h=(u-home.xy)/home.zw;
  float pm=box(h,vec2(.03,.05));
  vec3 c=mix(texture2D(img,u).rgb,texture2D(animals,sheet.xy+clamp(h,0.,1.)*sheet.zw).rgb,pm);
  float m=max(pm,min(d.z,1.)); vec4 o=vec4(c*m,m), f;
  if(tall){
    float x=.893-mod(.553+swim*.019,1.48);
    f=animal(uv,vec4(x,.09+(.34-x)*.03+.006*sin(swim*.4),.54,.24),vec4(0.,0.50996,1.,1.-0.50996),1.,.055,1.25)*smoothstep(.893,.890,uv.x);
    o=over(f,o);
  } else {
    float x1=.042+mod(.513+swim*.0115,.90), x2=.017+mod(.638+swim*.0155,.97), sink=smoothstep(0.,16.,swim); // tiefer: quer am Handy fehlt der obere Bildrand
    vec4 g=animal(uv,vec4(x1,.16+.17*sink+.012*sin(swim*.33),.09,.12),vec4(0.00310,0.63895,0.32093,0.31729),0.,.07,3.1);
    f=animal(uv,vec4(x2,.125+.175*sink+.016*sin(swim*.27),.115,.135),vec4(0.33333,0.63895,0.41085,0.35667),0.,.06,2.6);
    f=over(f,g)*smoothstep(.132,.134,uv.x)*smoothstep(.868,.866,uv.x);
    o=over(f,o);
  }
  base=o.rgb+base*(1.-o.a);
  return o;
}
vec4 effect(vec2 uv, vec2 q, vec3 base){
  vec4 scene=life(uv,base);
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
  o=vec4(mix(o.rgb,vec3(.85,.98,1.)*max(o.a,e),step(o.a,e)),max(o.a,e));
  return over(o,scene);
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
    // Ruhiger Schneefall draußen vor den Fenstern
    vec2 f=(uv-window.xy)/max(window.zw,vec2(1e-4));
    if(window.z>0.&&f.x>0.&&f.x<1.&&f.y>0.&&f.y<1.){
      vec3 b=texture2D(img,uv).rgb; float snow=0.;
      for(int i=0;i<3;i++){ float k=float(i), size=74.-k*18.;  // hinten fein und langsam, vorne größer
        vec2 g=vec2(uv.x*aspect,uv.y)*size; g.y-=t*(1.25+k*.3); g.x+=sin(t*.3+k*2.+uv.y*5.)*.6-t*.1;
        vec2 id=floor(g); float h=hash(id+k*31.);
        vec2 e=fract(g)-vec2(.25+.5*hash(id+5.+k),.25+.5*hash(id+9.+k)); e.x+=sin(t*.9+h*30.)*.08;
        float r=.08+.07*hash(id+13.+k);
        snow=max(snow,step(.5,h)*smoothstep(r,r*.2,length(e))*(.5+k*.17)); }
      snow*=smoothstep(-.04,.06,b.b-b.r)*smoothstep(.10,.22,max(b.b,b.g))*smoothstep(1.,.93,f.y);
      float mix_=a+snow*(1.-a);
      c=(c*a+vec3(.95,.98,1.)*snow*(1.-a))/max(mix_,1e-4); a=mix_;
    }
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
  /** Tiere eines Raums; `since` = Zeitpunkt, ab dem sie schwimmen. */
  private animals: { src: string; image: HTMLImageElement; since: number | null } | null = null;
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
    this.newTexture();
  }

  private animalTexture: WebGLTexture | null = null;

  private newTexture(): WebGLTexture {
    const { gl } = this;
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const)
      gl.texParameteri(gl.TEXTURE_2D, key, value);
    return texture;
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

  /** Sekunden seit dem Losschwimmen; −1, solange das Tierbild noch lädt (dann bleibt das Foto, wie es ist). */
  private swimTime(src: string, now: number): number {
    const { gl } = this;
    if (this.animals?.src !== src) {
      const image = new Image();
      image.src = import.meta.env.BASE_URL + src;
      this.animals = { src, image, since: null };
    }
    const a = this.animals;
    if (a.since === null) {
      if (!a.image.complete || !a.image.naturalWidth) return -1;
      gl.activeTexture(gl.TEXTURE1);
      this.animalTexture ??= this.newTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.animalTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, a.image);
      gl.activeTexture(gl.TEXTURE0);
      a.since = now;
    }
    gl.uniform1i(this.uniform("animals"), 1);
    return Math.max(0, now - a.since) / 1000;
  }

  paint(image: HTMLImageElement, spot: MotionSpot, now: number): void {
    const { gl } = this;
    if (this.guard.frame(now)) this.shown = "";
    if (this.shown !== image.src) {
      this.shown = image.src;
      this.paintedAt = -Infinity;
      const w = spot.region[2] * image.naturalWidth;
      const h = spot.region[3] * image.naturalHeight;
      const k = Math.min(1, ((spot.side ?? MAX_SIDE) * this.guard.scale) / Math.max(w, h));
      this.canvas.width = Math.round(w * k);
      this.canvas.height = Math.round(h * k);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      this.use(spot.kind);
      gl.uniform4fv(this.uniform("region"), spot.region);
      gl.uniform4fv(this.uniform("area"), spot.area);
      gl.uniform4fv(this.uniform("window"), spot.window ?? spot.palms ?? [0, 0, 0, 0]);
      gl.uniform1f(this.uniform("slope"), spot.slope ?? 0);
      gl.uniform1f(this.uniform("aspect"), image.naturalWidth / image.naturalHeight);
    }
    if (now - this.paintedAt < STEP_MS && now >= this.paintedAt) return;
    this.paintedAt = now;
    if (spot.sprites) gl.uniform1f(this.uniform("swim"), this.swimTime(spot.sprites, now));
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
