import { useEffect } from "react";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { GameProvider } from "@/hooks/useGame";
import Login from "@/pages/Login";
import Lobby from "@/pages/Lobby";
import Characters from "@/pages/Characters";
import Join from "@/pages/Join";
import Setup from "@/pages/Setup";
import Game from "@/pages/Game";
import Defs from "@/pages/Defs";
import EquipDebug from "@/pages/EquipDebug";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient();

const HASH_ROUTES = [
  "/lobby",
  "/characters",
  "/join",
  "/setup",
  "/play",
  "/defs",
  "/equipdebug",
];

/** History `/lobby` and `#lobby` (no slash) must land on hash `/lobby`. */
function useFleetHashLocation(): ReturnType<typeof useHashLocation> {
  const [loc, nav] = useHashLocation();
  useEffect(() => {
    const path = window.location.pathname.replace(/\/+$/, "") || "/";
    const hash = window.location.hash.replace(/^#/, "");
    if (
      (!hash || hash === "/") &&
      path !== "/" &&
      HASH_ROUTES.some((r) => path === r || path.startsWith(`${r}/`))
    ) {
      window.location.replace(
        `${window.location.origin}/#${path}${window.location.search}`,
      );
    }
  }, []);
  const normalized = loc.startsWith("/") ? loc : `/${loc}`;
  return [normalized, nav];
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={Login} />
      <Route path="/lobby" component={Lobby} />
      <Route path="/characters" component={Characters} />
      <Route path="/join/:code" component={Join} />
      <Route path="/setup" component={Setup} />
      <Route path="/play" component={Game} />
      <Route path="/defs" component={Defs} />
      <Route path="/equipdebug" component={EquipDebug} />
      <Route path="/equipdebug/:view" component={EquipDebug} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <GameProvider>
          {/* Hash routing keeps deep links (e.g. /#/join/<code>) independent of
              the artifact's mount path, so invite links work under any base. */}
          <WouterRouter hook={useFleetHashLocation}>
            <Router />
          </WouterRouter>
        </GameProvider>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
