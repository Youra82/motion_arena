import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DEFAULT_AVATAR, SOON_TRAINERS, TRAINERS, avatarById } from "../render/avatars";
import { ROOMS, isRoomId, roomById } from "../render/rooms";
import { conceptArt, roomBackdrop } from "../render/concept-art";
import { VIEW_MODES, viewLabel, type ViewMode } from "../view-modes";
import { trainerPhoto } from "./common";
import { LOOKS, LOOK_NOTE, LookFigure, bodyOf, type Body } from "./LookFigure";
import { ARENA_ROOMS, isArenaRoom } from "../arena/rooms";
import { actions, useApp } from "../store";
import { tr } from "../i18n";

type Kind = "room" | "look" | "trainer";

const TITLE: Record<Kind, string> = { room: tr("Arena wählen"), look: tr("So siehst du dich"), trainer: tr("Trainer wählen") };

/**
 * Zwei Knöpfe im Training: Ich (deine Darstellung: Hologramm, Muskeln …) und Arena – jederzeit umschaltbar.
 * Jeder Knopf öffnet eine Auswahl mit Bildkarten (Porträts bzw. Raumbilder aus dem Konzept).
 */
export function StagePicker() {
  const settings = useApp((s) => s.settings);
  const viewMode = useApp((s) => s.viewMode);
  const [open, setOpen] = useState<Kind | null>(null);
  const me = avatarById(settings.avatar);
  const look = viewLabel(viewMode);
  const lebombo = settings.arenaRoom === "lebombo";
  const room = roomById(settings.room);
  const roomLabel = lebombo ? ARENA_ROOMS.find((r) => r.id === "lebombo")?.label ?? "Lebombo" : room.name;
  return (
    <>
      <div className="stage-picker" role="group" aria-label={tr("Deine Darstellung und Arena")}>
        <button className="stage-chip" onClick={() => setOpen("look")} aria-label={tr("Ich: {look} – ändern", { look })}>
          <LookFigure avatar={me.id} view={viewMode} className="look-chip" />
          <span><small>{tr("Ich")}</small>{look}</span>
        </button>
        <button className="stage-chip" onClick={() => setOpen("room")} aria-label={tr("Arena: {roomLabel} – ändern", { roomLabel })}>
          {!lebombo && <img src={conceptArt("rooms", room.nr)} alt="" className="wide" />}
          <span><small>{tr("Arena")}</small>{roomLabel}</span>
        </button>
      </div>
      {open && <PickerDialog live kind={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/**
 * Vorschau-Karte vor dem Training (z. B. im Baukasten): gewählter Trainer im gewählten Raum, daneben die eigene
 * Figur in der gewählten Darstellung (Hologramm, Muskelansicht …). Darunter Ich, Trainer und Arena. Die Wahl gilt sofort für das nächste Training.
 */
export function StageCard() {
  const settings = useApp((s) => s.settings);
  const [open, setOpen] = useState<Kind | null>(null);
  const trainer = avatarById(settings.trainer);
  const me = avatarById(settings.avatar);
  const lebombo = settings.arenaRoom === "lebombo";
  const room = roomById(settings.room);
  const roomLabel = lebombo ? ARENA_ROOMS.find((r) => r.id === "lebombo")?.label ?? "Lebombo" : room.name;
  const look = viewLabel(settings.defaultView);
  const backdrop = lebombo ? `${import.meta.env.BASE_URL}arena/lebombo.jpg` : roomBackdrop(room.nr);
  return (
    <section className="stage-card" aria-label={tr("Trainer und Arena für dieses Training")}>
      <img className="stage-card-bg" src={backdrop} alt="" />
      <button className="stage-card-trainer" onClick={() => setOpen("trainer")} aria-label={tr("Trainer: {name} – ändern", { name: trainer.name })}>
        <img src={trainerPhoto(trainer.id)} alt={tr("Trainer {name} in {roomLabel}", { name: trainer.name, roomLabel })} />
      </button>
      <button className="stage-card-me" onClick={() => setOpen("look")} aria-label={tr("Deine Darstellung: {look} – antippen zum Ändern", { look })}>
        <LookFigure avatar={me.id} view={settings.defaultView} />
      </button>
      <p className="stage-card-title">
        <small>{tr("Du & dein Trainer")}</small>
        {look}
      </p>
      <div className="stage-picker" role="group" aria-label={tr("Darstellung, Trainer und Arena wählen")}>
        <button className="stage-chip" onClick={() => setOpen("look")} aria-label={tr("Ich: {look} – ändern", { look })}>
          <LookFigure avatar={me.id} view={settings.defaultView} className="look-chip" />
          <span><small>{tr("Ich")}</small>{look}</span>
        </button>
        <button className="stage-chip" onClick={() => setOpen("trainer")} aria-label={tr("Trainer: {name} – ändern", { name: trainer.name })}>
          <span className="trainer-chip"><img src={trainerPhoto(trainer.id)} alt="" /></span>
          <span><small>{tr("Trainer")}</small>{trainer.name}</span>
        </button>
        <button className="stage-chip" onClick={() => setOpen("room")} aria-label={tr("Arena: {roomLabel} – ändern", { roomLabel })}>
          {!lebombo && <img src={conceptArt("rooms", room.nr)} alt="" className="wide" />}
          <span><small>{tr("Arena")}</small>{roomLabel}</span>
        </button>
      </div>
      {open && <PickerDialog kind={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

/** Bildkarten der Trainer; wer noch nicht alle Übungen vormacht, steht als „Kommt bald“ dabei. */
function TrainerCards({ onPick }: { onPick: () => void }) {
  const chosen = useApp((s) => avatarById(s.settings.trainer).id);
  return [...TRAINERS, ...SOON_TRAINERS].map((id) => {
    const soon = SOON_TRAINERS.includes(id);
    return (
      <button key={id} className="picker-card trainer-card" disabled={soon} aria-pressed={chosen === id}
        onClick={() => {
          actions.updateSettings({ trainer: id });
          onPick();
        }}>
        <span className="look-stage"><img src={trainerPhoto(id)} alt="" /></span>
        <b>{avatarById(id).name}</b>
        <small>{soon ? tr("Kommt bald") : tr("Macht dir jede Übung vor")}</small>
      </button>
    );
  });
}

/** Bildkarten aller Trainingsräume; die Wahl gilt sofort (auch für Farbe und Hintergrund der App). */
export function RoomCards({ onPick }: { onPick?: () => void }) {
  const settings = useApp((s) => s.settings);
  const pick = (patch: Parameters<typeof actions.updateSettings>[0]) => {
    actions.updateSettings(patch);
    onPick?.();
  };
  return (
    <>
      {ROOMS.map((r) => (
        <button key={r.id} className="picker-card" aria-pressed={settings.arenaRoom !== "lebombo" && settings.room === r.id}
          onClick={() => isRoomId(r.id) && pick({ room: r.id, arenaRoom: "loft" })}>
          <img src={conceptArt("rooms", r.nr)} alt="" loading="lazy" />
          <b>{r.name}</b>
          <small>{r.focus}</small>
        </button>
      ))}
      {ARENA_ROOMS.filter(({ id }) => id !== "loft").map(({ id, label }) => (
        <button key={id} className="picker-card" aria-pressed={settings.arenaRoom === id} onClick={() => isArenaRoom(id) && pick({ arenaRoom: id })}>
          <span className="picker-photo" aria-hidden="true">360°</span>
          <b>{label}</b>
          <small>{tr("Fotopanorama")}</small>
        </button>
      ))}
    </>
  );
}

export function PickerDialog({ kind, live = false, onClose }: { kind: Kind; live?: boolean; onClose: () => void }) {
  const viewMode = useApp((s) => s.viewMode);
  const source = useApp((s) => s.source);
  const liveMode = useApp((s) => s.liveMode);
  const settings = useApp((s) => s.settings);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("[aria-pressed='true'], button")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("keydown", onKey);
      prev?.focus();
    };
  }, [onClose]);
  // Im Training gilt die Wahl sofort, davor als Startansicht für das nächste Training
  const look = live ? viewMode : settings.defaultView;
  const pickLook = (v: ViewMode) => {
    if (live) actions.setViewMode(v);
    else {
      useApp.setState({ viewMode: v });
      actions.updateSettings({ defaultView: v });
    }
    onClose();
  };
  const looks = LOOKS.filter((v) => !live || !(source === "demo" && VIEW_MODES.find((m) => m.id === v)!.needsCamera));
  // Körper nur dort wählbar, wo die Figur ihn zeigt (Kamerabild und Umriss folgen dir selbst)
  const showBody = ["hologramm", "muskel", "zonen", "gitter", "skelett", "spur"].includes(look);
  const body = bodyOf(settings.avatar);
  // Direkt an <body> hängen: die Vorschau-Karte bildet eine eigene Ebene – das Fenster läge sonst unter der Leiste
  // „Jetzt trainieren / Speichern“
  return createPortal(
    <div className="picker-backdrop" onClick={onClose}>
      <div className="picker-dialog" role="dialog" aria-modal="true" aria-label={TITLE[kind]} ref={ref} onClick={(e) => e.stopPropagation()}>
        <div className="picker-head">
          <h2>{TITLE[kind]}</h2>
          <button className="btn btn-ghost" onClick={onClose}>{tr("Schließen")}</button>
        </div>
        {kind === "look" && showBody && (
          <div className="modes body-choice" role="group" aria-label={tr("Körper der Figur")}>
            {(["mann", "frau"] as Body[]).map((b) => (
              <button key={b} aria-pressed={body === b}
                onClick={() => body !== b && actions.updateSettings({ avatar: b === "frau" ? "elena" : DEFAULT_AVATAR })}>
                {b === "frau" ? tr("Frau") : tr("Mann")}
              </button>
            ))}
          </div>
        )}
        <div className={`picker-grid${kind === "room" ? " rooms" : ""}`}>
          {kind === "look"
            ? looks.map((v) => (
                <button key={v} className="picker-card" aria-pressed={look === v} onClick={() => pickLook(v)}>
                  <span className="look-stage"><LookFigure avatar={avatarById(settings.avatar).id} view={v} /></span>
                  <b>{viewLabel(v)}</b>
                  <small>{LOOK_NOTE[v]}</small>
                </button>
              ))
            : kind === "trainer" ? <TrainerCards onPick={onClose} /> : <RoomCards onPick={onClose} />}
        </div>
      </div>
    </div>,
    document.body,
  );
}
