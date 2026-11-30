"use client";

import { useEffect } from "react";

/** How long the intro takes: the halves click, the name pops, "from" lands. */
const INTRO_MS = 2700;
/** Never cover the site for longer than this, whatever is still loading. */
const MAX_MS = 10000;
/** The fade at the end. */
const OUT_MS = 400;
/**
 * A page change faster than this shows no loading screen at all. Most are:
 * pages are fetched ahead of time when their links come into view.
 */
const SLOW_MS = 600;

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const nextFrame = () => new Promise<void>((done) => requestAnimationFrame(() => done()));

/** Resolves once the browser has finished loading the page and its pictures. */
function pageLoaded() {
  if (document.readyState === "complete") return Promise.resolve();
  return new Promise<void>((done) => window.addEventListener("load", () => done(), { once: true }));
}

/**
 * Resolves once every picture on screen has loaded (or failed). Pictures
 * further down the page load as you scroll, so they are not waited for.
 */
async function picturesOnScreen() {
  await nextFrame();
  const pending = Array.from(document.images).filter((img) => {
    if (img.complete || img.closest(".splash")) return false;
    const box = img.getBoundingClientRect();
    return box.bottom > 0 && box.top < window.innerHeight && box.width > 0;
  });
  // Pictures marked to load "when visible" can hold back while this screen
  // covers them; these are on screen, so fetch them now.
  for (const img of pending) img.loading = "eager";
  await Promise.all(pending.map(pictureLoaded));
}

/**
 * Resolves when a picture has loaded or failed, or once its download has
 * finished (some browsers hold off drawing it until it is visible).
 */
function pictureLoaded(img: HTMLImageElement) {
  return new Promise<void>((done) => {
    const check = setInterval(() => {
      const url = img.currentSrc || img.src;
      if (img.complete || (url && performance.getEntriesByName(url).length > 0)) finish();
    }, 100);
    function finish() {
      clearInterval(check);
      done();
    }
    img.addEventListener("load", finish, { once: true });
    img.addEventListener("error", finish, { once: true });
  });
}

/** Resolves once the address bar shows `target`, i.e. the new page is in. */
async function arrivedAt(target: string) {
  const started = Date.now();
  while (location.pathname + location.search !== target) {
    if (Date.now() - started > MAX_MS) return;
    await wait(50);
  }
}

/**
 * Runs the loading screen. It plays when the site is opened or reloaded and
 * stays up, the logo halves clicking together, until the page and its
 * pictures have loaded. Going to another page shows it only if that page
 * is slow to arrive, and then without the intro, just until it is in.
 */
export function SplashController() {
  useEffect(() => {
    const screen = document.querySelector<HTMLElement>(".splash");
    if (!screen) return;
    const el = screen;

    let showing = 0; // counts showings, so timers from an old one do nothing
    let timers: ReturnType<typeof setTimeout>[] = [];
    const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms));

    function hide(id: number) {
      if (id !== showing || el.dataset.phase === "out" || el.dataset.phase === "off") return;
      el.dataset.phase = "out";
      later(() => {
        if (id === showing) {
          el.dataset.phase = "off";
          delete el.dataset.quick;
        }
      }, OUT_MS);
    }

    // The page that was just opened or reloaded: the full intro, which began
    // when the page started loading, then wait for its pictures.
    {
      const id = ++showing;
      let introDone = false;
      let loaded = false;
      later(() => {
        introDone = true;
        if (loaded) hide(id);
        else if (id === showing) el.dataset.phase = "wait";
      }, Math.max(0, INTRO_MS - performance.now()));
      later(() => hide(id), MAX_MS);
      pageLoaded()
        .then(picturesOnScreen)
        .then(() => {
          loaded = true;
          if (introDone) hide(id);
        });
    }

    /**
     * Going to another page. If it has not arrived within SLOW_MS, fade the
     * screen in straight into the clicking loop, and take it away as soon as
     * the page is in. Pictures then load on the page as normal.
     */
    function navigating(target: string) {
      timers.forEach(clearTimeout);
      timers = [];
      if (el.dataset.phase !== "off") hide(showing);
      const id = ++showing;
      let shown = false;
      later(() => {
        if (id !== showing) return;
        shown = true;
        el.dataset.quick = "";
        el.dataset.phase = "wait";
      }, SLOW_MS);
      later(() => hide(id), MAX_MS);
      arrivedAt(target).then(() => {
        if (id !== showing) return;
        if (shown) later(() => hide(id), 150);
        else {
          timers.forEach(clearTimeout);
          timers = [];
          // Finish fading out the first-load screen if a click cut it short.
          if (el.dataset.phase === "out") later(() => (el.dataset.phase = "off"), OUT_MS);
        }
      });
    }

    // Clicking a link to another page on this site.
    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin) return;
      const target = url.pathname + url.search;
      if (target === location.pathname + location.search) return; // same page
      navigating(target);
    }

    // Capture, so this runs before links handle the click themselves.
    window.addEventListener("click", onClick, true);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener("click", onClick, true);
    };
  }, []);

  return null;
}
