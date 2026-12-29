import { isMain, sessionMinutes, type Step } from "../program/planner";
import { tr } from "../i18n";

const blockOf = (s: Step | undefined) => (!s ? null : s.warmup ? "warmup" : s.cooldown ? "cooldown" : "main");

/** Zwischenüberschrift in der Übungsliste einer Einheit: „Aufwärmen · 5 Min“, „Hauptteil“, „Cool-down & Dehnen · 3 Min“. */
export function StepHead({ steps, at, rest }: { steps: Step[]; at: number; rest?: number }) {
  const block = blockOf(steps[at]);
  if (steps.every(isMain) || block === blockOf(steps[at - 1])) return null;
  return (
    <li className="nx-steps-head">
      <b>{block === "warmup" ? tr("Aufwärmen") : block === "main" ? tr("Hauptteil") : tr("Cool-down & Dehnen")}</b>
      {block !== "main" && <span>{tr("{minutes} Min", { minutes: sessionMinutes(steps.filter((s) => blockOf(s) === block), rest) })}</span>}
    </li>
  );
}
