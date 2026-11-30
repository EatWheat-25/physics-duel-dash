"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/report-error";

/**
 * Reports script errors that happen outside React's error pages, such as in
 * a button's click handler. Only errors from Tradene's own scripts are sent.
 */
export function ErrorListener() {
  useEffect(() => {
    function onError(event: ErrorEvent) {
      if (event.filename && !event.filename.startsWith(window.location.origin)) return;
      reportError(event.error ?? event.message);
    }
    function onRejection(event: PromiseRejectionEvent) {
      reportError(event.reason);
    }
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
