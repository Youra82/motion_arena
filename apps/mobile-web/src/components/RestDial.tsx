import { useId, useRef, useState } from "react";
import { useEased } from "./use-eased";

export const REST_MIN = 5;
export const REST_MAX = 120;
/** Eine volle Umdrehung = 2 Minuten (Pause wie Übungszeit). */
const MAX = 120;
const MAJOR = 15; // lange Striche alle 15 s
const R = 74; // Radius der Skala
const C = 100; // Mitte (viewBox 200×200)
const DEG_PER_SEC = 360 / MAX;

const fmt = (s: number) => (s < 60 ? `${s} s` : s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} min` : `${s / 60} min`);

/** Punkt auf dem Kreis für einen Winkel (Grad ab 12 Uhr, im Uhrzeigersinn). */
function point(deg: number, r: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
}

/** Pausenlänge zwischen den Sätzen: 5 s bis 2 min. */
export function RestDial({ value, onChange }: { value: number; onChange: (sec: number) => void }) {
  return <TimeDial value={value} onChange={onChange} min={REST_MIN} label="Pause zwischen den Sätzen" what="Pause" />;
}

/**
 * Zeit als analoger Drehregler (wie eine Küchenuhr): Der Knopf folgt dem Finger stufenlos, beim Loslassen gleitet er
 * auf die volle Sekunde. Jede Sekunde von `min` bis 2 min; „−1 s“/„+1 s“ zum Feinstellen.
 * Per Tastatur: Pfeile ±1 s, Bild auf/ab ±10 s.
 */
export function TimeDial({ value: raw, onChange, min: MIN, label, what }: { value: number; onChange: (sec: number) => void; min: number; label: string; what: string }) {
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
    // über die 12-Uhr-Stelle hinaus nicht springen: oben bleibt es bei 2 min bzw. beim Minimum
    const prev = dragRef.current ?? last.current * DEG_PER_SEC;
    if (prev > 270 && deg < 90) deg = 360;
    else if (prev < 90 && deg > 270) deg = 0;
    deg = Math.max(MIN * DEG_PER_SEC, Math.min(360, deg));
    dragRef.current = deg;
    setDrag(deg);
    const sec = Math.max(MIN, Math.min(MAX, Math.round(deg / DEG_PER_SEC)));
    if (sec !== last.current) {
      last.current = sec;
      onChange(sec);
    }
  };
  const end = () => {
    dragRef.current = null;
    setDrag(null);
  };

  // angezeigter Winkel: beim Ziehen direkt am Finger, sonst weich zur eingestellten Sekunde
  const shown = useEased(drag ?? value * DEG_PER_SEC, drag === null ? 0.16 : 0.6);
  const [kx, ky] = point(shown, R);
  const arc =
    shown >= 359.9
      ? `M ${C} ${C - R} A ${R} ${R} 0 1 1 ${C - 0.01} ${C - R}`
      : `M ${C} ${C - R} A ${R} ${R} 0 ${shown > 180 ? 1 : 0} 1 ${kx} ${ky}`;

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
        aria-valuetext={fmt(value)}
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
            <stop offset="0" stopColor="#47d4d0" />
            <stop offset="1" stopColor="#2fa8c8" />
          </linearGradient>
          <radialGradient id={`${uid}-face`} cx="50%" cy="40%" r="60%">
            <stop offset="0" stopColor="#24393f" />
            <stop offset="1" stopColor="#14232a" />
          </radialGradient>
        </defs>
        {/* Zifferblatt */}
        <circle cx={C} cy={C} r={96} fill={`url(#${uid}-face)`} stroke="rgba(244,242,236,0.12)" />
        {/* Striche alle 5 s, längere alle 15 s – leuchten, sobald der Bogen sie erreicht */}
        {Array.from({ length: MAX / 5 }, (_, i) => {
          const s = i * 5;
          const major = s % MAJOR === 0;
          const [x1, y1] = point(s * DEG_PER_SEC, major ? 88 : 90);
          const [x2, y2] = point(s * DEG_PER_SEC, 94);
          const lit = s > 0 && s * DEG_PER_SEC <= shown + 0.5;
          return <line key={s} x1={x1} y1={y1} x2={x2} y2={y2} stroke={lit ? "#47d4d0" : "rgba(244,242,236,0.28)"} strokeWidth={major ? 2.2 : 1.2} strokeLinecap="round" />;
        })}
        {/* Beschriftung wie auf einer Uhr */}
        {[30, 60, 90].map((s) => {
          const [x, y] = point(s * DEG_PER_SEC, 54);
          return (
            <text key={s} x={x} y={y + 4} textAnchor="middle" className="nx-dial-label">
              {s === 60 ? "1 min" : s === 90 ? "1:30" : "30 s"}
            </text>
          );
        })}
        {/* Spur und gefüllter Bogen */}
        <circle cx={C} cy={C} r={R} fill="none" stroke="rgba(244,242,236,0.1)" strokeWidth={12} />
        <path d={arc} fill="none" stroke={`url(#${uid}-arc)`} strokeWidth={12} strokeLinecap="round" />
        {/* Drehknopf */}
        <circle cx={kx} cy={ky} r={13} fill="#f4f2ec" stroke="#47d4d0" strokeWidth={3} className="nx-dial-knob" />
        {/* Wert in der Mitte */}
        <text x={C} y={C + 4} textAnchor="middle" className="nx-dial-value">
          {value < 60 ? value : value % 60 ? `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}` : value / 60}
        </text>
        <text x={C} y={C + 24} textAnchor="middle" className="nx-dial-unit">
          {value < 60 ? "Sekunden" : value === 60 ? "Minute" : "Minuten"}
        </text>
      </svg>
      <div className="nx-dial-fine">
        <button type="button" aria-label={`${what} 1 Sekunde kürzer`} disabled={value <= MIN} onClick={() => onChange(Math.max(MIN, value - 1))}>
          −1 s
        </button>
        <span className="nx-dial-caption">{label}</span>
        <button type="button" aria-label={`${what} 1 Sekunde länger`} disabled={value >= MAX} onClick={() => onChange(Math.min(MAX, value + 1))}>
          +1 s
        </button>
      </div>
    </div>
  );
}
