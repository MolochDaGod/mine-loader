/* Reusable image icon for the in-game UI. Renders a sliced RPG icon (see
   uiIcons.ts) at a requested size, with a graceful fallback to an emoji (or any
   node) when the key is missing or the image fails to load. */
import { useState } from "react";
import { gameIconUrl, isUiIcon } from "@/lib/uiIcons";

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

  if (failed || !isUiIcon(name)) {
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
      src={gameIconUrl(name)}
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
