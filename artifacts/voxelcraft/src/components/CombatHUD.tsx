import type { CombatState, SpellId } from "@/lib/voxelEngine";
import { GameIcon } from "@/components/GameIcon";

/** Spell-bar display order + presentation (keys shown are defaults; rebindable). */
const SPELL_META: { id: SpellId; icon: string; name: string; key: string }[] = [
  { id: "fireball", icon: "🔥", name: "Fireball", key: "B" },
  { id: "blizzard", icon: "❄️", name: "Blizzard", key: "N" },
  { id: "heal", icon: "💚", name: "Heal", key: "H" },
  { id: "barrier", icon: "🛡️", name: "Barrier", key: "J" },
  { id: "push", icon: "💨", name: "Push", key: "G" },
];

/**
 * Play-mode combat overlay: stamina bar + parry/dodge readiness pips, the boss
 * health bar (with stage), a hurt-flash vignette, and the death/respawn screen.
 * Driven entirely by the engine's throttled onCombat snapshot. Hearts/health
 * stay in the existing HUD (fed from the same snapshot via useGame).
 *
 * Ally frames (right rail) show F1–F3 quick keys for party commands.
 */
export function CombatHUD({ combat }: { combat: CombatState | null }) {
  if (!combat || !combat.active) return null;
  const bossPct = combat.boss
    ? Math.max(0, Math.min(100, (combat.boss.hp / combat.boss.maxHp) * 100))
    : 0;
  const manaPct = Math.max(
    0,
    Math.min(100, (combat.mana / Math.max(1, combat.maxMana)) * 100),
  );
  const usesArrows = combat.ammoKind === "arrow";
  const shots = usesArrows ? combat.arrows : combat.ammo;
  const gunChargePct = Math.round((combat.gunCharge ?? 0) * 100);

  const ROLE_META: Record<
    string,
    { label: string; icon: string; color: string }
  > = {
    tank: { label: "Tank", icon: "🛡️", color: "from-blue-700 to-blue-500" },
    melee: { label: "Melee", icon: "⚔️", color: "from-sky-600 to-sky-400" },
    ranged: { label: "Ranged", icon: "🏹", color: "from-teal-600 to-teal-400" },
    support: { label: "Support", icon: "✨", color: "from-amber-600 to-amber-400" },
  };

  return (
    <>
      {/* hurt flash — red vignette when the player takes a hit */}
      <div
        className="pointer-events-none absolute inset-0 z-30 transition-opacity duration-200"
        style={{
          opacity: combat.hurt ? 1 : 0,
          boxShadow: "inset 0 0 140px 40px rgba(220,20,20,0.55)",
        }}
      />

      {/* boss health bar + stage pips + slam telegraph banner */}
      {combat.boss && (
        <div className="pointer-events-none absolute left-1/2 top-5 z-30 w-full max-w-2xl -translate-x-1/2 px-6">
          <div className="mb-1 flex flex-wrap items-center justify-center gap-2">
            <span className="font-mono text-sm font-black uppercase tracking-widest text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              {combat.boss.name}
            </span>
            {/* Stage 1 · 2 · 3 pips — readable enrage ladder */}
            <span className="flex items-center gap-1 rounded bg-black/55 px-1.5 py-0.5 font-mono text-[10px] font-black uppercase tracking-wide text-white/90 shadow">
              Stage
              {Array.from({ length: combat.boss.maxStage || 3 }, (_, i) => {
                const n = i + 1;
                const active = n <= combat.boss!.stage;
                return (
                  <span
                    key={n}
                    className={`inline-flex h-4 min-w-[1rem] items-center justify-center rounded px-1 ${
                      active
                        ? n >= 3
                          ? "bg-red-600 text-white"
                          : n === 2
                            ? "bg-orange-500 text-black"
                            : "bg-amber-400 text-black"
                        : "bg-white/15 text-white/40"
                    }`}
                  >
                    {n}
                  </span>
                );
              })}
            </span>
            {combat.boss.stage >= 3 && (
              <span className="rounded bg-red-600 px-1.5 py-0.5 font-mono text-[10px] font-black uppercase text-white shadow animate-pulse">
                Enraged
              </span>
            )}
            {combat.boss.stage === 2 && (
              <span className="rounded bg-orange-600/95 px-1.5 py-0.5 font-mono text-[10px] font-black uppercase text-white shadow">
                Ground slams
              </span>
            )}
            {!combat.bossFightActive && (
              <span className="rounded bg-emerald-700/90 px-1.5 py-0.5 font-mono text-[10px] font-black uppercase text-white shadow">
                Team holding
              </span>
            )}
          </div>
          <div className="relative h-4 w-full overflow-hidden rounded-sm border-2 border-black/70 bg-black/60">
            <div
              className={`h-full transition-all duration-200 ${
                combat.boss.stage >= 3
                  ? "bg-gradient-to-r from-red-900 via-red-600 to-orange-400"
                  : combat.boss.stage >= 2
                    ? "bg-gradient-to-r from-red-800 via-orange-600 to-amber-400"
                    : "bg-gradient-to-r from-red-800 via-red-600 to-red-500"
              }`}
              style={{ width: `${bossPct}%` }}
            />
          </div>
          {/* Slam telegraph meter — matches ground ring progress */}
          {combat.boss.slamIncoming && (
            <div className="mt-1.5">
              <div className="mb-0.5 flex items-center justify-between font-mono text-[10px] font-black uppercase tracking-wider text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                <span>
                  {combat.boss.slamTelegraph > 0.72
                    ? "⚠ Dodge now"
                    : "Ground slam charging"}
                </span>
                <span>{Math.round(combat.boss.slamTelegraph * 100)}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-sm border border-black/60 bg-black/55">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    combat.boss.slamTelegraph > 0.72
                      ? "bg-red-500"
                      : "bg-gradient-to-r from-amber-400 to-orange-500"
                  }`}
                  style={{
                    width: `${Math.max(4, combat.boss.slamTelegraph * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}
          {combat.boss.hint && (
            <p className="mt-1.5 text-center font-mono text-[11px] font-bold text-white/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
              {combat.boss.hint}
            </p>
          )}
        </div>
      )}

      {/* party / ally frames with quick keys (F1–F3) */}
      {combat.allies.length > 0 && (
        <div className="pointer-events-none absolute right-3 top-20 z-20 flex w-52 flex-col gap-2">
          <div className="flex items-center justify-between font-mono text-[10px] font-black uppercase tracking-widest text-white/75 drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
            <span>Allies</span>
            <span className="text-white/45">
              {combat.bossFightActive ? "Engage" : "Hold rear"}
            </span>
          </div>
          {combat.allies.map((a, i) => {
            const meta = ROLE_META[a.role] ?? ROLE_META.melee;
            const pct = Math.max(0, Math.min(100, (a.hp / a.maxHp) * 100));
            const key = a.quickKey || `F${a.slot || i + 1}`;
            return (
              <div
                key={i}
                className={`relative overflow-hidden rounded-md border-2 border-black/70 bg-gradient-to-b from-black/70 to-black/50 px-2 py-1.5 shadow-lg ${
                  a.dead ? "opacity-40 grayscale" : ""
                }`}
              >
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(255,255,255,0.08),transparent_55%)]" />
                <div className="relative flex items-center gap-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-white/20 bg-black/50 text-lg shadow-inner">
                    {meta.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1 font-mono text-[11px] font-bold text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
                      <span className="truncate">{a.name}</span>
                      <span className="shrink-0 rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-black tracking-wide text-cyan-200">
                        {key}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between text-[9px] font-mono text-white/55">
                      <span>
                        {meta.label}
                        {!a.dead && a.guarding ? " · BLOCK" : ""}
                        {!a.dead && a.dodging ? " · DODGE" : ""}
                      </span>
                      <span>{a.dead ? "DOWN" : `${a.hp}/${a.maxHp}`}</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-sm border border-black/50 bg-black/60">
                      <div
                        className={`h-full bg-gradient-to-r ${meta.color} transition-all duration-200`}
                        style={{ width: `${a.dead ? 0 : pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          <div className="font-mono text-[9px] text-white/45 drop-shadow">
            Press F1–F3 to command · starts the fight if holding
          </div>
        </div>
      )}

      {/* readiness pips — canonical: E block · C parry · AA/DD dodge · X roll */}
      <div className="pointer-events-none absolute bottom-[9.5rem] left-1/2 z-20 w-full max-w-xl -translate-x-1/2 px-4">
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2 font-mono text-[10px] font-bold text-white/90 drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
          <span
            className={`rounded px-1.5 py-0.5 uppercase tracking-wide ${
              combat.hudMode === "combat"
                ? "bg-red-600/85 text-white"
                : "bg-emerald-700/85 text-white"
            }`}
          >
            {combat.hudMode === "combat" ? "Combat" : "Harvest"}
          </span>
          <span>STAMINA</span>
          <span
            className={`rounded px-1.5 py-0.5 ${
              combat.blocking
                ? "bg-emerald-500/90 text-black"
                : "bg-black/40 text-white/40"
            }`}
          >
            {combat.blocking ? "E BLOCKING" : "E Block"}
          </span>
          <span
            className={`rounded px-1.5 py-0.5 ${
              combat.parryActive
                ? "bg-sky-300 text-black"
                : combat.parryReady
                  ? "bg-sky-500/80 text-white"
                  : "bg-black/40 text-white/40"
            }`}
          >
            {combat.parryActive ? "C PARRY!" : "C Parry"}
          </span>
          <span
            className={`rounded px-1.5 py-0.5 ${
              combat.dodgeReady ? "bg-amber-500/80 text-black" : "bg-black/40 text-white/40"
            }`}
          >
            AA·DD Dodge
          </span>
          {combat.sheathed && (
            <span className="rounded bg-zinc-600/90 px-1.5 py-0.5 text-white">
              Z Sheathed
            </span>
          )}
          {combat.defense > 0 && (
            <span className="flex items-center gap-1 rounded bg-sky-700/80 px-1.5 py-0.5 text-white">
              <GameIcon name="defend" fallback="🛡️" size={14} />
              {combat.defense}
            </span>
          )}
          {combat.ranged && (
            <span
              className={`rounded px-1.5 py-0.5 ${
                shots <= 0
                  ? "bg-red-600/90 text-white"
                  : combat.rangedReady
                    ? "bg-cyan-500/80 text-black"
                    : "bg-black/40 text-white/50"
              }`}
            >
              {shots <= 0 ? (
                usesArrows ? "OUT OF ARROWS" : combat.gun ? "OUT OF ROUNDS" : "OUT OF BOLTS"
              ) : (
                <span className="flex items-center gap-1">
                  <GameIcon
                    name="projectile-launcher"
                    fallback={combat.gun ? "🔫" : usesArrows ? "🏹" : "➳"}
                    size={14}
                  />
                  {shots}
                  {combat.rangedReady ? "" : " …"}
                </span>
              )}
            </span>
          )}
          {combat.gun && gunChargePct > 0 && (
            <span className="rounded bg-violet-600/85 px-1.5 py-0.5 text-white">
              CHARGE {gunChargePct}%
              {gunChargePct >= 100 ? " · release BEAM" : ""}
            </span>
          )}
          {combat.barrier > 0 && (
            <span className="flex items-center gap-1 rounded bg-indigo-500/80 px-1.5 py-0.5 text-white">
              🔮 {Math.ceil(combat.barrier)}
            </span>
          )}
        </div>
        {combat.gun && (
          <div className="mx-auto mt-1 h-1.5 max-w-xs overflow-hidden rounded-sm border border-black/50 bg-black/50">
            <div
              className="h-full bg-gradient-to-r from-cyan-500 via-violet-500 to-fuchsia-400 transition-all duration-75"
              style={{ width: `${gunChargePct}%` }}
            />
          </div>
        )}
      </div>

      {/* mage kit — mana bar + spell bar, shown while a magic weapon is held */}
      {combat.magic && (
        <div className="pointer-events-none absolute bottom-40 left-1/2 z-20 w-full max-w-md -translate-x-1/2 px-4">
          <div className="relative h-2 w-full overflow-hidden rounded-sm border-2 border-black/60 bg-black/50">
            <div
              className="h-full bg-gradient-to-r from-indigo-600 to-sky-400 transition-all duration-100"
              style={{ width: `${manaPct}%` }}
            />
          </div>
          <div className="mt-0.5 mb-1 font-mono text-[10px] font-bold text-white/80 drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
            MANA {Math.floor(combat.mana)}/{combat.maxMana}
          </div>
          <div className="flex items-center justify-center gap-1.5">
            {SPELL_META.map((s) => {
              const st = combat.spells[s.id];
              const onCd = (st?.cd ?? 0) > 0.05;
              return (
                <div
                  key={s.id}
                  className={`relative flex w-14 flex-col items-center rounded-sm border px-1 py-1 font-mono ${
                    st?.ready
                      ? "border-sky-300/70 bg-black/60"
                      : "border-black/60 bg-black/50 opacity-60"
                  }`}
                >
                  <span className="text-base leading-none">{s.icon}</span>
                  <span className="mt-0.5 text-[9px] font-bold uppercase text-white/80">
                    {onCd ? `${st!.cd.toFixed(1)}s` : s.name}
                  </span>
                  <span className="absolute -top-1.5 -right-1 rounded bg-black/80 px-1 text-[9px] font-black text-white/90">
                    {s.key}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* death / respawn overlay */}
      {combat.dead && (
        <div className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-black/75 px-6 text-center">
          <div className="font-mono text-4xl font-black uppercase tracking-widest text-red-500 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
            You Died
          </div>
          <div className="font-mono text-lg font-bold tabular-nums text-white">
            Respawn in{" "}
            {Math.max(0, combat.respawnIn ?? 0).toFixed(1)}s
          </div>
          <p className="max-w-sm font-mono text-xs leading-relaxed text-white/65">
            You return at spawn with full HP. Keep your kit. Use light before night —
            hostiles pathfind and attack.
          </p>
          <p className="font-mono text-[10px] uppercase tracking-widest text-white/40">
            Auto-respawn · no input needed
          </p>
        </div>
      )}
    </>
  );
}
