import type { CombatState, SpellId } from "@/lib/voxelEngine";
import { GameIcon } from "@/components/GameIcon";

/** Spell-bar display order + presentation (keys shown are the defaults; the
 *  actions themselves are rebindable in Controls, like F Parry / Q Dodge). */
const SPELL_META: { id: SpellId; icon: string; name: string; key: string }[] = [
  { id: "fireball", icon: "🔥", name: "Fireball", key: "Z" },
  { id: "blizzard", icon: "❄️", name: "Blizzard", key: "X" },
  { id: "heal", icon: "💚", name: "Heal", key: "H" },
  { id: "barrier", icon: "🛡️", name: "Barrier", key: "B" },
  { id: "push", icon: "💨", name: "Push", key: "G" },
];

/**
 * Play-mode combat overlay: stamina bar + parry/dodge readiness pips, the boss
 * health bar (with stage), a hurt-flash vignette, and the death/respawn screen.
 * Driven entirely by the engine's throttled onCombat snapshot. Hearts/health
 * stay in the existing HUD (fed from the same snapshot via useGame).
 */
export function CombatHUD({ combat }: { combat: CombatState | null }) {
  if (!combat || !combat.active) return null;
  const staminaPct = Math.max(
    0,
    Math.min(100, (combat.stamina / combat.maxStamina) * 100),
  );
  const bossPct = combat.boss
    ? Math.max(0, Math.min(100, (combat.boss.hp / combat.boss.maxHp) * 100))
    : 0;
  const manaPct = Math.max(
    0,
    Math.min(100, (combat.mana / Math.max(1, combat.maxMana)) * 100),
  );
  const usesArrows = combat.ammoKind === "arrow";
  const shots = usesArrows ? combat.arrows : combat.ammo;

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

      {/* boss health bar */}
      {combat.boss && (
        <div className="pointer-events-none absolute left-1/2 top-6 z-30 w-full max-w-2xl -translate-x-1/2 px-6">
          <div className="mb-1 flex items-center justify-center gap-2">
            <span className="font-mono text-sm font-black uppercase tracking-widest text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              {combat.boss.name}
            </span>
            {combat.boss.stage >= 2 && (
              <span className="rounded bg-red-600 px-1.5 py-0.5 font-mono text-[10px] font-black uppercase text-white shadow">
                Enraged
              </span>
            )}
          </div>
          <div className="relative h-4 w-full overflow-hidden rounded-sm border-2 border-black/70 bg-black/60">
            <div
              className="h-full bg-gradient-to-r from-red-800 via-red-600 to-red-500 transition-all duration-200"
              style={{ width: `${bossPct}%` }}
            />
          </div>
        </div>
      )}

      {/* party / team widget — compact ally roster with role + health */}
      {combat.allies.length > 0 && (
        <div className="pointer-events-none absolute right-4 top-24 z-20 flex w-44 flex-col gap-1.5">
          <div className="font-mono text-[10px] font-black uppercase tracking-widest text-white/70 drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
            Party
          </div>
          {combat.allies.map((a, i) => {
            const meta = ROLE_META[a.role] ?? ROLE_META.melee;
            const pct = Math.max(
              0,
              Math.min(100, (a.hp / a.maxHp) * 100),
            );
            return (
              <div
                key={i}
                className={`rounded-sm border border-black/60 bg-black/55 px-2 py-1 ${
                  a.dead ? "opacity-40 grayscale" : ""
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10px] font-bold text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
                  <span className="flex items-center gap-1 truncate">
                    <span>{meta.icon}</span>
                    <span className="truncate">{a.name}</span>
                  </span>
                  <span className="text-white/60">
                    {a.dead ? "DOWN" : `${a.hp}/${a.maxHp}`}
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-sm border border-black/50 bg-black/50">
                  <div
                    className={`h-full bg-gradient-to-r ${meta.color} transition-all duration-200`}
                    style={{ width: `${a.dead ? 0 : pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* stamina bar + readiness pips, above the hearts */}
      <div className="pointer-events-none absolute bottom-24 left-1/2 z-20 w-full max-w-xl -translate-x-1/2 px-4">
        <div className="relative h-2.5 w-full overflow-hidden rounded-sm border-2 border-black/60 bg-black/50">
          <div
            className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-100"
            style={{ width: `${staminaPct}%` }}
          />
        </div>
        <div className="mt-1 flex items-center gap-2 font-mono text-[10px] font-bold text-white/90 drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
          <span>STAMINA</span>
          <span
            className={`rounded px-1.5 py-0.5 ${
              combat.parryReady ? "bg-sky-500/80 text-white" : "bg-black/40 text-white/40"
            }`}
          >
            F Parry
          </span>
          <span
            className={`rounded px-1.5 py-0.5 ${
              combat.dodgeReady ? "bg-amber-500/80 text-black" : "bg-black/40 text-white/40"
            }`}
          >
            Q Dodge
          </span>
          {combat.parryActive && (
            <span className="rounded bg-sky-300 px-1.5 py-0.5 text-black">
              PARRY!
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
                usesArrows ? "OUT OF ARROWS" : "OUT OF BOLTS"
              ) : (
                <span className="flex items-center gap-1">
                  <GameIcon
                    name="projectile-launcher"
                    fallback={usesArrows ? "🏹" : "➳"}
                    size={14}
                  />
                  {shots}
                  {combat.rangedReady ? "" : " …"}
                </span>
              )}
            </span>
          )}
          {combat.barrier > 0 && (
            <span className="flex items-center gap-1 rounded bg-indigo-500/80 px-1.5 py-0.5 text-white">
              🔮 {Math.ceil(combat.barrier)}
            </span>
          )}
        </div>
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
        <div className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 bg-black/70">
          <div className="font-mono text-4xl font-black uppercase tracking-widest text-red-500 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
            You Died
          </div>
          <div className="font-mono text-sm text-white/70">Respawning…</div>
        </div>
      )}
    </>
  );
}
