"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DEFAULT_THEME, applyTheme, currentTheme, resolveTheme, savedTheme, subscribeTheme, type Theme } from "@/lib/dashboard/theme";
import { cn } from "@/lib/utils";

/** ?theme= is honoured once per page load; after that the saved choice (the switch) wins. */
let urlThemeHandled = false;

/**
 * Light / dark switch. The theme lives on <html data-theme> (set before first paint by the
 * inline script in app/layout.tsx) and in localStorage["dm-theme"]; this button only flips both.
 * The icon is chosen with CSS from that attribute, so it is right before React hydrates.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const theme = useSyncExternalStore<Theme>(subscribeTheme, currentTheme, () => DEFAULT_THEME);

  // In development, React's Strict Mode remount resets <html> to the attributes in JSX,
  // dropping what the inline script set. Re-apply before paint (a no-op in production).
  useLayoutEffect(() => {
    applyTheme(urlThemeHandled ? (savedTheme() ?? currentTheme()) : resolveTheme());
    urlThemeHandled = true;
  }, []);

  const next: Theme = theme === "dark" ? "light" : "dark";
  const label = `Switch to ${next} theme`;

  return (
    <Button
      size="icon"
      variant="ghost"
      aria-label={label}
      title={label}
      data-testid="theme-toggle"
      className={cn("shrink-0", className)}
      // Read the attribute at click time, so a click before hydration settles still flips correctly.
      onClick={() => applyTheme(currentTheme() === "dark" ? "light" : "dark", { save: true })}
    >
      {/* Dark theme shows the sun (go light); light theme shows the moon (go dark). */}
      <Sun aria-hidden="true" className="light:hidden" />
      <Moon aria-hidden="true" className="hidden light:block" />
    </Button>
  );
}
