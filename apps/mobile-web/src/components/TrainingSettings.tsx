import { actions, useApp } from "../store";
import { signal } from "../signals";
import { RestDial } from "./RestDial";
import { tr } from "../i18n";

/** Die zwei Schalter „Automatisch weiter“ und „Signaltöne“ – im Profil unter „Training“ stehen nur sie. */
export function FlowSwitches() {
  const auto = useApp((s) => s.settings.autoFlow);
  const beepsOn = useApp((s) => s.settings.beeps);
  return (
    <div className="nx-auto-switches">
      <label className="nx-switch">
        <input type="checkbox" checked={auto} onChange={(ev) => actions.updateSettings({ autoFlow: ev.target.checked })} />
        <span>{tr("Automatisch weiter")}</span>
      </label>
      <label className="nx-switch">
        <input
          type="checkbox"
          checked={beepsOn}
          onChange={(ev) => {
            actions.updateSettings({ beeps: ev.target.checked });
            if (ev.target.checked) signal("start");
          }}
        />
        <span>{tr("Signaltöne")}</span>
      </label>
    </div>
  );
}

/**
 * Einstellungen für den Trainingsablauf (im laufenden Training über das Regler-Symbol oben rechts):
 * automatisch weiter, Signaltöne zum Countdown (mit Test) und Pause zwischen den Sätzen. Gesprochen wird nicht.
 */
export function TrainingSettings({ onRestChange }: { onRestChange?: (sec: number) => void }) {
  const beepsOn = useApp((s) => s.settings.beeps);
  const rest = useApp((s) => s.settings.restSeconds);
  return (
    <div className="training-settings">
      <FlowSwitches />
      {beepsOn && (
        <div className="nx-sound-test">
          <button className="link-btn" onClick={() => signal("start")}>{tr("Ton testen")}</button>
          <span>{tr("Nichts zu hören? Lautlos-Schalter am iPhone ausschalten und lauter stellen.")}</span>
        </div>
      )}
      <RestDial
        value={rest}
        onChange={(r) => {
          actions.updateSettings({ restSeconds: r });
          onRestChange?.(r);
        }}
      />
    </div>
  );
}
