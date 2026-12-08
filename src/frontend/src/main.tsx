// AI attribution: written with Claude Code (Anthropic).
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Self-hosted faces (bundled by Vite; nothing is fetched from a font CDN).
import "@fontsource/barlow/400.css";
import "@fontsource/barlow/600.css";
import "@fontsource/barlow-condensed/500.css";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import { App } from "./App";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
