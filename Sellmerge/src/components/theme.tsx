"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

/** Runs before paint so the page never flashes the wrong theme. */
export const THEME_SCRIPT = `try{if(localStorage.getItem('sm-theme')==='light')document.documentElement.classList.add('light')}catch(e){}`;

function subscribe(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => obs.disconnect();
}

export function useIsDark() {
  return useSyncExternalStore(
    subscribe,
    () => !document.documentElement.classList.contains("light"),
    () => true,
  );
}

export function toggleTheme() {
  const light = !document.documentElement.classList.contains("light");
  document.documentElement.classList.toggle("light", light);
  const dark = !light;
  try {
    localStorage.setItem("sm-theme", dark ? "dark" : "light");
  } catch {}
}

export function ThemeToggle() {
  const dark = useIsDark();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="btn-ghost h-8 w-8 p-0"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
    >
      {dark ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}
