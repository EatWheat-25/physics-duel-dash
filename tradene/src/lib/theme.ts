// Light, dark, or whatever the device is set to. The choice is kept in this
// browser only, so pages stay the same for everyone and can be cached.

export type Theme = "light" | "dark" | "system";

export const THEME_KEY = "tradene-theme";

export function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "dark" || saved === "system" ? saved : "light";
  } catch {
    return "light";
  }
}

export function applyTheme(theme: Theme) {
  // Save first: the guard in themeScript puts back whatever is saved.
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Private browsing: the choice lasts until the page is closed.
  }
  document.documentElement.setAttribute("data-theme", theme);
}

/**
 * Runs in <head> before the first paint, so there is no white flash. It then
 * keeps watching <html>: React wipes the attributes on <html> whenever it
 * rebuilds the page (after an error, for example), and the saved theme has to
 * come straight back. It also follows a change made in another tab.
 */
export const themeScript = `(function(){
var k="${THEME_KEY}",h=document.documentElement;
function want(){try{var t=localStorage.getItem(k);return t==="dark"||t==="system"?t:"light"}catch(e){return h.getAttribute("data-theme")||"light"}}
function apply(){var t=want();if(h.getAttribute("data-theme")!==t)h.setAttribute("data-theme",t)}
apply();
try{new MutationObserver(apply).observe(h,{attributes:true,attributeFilter:["data-theme"]})}catch(e){}
window.addEventListener("storage",function(e){if(e.key===k)apply()});
})()`.replace(/\n/g, "");
