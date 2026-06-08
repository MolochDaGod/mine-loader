import { useGame } from "@/hooks/useGame";
import { CHUNK_SIZES } from "@/lib/voxelEngine";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";

interface Props {
  onRegenerate: (seed: number, chunkIdx: number) => void;
  onTod: (tod: number) => void;
  onToggleRotate: (v: boolean) => void;
  onToggleWireframe: (v: boolean) => void;
}

function todLabel(tod: number) {
  if (tod < 5) return "🌙 Night";
  if (tod < 7) return "🌅 Dawn";
  if (tod < 17) return "☀️ Day";
  if (tod < 19) return "🌇 Dusk";
  return "🌙 Night";
}

export function WorldControls({ onRegenerate, onTod, onToggleRotate, onToggleWireframe }: Props) {
  const { world, setWorld } = useGame();

  return (
    <div className="space-y-4">
      <div>
        <label className="mb-1 block font-mono text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Seed
        </label>
        <div className="flex gap-2">
          <input
            type="number"
            value={world.seed}
            onChange={(e) => setWorld((w) => ({ ...w, seed: Number(e.target.value) }))}
            className="flex-1 rounded-md border border-input bg-background px-3 py-2 font-mono text-sm outline-none focus:border-ring"
          />
          <Button
            variant="secondary"
            onClick={() => {
              const s = Math.floor(Math.random() * 99999999);
              setWorld((w) => ({ ...w, seed: s }));
              onRegenerate(s, world.chunkIdx);
            }}
          >
            🎲
          </Button>
        </div>
      </div>

      <div>
        <label className="mb-1 block font-mono text-xs font-bold uppercase tracking-wider text-muted-foreground">
          World Size — {CHUNK_SIZES[world.chunkIdx]} blocks
        </label>
        <Slider
          min={4}
          max={CHUNK_SIZES.length - 1}
          step={1}
          value={[world.chunkIdx]}
          onValueChange={([v]) => setWorld((w) => ({ ...w, chunkIdx: v }))}
        />
      </div>

      <div>
        <label className="mb-1 block font-mono text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Time of Day — {todLabel(world.tod)} ({world.tod.toFixed(1)}h)
        </label>
        <Slider
          min={0}
          max={24}
          step={0.5}
          value={[world.tod]}
          onValueChange={([v]) => {
            setWorld((w) => ({ ...w, tod: v }));
            onTod(v);
          }}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={() => onToggleRotate(true)}>
          ⟳ Orbit
        </Button>
        <Button variant="outline" onClick={() => onToggleRotate(false)}>
          ⏸ Stop
        </Button>
        <Button variant="outline" onClick={() => onToggleWireframe(true)}>
          ▦ Wireframe
        </Button>
        <Button variant="outline" onClick={() => onToggleWireframe(false)}>
          ■ Solid
        </Button>
      </div>

      <Button className="w-full" onClick={() => onRegenerate(world.seed, world.chunkIdx)}>
        🌍 Regenerate World
      </Button>
    </div>
  );
}
