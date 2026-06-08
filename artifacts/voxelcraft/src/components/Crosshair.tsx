import { useEffect, useState } from "react";
import {
  CROSSHAIR_HEX,
  crosshairUrl,
  type CrosshairColor,
} from "@/lib/crosshairs";

/** A single pixel-crisp crosshair image with a CSS reticle fallback if the PNG
 *  fails to load (so the HUD never goes blank). Centering is handled by the
 *  caller; this just fills its box. */
export function Crosshair({
  style,
  color,
  size = 40,
}: {
  style: string;
  color: CrosshairColor;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const url = crosshairUrl(style, color);

  // reset the error flag when the source changes so a previously-missing image
  // gets retried on a new (style,color) combination
  useEffect(() => setFailed(false), [url]);

  if (failed) {
    const hex = CROSSHAIR_HEX[color];
    return (
      <div className="relative" style={{ width: size, height: size }}>
        <div
          className="absolute left-1/2 top-0 h-full -translate-x-1/2"
          style={{ width: 2, background: hex }}
        />
        <div
          className="absolute top-1/2 left-0 w-full -translate-y-1/2"
          style={{ height: 2, background: hex }}
        />
      </div>
    );
  }

  return (
    <img
      src={url}
      alt=""
      width={size}
      height={size}
      onError={() => setFailed(true)}
      style={{ imageRendering: "pixelated", display: "block" }}
    />
  );
}
