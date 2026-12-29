import { tr, trn } from "../i18n";
/** Satz-Umfang als Text: „10 Wiederholungen“ bzw. „30 Sekunden“. */
export const repsText = (n: number) => `${n} ${trn(n, "Wiederholung", "Wiederholungen")}`;
export const doseText = (st: { reps?: number; seconds?: number }) => (st.reps ? repsText(st.reps) : tr("{seconds} Sekunden", { seconds: st.seconds ?? 0 }));
/** „Aufwärmen 2 von 6“ bzw. „Cool-down 1 von 3“ statt „Satz 1 von 1“; null im Hauptteil. */
export function blockLabel(run: { index: number; steps: { warmup?: true; cooldown?: true }[] }): string | null {
  const kind = run.steps[run.index]?.warmup ? "warmup" : run.steps[run.index]?.cooldown ? "cooldown" : null;
  if (!kind) return null;
  const n = run.steps.filter((s) => s[kind]).length;
  const x = run.index - run.steps.findIndex((s) => s[kind]) + 1;
  return kind === "warmup" ? tr("Aufwärmen {x} von {n}", { x, n }) : tr("Cool-down {x} von {n}", { x, n });
}
