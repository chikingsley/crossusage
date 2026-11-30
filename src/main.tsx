import React from "react";
import ReactDOM from "react-dom/client";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { error as logError, warn as logWarn } from "@tauri-apps/plugin-log";
import { I18nProvider } from "@/components/i18n-provider";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { App } from "./App";
import { TrayHoverApp } from "@/components/tray-hover";
import "./index.css";
import "@/i18n";

// Forward console.error and console.warn to Tauri log file
function stringify(arg: unknown): string {
  if (arg === null) return "null";
  if (arg === undefined) return "undefined";
  if (typeof arg === "string") return arg;
  if (arg instanceof Error) return `${arg.name}: ${arg.message}`;
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

const originalError = console.error;
console.error = (...args: unknown[]) => {
  originalError(...args);
  logError(args.map(stringify).join(" ")).catch(() => {});
};

const originalWarn = console.warn;
console.warn = (...args: unknown[]) => {
  originalWarn(...args);
  logWarn(args.map(stringify).join(" ")).catch(() => {});
};

/**
 * macOS: undecorated tray popover with top arrow (`tauri-popover`).
 * Windows: frameless bottom-right tray flyout (`tauri-flyout`).
 * Linux: native window frame from `panel_linux::init`.
 */
if (isTauri()) {
  void (async () => {
    const platform = await invoke<string>("get_platform");
    if (platform === "macos") {
      document.documentElement.classList.add("tauri-popover");
    } else if (platform === "windows") {
      document.documentElement.classList.add("tauri-flyout");
    }
  })();
}

function isTrayHoverWindow(): boolean {
  if (!isTauri()) return false;
  try {
    return getCurrentWindow().label === "trayhover";
  } catch {
    return false;
  }
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isTrayHoverWindow() ? (
      <TrayHoverApp />
    ) : (
      <I18nProvider>
        <App />
      </I18nProvider>
    )}
  </React.StrictMode>,
);
