import { phraseKey } from "./voice-phrases";

/**
 * Sprachansagen im Training. Zuerst die Trainer-Stimme: vorab aufgenommene Schnipsel (public/voice, je Baustein einer,
 * siehe voice-phrases.ts) hintereinander über Web Audio. Fehlt ein Schnipsel oder geht Web Audio nicht, spricht die
 * eingebaute Sprachausgabe des Geräts den ganzen Satz. Nichts verlässt das Gerät.
 * iOS spielt erst, nachdem einmal während eines Antippens gespielt wurde: dafür `unlockVoice()` beim Start aufrufen.
 */

let cached: SpeechSynthesisVoice | null = null;

function synth(): SpeechSynthesis | null {
  return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
}

/** Roboter-/Spaßstimmen (iOS/macOS) – klingen unangenehm, nie automatisch nehmen. */
const NOVELTY = /eddy|flo|grand(ma|pa)|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|bruce|agnes|victoria/i;
/** Natürlich klingende deutsche Stimmen, beste zuerst. */
const PREFERRED = [/anna/i, /helena/i, /petra/i, /markus/i, /yannick/i, /martin/i, /google deutsch/i, /katja|conrad|amala|seraphina|florian/i];

/** Bewertung einer Stimme: Premium/Erweitert > bekannte natürliche Stimme > sonstige deutsche. */
export function voiceScore(v: { name: string; lang: string; localService?: boolean }): number {
  if (!v.lang.toLowerCase().startsWith("de")) return -1;
  if (NOVELTY.test(v.name)) return -1;
  let score = 1;
  const rank = PREFERRED.findIndex((re) => re.test(v.name));
  if (rank >= 0) score += 20 - rank;
  if (/premium/i.test(v.name)) score += 40;
  else if (/enhanced|erweitert|verbessert|natural|neural/i.test(v.name)) score += 30;
  if (v.lang === "de-DE") score += 2;
  return score;
}

function germanVoice(s: SpeechSynthesis): SpeechSynthesisVoice | null {
  if (cached) return cached;
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = 0;
  for (const v of s.getVoices()) {
    const sc = voiceScore(v);
    if (sc > bestScore) {
      best = v;
      bestScore = sc;
    }
  }
  cached = best;
  return cached;
}

// Stimmenliste lädt in manchen Browsern verzögert: dann neu auswählen
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  try {
    window.speechSynthesis.addEventListener?.("voiceschanged", () => {
      cached = null;
    });
  } catch {
    // ignorieren
  }
}

let pending: ReturnType<typeof setTimeout> | null = null;

// ---- Trainer-Stimme (Schnipsel) ----

interface Pack {
  base: string;
  clips: Record<string, string>;
}
let packId = "m";
let pack: Pack | null = null;
let packLoad: Promise<Pack | null> | null = null;
let ctx: AudioContext | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
let playing: AudioBufferSourceNode[] = [];
/** Ende der zuletzt geplanten Schnipsel (Zeit des AudioContext) und Zeitpunkt der letzten Ansage. */
let clipsEnd = 0;
let lastSay = 0;
/** Bis hierhin (Zeit des AudioContext) klingt noch ein Signalton – eine Ansage beginnt erst danach. */
let toneEnd = 0;
/** Zählt jede neue Ansage hoch: eine ältere, noch ladende Ansage spielt dann nicht mehr. */
let turn = 0;

function audio(): AudioContext | null {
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

function loadPack(): Promise<Pack | null> {
  if (packLoad) return packLoad;
  if (typeof fetch === "undefined" || !audio()) return (packLoad = Promise.resolve(null));
  const id = packId;
  const base = `${import.meta.env.BASE_URL}voice/${id}/`;
  const load = fetch(`${base}manifest.json`)
    .then((r) => (r.ok ? (r.json() as Promise<{ clips?: Record<string, string> }>) : null))
    .then((j) => {
      const p = j?.clips ? { base, clips: j.clips } : null;
      if (id === packId) pack = p; // inzwischen anderer Trainer gewählt → verwerfen
      return p;
    })
    .catch(() => null);
  packLoad = load;
  return load;
}

/** Stimme zum Trainer wählen (Männer- bzw. Frauenstimme); beim Wechsel wird das andere Paket geladen. */
export function setVoicePack(id: string): void {
  if (id === packId) return;
  const wasLoading = packLoad !== null;
  packId = id;
  pack = null;
  packLoad = null;
  buffers.clear();
  if (wasLoading) void loadPack();
}

function clip(key: string): Promise<AudioBuffer | null> {
  let b = buffers.get(key);
  if (!b) {
    const c = audio();
    const file = pack?.clips[key];
    b =
      !c || !pack || !file
        ? Promise.resolve(null)
        : fetch(pack.base + file)
            .then((r) => r.arrayBuffer())
            .then((a) => new Promise<AudioBuffer>((res, rej) => c.decodeAudioData(a, res, rej)))
            .catch(() => null);
    buffers.set(key, b);
  }
  return b;
}

/** Kurze Pause nach einem Baustein: nach Komma kürzer als nach Satzende. */
const gapAfter = (part: string) => (/,\s*$/.test(part) ? 0.12 : /[.:!?]\s*$/.test(part) ? 0.22 : 0.12);

function stopClips(): void {
  for (const s of playing) {
    try {
      s.stop();
    } catch {
      // schon zu Ende
    }
  }
  playing = [];
}

/** Bausteine nacheinander abspielen; false = nicht möglich (dann spricht das Gerät). */
async function playClips(parts: string[], mine: number): Promise<boolean> {
  const c = audio();
  if (!c) return false;
  const bufs = await Promise.all(parts.map((p) => clip(phraseKey(p))));
  if (mine !== turn) return true; // inzwischen kam eine neuere Ansage
  if (bufs.some((b) => !b)) return false;
  if (c.state !== "running") await c.resume().catch(() => undefined);
  let t = Math.max(c.currentTime + 0.03, toneEnd);
  bufs.forEach((b, i) => {
    const s = c.createBufferSource();
    s.buffer = b;
    s.connect(c.destination);
    s.start(t);
    playing.push(s);
    t += b!.duration + gapAfter(parts[i]!);
  });
  clipsEnd = t;
  return true;
}

/** Vorab laden (Zählen, feste Ansagen), damit sie pünktlich kommen. */
export function preloadVoice(parts: string[]): void {
  void loadPack().then((p) => {
    if (p) parts.forEach((x) => void clip(phraseKey(x)));
  });
}

/** Gemeinsamer AudioContext (Trainer-Stimme und Signaltöne) – wird beim Antippen freigeschaltet (unlockVoice). */
export function audioContext(): AudioContext | null {
  return audio();
}

/** Signalton klingt bis `until` (Zeit des AudioContext): eine Ansage wartet so lange. */
export function holdVoiceUntil(until: number): void {
  toneEnd = Math.max(toneEnd, until);
}

/** Läuft gerade eine Ansage (oder wird sie noch geladen)? Signaltöne warten dann, statt hineinzupiepen. */
export function voiceBusy(): boolean {
  if (Date.now() - lastSay < 900) return true; // Ansage eben angefordert, Schnipsel laden evtl. noch
  if (ctx && ctx.currentTime < clipsEnd) return true;
  try {
    const s = synth();
    return !!s && (s.speaking || s.pending);
  } catch {
    return false;
  }
}

/**
 * Ansage aus einem Satz oder aus Bausteinen (z. B. ["Geschafft.", "30 Sekunden Pause.", …]); eine noch laufende Ansage
 * wird abgebrochen (die neue ist immer die aktuellere).
 */
export function say(text: string | string[]): void {
  const parts = (Array.isArray(text) ? text : [text]).filter((p) => p.trim());
  if (!parts.length) return;
  lastSay = Date.now();
  const mine = ++turn;
  stopClips();
  const whole = parts.join(" ");
  if (!packLoad) return speakDevice(whole); // Trainer-Stimme nie angefordert (z. B. ohne Antippen)
  const decide = () => {
    if (mine !== turn) return;
    if (!pack || !parts.every((p) => pack!.clips[phraseKey(p)])) return speakDevice(whole);
    cancelDevice();
    void playClips(parts, mine).then((ok) => {
      if (!ok && mine === turn) speakDevice(whole);
    });
  };
  if (pack) decide();
  else void Promise.race([packLoad, new Promise((r) => setTimeout(r, 800))]).then(decide);
}

function cancelDevice(): void {
  if (pending) clearTimeout(pending);
  pending = null;
  try {
    const s = synth();
    if (s && (s.speaking || s.pending)) s.cancel();
  } catch {
    // ignorieren
  }
}

/**
 * Gerätestimme; eine noch laufende Ansage wird abgebrochen.
 * Safari verschluckt eine Ansage, die direkt nach cancel() kommt – deshalb nach dem Abbrechen kurz warten.
 */
function speakDevice(text: string): void {
  const s = synth();
  if (!s || !text) return;
  if (pending) clearTimeout(pending);
  pending = null;
  const go = () => {
    pending = null;
    try {
      s.resume(); // iOS hängt nach dem Wechsel in den Hintergrund manchmal in „pausiert“
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "de-DE";
      const voice = germanVoice(s);
      if (voice) u.voice = voice;
      u.rate = 1.05;
      u.volume = 1;
      s.speak(u);
    } catch {
      // Sprachausgabe nicht verfügbar – Training läuft ohne Ansage weiter
    }
  };
  try {
    if (s.speaking || s.pending) {
      s.cancel();
      pending = setTimeout(go, 120);
    } else go();
  } catch {
    // ignorieren
  }
}

/** Beim Antippen aufrufen: schaltet die Sprachausgabe auf iOS frei (stumme Ansage). */
export function unlockVoice(): void {
  // Trainer-Stimme: Web Audio während des Antippens starten (iOS) und das Stimmpaket laden
  const c = audio();
  if (c) {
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
    void loadPack();
  }
  const s = synth();
  if (!s) return;
  try {
    // iOS schaltet nur mit einer echten (nicht leeren) Ansage während des Antippens frei
    const u = new SpeechSynthesisUtterance(".");
    u.lang = "de-DE";
    u.volume = 0;
    s.speak(u);
  } catch {
    // ignorieren
  }
}

export function stopVoice(): void {
  turn++;
  stopClips();
  clipsEnd = 0;
  lastSay = 0;
  if (pending) clearTimeout(pending);
  pending = null;
  try {
    synth()?.cancel();
  } catch {
    // ignorieren
  }
}
