import { useEffect, useRef, useState } from "react";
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
  type MapTemplate,
} from "@/lib/mapTemplates";
import type { DungeonSpec } from "@/lib/editorTypes";
import type { WorldFile } from "@/lib/worldShare";
import { DungeonMinimap } from "@/components/DungeonMinimap";
import grudgeLogo from "@/assets/grudge-logo.png";
import {
  capturePlayHandoff,
  modeBanner,
  worldFileFromHandoff,
  type PlayHandoff,
} from "@/lib/playHandoff";
import {
  featuredSeeds,
  seedDeployQuery,
  worldFileFromDeployment,
  type SeedDeployment,
} from "@/lib/seedRegistry";
import {
  launchWarlordsUrl,
  launchFoundryUrl,
  ERA_BRIDGE_LAW,
} from "@/lib/fleetEraBridge";

/** Build a shareable invite URL (hash route) for a code. */
function inviteUrl(code: string): string {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#/join/${encodeURIComponent(code)}`;
}

export default function Lobby() {
  const {
    account,
    setCurrentWorld,
    flushWorld,
    fleetCharacters,
    selectFleetCharacter,
    refreshFleetCharacters,
  } = useGame();
  const [, navigate] = useLocation();
  const [newName, setNewName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [handoff, setHandoff] = useState<PlayHandoff | null>(null);
  const handoffApplied = useRef(false);

  // Only hit Realms lobby API when signed-in AND not guest. A bare Grudge JWT
  // can still 401 Realms /api/lobby/worlds — never spam that for offline guests.
  const worldsQuery = useGetLobbyWorlds({
    query: {
      enabled: !!account?.sessionToken && !account?.guest,
      queryKey: ["lobby", "worlds"],
      retry: false,
    },
  });
  const createWorld = useCreateLobbyWorld();
  const rotateInvite = useRotateLobbyInvite();
  const joinWorld = useJoinLobbyWorld();

  // Fleet handoff: mode=harvest|drc, mapId=template, room=code, baseId=explorer
  useEffect(() => {
    const h = capturePlayHandoff();
    setHandoff(h);
  }, []);

  // Auto-launch map deploy / room join / mode play once per session after auth.
  useEffect(() => {
    if (!account?.sessionToken || handoffApplied.current || !handoff) return;
    if (handoff.characterId) {
      selectFleetCharacter(handoff.characterId);
    }

    // Multiplayer room / invite
    if (handoff.room) {
      handoffApplied.current = true;
      void joinWorld
        .mutateAsync({ data: { code: handoff.room } })
        .then((world) => {
          setCurrentWorld({
            id: world.id,
            name: world.name,
            isPublic: world.isPublic,
            seed: world.seed,
            chunkIdx: world.chunkIdx,
          });
          navigate("/play");
        })
        .catch(() => {
          setJoinCode(handoff.room || "");
          setActionError(
            "Invite code from handoff failed — paste it below or open a solo map.",
          );
          handoffApplied.current = false;
        });
      return;
    }

    // Featured seed / pre-made map / raw ?seed=
    const seedFile = worldFileFromHandoff(handoff);
    if (seedFile) {
      handoffApplied.current = true;
      setCurrentWorld(null);
      flushWorld(
        {
          seed: seedFile.world.seed,
          chunkIdx: seedFile.world.chunkIdx,
          tod: seedFile.world.tod,
        },
        seedFile.scene,
      );
      navigate("/play");
      return;
    }

    // Harvest / DRC without map → solo quick play (engine auto-enters Play)
    if (
      handoff.autoPlay &&
      (handoff.harvestFocus || handoff.combatFocus || handoff.mode === "free")
    ) {
      handoffApplied.current = true;
      setCurrentWorld(null);
      navigate("/play");
    }
  }, [
    account?.sessionToken,
    handoff,
    joinWorld,
    navigate,
    selectFleetCharacter,
    setCurrentWorld,
    flushWorld,
  ]);

  // Need any account (guest or Grudge). Guests play solo maps + Explorer body.
  // Multiplayer lobby list still requires sessionToken (query enabled above).
  if (!account) {
    return (
      <Shell>
        <p className="text-center font-mono text-sm text-muted-foreground">
          Sign in with Grudge ID or Play offline to open the lobby.
        </p>
        <Button className="mt-4 w-full" onClick={() => navigate("/")}>
          Back to sign in
        </Button>
      </Shell>
    );
  }

  const isGuest = !!account.guest || !account.sessionToken;

  // Owners pass through the pre-game setup screen (world map + content
  // toggles); joiners adopt the owner's selections from the server scene, so
  // they drop straight into Play. `quick` skips setup for owners too.
  const enterWorld = (w: LobbyWorld, quick = false) => {
    // Carry the server's seed/size so the setup screen previews the ACTUAL
    // shared-world terrain (not the local solo save's seed).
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

  // Load a WorldFile into the solo save and drop straight into it. Clearing
  // currentWorld keeps it a purely local (single-player) world — no lobby join.
  const enterWorldFile = (file: WorldFile) => {
    setCurrentWorld(null);
    flushWorld(
      {
        seed: file.world.seed,
        chunkIdx: file.world.chunkIdx,
        tod: file.world.tod,
      },
      file.scene,
    );
    navigate("/play");
  };

  const enterMap = (tpl: MapTemplate) => enterWorldFile(tpl.build());

  const enterSeed = (d: SeedDeployment) => {
    const href = `${window.location.pathname}#/play?${seedDeployQuery(d)}`;
    window.history.replaceState(null, "", href);
    enterWorldFile(worldFileFromDeployment(d));
  };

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
        // Clipboard blocked — surface the URL so they can copy it manually.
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

  useEffect(() => {
    if (!account?.sessionToken || account.guest) return;
    void worldsQuery.refetch();
    // Token getter is set in loginWithGrudge; refetch once identity is bound.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.sessionToken, account?.guest]);

  const seededDefault = useRef(false);
  useEffect(() => {
    if (seededDefault.current) return;
    if (!account?.sessionToken || account.guest) return;
    if (worldsQuery.isLoading || worldsQuery.isFetching || worldsQuery.isError) return;
    if ((worldsQuery.data?.worlds?.length ?? 0) > 0) return;
    let skip = false;
    try {
      skip = sessionStorage.getItem("voxelrealms.defaultWorld") === account.id;
    } catch {
      /* */
    }
    if (skip) return;
    seededDefault.current = true;
    const name = `${account.username || "Explorer"}'s Realm`;
    void createWorld
      .mutateAsync({ data: { name } })
      .then(() => {
        try {
          sessionStorage.setItem("voxelrealms.defaultWorld", account.id);
        } catch {
          /* */
        }
        return worldsQuery.refetch();
      })
      .catch(() => {
        seededDefault.current = false;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    account?.sessionToken,
    account?.guest,
    account?.id,
    account?.username,
    worldsQuery.isLoading,
    worldsQuery.isFetching,
    worldsQuery.isError,
    worldsQuery.data?.worlds?.length,
  ]);

  return (
    <Shell>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-mono text-sm font-bold uppercase tracking-widest text-accent">
          Choose a World
        </h2>
        <button
          onClick={() => navigate("/")}
          className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:text-accent"
        >
          ← Sign out
        </button>
      </div>

      {worldsQuery.isError && !isGuest && (
        <p className="mb-3 font-mono text-[11px] text-amber-300">
          Realms API did not accept this session (worlds 401). Sign in with Grudge ID on this host, then refresh.
        </p>
      )}
      {handoff && (handoff.mode !== "lobby" || handoff.mapId) && (
        <div className="mb-3 rounded-md border border-accent/40 bg-accent/10 px-3 py-2 font-mono text-[11px] text-accent">
          {modeBanner(handoff)}
          {handoff.baseId ? (
            <span className="mt-0.5 block text-muted-foreground">
              Avatar form: {handoff.baseId}
              {handoff.mapId ? ` · map ${handoff.mapId}` : ""}
            </span>
          ) : null}
        </div>
      )}

      {/* Voxel-era heroes only — Warlords heroes do not play Realms maps */}
      <div className="mb-4 rounded-lg border border-card-border bg-background/50 px-3 py-2">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            {isGuest
              ? "Play body · Guest Explorer"
              : "Realms hero · era=voxel"}
          </span>
          {!isGuest && (
            <button
              type="button"
              onClick={() => void refreshFleetCharacters()}
              className="font-mono text-[10px] uppercase tracking-wider text-accent hover:underline"
            >
              Refresh
            </button>
          )}
        </div>
        {isGuest ? (
          <p className="font-mono text-[11px] text-muted-foreground">
            Offline session — you play as{" "}
            <span className="text-foreground/80">
              {account.username || "Explorer"}
            </span>{" "}
            (box_hero body, full combat). Sign in with Grudge ID to load your
            era=voxel roster and multiplayer worlds.
          </p>
        ) : (
          <>
            <p className="mb-2 font-mono text-[10px] text-muted-foreground">
              Same Grudge ID as Warlords, but a{" "}
              <span className="text-foreground/80">separate voxel roster</span>
              {" · "}
              explorer body · 1 cube = 1 m. Warlords heroes play on{" "}
              <span className="text-foreground/80">grudgewarlords.com</span> only.
            </p>
            {fleetCharacters.length === 0 ? (
              <p className="font-mono text-[11px] text-muted-foreground">
                No Realms heroes yet — create a{" "}
                <a
                  href={launchFoundryUrl("voxel", "create")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent underline"
                >
                  Voxel / Realms slot
                </a>
                . Until then you still play as Explorer on solo maps.
              </p>
            ) : (
              <>
                <select
                  className="w-full rounded-md border border-card-border bg-card px-2 py-1.5 font-mono text-xs text-foreground"
                  value={account?.characterId || fleetCharacters[0]?.id || ""}
                  onChange={(e) => selectFleetCharacter(e.target.value || null)}
                >
                  {fleetCharacters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.raceId ? ` · ${c.raceId}` : ""}
                      {typeof c.level === "number" ? ` · L${c.level}` : ""}
                    </option>
                  ))}
                </select>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a
                    className="rounded-md border border-card-border px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:border-accent hover:text-accent"
                    href={launchWarlordsUrl({
                      from: "mine-loader-lobby",
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open the Warlords game (separate heroes)"
                  >
                    Open Warlords game
                  </a>
                  <a
                    className="rounded-md border border-card-border px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:border-accent hover:text-accent"
                    href={ERA_BRIDGE_LAW.warlordsPlay}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    grudgewarlords.com
                  </a>
                </div>
              </>
            )}
          </>
        )}
      </div>

      {!isGuest && worldsQuery.isLoading && (
        <p className="py-6 text-center font-mono text-xs text-muted-foreground">
          Loading worlds…
        </p>
      )}
      {!isGuest && worldsQuery.isError && (
        <p className="py-6 text-center font-mono text-xs text-destructive">
          Couldn't load worlds. Refresh to try again. Solo maps still work below.
        </p>
      )}

      {actionError && (
        <div className="mb-3 break-all rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-center font-mono text-[11px] text-destructive">
          {actionError}
        </div>
      )}

      <Section title="Solo World">
        <div className="flex items-center gap-3 rounded-lg border border-card-border bg-background/50 px-3 py-2.5">
          <div className="min-w-0 flex-1">
            <span className="block truncate font-mono text-sm font-bold text-foreground">
              🏕️ Your local world
            </span>
            <span className="font-mono text-[10px] text-muted-foreground">
              Single-player — saved on this device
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
            Setup & Play
          </Button>
        </div>
      </Section>

      <Section title="Featured seed worlds">
        {featuredSeeds().map((d) => (
          <SeedRow key={d.id} deployment={d} onEnter={() => enterSeed(d)} />
        ))}
      </Section>

      <Section title="Pre-made Maps">
        {MAP_TEMPLATES.map((tpl) => (
          <MapRow key={tpl.id} template={tpl} onEnter={() => enterMap(tpl)} />
        ))}
      </Section>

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

      {isGuest && (
        <p className="mb-3 rounded-md border border-card-border bg-background/40 px-3 py-2 font-mono text-[11px] text-muted-foreground">
          Guest mode: use <b className="text-foreground/80">Quick Play</b> or a
          pre-made map. Multiplayer worlds need Grudge ID.
        </p>
      )}

      {!isGuest && publicWorlds.length > 0 && (
        <Section title="Public">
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

      {!isGuest && (
        <>
          <Section title="Your Worlds">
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
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#1a2a4a] via-[#2a3a2a] to-[#1a1a1a] p-4">
      <div className="pointer-events-none absolute inset-0 opacity-30 [background-image:linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:32px_32px]" />
      <div className="relative w-full max-w-lg rounded-xl border-2 border-card-border bg-card/90 p-8 shadow-2xl backdrop-blur">
        <div className="mb-6 text-center">
          <div className="mb-1 text-4xl">🧊</div>
          <h1 className="font-mono text-2xl font-black uppercase tracking-tight text-foreground">
            Voxel Realms
          </h1>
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
        </div>
      </div>
    </div>
  );
}

function SeedRow({
  deployment,
  onEnter,
}: {
  deployment: SeedDeployment;
  onEnter: () => void;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-card-border bg-background/50 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-mono text-sm font-bold text-foreground">
            🌱 {deployment.name}
          </span>
          <span className="rounded bg-sky-400/20 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-sky-400">
            seed {deployment.seed}
          </span>
        </div>
        <span className="font-mono text-[10px] leading-tight text-muted-foreground">
          {deployment.blurb || deployment.tags.join(" · ")}
        </span>
      </div>
      <Button size="sm" onClick={onEnter}>
        Play
      </Button>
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
  return (
    <div className="flex items-center gap-3 rounded-lg border border-card-border bg-background/50 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-mono text-sm font-bold text-foreground">
            🗺️ {template.name}
          </span>
          <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-emerald-400">
            {template.size}
          </span>
        </div>
        <span className="font-mono text-[10px] leading-tight text-muted-foreground">
          {template.blurb}
        </span>
      </div>
      <Button size="sm" onClick={onEnter}>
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
 * The AI Dungeon Forge: a player types a plain-language dungeon description, the
 * server turns it into a validated DungeonSpec, and we render a live 2D minimap
 * preview. "Forge" (re)generates; "Play" wraps the spec into a solo WorldFile
 * (sized to the grid) and drops the player straight into the 3D dungeon, reusing
 * the exact same scene pipeline as the pre-made dungeons.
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
          "an icy crypt with a frozen lake, hidden treasure and a dragon boss"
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
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-4">
      <h3 className="mb-2 font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
        {title}
      </h3>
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
        <div className="flex items-center gap-2">
          <span className="truncate font-mono text-sm font-bold text-foreground">
            {world.isPublic ? "🌍" : "🔒"} {world.name}
          </span>
          {world.isOwner && (
            <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-amber-400">
              Owner
            </span>
          )}
        </div>
        <span className="font-mono text-[10px] text-muted-foreground">
          {world.playerCount} online
        </span>
      </div>
      {world.isOwner && (
        <button
          onClick={onInvite}
          disabled={busy}
          className="rounded-md border border-card-border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:text-accent disabled:opacity-50"
        >
          {copied ? "Copied!" : "Invite"}
        </button>
      )}
      {world.isOwner && (
        <button
          onClick={onQuickEnter}
          data-testid={`button-quick-${world.id}`}
          className="rounded-md border border-card-border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:text-accent"
        >
          Quick
        </button>
      )}
      <Button size="sm" onClick={onEnter}>
        {world.isOwner ? "Setup" : "Enter"}
      </Button>
    </div>
  );
}
