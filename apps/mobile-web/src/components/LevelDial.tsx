import { useRef, useState } from "react";
import { useEased } from "./use-eased";

/** Farbe je Stufe: von Türkis (leicht) über Grün und Gelb nach Rot (schwer). */
export function levelHue(level: number, max: number): number {
  return Math.round(176 - ((level - 1) / Math.max(1, max - 1)) * 172);
}

const SWEEP = 270; // Drehbereich wie bei einem Lautstärkeknopf: 1 links unten, höchste Stufe rechts unten
const START = -SWEEP / 2; // Grad ab 12 Uhr, im Uhrzeigersinn
const R = 74;
const C = 100;

function point(deg: number, r: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
}

function arcPath(fromDeg: number, toDeg: number, r: number): string {
  const [x1, y1] = point(fromDeg, r);
  const [x2, y2] = point(toDeg, r);
  const large = toDeg - fromDeg > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
}

/**
 * Stufe 1–10 als analoger Drehregler (gleiches Aussehen wie der Pausen-Regler): Der Knopf folgt dem Finger stufenlos,
 * beim Loslassen gleitet er weich auf die nächste Stufe; „−“/„+“ gleiten ebenso; per Tastatur mit den Pfeiltasten.
 * Der Regler steht mitten auf einer Seite zum Blättern: Mit dem Finger dreht nur der Knopf selbst, Antippen einer Zahl
 * wählt sie, Wischen über den Rest blättert weiter (sonst würde sich die Stufe beim Blättern verstellen).
 */
export function LevelDial({ value, names, onChange, recommended = null }: { value: number; names: string[]; onChange: (level: number) => void; /** Empfehlung aus dem Körper-Check: heller Bogen am Rand */ recommended?: number | null }) {
  const max = names.length;
  const svg = useRef<SVGSVGElement>(null);
  const last = useRef(value);
  last.current = value;
  const angleOf = (level: number) => START + ((level - 1) / (max - 1)) * SWEEP;
  // Winkel unter dem Finger während des Drehens (stufenlos), sonst null
  const [drag, setDrag] = useState<number | null>(null);
  const dragRef = useRef<number | null>(null);

  const pick = (clientX: number, clientY: number) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r) return;
    const x = clientX - (r.left + r.width / 2);
    const y = clientY - (r.top + r.height / 2);
    let deg = (Math.atan2(x, -y) * 180) / Math.PI; // 0 = oben, positiv im Uhrzeigersinn
    // unten zwischen 1 und 10 liegt kein Wert: dort am nächstgelegenen Ende bleiben, nicht springen
    if (Math.abs(deg) > SWEEP / 2) deg = (dragRef.current ?? angleOf(last.current)) > 0 ? START + SWEEP : START;
    deg = Math.max(START, Math.min(START + SWEEP, deg));
    dragRef.current = deg;
    setDrag(deg);
    const level = Math.max(1, Math.min(max, Math.round(((deg - START) / SWEEP) * (max - 1)) + 1));
    if (level !== last.current) {
      last.current = level;
      onChange(level);
    }
  };
  const end = () => {
    dragRef.current = null;
    setDrag(null);
  };

  // angezeigter Winkel: beim Ziehen direkt am Finger, sonst weich zur gewählten Stufe
  const shown = useEased(drag ?? angleOf(value), drag === null ? 0.16 : 0.6);
  const shownLevel = 1 + ((shown - START) / SWEEP) * (max - 1); // stufenlos, z. B. 6,4
  const hue = levelHue(value, max);
  const color = `hsl(${hue} 68% 58%)`;
  const knobColor = `hsl(${levelHue(Math.max(1, shownLevel), max)} 68% 58%)`;
  const [kx, ky] = point(shown, R);
  const name = (names[value - 1] ?? "").replace(/^./, (c) => c.toUpperCase());

  return (
    <div className="nx-dial">
      <div
        className="nx-dial-face"
        onMouseDown={(e) => e.preventDefault()} // kein Fokusrahmen nach dem Antippen
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse" && !(e.target as Element).closest(".nx-dial-grip")) return;
          e.preventDefault(); // kein Fokusrahmen/keine Textauswahl beim Drehen mit dem Finger
          e.currentTarget.setPointerCapture?.(e.pointerId);
          dragRef.current = null;
          pick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => dragRef.current !== null && pick(e.clientX, e.clientY)}
        onPointerUp={end}
        onPointerCancel={end}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          // Mitte (Zahl und Name) ist keine Stufe
          if (Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < r.width * 0.2) return;
          pick(e.clientX, e.clientY);
          end();
        }}
      >
        <svg
          ref={svg}
          viewBox="0 0 200 200"
          role="slider"
          tabIndex={0}
          aria-label="Stufe wählen"
          aria-valuemin={1}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-valuetext={`Stufe ${value} – ${names[value - 1] ?? ""}${recommended === value ? ", empfohlen" : ""}`}
          onKeyDown={(e) => {
            const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
            if (!d) return;
            e.preventDefault();
            onChange(Math.max(1, Math.min(max, value + d)));
          }}
        >
          <defs>
            <radialGradient id="nx-level-face" cx="50%" cy="40%" r="60%">
              <stop offset="0" stopColor="#24393f" />
              <stop offset="1" stopColor="#14232a" />
            </radialGradient>
          </defs>
          <circle cx={C} cy={C} r={96} fill="url(#nx-level-face)" stroke="rgba(244,242,236,0.12)" />
          {/* Striche und Zahlen je Stufe, bis zur gewählten in ihrer Farbe */}
          {names.map((_, i) => {
            const level = i + 1;
            const deg = angleOf(level);
            const [x1, y1] = point(deg, 87);
            const [x2, y2] = point(deg, 94);
            const [tx, ty] = point(deg, 55);
            const on = deg <= shown + 0.5;
            const c = `hsl(${levelHue(level, max)} 68% 58%)`;
            return (
              <g key={level}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={on ? c : "rgba(244,242,236,0.28)"} strokeWidth={2.2} strokeLinecap="round" />
                <text x={tx} y={ty + 4} textAnchor="middle" className={`nx-dial-label${level === value ? " cur" : ""}`} style={level === value ? { fill: c } : undefined}>
                  {level}
                </text>
              </g>
            );
          })}
          {recommended !== null && (
            <path className="nx-dial-rec" d={arcPath(Math.max(START, angleOf(recommended) - 11), Math.min(START + SWEEP, angleOf(recommended) + 11), 90.5)} data-level={recommended} />
          )}
          <path d={arcPath(START, START + SWEEP, R)} fill="none" stroke="rgba(244,242,236,0.1)" strokeWidth={12} strokeLinecap="round" />
          {/* gefüllter Bogen als Farbverlauf: jedes Teilstück in der Farbe seiner Stufe */}
          {Array.from({ length: max - 1 }, (_, i) => {
            const from = angleOf(i + 1);
            const to = Math.min(angleOf(i + 2), shown);
            if (to <= from + 0.01) return null;
            return <path key={i} d={arcPath(from, to, R)} fill="none" stroke={`hsl(${levelHue(i + 1.5, max)} 68% 58%)`} strokeWidth={12} strokeLinecap="round" />;
          })}
          {shown <= START + 0.5 && <circle cx={kx} cy={ky} r={6} fill={knobColor} />}
          <circle cx={kx} cy={ky} r={13} fill="#f4f2ec" stroke={knobColor} strokeWidth={3} className="nx-dial-knob" />
          <text x={C} y={C + 6} textAnchor="middle" className="nx-dial-value" style={{ fill: color }}>
            {value}
          </text>
          <text x={C} y={C + 26} textAnchor="middle" className="nx-dial-unit">
            {name}
          </text>
        </svg>
        <span className="nx-dial-grip" aria-hidden="true" style={{ left: `${kx / 2}%`, top: `${ky / 2}%` }} />
      </div>
      <div className="nx-dial-fine">
        <button type="button" aria-label="Eine Stufe leichter" disabled={value <= 1} onClick={() => onChange(value - 1)}>
          −
        </button>
        <span className="nx-dial-caption">
          Stufe {value} von {max}
        </span>
        <button type="button" aria-label="Eine Stufe schwerer" disabled={value >= max} onClick={() => onChange(value + 1)}>
          +
        </button>
      </div>
    </div>
  );
}
