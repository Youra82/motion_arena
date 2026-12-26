/**
 * Takt der 3D-Arena: voller Bildschirmtakt, solange das Gerät mitkommt. Kommt es über eine Weile nicht nach, zeichnet sie
 * dauerhaft in gleichmäßigen ~30 Bildern/s – ein ruhiger halber Takt sieht flüssiger aus als ein schwankender voller.
 */
export class FramePacer {
  /** höchstens so dicht (Bildschirme mit 120 Bildern/s: jedes zweite Bild) */
  static readonly FULL_MS = 10;
  /** etwas unter zwei Bildschirmtakten, damit bei 60 Hz genau jedes zweite Bild gezeichnet wird */
  static readonly HALF_MS = 28;
  static readonly SLOW_MS = 22;
  static readonly WINDOW = 60;
  private next = 0;
  private last = 0;
  private gaps: number[] = [];
  /** aufeinanderfolgende zu langsame Zeitfenster (Laden und Raumwechsel zählen so nicht) */
  private slow = 0;
  half = false;

  due(now: number): boolean {
    return now >= this.next;
  }

  /** Nach jedem gezeichneten Bild: Beginn `now`, Ende `finished` (ms). */
  drawn(now: number, finished: number): void {
    const gap = now - this.last;
    this.last = now;
    const cost = finished - now;
    // Sehr langsame Grafiktreiber: der Pose-Erkennung Zeit zum Weiterarbeiten lassen
    const rest = cost > 20 ? Math.min(92, cost * 0.55) : 0;
    this.next = Math.max(now + (this.half ? FramePacer.HALF_MS : FramePacer.FULL_MS), rest ? finished + rest : 0);
    if (this.half || gap <= 0 || gap > 400) return;
    this.gaps.push(gap);
    if (this.gaps.length < FramePacer.WINDOW) return;
    const mean = this.gaps.reduce((a, b) => a + b, 0) / this.gaps.length;
    this.gaps = [];
    this.slow = mean > FramePacer.SLOW_MS ? this.slow + 1 : 0;
    if (this.slow >= 2) this.half = true;
  }

  reset(): void {
    this.next = 0;
  }
}
