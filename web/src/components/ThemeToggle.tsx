"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem("baolex_theme");
    const isDark =
      saved === "dark" ||
      (!saved && window.matchMedia("(prefers-color-scheme: dark)").matches);
    setDark(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);

  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    window.localStorage.setItem("baolex_theme", next ? "dark" : "light");
  };

  return (
    <button
      type="button"
      onClick={toggle}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5D8C3] bg-white text-[#5C4330] transition-colors hover:border-[#C68B22] hover:bg-[#FDF5E3] hover:text-[#261409]"
      title={dark ? "Passer au thème Ivoire" : "Passer au thème Ébène"}
      aria-label="Basculer le thème clair/sombre"
    >
      {dark ? (
        <Sun className="h-3.5 w-3.5 text-[#D49B35]" />
      ) : (
        <Moon className="h-3.5 w-3.5" />
      )}
    </button>
  );
}
