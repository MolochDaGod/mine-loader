import { spriteUrl } from "./spriteRenderer";
import { resolveSprite, SPRITE_TOKENS } from "./sprites";

// The vocabulary the AI selects from (pixel-art RPG sprites — no emojis). The
// token list is also surfaced in the architect's system prompt so the model only
// ever emits names that resolve to a sprite. Unknown/legacy tokens fall back to a
// sensible default sprite ("box").
export const ICON_TOKENS = SPRITE_TOKENS;

// Back-compat helper: resolves a token to its canonical sprite name.
export function iconFor(token: string): string {
  return resolveSprite(token);
}

// Renders an item/spell/material as a crisp pixel-art sprite. Keeps the same
// call signature as the previous Lucide-based icon so call sites are unchanged.
// `color` is no longer used to tint (sprites are pre-colored); rarity/color
// affordance is handled by the surrounding frame in ItemGlyph.
export function ItemIcon({
  icon,
  size = 22,
  className,
}: {
  icon: string;
  color?: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  const src = spriteUrl(icon);
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      width={size}
      height={size}
      className={className}
      style={{
        width: size,
        height: size,
        imageRendering: "pixelated",
        objectFit: "contain",
        userSelect: "none",
      }}
    />
  );
}
