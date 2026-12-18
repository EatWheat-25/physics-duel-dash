import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CharacterProvider } from "@/hooks/useCharacter";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ElevatorShutterProvider } from "@/components/transitions/ElevatorShutterTransition";
import { AuthProvider } from "./contexts/AuthContext";
import { ProtectedAdminRoute } from "./components/ProtectedAdminRoute";
import { RequireAuth } from "./components/routing/RequireAuth";
import { RouteTitle } from "./components/routing/RouteTitle";
import Home from "./routes/Home";

// Every screen except Home is loaded on demand, so a player never downloads
// the admin tools (or any screen they do not open).
const Auth = lazy(() => import("./pages/Auth"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const LobbyNew = lazy(() => import("./pages/LobbyNew"));
const BattleConnected = lazy(() => import("./pages/BattleConnected"));
const MatchResults = lazy(() => import("./pages/MatchResults"));
const CampaignMode = lazy(() => import("./pages/CampaignMode"));
const SoloChallenge = lazy(() => import("./pages/SoloChallenge"));
const Practice = lazy(() => import("./pages/Practice"));
const Profile = lazy(() => import("./pages/Profile"));
const Career = lazy(() => import("./pages/Career"));
const DailyChallenge = lazy(() => import("./routes/DailyChallenge"));
const Study = lazy(() => import("./routes/Study"));
const Modules = lazy(() => import("./routes/Modules"));
const Challenges = lazy(() => import("./routes/Challenges"));
const Progression = lazy(() => import("./routes/Progression"));
const Shop = lazy(() => import("./routes/Shop"));
const Customize = lazy(() => import("./routes/Customize"));
const Loadout = lazy(() => import("./routes/Loadout"));
const NotFound = lazy(() => import("./pages/NotFound"));

const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const AdminQuestions = lazy(() => import("./pages/AdminQuestions"));
const AdminDiagrams = lazy(() => import("./pages/AdminDiagrams"));
const AdminEndgamePreview = lazy(() => import("./pages/AdminEndgamePreview"));
const AdminChemPreview = lazy(() => import("./pages/AdminChemPreview"));
const AdminTestMatch = lazy(() => import("./pages/AdminTestMatch"));

// Dev/debug tooling: routed only on a local dev server.
const DebugQuestions = lazy(() => import("./pages/DebugQuestions"));
const MatchSandbox = lazy(() => import("./pages/MatchSandbox"));
const DevResultsPreview = lazy(() => import("./pages/DevResultsPreview"));
const SupabaseDebug = lazy(() => import("./pages/SupabaseDebug"));
const DevContractTest = lazy(() => import("./pages/DevContractTest").then((m) => ({ default: m.DevContractTest })));
const DevDatabaseTest = lazy(() => import("./pages/DevDatabaseTest").then((m) => ({ default: m.DevDatabaseTest })));
const DevMapperTest = lazy(() => import("./pages/DevMapperTest").then((m) => ({ default: m.DevMapperTest })));

const queryClient = new QueryClient();

const ScreenLoading = () => (
  <div className="h-full min-h-screen flex items-center justify-center bg-slate-950" role="status" aria-label="Loading">
    <div className="h-8 w-8 rounded-full border-2 border-white/20 border-t-white/80 animate-spin" />
  </div>
);

const App = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <CharacterProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <ElevatorShutterProvider>
              <AuthProvider>
                <RouteTitle />
                <div className="h-full overflow-hidden">
                  <div className="h-full overflow-auto">
                    <Suspense fallback={<ScreenLoading />}>
                      <Routes>
                        <Route path="/" element={<Home />} />
                        <Route path="/auth" element={<Auth />} />
                        <Route path="/reset-password" element={<ResetPassword />} />
                        <Route path="/onboarding" element={<Onboarding />} />

                        {/* Online 1v1 */}
                        <Route path="/matchmaking-new" element={<RequireAuth><LobbyNew /></RequireAuth>} />
                        <Route path="/battle/:matchId" element={<RequireAuth><BattleConnected /></RequireAuth>} />
                        <Route path="/online-battle-new/:matchId" element={<RequireAuth><BattleConnected /></RequireAuth>} />
                        <Route path="/match-results/:matchId" element={<RequireAuth><MatchResults /></RequireAuth>} />

                        {/* Solo modes */}
                        <Route path="/campaign" element={<RequireAuth><CampaignMode /></RequireAuth>} />
                        <Route path="/campaign/play" element={<RequireAuth><SoloChallenge /></RequireAuth>} />
                        <Route path="/solo-challenge" element={<RequireAuth><SoloChallenge /></RequireAuth>} />
                        <Route path="/practice" element={<RequireAuth><Practice /></RequireAuth>} />

                        {/* Player hub */}
                        <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
                        <Route path="/career" element={<RequireAuth><Career /></RequireAuth>} />
                        <Route path="/daily-challenge" element={<RequireAuth><DailyChallenge /></RequireAuth>} />
                        <Route path="/study" element={<RequireAuth><Study /></RequireAuth>} />
                        <Route path="/modules" element={<RequireAuth><Modules /></RequireAuth>} />
                        <Route path="/challenges" element={<RequireAuth><Challenges /></RequireAuth>} />
                        <Route path="/progression" element={<RequireAuth><Progression /></RequireAuth>} />
                        <Route path="/shop" element={<RequireAuth><Shop /></RequireAuth>} />
                        <Route path="/customize" element={<RequireAuth><Customize /></RequireAuth>} />
                        <Route path="/loadout" element={<RequireAuth><Loadout /></RequireAuth>} />

                        {/* Old screens were removed; their addresses lead to the current ones. */}
                        <Route path="/lobby" element={<Navigate to="/matchmaking-new" replace />} />
                        <Route path="/battle/queue" element={<Navigate to="/matchmaking-new" replace />} />
                        <Route path="/battle" element={<Navigate to="/matchmaking-new" replace />} />
                        <Route path="/battle-simple/:matchId" element={<Navigate to="/matchmaking-new" replace />} />
                        <Route path="/physics-battle" element={<Navigate to="/" replace />} />
                        <Route path="/old-home" element={<Navigate to="/" replace />} />
                        <Route path="/game-modes" element={<Navigate to="/campaign" replace />} />
                        <Route path="/modes" element={<Navigate to="/campaign" replace />} />
                        <Route path="/offline" element={<Navigate to="/campaign" replace />} />

                        {/* Admin */}
                        <Route path="/admin/login" element={<AdminLogin />} />
                        <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
                        <Route
                          path="/admin/dashboard"
                          element={
                            <ProtectedAdminRoute>
                              <AdminDashboard />
                            </ProtectedAdminRoute>
                          }
                        />
                        <Route path="/admin/questions" element={<AdminQuestions />} />
                        <Route
                          path="/admin/test-match"
                          element={
                            <ProtectedAdminRoute>
                              <AdminTestMatch />
                            </ProtectedAdminRoute>
                          }
                        />
                        <Route
                          path="/admin/diagrams"
                          element={
                            <ProtectedAdminRoute>
                              <AdminDiagrams />
                            </ProtectedAdminRoute>
                          }
                        />
                        <Route
                          path="/admin/preview/endgame"
                          element={
                            <ProtectedAdminRoute>
                              <AdminEndgamePreview />
                            </ProtectedAdminRoute>
                          }
                        />
                        <Route
                          path="/admin/preview/chem"
                          element={
                            // Static drawings only, so it is open on a local dev server for quick checking.
                            import.meta.env.DEV ? (
                              <AdminChemPreview />
                            ) : (
                              <ProtectedAdminRoute>
                                <AdminChemPreview />
                              </ProtectedAdminRoute>
                            )
                          }
                        />

                        {import.meta.env.DEV && (
                          <>
                            <Route path="/debug/questions" element={<DebugQuestions />} />
                            <Route path="/dev/match-sandbox" element={<MatchSandbox />} />
                            <Route path="/dev/results-preview" element={<DevResultsPreview />} />
                            {/* Same two-player test page without the admin check, for local dev only. */}
                            <Route path="/dev/test-match" element={<AdminTestMatch />} />
                            <Route path="/dev/contract-test" element={<DevContractTest />} />
                            <Route path="/dev/db-test" element={<DevDatabaseTest />} />
                            <Route path="/dev/mapper-test" element={<DevMapperTest />} />
                            <Route path="/supabase-debug" element={<SupabaseDebug />} />
                          </>
                        )}

                        {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                        <Route path="*" element={<NotFound />} />
                      </Routes>
                    </Suspense>
                  </div>
                </div>
              </AuthProvider>
            </ElevatorShutterProvider>
          </BrowserRouter>
        </TooltipProvider>
      </CharacterProvider>
    </QueryClientProvider>
  );
};

export default App;
