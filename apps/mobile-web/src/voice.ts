/**
 * Sprachansagen im Training (eingebaute Sprachausgabe des Geräts – läuft ohne Internet, nichts verlässt das Gerät).
 * iOS spricht erst, nachdem einmal während eines Antippens gesprochen wurde: dafür `unlockVoice()` beim Start aufrufen.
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

/**
 * Text ansagen; eine noch laufende Ansage wird abgebrochen (die neue ist immer die aktuellere).
 * Safari verschluckt eine Ansage, die direkt nach cancel() kommt – deshalb nach dem Abbrechen kurz warten.
 */
export function say(text: string): void {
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
  if (pending) clearTimeout(pending);
  pending = null;
  try {
    synth()?.cancel();
  } catch {
    // ignorieren
  }
}
