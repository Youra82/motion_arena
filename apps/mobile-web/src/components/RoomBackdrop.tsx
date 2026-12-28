import { useEffect, useLayoutEffect, useState } from "react";
import { useApp } from "../store";
import { roomBackdropFor } from "../render/concept-art";
import { applyTone, roomNumber, toneOf } from "../render/theme";

/** Hält die Farben der App passend zu Raum bzw. Lieblingsfarbe. Im Raum selbst ohne Überblenden (dort läuft das Bild). */
export function useTheme(): void {
  const settings = useApp((s) => s.settings);
  const live = useApp((s) => s.screen === "live");
  const { accent, deep } = toneOf(settings);
  useLayoutEffect(() => applyTone({ accent, deep }, !live), [accent, deep]); // eslint-disable-line react-hooks/exhaustive-deps
}

const aspectNow = () => window.innerWidth / Math.max(1, window.innerHeight);

/**
 * Der gewählte Raum hinter jeder Seite: auf der Startseite scharf, sonst weich und abgedunkelt. Er steht fest, der
 * Inhalt läuft darüber. Abschaltbar im Profil unter „Optik“ (die Startseite behält ihre Bühne).
 */
export function RoomBackdrop() {
  const screen = useApp((s) => s.screen);
  const settings = useApp((s) => s.settings);
  const [aspect, setAspect] = useState(aspectNow);
  useEffect(() => {
    const on = () => setAspect(aspectNow());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  const home = screen === "home";
  if (screen === "live" || (!home && !settings.roomBackdrop)) return null;
  const src = roomBackdropFor(roomNumber(settings), aspect);
  return (
    <div className={`room-bg${home ? " sharp" : ""}`} aria-hidden="true">
      <img key={src} src={src} alt="" />
    </div>
  );
}
