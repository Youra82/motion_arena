import { VIEW_GROUPS, VIEW_MODES, type ViewMode } from "../view-modes";
import { tr } from "../i18n";

/**
 * Ansichten nach Gruppen (Mit Trainer · Kamerabild · Figur · Muskeln & Bewegung). `available` blendet Ansichten aus
 * (hidden) oder sperrt sie mit Begründung (disabled).
 */
export function ViewGroups({
  value,
  onPick,
  available = () => ({}),
}: {
  value: ViewMode;
  onPick: (v: ViewMode) => void;
  available?: (v: ViewMode) => { hidden?: boolean; disabled?: string };
}) {
  return (
    <div className="view-groups">
      {VIEW_GROUPS.map((g) => {
        const ids = g.ids.filter((id) => !available(id).hidden);
        if (!ids.length) return null;
        return (
          <section key={g.title} className="view-group" aria-label={g.title}>
            <h3>
              {g.title}
              <small>{g.note}</small>
            </h3>
            <div className="modes" role="group" aria-label={tr("Ansichten: {title}", { title: g.title })}>
              {ids.map((id) => {
                const m = VIEW_MODES.find((x) => x.id === id)!;
                const disabled = available(id).disabled;
                return (
                  <button key={id} aria-pressed={value === id} disabled={!!disabled} title={disabled ?? m.note} onClick={() => onPick(id)}>
                    {m.label}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
