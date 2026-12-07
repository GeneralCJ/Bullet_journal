import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./index.css";
import App from "./App";
import { WidgetApp } from "./features/widget/WidgetApp";

function getWindowLabel(): string {
  if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
    try {
      return getCurrentWindow().label;
    } catch {
      return "main";
    }
  }
  return "main";
}

const windowLabel = getWindowLabel();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {windowLabel === "widget" ? <WidgetApp /> : <App />}
  </React.StrictMode>
);
