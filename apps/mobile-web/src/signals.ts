import { audioContext, holdVoiceUntil } from "./voice";

/**
 * Signaltöne statt Ansagen während der Übung: ein weicher, kurzer Ton je Sekunde der letzten 10 Sekunden eines
 * Countdowns, ein Startton (aufsteigend), ein Endton (absteigend) und ein Doppelton zum Seitenwechsel.
 * Die Töne werden direkt erzeugt (Sinus mit weichem Ausklang) – keine Dateien nötig.
 */
export type Signal = "tick" | "start" | "ende" | "seite";

/** Je Ton: [Frequenz Hz, Versatz s, Abklingzeit s]. */
const NOTES: Record<Signal, [number, number, number][]> = {
  tick: [[660, 0, 0.07]],
  start: [[660, 0, 0.06], [990, 0.13, 0.25]],
  ende: [[990, 0, 0.06], [660, 0.13, 0.25]],
  seite: [[880, 0, 0.06], [880, 0.16, 0.09]],
};
/** Lautstärke (≈ −20 dBFS): hörbar, aber nicht aufdringlich; Start/Ende/Seite etwas kräftiger als das Ticken. */
const LEVEL = 0.1;
const ATTACK = 0.004;

/**
 * Kommt ein Sekunden-Tick zu spät (Browser kurz blockiert, z. B. beim Laden der Kamera-Erkennung)? Dann lieber
 * weglassen – ein verschobener Tick klingt unruhig. `leftMs`: Restzeit jetzt, `second`: Sekunde, zu der er gehört.
 */
export const tickLate = (leftMs: number, second: number) => second * 1000 - leftMs > 250;

export function signal(kind: Signal): void {
  const c = audioContext();
  if (!c) return;
  try {
    if (c.state === "suspended") void c.resume();
    const peak = kind === "tick" ? LEVEL : LEVEL * 1.15;
    const t0 = c.currentTime + 0.01;
    let heard = t0;
    for (const [hz, at, decay] of NOTES[kind]) {
      const start = t0 + at;
      const end = start + ATTACK + decay * 6.9; // bis ≈ −60 dB abgeklungen
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "sine";
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(peak, start + ATTACK);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain).connect(c.destination);
      osc.start(start);
      osc.stop(end + 0.02);
      heard = Math.max(heard, start + ATTACK + decay * 3); // danach leiser als −26 dB
    }
    holdVoiceUntil(heard + 0.1);
  } catch {
    /* Audio nicht verfügbar – dann eben ohne Ton */
  }
}
