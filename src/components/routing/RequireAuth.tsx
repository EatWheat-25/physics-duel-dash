import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

/**
 * Player screens need a signed-in account (guest or full). Signed-out visitors are sent
 * to /auth, which brings them back here once they have signed in.
 * AuthProvider only renders children after the session check, so `user` is settled here.
 */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/auth" replace state={{ from }} />;
  }

  return <>{children}</>;
}
