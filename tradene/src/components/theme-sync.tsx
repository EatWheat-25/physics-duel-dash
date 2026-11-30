"use client";

import { useLayoutEffect } from "react";
import { readTheme } from "@/lib/theme";

// In development React resets <html> attributes once after loading, which
// drops the theme the head script set. Put it back before paint.
export function ThemeSync() {
  useLayoutEffect(() => {
    document.documentElement.setAttribute("data-theme", readTheme());
  }, []);
  return null;
}
