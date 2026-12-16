/** Satz-Umfang als Text: „10 Wiederholungen“ bzw. „30 Sekunden“. */
export const repsText = (n: number) => `${n} ${n === 1 ? "Wiederholung" : "Wiederholungen"}`;
export const doseText = (st: { reps?: number; seconds?: number }) => (st.reps ? repsText(st.reps) : `${st.seconds} Sekunden`);
