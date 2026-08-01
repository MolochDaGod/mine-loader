import { lazy, Suspense } from "react";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PuterProvider } from "@/ai/PuterContext";
import NotFound from "@/pages/not-found";

const Studio = lazy(() => import("@/pages/Studio"));
const CharacterBuilder = lazy(() => import("@/pages/CharacterBuilder"));

const queryClient = new QueryClient();

function RouteFallback() {
  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center gap-4 bg-[#07090d] text-white">
      <h1 className="text-2xl font-black tracking-[0.18em] drop-shadow-[0_0_18px_rgba(59,130,246,0.45)]">
        VOXEL GRUDGE
      </h1>
      <div className="flex items-center gap-3 text-blue-300/80">
        <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
        <span className="font-mono text-[11px] tracking-[0.4em]">INITIATING</span>
      </div>
    </div>
  );
}

function Router() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Switch>
        <Route path="/" component={Studio} />
        <Route path="/characters" component={CharacterBuilder} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <PuterProvider>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </PuterProvider>
    </QueryClientProvider>
  );
}

export default App;
