import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { initTouch } from "./haptics";
import "./styles.css";
import "./nx.css";
import "./groups.css";
import "./look.css";

initTouch();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
