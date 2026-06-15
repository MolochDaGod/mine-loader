import { useMemo } from "react";
import factionFaces from "@assets/19ec3a201fac2_1781491257698.png";

// "Drifting over the Realm" — a layered, animated backdrop for the entry screens.
// A slow parallax field of codex voxel blocks scrolls upward beneath drifting
// volumetric light, with the five-faction faces as a faded tapestry behind the
// card. Purely decorative: the whole thing is pointer-events-none.

const BLOCK_ICONS = [
  "blue-crystal-block",
  "crystal-cluster",
  "glowstone-crystal",
  "diamond-vein",
  "gold-nugget-ore",
  "iron-vein",
  "copper-chunk",
  "magma-rock",
  "lava-flow-block",
  "ice-deposit",
  "mossy-stone",
  "obsidian-shard",
  "plasma-core-block",
  "energy-storage-cell",
  "ancient-runestone",
  "granite-ore",
  "limestone-slab",
  "plasma-conduit",
  "energy-relay",
  "data-core-block",
];

const iconUrl = (name: string) =>
  `${import.meta.env.BASE_URL}assets/block-icons/${name}.png`;

// Deterministic pseudo-random so the layout is stable across renders.
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function FieldPanel({
  seed,
  cols,
  count,
}: {
  seed: number;
  cols: number;
  count: number;
}) {
  const tiles = useMemo(() => {
    const rand = seeded(seed);
    return Array.from({ length: count }, () => {
      const name = BLOCK_ICONS[Math.floor(rand() * BLOCK_ICONS.length)];
      return {
        name,
        // gentle per-tile variation so the field doesn't look like a grid
        opacity: 0.35 + rand() * 0.45,
        rotate: (rand() - 0.5) * 14,
        scale: 0.78 + rand() * 0.5,
        offset: (rand() - 0.5) * 22,
      };
    });
  }, [seed, count]);

  return (
    <div
      className="grid w-full gap-x-6 gap-y-7"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {tiles.map((t, i) => (
        <div
          key={i}
          className="flex items-center justify-center"
          style={{ transform: `translateY(${t.offset}px)` }}
        >
          <img
            src={iconUrl(t.name)}
            alt=""
            aria-hidden
            loading="lazy"
            draggable={false}
            className="h-12 w-12 select-none object-contain md:h-16 md:w-16"
            style={{
              opacity: t.opacity,
              transform: `rotate(${t.rotate}deg) scale(${t.scale})`,
              filter: "drop-shadow(0 6px 10px rgba(0,0,0,0.45))",
            }}
          />
        </div>
      ))}
    </div>
  );
}

// One scrolling parallax layer: two identical panels stacked and translated by
// -50% so the loop is seamless.
function ScrollLayer({
  seed,
  cols,
  count,
  duration,
  className,
  style,
}: {
  seed: number;
  cols: number;
  count: number;
  duration: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={`absolute inset-x-0 ${className ?? ""}`} style={style}>
      <div
        className="realm-anim flex flex-col"
        style={{ animation: `realm-drift ${duration}s linear infinite` }}
      >
        <div className="px-4 py-4">
          <FieldPanel seed={seed} cols={cols} count={count} />
        </div>
        <div className="px-4 py-4" aria-hidden>
          <FieldPanel seed={seed} cols={cols} count={count} />
        </div>
      </div>
    </div>
  );
}

export default function RealmBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* base sky → field gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0d1830] via-[#16243a] to-[#0a1410]" />

      {/* far block field: smaller, slower, hazier */}
      <ScrollLayer
        seed={7}
        cols={9}
        count={72}
        duration={70}
        className="top-[-10%]"
        style={{ opacity: 0.5, filter: "blur(2px)", transform: "scale(1.05)" }}
      />

      {/* near block field: larger, faster, crisper */}
      <ScrollLayer
        seed={42}
        cols={6}
        count={48}
        duration={42}
        className="top-[-6%]"
        style={{ opacity: 0.85 }}
      />

      {/* faction-faces tapestry behind the card */}
      <div
        className="absolute left-1/2 top-1/2 aspect-square w-[640px] max-w-[92vw] -translate-x-1/2 -translate-y-1/2"
        style={{
          backgroundImage: `url(${factionFaces})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          opacity: 0.16,
          mixBlendMode: "luminosity",
          maskImage:
            "radial-gradient(circle at center, rgba(0,0,0,0.95) 35%, transparent 72%)",
          WebkitMaskImage:
            "radial-gradient(circle at center, rgba(0,0,0,0.95) 35%, transparent 72%)",
          filter: "saturate(1.1) contrast(1.05)",
        }}
      />

      {/* drifting cloudy light — soft volumetric glows */}
      <div
        className="realm-anim absolute -left-1/4 top-[-20%] h-[60vh] w-[60vw] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(120,170,255,0.18), transparent 65%)",
          filter: "blur(40px)",
          animation: "realm-cloud-a 26s ease-in-out infinite",
        }}
      />
      <div
        className="realm-anim absolute -right-1/4 bottom-[-25%] h-[65vh] w-[65vw] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(255,190,90,0.16), transparent 65%)",
          filter: "blur(48px)",
          animation: "realm-cloud-b 34s ease-in-out infinite",
        }}
      />
      <div
        className="realm-anim absolute left-1/3 top-1/4 h-[45vh] w-[45vw] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(110,255,200,0.10), transparent 60%)",
          filter: "blur(44px)",
          animation: "realm-cloud-a 30s ease-in-out infinite reverse",
        }}
      />

      {/* readability vignette + top light shaft */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_25%,rgba(5,8,14,0.78)_100%)]" />
      <div className="absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-white/[0.06] to-transparent" />

      <style>{`
        @keyframes realm-drift {
          from { transform: translateY(0); }
          to   { transform: translateY(-50%); }
        }
        @keyframes realm-cloud-a {
          0%,100% { transform: translate(0,0) scale(1); }
          50%     { transform: translate(8%, 6%) scale(1.12); }
        }
        @keyframes realm-cloud-b {
          0%,100% { transform: translate(0,0) scale(1.05); }
          50%     { transform: translate(-7%, -5%) scale(1); }
        }
        @media (prefers-reduced-motion: reduce) {
          .realm-anim { animation: none !important; }
        }
      `}</style>
    </div>
  );
}
