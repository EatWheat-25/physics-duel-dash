import { FriendsChemicalsLogo, PARENT_COMPANY } from "./friends-chemicals";

/**
 * The loading screen: the two halves of the logo slide in and click
 * together, then "Tradene" pops up underneath, with "from Friends Chemicals"
 * right under it. It is in the page itself, so it shows the moment a page
 * starts loading; SplashController keeps it up until the page's pictures
 * have loaded, and brings it back only when a page change is slow. Styles are in globals.css.
 */
export function SplashScreen() {
  return (
    <div className="splash" data-phase="intro" aria-hidden="true">
      <div className="splash-inner text-ink">
        {/* One picture per half, so each slides as a layer of its own. */}
        <div className="splash-mark">
          <svg viewBox="60 40 280 320" className="splash-half splash-half-left" fill="currentColor">
            <polygon points="192,56 79.4,121 79.4,251 192,316" />
          </svg>
          <svg viewBox="60 40 280 320" className="splash-half splash-half-right" fill="currentColor">
            <polygon points="208,84 320.6,149 320.6,279 208,344" />
          </svg>
        </div>
        <div className="splash-word-wrap">
          <span className="splash-word font-logo">
            Tradene
            <span className="splash-word-depth">Tradene</span>
          </span>
        </div>
        <div className="splash-from">
          <span className="splash-from-label">from</span>
          <span className="splash-from-brand">
            <FriendsChemicalsLogo className="splash-from-logo" />
            {PARENT_COMPANY}
          </span>
        </div>
      </div>
    </div>
  );
}
