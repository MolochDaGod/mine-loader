/* Reusable image icon for the in-game UI. Renders a sliced RPG icon (see
   uiIcons.ts) at a requested size, with a graceful fallback to an emoji (or any
   node) when the key is missing or the image fails to load. */
import { useState } from "react";
import { gameIconUrl, isUiIcon } from "@/lib/uiIcons";
import { blockIconUrl, isBlockIcon } from "@/lib/blockIcons";

/** Resolve a UI-icon or block-icon key to its image URL, or null if unknown. */
function iconUrl(name: string): string | null {
  if (isUiIcon(name)) return gameIconUrl(name);
  if (isBlockIcon(name)) return blockIconUrl(name);
  return null;
}

interface GameIconProps {
  /** Icon key (filename stem, e.g. "inventory", "mission-log"). */
  name: string;
  /** Rendered when the key is unknown or the image fails to load. */
  fallback?: React.ReactNode;
  /** Pixel size of the (square) icon. */
  size?: number;
  className?: string;
  /** Accessible label; defaults to the icon key. */
  title?: string;
}

export function GameIcon({
  name,
  fallback,
  size = 24,
  className,
  title,
}: GameIconProps) {
  const [failed, setFailed] = useState(false);
  const url = iconUrl(name);

  if (failed || !url) {
    return (
      <span
        className={className}
        style={{ fontSize: size * 0.9, lineHeight: 1 }}
        aria-hidden={!title}
        title={title}
      >
        {fallback}
      </span>
    );
  }

  return (
    <img
      src={url}
      width={size}
      height={size}
      className={className}
      style={{ width: size, height: size, objectFit: "contain" }}
      alt={title ?? name}
      title={title}
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}
