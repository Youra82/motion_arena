import { tr, trn } from "../i18n";
/** Satz-Umfang als Text: „10 Wiederholungen“ bzw. „30 Sekunden“. */
export const repsText = (n: number) => `${n} ${trn(n, "Wiederholung", "Wiederholungen")}`;
export const doseText = (st: { reps?: number; seconds?: number }) => (st.reps ? repsText(st.reps) : tr("{seconds} Sekunden", { seconds: st.seconds ?? 0 }));
