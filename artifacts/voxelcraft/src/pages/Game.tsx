import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useGame } from "@/hooks/useGame";
import { VoxelCanvas, type VoxelCanvasHandle } from "@/components/VoxelCanvas";
import { HUD } from "@/components/HUD";
import { InventoryPanel } from "@/components/InventoryPanel";
import { NpcChat } from "@/components/NpcChat";
import { QuestLog } from "@/components/QuestLog";
import { WorldControls } from "@/components/WorldControls";
import { Button } from "@/components/ui/button";

type Tab = "world" | "chat" | "inventory" | "quests";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "world", label: "World", icon: "🌍" },
  { id: "chat", label: "Villagers", icon: "💬" },
  { id: "inventory", label: "Inventory", icon: "🎒" },
  { id: "quests", label: "Quests", icon: "📜" },
];

function todClock(tod: number) {
  if (tod < 5 || tod >= 19) return "🌙";
  if (tod < 7) return "🌅";
  if (tod < 17) return "☀️";
  return "🌇";
}

export default function Game() {
  const { account, world, quests, lastSavedAt, logout, saveGame } = useGame();
  const [, navigate] = useLocation();
  const canvasRef = useRef<VoxelCanvasHandle>(null);
  const [tab, setTab] = useState<Tab>("world");
  const [panelOpen, setPanelOpen] = useState(true);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState({ pct: 0, msg: "INITIALIZING..." });

  useEffect(() => {
    if (!account) navigate("/");
  }, [account, navigate]);

  if (!account) return null;

  const regenerate = (seed: number, chunkIdx: number) => {
    const eng = canvasRef.current?.engine;
    if (!eng) return;
    setLoading(true);
    setProgress({ pct: 0, msg: "REBUILDING WORLD..." });
    eng.cfg.chunkIdx = chunkIdx;
    eng.generate(seed).catch(() => {
      // generation failed — drop the load screen so the UI isn't stuck on it
      setLoading(false);
    });
  };

  const activeQuests = quests.filter((q) => !q.completed).length;

  return (
    <div className="relative h-screen w-full overflow-hidden bg-black">
      <VoxelCanvas
        ref={canvasRef}
        seed={world.seed}
        chunkIdx={world.chunkIdx}
        tod={world.tod}
        autoRotate
        wireframe={false}
        onProgress={(pct, msg) => setProgress({ pct, msg })}
        onReady={() => setLoading(false)}
      />

      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 p-3">
        <div className="flex items-center gap-2 rounded-lg border border-card-border bg-card/80 px-3 py-1.5 backdrop-blur">
          <span className="text-lg">🧊</span>
          <div className="leading-tight">
            <div className="font-mono text-xs font-black uppercase tracking-tight">
              Voxel Realms
            </div>
            <div className="font-mono text-[10px] text-muted-foreground">
              {world.name} · {account.guest ? "Guest" : account.username}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-card-border bg-card/80 px-3 py-1.5 font-mono text-xs backdrop-blur">
            <span>{todClock(world.tod)}</span>
            <span className="text-muted-foreground">Day {world.dayCount}</span>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              saveGame();
              logout();
              navigate("/");
            }}
          >
            Exit
          </Button>
        </div>
      </div>

      <HUD />

      {/* Side panel toggle */}
      <button
        onClick={() => setPanelOpen((o) => !o)}
        className="absolute right-3 top-1/2 z-30 -translate-y-1/2 rounded-l-lg border border-card-border bg-card/90 px-1.5 py-4 backdrop-blur md:hidden"
        style={{ right: panelOpen ? undefined : 0 }}
      >
        {panelOpen ? "›" : "‹"}
      </button>

      {/* Side panel */}
      <div
        className={`absolute right-0 top-0 z-20 flex h-full w-full max-w-sm flex-col gap-3 p-3 pt-16 transition-transform ${
          panelOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex gap-1 rounded-lg border border-card-border bg-card/80 p-1 backdrop-blur">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`relative flex-1 rounded-md px-2 py-1.5 text-xs font-semibold transition ${
                tab === t.id
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted"
              }`}
            >
              <span className="mr-1">{t.icon}</span>
              <span className="hidden sm:inline">{t.label}</span>
              {t.id === "quests" && activeQuests > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[9px] font-black text-accent-foreground">
                  {activeQuests}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-card-border bg-card/85 p-4 backdrop-blur">
          {tab === "world" && (
            <WorldControls
              onRegenerate={regenerate}
              onTod={(tod) => canvasRef.current?.engine?.setTimeOfDay(tod)}
              onToggleRotate={(v) =>
                canvasRef.current?.engine?.setAutoRotate(v)
              }
              onToggleWireframe={(v) =>
                canvasRef.current?.engine?.setWireframe(v)
              }
            />
          )}
          {tab === "chat" && <NpcChat />}
          {tab === "inventory" && <InventoryPanel />}
          {tab === "quests" && <QuestLog />}
        </div>

        {lastSavedAt && (
          <div className="text-center font-mono text-[10px] text-muted-foreground">
            ☁ Saved {new Date(lastSavedAt).toLocaleTimeString()}
          </div>
        )}
      </div>

      {/* Loading overlay — looping animation covers the scene so the 3D render
          loop can pause and spend that power on world generation instead. */}
      {loading && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-black">
          <img
            src={`${import.meta.env.BASE_URL}loading.gif`}
            alt=""
            aria-hidden
            className="absolute inset-0 h-full w-full object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-black/40" />
          <div className="relative z-10 font-mono text-sm font-bold uppercase tracking-widest text-white drop-shadow-lg">
            {progress.msg}
          </div>
          <div className="relative z-10 h-2 w-64 overflow-hidden rounded-full border border-white/20 bg-white/10">
            <div
              className="h-full bg-gradient-to-r from-chart-1 to-primary transition-all"
              style={{ width: `${progress.pct}%` }}
            />
          </div>
          <div className="relative z-10 font-mono text-xs text-white/70">
            {Math.round(progress.pct)}%
          </div>
        </div>
      )}
    </div>
  );
}
