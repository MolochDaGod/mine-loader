import { useEffect, useImperativeHandle, useRef, forwardRef, useState } from "react";
import { VoxelEngine } from "@/lib/voxelEngine";

export interface VoxelCanvasHandle {
  engine: VoxelEngine | null;
}

interface Props {
  seed: number;
  chunkIdx: number;
  tod: number;
  autoRotate: boolean;
  wireframe: boolean;
  onProgress?: (pct: number, msg: string) => void;
  onStream?: (pct: number) => void;
  onReady?: () => void;
  onError?: () => void;
}

export const VoxelCanvas = forwardRef<VoxelCanvasHandle, Props>(function VoxelCanvas(
  { seed, chunkIdx, tod, autoRotate, wireframe, onProgress, onStream, onReady, onError },
  ref,
) {
  const glRef = useRef<HTMLCanvasElement>(null);
  const skyRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<VoxelEngine | null>(null);
  const [failed, setFailed] = useState(false);

  useImperativeHandle(ref, () => ({ get engine() { return engineRef.current; } }), []);

  useEffect(() => {
    if (!glRef.current || !skyRef.current) return;
    let engine: VoxelEngine;
    try {
      engine = new VoxelEngine(glRef.current, skyRef.current);
    } catch {
      setFailed(true);
      onReady?.();
      onError?.();
      return;
    }
    engineRef.current = engine;
    engine.onProgress = onProgress;
    engine.onStream = onStream;
    engine.onReady = onReady;
    engine.cfg.chunkIdx = chunkIdx;
    engine.cfg.tod = tod;
    engine.cfg.autoRotate = autoRotate;
    engine.cfg.wireframe = wireframe;
    engine.setTimeOfDay(tod);
    engine.setAutoRotate(autoRotate);
    void engine.generate(seed).catch(() => {
      setFailed(true);
      onReady?.();
      onError?.();
    });

    const onResize = () => engine.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failed) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#1a2a4a] via-[#2a3a2a] to-[#10140f] p-6 text-center">
        <div className="text-5xl opacity-60">🧊</div>
        <p className="max-w-sm font-mono text-sm text-white/80">
          3D rendering isn't available in this browser. Hardware acceleration / WebGL
          may be disabled.
        </p>
        <p className="max-w-sm text-xs text-white/50">
          The rest of the game still works — chat with villagers, manage your inventory,
          and track quests from the panel.
        </p>
      </div>
    );
  }

  return (
    <div className="absolute inset-0">
      <canvas ref={skyRef} className="absolute inset-0 h-full w-full" />
      <canvas ref={glRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
});
