import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import {
  useGetLobbyWorlds,
  useCreateLobbyWorld,
  useRotateLobbyInvite,
  useJoinLobbyWorld,
  useGenerateDungeon,
} from "@workspace/api-client-react";
import type { LobbyWorld } from "@workspace/api-client-react";
import { useGame } from "@/hooks/useGame";
import { Button } from "@/components/ui/button";
import {
  MAP_TEMPLATES,
  DUNGEON_TEMPLATES,
  buildDungeonWorldFile,
  mapTemplateGroup,
  mapTemplateKit,
  type MapGroup,
  type MapTemplate,
} from "@/lib/mapTemplates";
import type { DungeonSpec } from "@/lib/editorTypes";
import type { WorldFile } from "@/lib/worldShare";
import { DungeonMinimap } from "@/components/DungeonMinimap";
import RealmBackground from "@/components/RealmBackground";
import grudgeLogo from "@/assets/grudge-logo.png";
import {
  fourSlotRoster,
  GUEST_EXPLORER_ID,
  guestExplorerCharacter,
} from "@/lib/fleetCharacters";
import { resolvePlayerAvatar } from "@/lib/playerAvatarResolve";

/** Build a shareable invite URL (hash route) for a code. */
function inviteUrl(code: string): string {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#/join/${encodeURIComponent(code)}`;
}

const GROUP_ORDER: { id: MapGroup; title: string; blurb: string }[] = [
  {
    id: "home",
    title: "Home · Lobby · Deploy Test",
    blurb:
      "Default: Water Taiga Village (SI-scaled landmark, E-vendors, pathfinding). Also starter village, pirate test, lobby hub.",
  },
  {
    id: "islands",
    title: "Island Seed Prefabs",
    blurb:
      "Home · mountain · volcanic · tropical · plains · boss · event — fixed seeds for world-map pins + playtests.",
  },
  {
    id: "survival",
    title: "Survival Seeds",
    blurb: "Minecraft-style procedural worlds — fixed seeds, biomes, caves, ore.",
  },
  {
    id: "sector",
    title: "Ocean Sectors",
    blurb: "Nine fleet sector shells for sails, trade, and exploration.",
  },
  {
    id: "event",
    title: "Events",
    blurb: "Timed and landmark event pads — taverns, turtles, arenas.",
  },
  {
    id: "reward",
    title: "Rewards",
    blurb: "High-tier harvest reward islands.",
  },
  {
    id: "instance",
    title: "Instances",
    blurb: "Instanced encounter shells.",
  },
  {
    id: "boss",
    title: "Boss Arenas",
    blurb: "Walled team-vs-boss bowls.",
  },
];

export default function Lobby() {
  const {
    account,
    setCurrentWorld,
    flushWorld,
    setInventory,
    fleetCharacters,
    selectFleetCharacter,
    refreshFleetCharacters,
  } = useGame();
  const [, navigate] = useLocation();
  const [newName, setNewName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [mapFilter, setMapFilter] = useState<"all" | MapGroup>("all");

  const signedIn = !!account?.sessionToken;
  const hasAccount = !!account;

  const worldsQuery = useGetLobbyWorlds({
    query: {
      enabled: signedIn,
      queryKey: ["lobby", "worlds"],
    },
  });
  const createWorld = useCreateLobbyWorld();
  const rotateInvite = useRotateLobbyInvite();
  const joinWorld = useJoinLobbyWorld();

  const groupedMaps = useMemo(() => {
    const list =
      mapFilter === "all"
        ? MAP_TEMPLATES
        : MAP_TEMPLATES.filter((t) => mapTemplateGroup(t) === mapFilter);
    const byGroup = new Map<MapGroup, MapTemplate[]>();
    for (const tpl of list) {
      const g = mapTemplateGroup(tpl);
      const arr = byGroup.get(g) ?? [];
      arr.push(tpl);
      byGroup.set(g, arr);
    }
    return GROUP_ORDER.map((sec) => ({
      ...sec,
      maps: byGroup.get(sec.id) ?? [],
    })).filter((sec) => sec.maps.length > 0);
  }, [mapFilter]);

  // Offline guests + signed-in players both get solo maps. Only multiplayer
  // lobby worlds require Grudge ID (sessionToken). Matches Replit UX where
  // guests could always pick a seed / pre-made map.
  if (!hasAccount) {
    return (
      <Shell>
        <p className="text-center font-mono text-sm text-muted-foreground">
          Sign in or play offline to choose a world.
        </p>
        <Button className="mt-4 w-full" onClick={() => navigate("/")}>
          Back to sign in
        </Button>
      </Shell>
    );
  }

  // Owners pass through the pre-game setup screen (world map + content
  // toggles); joiners adopt the owner's selections from the server scene, so
  // they drop straight into Play. `quick` skips setup for owners too.
  const enterWorld = (w: LobbyWorld, quick = false) => {
    setCurrentWorld({
      id: w.id,
      name: w.name,
      isPublic: w.isPublic,
      seed: w.seed,
      chunkIdx: w.chunkIdx,
    });
    navigate(quick || !w.isOwner ? "/play" : "/setup");
  };

  // Solo (local save) world: setup first, or quick-play straight in.
  const enterSolo = (quick: boolean) => {
    setCurrentWorld(null);
    navigate(quick ? "/play" : "/setup");
  };

  // Load a WorldFile into the solo save and drop straight into it.
  const enterWorldFile = (
    file: WorldFile,
    opts?: { kit?: "survival" | "island" | "none" },
  ) => {
    setCurrentWorld(null);
    flushWorld(
      {
        seed: file.world.seed,
        chunkIdx: file.world.chunkIdx,
        tod: file.world.tod,
      },
      file.scene,
    );
    const kit = opts?.kit ?? "none";
    if (kit === "island" || kit === "survival") {
      void import("@/lib/raftUpgrade").then((mod) => {
        const items =
          kit === "survival"
            ? mod.survivalStarterInventory()
            : mod.islandTestStarterInventory();
        setInventory(
          () => items as import("@/lib/gameTypes").InventoryItem[],
        );
      });
    }
    navigate("/play");
  };

  const enterMap = (tpl: MapTemplate) =>
    enterWorldFile(tpl.build(), { kit: mapTemplateKit(tpl) });

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) return;
    setActionError(null);
    try {
      const world = await createWorld.mutateAsync({ data: { name } });
      setNewName("");
      await worldsQuery.refetch();
      enterWorld(world);
    } catch {
      setActionError("Couldn't create that world. Try again.");
    }
  };

  const handleJoinByCode = async () => {
    const code = joinCode.trim();
    if (!code) return;
    setActionError(null);
    try {
      const world = await joinWorld.mutateAsync({ data: { code } });
      setJoinCode("");
      await worldsQuery.refetch();
      enterWorld(world);
    } catch {
      setActionError("That invite code is invalid or has expired.");
    }
  };

  const handleInvite = async (w: LobbyWorld) => {
    setActionError(null);
    try {
      const reply = await rotateInvite.mutateAsync({ id: w.id });
      const url = inviteUrl(reply.inviteCode);
      try {
        await navigator.clipboard.writeText(url);
        setCopied(w.id);
        setTimeout(() => setCopied((c) => (c === w.id ? null : c)), 2500);
      } catch {
        setActionError(url);
      }
      await worldsQuery.refetch();
    } catch {
      setActionError("Couldn't generate an invite link. Try again.");
    }
  };

  const worlds = worldsQuery.data?.worlds ?? [];
  const publicWorlds = worlds.filter((w) => w.isPublic);
  const privateWorlds = worlds.filter((w) => !w.isPublic);

  return (
    <Shell wide>
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="font-mono text-sm font-bold uppercase tracking-widest text-accent">
            Choose a World
          </h2>
          <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
            {signedIn
              ? "Fleet lobby · seeds, islands, multiplayer"
              : "Offline · solo seeds & maps (sign in for shared worlds)"}
          </p>
        </div>
        <button
          onClick={() => navigate("/")}
          className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:text-accent"
        >
          ← {signedIn ? "Sign out" : "Home"}
        </button>
      </div>

      {/* Game loop strip */}
      <div className="mb-3 rounded-lg border border-accent/25 bg-card/60 px-3 py-2">
        <p className="font-mono text-[10px] uppercase tracking-widest text-accent">
          Game flow
        </p>
        <ol className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-muted-foreground">
          <li className="text-foreground">1. Pick hero (4-slot)</li>
          <li>2. Choose unique map shell</li>
          <li>3. Play · harvest · craft · fight</li>
          <li>4. Pathfind NPCs · foe brains attack</li>
        </ol>
      </div>

      {/* Active character — 4-slot clear load into every map */}
      <div className="mb-4 rounded-lg border border-amber-500/30 bg-amber-950/20 px-3 py-2.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-widest text-amber-200/80">
            Active character → avatar in play
          </span>
          <div className="flex items-center gap-2">
            {signedIn && (
              <button
                type="button"
                onClick={() => void refreshFleetCharacters()}
                className="font-mono text-[10px] uppercase tracking-wider text-accent hover:underline"
              >
                Refresh
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate("/characters")}
              className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300 hover:underline"
            >
              Full 4-slot →
            </button>
          </div>
        </div>
        {(() => {
          const slots = fourSlotRoster(fleetCharacters);
          const activeId =
            account?.characterId ||
            fleetCharacters[0]?.id ||
            GUEST_EXPLORER_ID;
          const guest = guestExplorerCharacter();
          const active =
            activeId === GUEST_EXPLORER_ID
              ? guest
              : fleetCharacters.find((c) => c.id === activeId) || guest;
          const plan = resolvePlayerAvatar(active);
          return (
            <>
              <div className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => selectFleetCharacter(GUEST_EXPLORER_ID)}
                  className={`rounded-md border px-2 py-2 text-left transition ${
                    activeId === GUEST_EXPLORER_ID
                      ? "border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/40"
                      : "border-card-border bg-card/40 hover:border-accent/40"
                  }`}
                >
                  <span className="block font-mono text-[10px] text-muted-foreground">
                    Slot · guest
                  </span>
                  <span className="block truncate font-mono text-xs font-bold text-foreground">
                    Explorer
                  </span>
                  <span className="block font-mono text-[9px] text-accent">
                    box_hero · full anims
                  </span>
                </button>
                {slots.map((ch, i) => {
                  if (!ch) {
                    return (
                      <button
                        key={`empty-${i}`}
                        type="button"
                        onClick={() => navigate("/characters")}
                        className="rounded-md border border-dashed border-card-border/60 bg-card/20 px-2 py-2 text-left"
                      >
                        <span className="block font-mono text-[10px] text-muted-foreground">
                          Slot {i + 1}
                        </span>
                        <span className="block font-mono text-xs text-muted-foreground">
                          Empty · create
                        </span>
                      </button>
                    );
                  }
                  const p = resolvePlayerAvatar(ch);
                  const on = activeId === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => selectFleetCharacter(ch.id)}
                      className={`rounded-md border px-2 py-2 text-left transition ${
                        on
                          ? "border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/40"
                          : "border-card-border bg-card/40 hover:border-accent/40"
                      }`}
                    >
                      <span className="block font-mono text-[10px] text-muted-foreground">
                        Slot {typeof ch.slotIndex === "number" ? ch.slotIndex + 1 : i + 1}
                      </span>
                      <span className="block truncate font-mono text-xs font-bold text-foreground">
                        {ch.name}
                      </span>
                      <span className="block truncate font-mono text-[9px] text-accent">
                        {p.pipeline} · {p.catalogKey}
                        {ch.raceId ? ` · ${ch.raceId}` : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="font-mono text-[10px] text-muted-foreground">
                Playing as{" "}
                <strong className="text-foreground">{active.name}</strong>
                {" · "}
                mesh <code className="text-accent">{plan.catalogKey}</code>
                {" · "}
                {plan.pipeline}
                {" · "}
                weapon {plan.weaponStyle}. Loads into every map, boss, and room.
              </p>
            </>
          );
        })()}
      </div>

      {signedIn && worldsQuery.isLoading && (
        <p className="py-2 text-center font-mono text-xs text-muted-foreground">
          Loading shared worlds…
        </p>
      )}
      {signedIn && worldsQuery.isError && (
        <p className="py-2 text-center font-mono text-xs text-destructive">
          Couldn&apos;t load shared worlds. Solo maps still work.
        </p>
      )}

      {actionError && (
        <div className="mb-3 break-all rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-center font-mono text-[11px] text-destructive">
          {actionError}
        </div>
      )}

      <Section title="Your Local World">
        <div className="flex items-center gap-3 rounded-lg border border-accent/30 bg-accent/5 px-3 py-2.5">
          <div className="min-w-0 flex-1">
            <span className="block truncate font-mono text-sm font-bold text-foreground">
              🏕️ Custom seed world
            </span>
            <span className="font-mono text-[10px] text-muted-foreground">
              Procedural terrain — pick seed, size & content in Setup
            </span>
          </div>
          <button
            onClick={() => enterSolo(true)}
            data-testid="button-solo-quick"
            className="rounded-md border border-card-border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:text-accent"
          >
            Quick Play
          </button>
          <Button size="sm" onClick={() => enterSolo(false)} data-testid="button-solo-setup">
            Setup
          </Button>
        </div>
      </Section>

      {/* Map group filter chips */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        <FilterChip
          active={mapFilter === "all"}
          onClick={() => setMapFilter("all")}
          label="All maps"
        />
        {GROUP_ORDER.map((g) => (
          <FilterChip
            key={g.id}
            active={mapFilter === g.id}
            onClick={() => setMapFilter(g.id)}
            label={g.title}
          />
        ))}
      </div>

      {groupedMaps.map((sec) => (
        <Section key={sec.id} title={sec.title} blurb={sec.blurb}>
          {sec.maps.map((tpl) => (
            <MapRow key={tpl.id} template={tpl} onEnter={() => enterMap(tpl)} />
          ))}
        </Section>
      ))}

      <Section title="Dungeon Forge">
        <DungeonForge onPlay={(file) => enterWorldFile(file)} />
      </Section>

      <Section title="Dungeons">
        {DUNGEON_TEMPLATES.map((tpl) => (
          <DungeonRow
            key={tpl.id}
            template={tpl}
            onEnter={() => enterMap(tpl)}
          />
        ))}
      </Section>

      {signedIn && publicWorlds.length > 0 && (
        <Section title="Public Worlds">
          {publicWorlds.map((w) => (
            <WorldRow
              key={w.id}
              world={w}
              copied={copied === w.id}
              busy={rotateInvite.isPending}
              onEnter={() => enterWorld(w)}
              onQuickEnter={() => enterWorld(w, true)}
              onInvite={() => handleInvite(w)}
            />
          ))}
        </Section>
      )}

      {signedIn && (
        <Section title="Your Private Worlds">
          {privateWorlds.length === 0 && !worldsQuery.isLoading && (
            <p className="px-1 py-2 font-mono text-[11px] text-muted-foreground">
              No private worlds yet. Create one below.
            </p>
          )}
          {privateWorlds.map((w) => (
            <WorldRow
              key={w.id}
              world={w}
              copied={copied === w.id}
              busy={rotateInvite.isPending}
              onEnter={() => enterWorld(w)}
              onQuickEnter={() => enterWorld(w, true)}
              onInvite={() => handleInvite(w)}
            />
          ))}
        </Section>
      )}

      {signedIn && (
        <>
          <div className="mt-5 border-t border-card-border pt-4">
            <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              New private world
            </label>
            <div className="flex gap-2">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleCreate();
                }}
                maxLength={40}
                placeholder="World name"
                className="flex-1 rounded-md border border-card-border bg-background/60 px-3 py-2 font-mono text-sm text-foreground outline-none focus:border-accent"
              />
              <Button
                onClick={handleCreate}
                disabled={!newName.trim() || createWorld.isPending}
              >
                {createWorld.isPending ? "Creating…" : "Create"}
              </Button>
            </div>
          </div>

          <div className="mt-4">
            <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Join with an invite code
            </label>
            <div className="flex gap-2">
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleJoinByCode();
                }}
                placeholder="Paste invite code"
                className="flex-1 rounded-md border border-card-border bg-background/60 px-3 py-2 font-mono text-sm text-foreground outline-none focus:border-accent"
              />
              <Button
                onClick={handleJoinByCode}
                disabled={!joinCode.trim() || joinWorld.isPending}
              >
                {joinWorld.isPending ? "Joining…" : "Join"}
              </Button>
            </div>
          </div>
        </>
      )}

      {!signedIn && (
        <div className="mt-5 rounded-lg border border-amber-400/30 bg-amber-400/5 px-3 py-3 text-center">
          <p className="font-mono text-[11px] text-muted-foreground">
            Sign in with Grudge ID for multiplayer lobby worlds, invites, and fleet
            characters.
          </p>
          <Button
            size="sm"
            className="mt-2"
            onClick={() => navigate("/")}
          >
            Sign in with Grudge ID
          </Button>
        </div>
      )}
    </Shell>
  );
}

function FilterChip({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider transition ${
        active
          ? "bg-accent/25 text-accent ring-1 ring-accent/50"
          : "bg-background/40 text-muted-foreground hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );
}

function Shell({
  children,
  wide,
}: {
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="relative flex min-h-screen w-full items-start justify-center overflow-x-hidden overflow-y-auto bg-[#0a1410] p-4 py-8">
      <RealmBackground />
      <div
        className={`relative w-full rounded-xl border-2 border-card-border bg-card/85 p-6 shadow-2xl backdrop-blur-md sm:p-8 ${
          wide ? "max-w-2xl" : "max-w-lg"
        }`}
      >
        <div className="mb-5 text-center">
          <div className="mb-1 text-4xl">🧊</div>
          <h1 className="font-mono text-2xl font-black uppercase tracking-tight text-foreground">
            Voxel Realms
          </h1>
          <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.3em] text-accent">
            Mine-Loader · Grudge Studio
          </p>
        </div>
        {children}
        <div className="mt-6 flex flex-col items-center gap-1.5 border-t border-card-border pt-5">
          <img
            src={grudgeLogo}
            alt="Grudge Studio"
            className="h-10 w-10 object-contain drop-shadow-[0_2px_8px_rgba(212,175,55,0.35)]"
          />
          <span className="font-mono text-[10px] uppercase tracking-[0.35em] text-muted-foreground">
            A <span className="font-bold text-amber-400">Grudge Studio</span> Game
          </span>
          <span className="font-mono text-[9px] text-muted-foreground/70">
            vercel · railway · cloudflare · off replit
          </span>
        </div>
      </div>
    </div>
  );
}

function MapRow({
  template,
  onEnter,
}: {
  template: MapTemplate;
  onEnter: () => void;
}) {
  const kit = mapTemplateKit(template);
  const icon = template.icon ?? "🗺️";
  return (
    <div className="flex items-center gap-3 rounded-lg border border-card-border bg-background/50 px-3 py-2.5 transition hover:border-accent/40 hover:bg-background/70">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="truncate font-mono text-sm font-bold text-foreground">
            {icon} {template.name}
          </span>
          <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-emerald-400">
            {template.size}
          </span>
          {template.seedLabel != null && (
            <span className="rounded bg-sky-400/15 px-1.5 py-0.5 font-mono text-[9px] tabular-nums text-sky-300">
              seed {template.seedLabel}
            </span>
          )}
          {kit === "survival" && (
            <span className="rounded bg-amber-400/15 px-1.5 py-0.5 font-mono text-[9px] uppercase text-amber-300">
              starter kit
            </span>
          )}
          {kit === "island" && (
            <span className="rounded bg-violet-400/15 px-1.5 py-0.5 font-mono text-[9px] uppercase text-violet-300">
              unique shell
            </span>
          )}
        </div>
        <span className="font-mono text-[10px] leading-tight text-muted-foreground">
          {template.blurb}
        </span>
      </div>
      <Button size="sm" onClick={onEnter} data-testid={`play-map-${template.id}`}>
        Play
      </Button>
    </div>
  );
}

function DungeonRow({
  template,
  onEnter,
}: {
  template: MapTemplate;
  onEnter: () => void;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-card-border bg-background/50 px-3 py-2.5">
      {template.dungeon && (
        <DungeonMinimap
          spec={template.dungeon}
          size={64}
          className="shrink-0 rounded border border-card-border"
        />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-mono text-sm font-bold text-foreground">
            🏰 {template.name}
          </span>
          <span className="rounded bg-rose-400/20 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-rose-400">
            {template.size}
          </span>
        </div>
        <span className="font-mono text-[10px] leading-tight text-muted-foreground">
          {template.blurb}
        </span>
      </div>
      <Button size="sm" onClick={onEnter}>
        Enter
      </Button>
    </div>
  );
}

/**
 * AI Dungeon Forge: plain-language → validated DungeonSpec + minimap preview.
 */
function DungeonForge({ onPlay }: { onPlay: (file: WorldFile) => void }) {
  const [prompt, setPrompt] = useState("");
  const [result, setResult] = useState<{ name: string; spec: DungeonSpec } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const generate = useGenerateDungeon();

  const forge = async () => {
    const text = prompt.trim();
    if (!text) return;
    setError(null);
    try {
      const reply = await generate.mutateAsync({ data: { prompt: text } });
      setResult({ name: reply.name, spec: reply.spec as DungeonSpec });
    } catch {
      setResult(null);
      setError(
        "The forge couldn't shape that dungeon. Tweak your description and try again.",
      );
    }
  };

  const play = () => {
    if (!result) return;
    onPlay(buildDungeonWorldFile(result.name, result.spec));
  };

  return (
    <div className="rounded-lg border border-card-border bg-background/50 p-3">
      <p className="mb-2 font-mono text-[10px] leading-tight text-muted-foreground">
        Describe a dungeon and forge it into a playable map — e.g.{" "}
        <span className="text-accent">
          &quot;an icy crypt with a frozen lake, hidden treasure and a dragon boss&quot;
        </span>
        .
      </p>
      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void forge();
        }}
        maxLength={600}
        rows={2}
        placeholder="Describe your dungeon…"
        className="w-full resize-none rounded-md border border-card-border bg-background/60 px-3 py-2 font-mono text-sm text-foreground outline-none focus:border-accent"
      />
      <div className="mt-2 flex items-center gap-2">
        <Button
          size="sm"
          onClick={forge}
          disabled={!prompt.trim() || generate.isPending}
        >
          {generate.isPending
            ? "Forging…"
            : result
              ? "Re-forge"
              : "Forge dungeon"}
        </Button>
        {generate.isPending && (
          <span className="font-mono text-[10px] text-muted-foreground">
            The forge is shaping your dungeon…
          </span>
        )}
      </div>

      {error && (
        <div className="mt-2 rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 font-mono text-[11px] text-destructive">
          {error}
        </div>
      )}

      {result && !generate.isPending && (
        <div className="mt-3 flex items-center gap-3 rounded-lg border border-card-border bg-background/40 px-3 py-2.5">
          <DungeonMinimap
            spec={result.spec}
            size={72}
            className="shrink-0 rounded border border-card-border"
          />
          <div className="min-w-0 flex-1">
            <span className="block truncate font-mono text-sm font-bold text-foreground">
              🏰 {result.name}
            </span>
            <span className="font-mono text-[10px] leading-tight text-muted-foreground">
              {result.spec.cells.length}×
              {result.spec.cells.reduce((m, r) => Math.max(m, r.length), 0)} grid
              {result.spec.boss ? ` · boss: ${result.spec.boss.name}` : ""}
            </span>
          </div>
          <Button size="sm" onClick={play}>
            Play
          </Button>
        </div>
      )}
    </div>
  );
}

function Section({
  title,
  blurb,
  children,
}: {
  title: string;
  blurb?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-4">
      <h3 className="mb-0.5 font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
        {title}
      </h3>
      {blurb && (
        <p className="mb-2 font-mono text-[10px] leading-snug text-muted-foreground/80">
          {blurb}
        </p>
      )}
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function WorldRow({
  world,
  copied,
  busy,
  onEnter,
  onQuickEnter,
  onInvite,
}: {
  world: LobbyWorld;
  copied: boolean;
  busy: boolean;
  onEnter: () => void;
  onQuickEnter: () => void;
  onInvite: () => void;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-card-border bg-background/50 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <span className="block truncate font-mono text-sm font-bold text-foreground">
          {world.isPublic ? "🌐" : "🔒"} {world.name}
        </span>
        <span className="font-mono text-[10px] text-muted-foreground">
          seed {world.seed}
          {world.isOwner ? " · owner" : ""}
        </span>
      </div>
      {world.isOwner && (
        <button
          onClick={onInvite}
          disabled={busy}
          className="rounded-md border border-card-border px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:text-accent disabled:opacity-50"
        >
          {copied ? "Copied!" : "Invite"}
        </button>
      )}
      <button
        onClick={onQuickEnter}
        className="rounded-md border border-card-border px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:text-accent"
      >
        Quick
      </button>
      <Button size="sm" onClick={onEnter}>
        Enter
      </Button>
    </div>
  );
}
