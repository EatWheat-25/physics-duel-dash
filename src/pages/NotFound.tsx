import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    document.title = "Page not found | BattleNerds";
    console.warn("404: no page at", location.pathname);
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 px-6">
      <div className="text-center space-y-4">
        <img src="/brand/mascot.png" alt="" className="w-28 h-auto mx-auto opacity-90" />
        <h1 className="text-5xl font-bold text-white">404</h1>
        <p className="text-lg text-white/70">This page doesn't exist.</p>
        <Link
          to="/"
          className="inline-block rounded-full bg-yellow-400 px-6 py-2 font-semibold text-slate-950 hover:bg-yellow-300 transition-colors"
        >
          Back to the lobby
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
