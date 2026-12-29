import { useApp } from "./store";
import { HomeScreen } from "./screens/HomeScreen";
import { ProgressScreen } from "./screens/ProgressScreen";
import { ProfileScreen } from "./screens/ProfileScreen";
import { LiveScreen } from "./screens/LiveScreen";
import { ResultScreen } from "./screens/ResultScreen";
import { ProgramsScreen } from "./screens/ProgramsScreen";
import { PlannerScreen } from "./screens/PlannerScreen";
import { ProgramScreen } from "./screens/ProgramScreen";
import { BuilderScreen } from "./screens/BuilderScreen";
import { WorkoutScreen } from "./screens/WorkoutScreen";
import { RoomBackdrop, useTheme } from "./components/RoomBackdrop";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { soft } from "./soft";

export function App() {
  useTheme();
  return (
    <>
      <RoomBackdrop />
      <Screens />
    </>
  );
}

function Screens() {
  const wanted = useApp((s) => s.screen);
  const wantedSeq = useApp((s) => s.navSeq);
  // Gezeigt wird die Seite, sobald sie überblendet; in den Raum und zurück geht es direkt (Kamera, 3D)
  const [{ screen, navSeq }, show] = useState({ screen: wanted, navSeq: wantedSeq });
  useLayoutEffect(() => {
    if (wanted === screen && wantedSeq === navSeq) return;
    // den Stand beim Überblenden nehmen: bis dahin kann schon weitergetippt worden sein
    const next = () => show({ screen: useApp.getState().screen, navSeq: useApp.getState().navSeq });
    if (wanted === "live" || screen === "live") next();
    else soft(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, wantedSeq]);
  // Nach einem Seitenwechsel die neue Überschrift fokussieren (Tastatur/Screenreader verlieren sonst die Orientierung).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    const id = requestAnimationFrame(() => {
      const h = document.querySelector<HTMLElement>("main h1, .live h1, h1");
      if (!h) return;
      if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
      h.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(id);
  }, [screen]);
  switch (screen) {
    case "live":
      return <LiveScreen />;
    case "result":
      return <ResultScreen />;
    case "progress":
      return <ProgressScreen key={navSeq} />;
    case "profile":
      // neuer Schlüssel bei jedem Antippen der Leiste → Untermenüs gehen zurück zum Hauptmenü des Bereichs
      return <ProfileScreen key={navSeq} />;
    case "programs":
      return <ProgramsScreen key={navSeq} />;
    case "planner":
      return <PlannerScreen />;
    case "program":
      return <ProgramScreen />;
    case "builder":
      return <BuilderScreen />;
    case "workout":
      return <WorkoutScreen />;
    default:
      return <HomeScreen />;
  }
}
