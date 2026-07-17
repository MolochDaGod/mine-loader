import { useGame } from "@/hooks/useGame";
import {
  MmoGlobe,
  MmoTheme,
  MmoXpBar,
} from "@/components/mmo/MmoChrome";
import "@/components/mmo/mmo-ui.css";

/**
 * Play-mode status HUD — Craftpix MMO UI 4 globes + XP bar, seated on the
 * custom HUD chrome piece exported from HUD.psd / HUD tight.psd.
 */
export function HUD() {
  const { player } = useGame();

  return (
    <MmoTheme>
      <div className="mmo-hud-shell">
        {/* Designer chrome (metallic frame) behind meters */}
        <div className="mmo-hud-shell__chrome" aria-hidden />

        <div className="mmo-hud-row">
          <div className="flex items-end gap-2">
            <MmoGlobe
              kind="hp"
              value={player.health}
              max={player.maxHealth}
              label="HP"
            />
            <div className="mb-1 flex flex-col gap-0.5">
              <span className="font-mono text-xs font-black text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                {player.name}
              </span>
              <span className="font-mono text-[10px] font-bold text-white/80 drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
                ({player.pos.x}, {player.pos.y}, {player.pos.z})
              </span>
            </div>
          </div>

          <MmoGlobe
            kind="hunger"
            value={player.hunger}
            max={player.maxHunger}
            label="Food"
          />
        </div>

        <MmoXpBar
          level={player.level}
          xp={player.xp}
          xpToNext={player.xpToNext}
        />
      </div>
    </MmoTheme>
  );
}
