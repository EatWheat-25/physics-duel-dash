import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const SITE = "BattleNerds";

// Default tab titles by address. Screens that know more (a subject, a challenge name)
// set their own title after this runs.
const TITLES: Array<[RegExp, string]> = [
  [/^\/$/, "Lobby"],
  [/^\/auth$/, "Sign in"],
  [/^\/reset-password$/, "Set a new password"],
  [/^\/onboarding$/, "Welcome"],
  [/^\/matchmaking-new$/, "Find a battle"],
  [/^\/(battle|online-battle-new)\//, "Battle"],
  [/^\/match-results\//, "Match results"],
  [/^\/campaign\/play$/, "Campaign"],
  [/^\/campaign$/, "Campaign"],
  [/^\/solo-challenge$/, "Solo challenge"],
  [/^\/practice$/, "Practice"],
  [/^\/admin/, "Admin"],
];

export function RouteTitle() {
  const { pathname } = useLocation();

  useEffect(() => {
    const match = TITLES.find(([pattern]) => pattern.test(pathname));
    document.title = match ? `${match[1]} | ${SITE}` : `Battle Nerds - Quiz Battle Game`;
  }, [pathname]);

  return null;
}
