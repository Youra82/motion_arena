import { useId, useRef, useState } from "react";
import { useEased } from "./use-eased";
import { tr, trn } from "../i18n";

export const REST_MIN = 5;
export const REST_MAX = 120;
const R = 74; // Radius der Skala
const C = 100; // Mitte (viewBox 200×200)

/** Skala eines Drehreglers: eine volle Umdrehung = `max`. */
interface Scale {
  max: number;
  /** kurze Striche alle `tick`, lange alle `major` */
  tick: number;
  major: number;
  /** Beschriftung am Zifferblatt (Wert → Text) */
  labels: Array<[number, string]>;
  /** Zahl und Einheit in der Mitte */
  center: (v: number) => [string, string];
  /** Wert für Bildschirmleser */
  text: (v: number) => string;
  /** Feinstell-Knöpfe: sichtbarer Text und Beschriftung für Bildschirmleser */
  fine: (d: 1 | -1, what: string) => [string, string];
}

/** Zeit lesbar: „45 s“, „1 min“, „1:30 min“. */
export const fmtTime = (s: number) => (s < 60 ? tr("{n} s", { n: s }) : s % 60 ? tr("{floor}:{padStart} min", { floor: Math.floor(s / 60), padStart: String(s % 60).padStart(2, "0") }) : tr("{x} min", { x: s / 60 }));

/** Zeit: eine Umdrehung = 2 Minuten (Pause wie Übungszeit), Striche alle 5 s, lange alle 15 s. */
const TIME: Scale = {
  max: 120,
  tick: 5,
  major: 15,
  labels: [[30, tr("{n} s", { n: 30 })], [60, tr("{x} min", { x: 1 })], [90, "1:30"]],
  center: (v) => [v < 60 ? String(v) : v % 60 ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}` : String(v / 60), v < 60 ? tr("Sekunden") : v === 60 ? tr("Minute") : tr("Minuten")],
  text: fmtTime,
  fine: (d, what) => [`${d < 0 ? "−" : "+"}${tr("{n} s", { n: 1 })}`, d < 0 ? tr("{what} 1 Sekunde kürzer", { what }) : tr("{what} 1 Sekunde länger", { what })],
};

/** Wiederholungen: eine Umdrehung = 40, Striche je Wiederholung, lange alle 5. */
export const REPS_MAX = 40;
const REPS: Scale = {
  max: REPS_MAX,
  tick: 1,
  major: 5,
  labels: [[10, "10"], [20, "20"], [30, "30"]],
  center: (v) => [String(v), trn(v, "Wiederholung", "Wiederholungen")],
  text: (v) => `${v} ${trn(v, "Wiederholung", "Wiederholungen")}`,
  fine: (d, what) => [d < 0 ? "−1" : "+1", d < 0 ? tr("{what}: eine weniger", { what }) : tr("{what}: eine mehr", { what })],
};

/** Punkt auf dem Kreis für einen Winkel (Grad ab 12 Uhr, im Uhrzeigersinn). */
function point(deg: number, r: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
}

/** Pausenlänge zwischen den Sätzen: 5 s bis 2 min. */
export function RestDial({ value, onChange }: { value: number; onChange: (sec: number) => void }) {
  return <TimeDial value={value} onChange={onChange} min={REST_MIN} label={tr("Pause zwischen den Sätzen")} what={tr("Pause")} />;
}

interface DialProps {
  value: number;
  onChange: (v: number) => void;
  min: number;
  label: string;
  what: string;
}

/** Zeit als Drehregler: jede Sekunde von `min` bis 2 min. */
export function TimeDial(p: DialProps) {
  return <Dial {...p} scale={TIME} />;
}

/** Wiederholungen je Satz als Drehregler: von `min` bis 40. */
export function RepsDial(p: DialProps) {
  return <Dial {...p} scale={REPS} />;
}

/**
 * Analoger Drehregler (wie eine Küchenuhr): Der Knopf folgt dem Finger stufenlos, beim Loslassen gleitet er auf den
 * vollen Wert. „−1“/„+1“ zum Feinstellen. Per Tastatur: Pfeile ±1, Bild auf/ab ±10.
 */
function Dial({ value: raw, onChange, min: MIN, label, what, scale }: DialProps & { scale: Scale }) {
  const MAX = scale.max;
  const DEG = 360 / MAX;
  const value = Math.max(MIN, Math.min(MAX, raw));
  const uid = useId().replace(/:/g, "");
  const svg = useRef<SVGSVGElement>(null);
  const last = useRef(value);
  last.current = value;
  // Winkel unter dem Finger während des Drehens (stufenlos), sonst null
  const [drag, setDrag] = useState<number | null>(null);
  const dragRef = useRef<number | null>(null);

  const pick = (clientX: number, clientY: number) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r) return;
    let deg = (Math.atan2(clientX - (r.left + r.width / 2), -(clientY - (r.top + r.height / 2))) * 180) / Math.PI;
    if (deg < 0) deg += 360;
    // über die 12-Uhr-Stelle hinaus nicht springen: oben bleibt es beim Höchstwert bzw. beim Minimum
    const prev = dragRef.current ?? last.current * DEG;
    if (prev > 270 && deg < 90) deg = 360;
    else if (prev < 90 && deg > 270) deg = 0;
    deg = Math.max(MIN * DEG, Math.min(360, deg));
    dragRef.current = deg;
    setDrag(deg);
    const v = Math.max(MIN, Math.min(MAX, Math.round(deg / DEG)));
    if (v !== last.current) {
      last.current = v;
      onChange(v);
    }
  };
  const end = () => {
    dragRef.current = null;
    setDrag(null);
  };

  // angezeigter Winkel: beim Ziehen direkt am Finger, sonst weich zum eingestellten Wert
  const shown = useEased(drag ?? value * DEG, drag === null ? 0.16 : 0.6);
  const [kx, ky] = point(shown, R);
  const arc =
    shown >= 359.9
      ? `M ${C} ${C - R} A ${R} ${R} 0 1 1 ${C - 0.01} ${C - R}`
      : `M ${C} ${C - R} A ${R} ${R} 0 ${shown > 180 ? 1 : 0} 1 ${kx} ${ky}`;
  const [big, unit] = scale.center(value);
  const [minus, minusLabel] = scale.fine(-1, what);
  const [plus, plusLabel] = scale.fine(1, what);

  return (
    <div className="nx-dial">
      <svg
        ref={svg}
        viewBox="0 0 200 200"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        aria-valuenow={value}
        aria-valuetext={scale.text(value)}
        onPointerDown={(e) => {
          e.preventDefault(); // kein Fokusrahmen/keine Textauswahl beim Drehen mit dem Finger
          (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
          dragRef.current = null;
          pick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => dragRef.current !== null && pick(e.clientX, e.clientY)}
        onPointerUp={end}
        onPointerCancel={end}
        onKeyDown={(e) => {
          const d =
            e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : e.key === "PageUp" ? 10 : e.key === "PageDown" ? -10 : 0;
          if (!d) return;
          e.preventDefault();
          onChange(Math.max(MIN, Math.min(MAX, value + d)));
        }}
      >
        <defs>
          <linearGradient id={`${uid}-arc`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--primary-soft)" />
            <stop offset="1" stopColor="var(--primary)" />
          </linearGradient>
          <radialGradient id={`${uid}-face`} cx="50%" cy="40%" r="60%">
            <stop offset="0" stopColor="var(--surface-raised)" />
            <stop offset="1" stopColor="var(--bg)" />
          </radialGradient>
        </defs>
        {/* Zifferblatt */}
        <circle cx={C} cy={C} r={96} fill={`url(#${uid}-face)`} stroke="rgba(244,242,236,0.12)" />
        {/* kurze und lange Striche – leuchten, sobald der Bogen sie erreicht */}
        {Array.from({ length: MAX / scale.tick }, (_, i) => {
          const s = i * scale.tick;
          const major = s % scale.major === 0;
          const [x1, y1] = point(s * DEG, major ? 88 : 90);
          const [x2, y2] = point(s * DEG, 94);
          const lit = s > 0 && s * DEG <= shown + 0.5;
          return <line key={s} x1={x1} y1={y1} x2={x2} y2={y2} stroke={lit ? "var(--primary)" : "rgba(244,242,236,0.28)"} strokeWidth={major ? 2.2 : 1.2} strokeLinecap="round" />;
        })}
        {/* Beschriftung wie auf einer Uhr */}
        {scale.labels.map(([s, t]) => {
          const [x, y] = point(s * DEG, 54);
          return (
            <text key={s} x={x} y={y + 4} textAnchor="middle" className="nx-dial-label">
              {t}
            </text>
          );
        })}
        {/* Spur und gefüllter Bogen */}
        <circle cx={C} cy={C} r={R} fill="none" stroke="rgba(244,242,236,0.1)" strokeWidth={12} />
        <path d={arc} fill="none" stroke={`url(#${uid}-arc)`} strokeWidth={12} strokeLinecap="round" />
        {/* Drehknopf */}
        <circle cx={kx} cy={ky} r={13} fill="#f4f2ec" stroke="var(--primary)" strokeWidth={3} className="nx-dial-knob" />
        {/* Wert in der Mitte */}
        <text x={C} y={C + 4} textAnchor="middle" className="nx-dial-value">
          {big}
        </text>
        <text x={C} y={C + 24} textAnchor="middle" className="nx-dial-unit">
          {unit}
        </text>
      </svg>
      <div className="nx-dial-fine">
        <button type="button" aria-label={minusLabel} disabled={value <= MIN} onClick={() => onChange(Math.max(MIN, value - 1))}>
          {minus}
        </button>
        <span className="nx-dial-caption">{label}</span>
        <button type="button" aria-label={plusLabel} disabled={value >= MAX} onClick={() => onChange(Math.min(MAX, value + 1))}>
          {plus}
        </button>
      </div>
    </div>
  );
}
