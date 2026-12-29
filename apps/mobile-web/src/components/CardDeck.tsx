import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "./common";
import { DRAG_PER_CARD, STEP, cardPose, snapTo, spring } from "./deck-pose";
import { tr } from "../i18n";

export interface DeckOption {
  title: string;
  sub?: string;
  icon: string;
  run: () => void;
}

/** Ab diesem Fingerweg (px) gilt es als Wischen. */
const SLOP = 6;

/** 0 bei `from`, 1 bei `to`, dazwischen gleichmäßig. */
const fade = (from: number, to: number, v: number) => Math.max(0, Math.min(1, (v - from) / (to - from))).toFixed(3);

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Kartenstapel wie bei Apple: vorn die gewählte Möglichkeit (farbig), dahinter die anderen. Die Karten hängen beim
 * Wischen am Finger: nach oben kippt die vordere nach hinten und die nächste rückt nach, nach unten umgekehrt; beim
 * Loslassen federt der Stapel ein. Eine hintere Karte antippen holt sie nach vorn; die vordere antippen startet sie.
 *
 * Eine einzige Zahl (`pos`) bestimmt alle Karten (deck-pose.ts). Sie wird je Bild direkt in die Elemente geschrieben,
 * nur Lage und Deckkraft – React zeichnet während der Bewegung nichts neu, das hält sie auf dem Handy flüssig.
 */
export function CardDeck({ options }: { options: DeckOption[] }) {
  const n = options.length;
  const [front, setFront] = useState(0);
  if (front >= n && n) setFront(0);

  const deck = useRef<HTMLDivElement>(null);
  const m = useRef({ pos: 0, speed: 0, target: 0, frame: 0, last: 0 });
  const drag = useRef<{ id: number; x: number; y: number; from: number; start: number; vertical: boolean | null; lastY: number; lastT: number } | null>(null);
  /** Der Finger hat den Stapel bewegt oder angehalten: das folgende Antippen löst nichts aus. */
  const moved = useRef(false);

  const paint = () => {
    const cards = deck.current?.children;
    if (!cards) return;
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i] as HTMLElement;
      const p = cardPose(i, cards.length, m.current.pos);
      card.style.transform = `perspective(700px) translate3d(0, ${p.y.toFixed(2)}px, 0) rotateX(${p.tilt.toFixed(2)}deg) scale(${p.scale.toFixed(4)})`;
      card.style.zIndex = String(p.z);
      const [dark, lead] = card.children as unknown as HTMLElement[];
      lead!.style.opacity = p.front.toFixed(3);
      // Schrift nacheinander aus- und einblenden, sonst stünde sie doppelt übereinander
      (dark!.firstElementChild as HTMLElement).style.opacity = fade(0.4, 0, p.front);
      (lead!.firstElementChild as HTMLElement).style.opacity = fade(0.4, 0.8, p.front);
    }
  };

  const stop = () => {
    cancelAnimationFrame(m.current.frame);
    m.current.frame = 0;
  };

  const tick = (now: number) => {
    const s = m.current;
    const dt = Math.max(0.001, (now - s.last) / 1000);
    s.last = now;
    [s.pos, s.speed] = spring(s.pos, s.speed, s.target, dt);
    if (Math.abs(s.target - s.pos) < 0.001 && Math.abs(s.speed) < 0.02) {
      s.pos = s.target;
      s.speed = 0;
      s.frame = 0;
      return paint();
    }
    paint();
    s.frame = requestAnimationFrame(tick);
  };

  const goTo = (target: number) => {
    const s = m.current;
    s.target = target;
    setFront(((target % n) + n) % n);
    stop();
    if (still()) {
      s.pos = target;
      s.speed = 0;
      return paint();
    }
    s.last = performance.now();
    s.frame = requestAnimationFrame(tick);
  };

  // Karten kommen dazu oder fallen weg: vordere Karte ohne Bewegung hinlegen
  useLayoutEffect(() => {
    stop();
    m.current = { ...m.current, pos: front, target: front, speed: 0 };
    paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
  useEffect(() => stop, []);

  const release = (cancelled: boolean) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.vertical) {
      if (performance.now() - d.lastT > 80) m.current.speed = 0; // Finger stand zuletzt still
      goTo(cancelled ? d.start : snapTo(d.start, m.current.pos, m.current.speed));
    } else if (moved.current) goTo(m.current.target); // nur angehalten
  };

  return (
    <div className="nx-deck-wrap">
      <div
        ref={deck}
        className="nx-deck"
        style={{ height: 76 + Math.max(0, n - 1) * STEP }}
        onPointerDown={(e) => {
          if (n < 2 || drag.current) return;
          const s = m.current;
          moved.current = Math.abs(s.pos - s.target) > 0.08;
          stop();
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: s.pos, start: s.target, vertical: null, lastY: e.clientY, lastT: performance.now() };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const dy = e.clientY - d.y;
          if (d.vertical === null) {
            const dx = e.clientX - d.x;
            if (Math.hypot(dx, dy) <= SLOP) return;
            d.vertical = Math.abs(dy) > Math.abs(dx);
            if (!d.vertical) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            moved.current = true;
            // ab hier zählen, damit die Karte nicht um den ersten Fingerweg springt
            d.y = e.clientY;
            d.lastY = e.clientY;
            d.lastT = performance.now();
            m.current.speed = 0;
            return;
          }
          if (!d.vertical) return;
          const s = m.current;
          const now = performance.now();
          const dt = (now - d.lastT) / 1000;
          if (dt > 0.004) {
            s.speed = s.speed * 0.4 + ((d.lastY - e.clientY) / DRAG_PER_CARD / dt) * 0.6;
            d.lastY = e.clientY;
            d.lastT = now;
          }
          // höchstens eine Karte weit; zum Ende hin wird es zäher statt hart zu stoppen
          const way = d.from - (e.clientY - d.y) / DRAG_PER_CARD - d.start;
          s.pos = d.start + (Math.abs(way) < 0.8 ? way : Math.sign(way) * (0.8 + 0.2 * Math.tanh((Math.abs(way) - 0.8) / 0.2)));
          if (!s.frame)
            s.frame = requestAnimationFrame(() => {
              s.frame = 0;
              paint();
            });
        }}
        onPointerUp={() => release(false)}
        onPointerCancel={() => release(true)}
      >
        {options.map((o, i) => {
          const isFront = i === front;
          return (
            <button
              key={o.title}
              className={`nx-deck-card${isFront ? " front" : ""}`}
              aria-label={isFront ? `${o.title}${o.sub ? ` – ${o.sub}` : ""}` : tr("{title} nach vorn holen", { title: o.title })}
              onClick={(e) => {
                if (moved.current) {
                  e.preventDefault();
                  moved.current = false;
                  return;
                }
                if (isFront) return o.run();
                // auf dem kürzeren Weg nach vorn
                const k = (i - front + n) % n;
                goTo(m.current.target + (k <= n / 2 ? k : k - n));
              }}
            >
              <span className="nx-deck-face" aria-hidden="true">
                <span className="nx-deck-row">
                  <span className="nx-deck-icon">
                    <Icon d={o.icon} size={15} />
                  </span>
                  <span className="nx-deck-text">
                    <b>{o.title}</b>
                  </span>
                </span>
              </span>
              <span className="nx-deck-face lead" aria-hidden="true">
                <span className="nx-deck-row">
                  <span className="nx-deck-icon">
                    <Icon d={o.icon} size={16} />
                  </span>
                  <span className="nx-deck-text">
                    <b>{o.title}</b>
                    {o.sub ? <small>{o.sub}</small> : null}
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {n > 1 && (
        <div className="nx-deck-side" aria-hidden="true">
          {options.map((o, i) => (
            <span key={o.title} className={i === front ? "on" : ""} />
          ))}
        </div>
      )}
      {n > 1 && <p className="nx-deck-hint">{tr("Nach oben wischen oder Karte antippen")}</p>}
    </div>
  );
}
