/**
 * Gemeinsamer AudioContext für die Signaltöne (signals.ts). iOS spielt erst, nachdem einmal während eines Antippens
 * Ton gestartet wurde: dafür `unlockAudio()` in den Aktionen aufrufen, die ein Antippen auslöst.
 * Gesprochen wird in der App nicht.
 */
let ctx: AudioContext | null = null;

export function audioContext(): AudioContext | null {
  if (ctx) return ctx;
  const w = typeof window !== "undefined" ? (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }) : undefined;
  const C = w?.AudioContext ?? w?.webkitAudioContext;
  if (!C) return null;
  try {
    ctx = new C();
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Beim Antippen aufrufen: startet Web Audio (iOS) mit einem stummen Mini-Puffer. */
export function unlockAudio(): void {
  const c = audioContext();
  if (!c) return;
  try {
    void c.resume();
    const b = c.createBuffer(1, 1, 22050);
    const src = c.createBufferSource();
    src.buffer = b;
    src.connect(c.destination);
    src.start(0);
  } catch {
    // ignorieren
  }
}
