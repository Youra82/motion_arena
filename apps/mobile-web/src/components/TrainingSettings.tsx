import { actions, useApp } from "../store";
import { signal } from "../signals";
import { RestDial } from "./RestDial";

/**
 * Einstellungen für den Trainingsablauf – dieselben im laufenden Training (Zahnrad) und im Profil unter „Training“:
 * automatisch weiter, Signaltöne zum Countdown (mit Test) und Pause zwischen den Sätzen. Gesprochen wird nicht.
 */
export function TrainingSettings({ onRestChange }: { onRestChange?: (sec: number) => void }) {
  const auto = useApp((s) => s.settings.autoFlow);
  const beepsOn = useApp((s) => s.settings.beeps);
  const rest = useApp((s) => s.settings.restSeconds);
  return (
    <div className="training-settings">
      <div className="nx-auto-switches">
        <label className="nx-switch">
          <input type="checkbox" checked={auto} onChange={(ev) => actions.updateSettings({ autoFlow: ev.target.checked })} />
          <span>Automatisch weiter</span>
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
          <span>Signaltöne</span>
        </label>
      </div>
      {beepsOn && (
        <div className="nx-sound-test">
          <button className="link-btn" onClick={() => signal("start")}>
            Ton testen
          </button>
          <span>Nichts zu hören? Lautlos-Schalter am iPhone ausschalten und lauter stellen.</span>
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
