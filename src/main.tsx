import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import OverlayView from "./views/OverlayView";
import "./app.css";

// The overlay window loads the same bundle with ?overlay=1 (SPEC M6.3).
const isOverlay = new URLSearchParams(window.location.search).get("overlay") === "1";
// 2026-12-20: the overlay window is a transparent frameless panel — the
// opaque page background would defeat the window's transparency.
if (isOverlay) document.documentElement.classList.add("overlay-mode");

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>{isOverlay ? <OverlayView /> : <App />}</React.StrictMode>,
);
