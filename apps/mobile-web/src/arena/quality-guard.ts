/**
 * Bildschärfe der Arena an das Gerät anpassen: Start mit voller Auflösung; bleibt der Bildabstand lange zu groß, eine
 * Stufe herunter. Bringt das nichts (dann bremst die Körpererkennung, nicht die Grafik), zurück auf die alte Stufe und
 * dabei bleiben – sonst wäre das Bild unscharf, ohne flüssiger zu sein.
 */
export class QualityGuard {
  static readonly STEPS = [1, 0.72, 0.5];
  static readonly SLOW_MS = 55;
  static readonly WINDOW = 45;
  private step = 0;
  /** `slowMs`: ab diesem mittleren Bildabstand gilt das Gerät als überfordert. */
  constructor(private readonly slowMs = QualityGuard.SLOW_MS) {}
  private last = 0;
  private samples: number[] = [];
  private before: number | null = null;
  private settled = false;

  get scale(): number {
    return QualityGuard.STEPS[this.step]!;
  }

  /** Nach jedem gezeichneten Bild; true, wenn sich die Stufe geändert hat. */
  frame(now: number): boolean {
    const gap = now - this.last;
    this.last = now;
    // Pausen (App im Hintergrund, Laden) sagen nichts über das Gerät
    if (this.settled || gap <= 0 || gap > 400) return false;
    this.samples.push(gap);
    if (this.samples.length < QualityGuard.WINDOW) return false;
    const median = this.samples.sort((a, b) => a - b)[this.samples.length >> 1]!;
    this.samples = [];
    if (this.before !== null && median > this.before * 0.88) {
      this.step--;
      this.settled = true;
      return true;
    }
    this.before = null;
    if (median <= this.slowMs || this.step === QualityGuard.STEPS.length - 1) return false;
    this.before = median;
    this.step++;
    return true;
  }
}
