import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import {
  ArrowLeft,
  Bone,
  Boxes,
  Copy,
  Download,
  Eraser,
  FlipHorizontal2,
  ImagePlus,
  Loader2,
  Pause,
  Play,
  Paintbrush,
  PersonStanding,
  Pipette,
  Plus,
  Redo2,
  Rotate3d,
  RotateCw,
  Save,
  Scissors,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import {
  CharacterEditor,
  type CharTool,
} from "@/engine/character/CharacterEditor";
import {
  CHAR_DEFAULT_DIM,
  CHAR_MAX_VOXELS,
  type CharacterPrefab,
} from "@/character/types";
import { usePrefabs } from "@/character/usePrefabs";
import { PALETTE, normalizeHex } from "@/engine/palette";
import {
  loadModelFromFile,
  MODEL_ACCEPT,
  type LoadedModel,
  type LoadedModelInfo,
} from "@/engine/character/modelImport";
import { voxelizeModel, type VoxelResult } from "@/engine/character/voxelize";
import {
  loadImageFile,
  removeImageBackground,
  imageToVoxelCells,
  IMAGE_ACCEPT,
  DEFAULT_IMAGE_DEPTH,
  type LoadedImage,
  type BgRemovalPhase,
} from "@/engine/character/imageImport";
import {
  buildVoxelGlb,
  buildRiggedRoot,
  disposeRiggedRoot,
  downloadGlb,
} from "@/engine/character/voxelGlbExport";
import {
  loadCanonicalRig,
  rigCellsToCanonical,
} from "@/engine/character/autoRig";
import {
  assembleManualRig,
  templateToJoints,
  modelToJoints,
  RIG_TEMPLATES,
  type RigTemplateId,
  type RigJoint,
} from "@/engine/character/creatureRig";
import type * as THREE from "three";

/** Skeleton source for the manual rig: a built-in template or an attached model. */
type RigSource = RigTemplateId | "model";

type BuilderTab = "build" | "paint";

const DIMS = [16, 24, 32];

const BUILD_TOOLS: { id: CharTool; label: string; Icon: typeof Boxes }[] = [
  { id: "build", label: "Build", Icon: Boxes },
  { id: "erase", label: "Erase", Icon: Eraser },
  { id: "pick", label: "Pick", Icon: Pipette },
];

const PAINT_TOOLS: { id: CharTool; label: string; Icon: typeof Boxes }[] = [
  { id: "paint", label: "Paint", Icon: Paintbrush },
  { id: "pick", label: "Pick", Icon: Pipette },
];

export default function CharacterBuilder() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<CharacterEditor | null>(null);

  const [tab, setTab] = useState<BuilderTab>("build");
  const [tool, setTool] = useState<CharTool>("build");
  const [color, setColor] = useState("#9aa3ad");
  const [mirror, setMirror] = useState(false);
  const [dim, setDim] = useState(CHAR_DEFAULT_DIM);
  const [count, setCount] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [name, setName] = useState("New Character");
  const [currentId, setCurrentId] = useState<string | null>(null);

  // ---- imported-model state ----
  const importedRef = useRef<LoadedModel | null>(null);
  const resultRef = useRef<VoxelResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [info, setInfo] = useState<LoadedModelInfo | null>(null);
  const [busy, setBusy] = useState<
    null | "import" | "convert" | "export" | "rig" | "image" | "bg" | "imgvox"
  >(null);
  const [importErr, setImportErr] = useState<string | null>(null);
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [hasResult, setHasResult] = useState(false);
  const [selectedClip, setSelectedClip] = useState("");
  const [playing, setPlaying] = useState(false);
  const [orient, setOrient] = useState({ x: 0, y: 0, z: 0 });
  const [capped, setCapped] = useState(false);

  // ---- AI image-import state ----
  const imageInputRef = useRef<HTMLInputElement>(null);
  const imageFileRef = useRef<File | null>(null);
  const origImageRef = useRef<LoadedImage | null>(null);
  const cutoutRef = useRef<ImageBitmap | null>(null);
  const [origImageUrl, setOrigImageUrl] = useState<string | null>(null);
  const [cutoutUrl, setCutoutUrl] = useState<string | null>(null);
  const [imageErr, setImageErr] = useState<string | null>(null);
  const [bgProgress, setBgProgress] = useState<{
    phase: BgRemovalPhase;
    ratio: number;
  } | null>(null);
  const [imageDepth, setImageDepth] = useState(DEFAULT_IMAGE_DEPTH);
  const [imageCapped, setImageCapped] = useState(false);

  // ---- gizmo + auto-rig state ----
  const [gizmoOn, setGizmoOn] = useState(false);
  const canonicalRef = useRef<LoadedModel | null>(null);
  const rigResultRef = useRef<VoxelResult | null>(null);
  const riggedRootRef = useRef<THREE.Object3D | null>(null);
  const [rigPreview, setRigPreview] = useState(false);
  const [rigClips, setRigClips] = useState<string[]>([]);
  const [rigClip, setRigClip] = useState("");
  const [rigPlaying, setRigPlaying] = useState(false);

  // ---- manual creature-rig state ----
  // The model backing the active rig preview/export: the canonical humanoid for
  // auto-rig, or a synthetic bone hierarchy for the manual template rig.
  const rigModelRef = useRef<LoadedModel | null>(null);
  const [rigSource, setRigSource] = useState<RigSource>("biped");
  const [placing, setPlacing] = useState(false);

  const { prefabs, upsert, remove, duplicate, rename, newId } = usePrefabs();

  useEffect(() => {
    if (!mountRef.current) return;
    const eng = new CharacterEditor(mountRef.current, {
      dim: CHAR_DEFAULT_DIM,
      onChange: (s) => {
        setCount(s.voxelCount);
        setColor(s.pickedColor);
        setCanUndo(s.canUndo);
        setCanRedo(s.canRedo);
      },
    });
    engineRef.current = eng;
    return () => {
      if (riggedRootRef.current) {
        disposeRiggedRoot(riggedRootRef.current);
        riggedRootRef.current = null;
      }
      eng.dispose();
      engineRef.current = null;
      importedRef.current?.dispose();
      importedRef.current = null;
    };
  }, []);

  const chooseTool = useCallback((t: CharTool) => {
    setTool(t);
    engineRef.current?.setTool(t);
  }, []);

  const chooseTab = useCallback(
    (t: BuilderTab) => {
      setTab(t);
      chooseTool(t === "paint" ? "paint" : "build");
    },
    [chooseTool],
  );

  const chooseColor = useCallback((c: string) => {
    const hex = normalizeHex(c, "#9aa3ad");
    setColor(hex);
    engineRef.current?.setColor(hex);
  }, []);

  const toggleMirror = useCallback(() => {
    setMirror((m) => {
      const next = !m;
      engineRef.current?.setMirror(next);
      return next;
    });
  }, []);

  const changeDim = useCallback(
    (d: number) => {
      const eng = engineRef.current;
      if (gizmoOn) {
        eng?.setGizmo(false);
        setGizmoOn(false);
      }
      if (rigPreview) {
        eng?.hideRiggedPreview();
        if (riggedRootRef.current) {
          disposeRiggedRoot(riggedRootRef.current);
          riggedRootRef.current = null;
        }
        rigResultRef.current = null;
        setRigPreview(false);
        setRigPlaying(false);
        setRigClips([]);
        setRigClip("");
      }
      setDim(d);
      eng?.setDim(d);
      if (previewLoaded) eng?.orientPreview(orient.x, orient.y, orient.z);
    },
    [previewLoaded, orient, gizmoOn, rigPreview],
  );

  // ---- imported-model handlers ----
  const pickFile = useCallback(() => fileInputRef.current?.click(), []);

  const onFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      setBusy("import");
      setImportErr(null);
      try {
        const loaded = await loadModelFromFile(file);
        importedRef.current?.dispose();
        engineRef.current?.clearPreview();
        if (riggedRootRef.current) {
          disposeRiggedRoot(riggedRootRef.current);
          riggedRootRef.current = null;
        }
        rigResultRef.current = null;
        setRigPreview(false);
        setRigPlaying(false);
        setRigClips([]);
        setRigClip("");
        importedRef.current = loaded;
        resultRef.current = null;
        engineRef.current?.loadPreviewModel(loaded.root, loaded.clips);
        setInfo(loaded.info);
        setOrient({ x: 0, y: 0, z: 0 });
        setSelectedClip(loaded.info.clips[0]?.name ?? "");
        setPlaying(false);
        setPreviewLoaded(true);
        setHasResult(false);
        setCapped(false);
      } catch (err) {
        setImportErr(err instanceof Error ? err.message : "Failed to load model");
        setInfo(null);
        setPreviewLoaded(false);
      } finally {
        setBusy(null);
      }
    },
    [],
  );

  // ---- AI image-import handlers ----
  const pickImage = useCallback(() => imageInputRef.current?.click(), []);

  const clearImageImport = useCallback(() => {
    origImageRef.current?.bitmap.close();
    origImageRef.current = null;
    cutoutRef.current?.close();
    cutoutRef.current = null;
    imageFileRef.current = null;
    setOrigImageUrl((u) => {
      if (u) URL.revokeObjectURL(u);
      return null;
    });
    setCutoutUrl((u) => {
      if (u) URL.revokeObjectURL(u);
      return null;
    });
    setImageErr(null);
    setBgProgress(null);
    setImageCapped(false);
  }, []);

  const onImageFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      setBusy("image");
      clearImageImport();
      try {
        const loaded = await loadImageFile(file);
        origImageRef.current = loaded;
        imageFileRef.current = file;
        setOrigImageUrl(loaded.url);
      } catch (err) {
        setImageErr(err instanceof Error ? err.message : "Failed to load image");
      } finally {
        setBusy(null);
      }
    },
    [clearImageImport],
  );

  const removeBg = useCallback(async () => {
    const file = imageFileRef.current;
    if (!file) return;
    setBusy("bg");
    setImageErr(null);
    setBgProgress({ phase: "fetch", ratio: 0 });
    try {
      const { bitmap, url } = await removeImageBackground(file, (phase, ratio) =>
        setBgProgress({ phase, ratio }),
      );
      cutoutRef.current?.close();
      cutoutRef.current = bitmap;
      setCutoutUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } catch (err) {
      setImageErr(
        err instanceof Error ? err.message : "Background removal failed",
      );
    } finally {
      setBgProgress(null);
      setBusy(null);
    }
  }, []);

  const buildFromImage = useCallback(async () => {
    const eng = engineRef.current;
    const cutout = cutoutRef.current;
    if (!eng || !cutout) return;
    setBusy("imgvox");
    // let the spinner paint before the synchronous voxelization
    await new Promise((r) => setTimeout(r, 16));
    try {
      const res = imageToVoxelCells(cutout, dim, imageDepth);
      if (res.voxelCount === 0) {
        setImageErr("The cutout was empty — try a clearer subject.");
        return;
      }
      // Image characters are static (no source skeleton), so clear any 3D-model
      // import + rig state and load the freshly-built cells into the editor.
      importedRef.current?.dispose();
      importedRef.current = null;
      resultRef.current = null;
      if (riggedRootRef.current) {
        disposeRiggedRoot(riggedRootRef.current);
        riggedRootRef.current = null;
      }
      rigResultRef.current = null;
      eng.clearPreview();
      eng.loadCells(res.cells, res.dim);
      setDim(res.dim);
      setCount(res.voxelCount);
      setImageCapped(res.capped);
      setPreviewLoaded(false);
      setPlaying(false);
      setRigPreview(false);
      setRigPlaying(false);
      setRigClips([]);
      setRigClip("");
      setHasResult(false);
    } catch (err) {
      setImageErr(
        err instanceof Error ? err.message : "Could not build the character",
      );
    } finally {
      setBusy(null);
    }
  }, [dim, imageDepth]);

  const togglePlay = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (playing) {
      eng.pauseClip();
      setPlaying(false);
    } else {
      eng.playClip(selectedClip || undefined);
      setPlaying(true);
    }
  }, [playing, selectedClip]);

  const changeClip = useCallback(
    (name: string) => {
      setSelectedClip(name);
      if (playing) engineRef.current?.playClip(name);
    },
    [playing],
  );

  const rotateOrient = useCallback(
    (axis: "x" | "y" | "z") => {
      setOrient((o) => {
        const next = { ...o, [axis]: (o[axis] + 90) % 360 };
        engineRef.current?.orientPreview(next.x, next.y, next.z);
        return next;
      });
    },
    [],
  );

  const resetOrient = useCallback(() => {
    setOrient({ x: 0, y: 0, z: 0 });
    engineRef.current?.orientPreview(0, 0, 0);
  }, []);

  const convertToVoxels = useCallback(async () => {
    const eng = engineRef.current;
    const loaded = importedRef.current;
    if (!eng || !loaded) return;
    setBusy("convert");
    // let the spinner paint before the synchronous voxelization
    await new Promise((r) => setTimeout(r, 16));
    try {
      const res = voxelizeModel(loaded, dim);
      resultRef.current = res;
      eng.loadCells(res.cells, res.dim);
      eng.clearPreview();
      setDim(res.dim);
      setCount(res.voxelCount);
      setCapped(res.capped);
      setPreviewLoaded(false);
      setPlaying(false);
      setHasResult(res.voxelCount > 0);
    } catch (err) {
      setImportErr(err instanceof Error ? err.message : "Voxelization failed");
    } finally {
      setBusy(null);
    }
  }, [dim]);

  const exportGlb = useCallback(async () => {
    const loaded = importedRef.current;
    const res = resultRef.current;
    if (!loaded || !res) return;
    setBusy("export");
    try {
      const buf = await buildVoxelGlb(res, loaded);
      downloadGlb(buf, (name.trim() || "voxel-character") + ".glb");
    } catch (err) {
      setImportErr(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(null);
    }
  }, [name]);

  const clearImport = useCallback(() => {
    engineRef.current?.clearPreview();
    importedRef.current?.dispose();
    importedRef.current = null;
    resultRef.current = null;
    if (riggedRootRef.current) {
      disposeRiggedRoot(riggedRootRef.current);
      riggedRootRef.current = null;
    }
    rigResultRef.current = null;
    setRigPreview(false);
    setRigPlaying(false);
    setRigClips([]);
    setRigClip("");
    setInfo(null);
    setPreviewLoaded(false);
    setHasResult(false);
    setPlaying(false);
    setImportErr(null);
  }, []);

  // ---- gizmo + auto-rig handlers ----
  const toggleGizmo = useCallback(() => {
    setGizmoOn((on) => {
      const next = !on;
      engineRef.current?.setGizmo(next);
      return next;
    });
  }, []);

  const autoRigPreview = useCallback(async () => {
    const eng = engineRef.current;
    if (!eng) return;
    const cells = eng.exportCells();
    if (cells.length === 0) return;
    if (gizmoOn) {
      eng.setGizmo(false);
      setGizmoOn(false);
    }
    setBusy("rig");
    setImportErr(null);
    // let the spinner paint before the synchronous rig + build
    await new Promise((r) => setTimeout(r, 16));
    try {
      const canonical = await loadCanonicalRig();
      canonicalRef.current = canonical;
      rigModelRef.current = canonical;
      const res = rigCellsToCanonical(cells, dim, canonical);
      rigResultRef.current = res;
      const { root, clips } = buildRiggedRoot(res, canonical);
      if (riggedRootRef.current) disposeRiggedRoot(riggedRootRef.current);
      riggedRootRef.current = root;
      eng.showRiggedPreview(root, clips);
      const names = eng.getPreviewClips();
      setRigClips(names);
      const first = names[0] ?? "";
      setRigClip(first);
      setRigPreview(true);
      if (first) {
        eng.playClip(first);
        setRigPlaying(true);
      } else {
        setRigPlaying(false);
      }
    } catch (err) {
      setImportErr(err instanceof Error ? err.message : "Auto-rig failed");
    } finally {
      setBusy(null);
    }
  }, [dim, gizmoOn]);

  const toggleRigPlay = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (rigPlaying) {
      eng.pauseClip();
      setRigPlaying(false);
    } else {
      eng.playClip(rigClip || undefined);
      setRigPlaying(true);
    }
  }, [rigPlaying, rigClip]);

  const changeRigClip = useCallback(
    (clipName: string) => {
      setRigClip(clipName);
      const eng = engineRef.current;
      if (eng) {
        eng.playClip(clipName);
        setRigPlaying(true);
      }
    },
    [],
  );

  const exportRiggedGlb = useCallback(async () => {
    const res = rigResultRef.current;
    const model = rigModelRef.current;
    if (!res || !model) return;
    setBusy("export");
    setImportErr(null);
    try {
      const buf = await buildVoxelGlb(res, model);
      downloadGlb(buf, (name.trim() || "voxel-character") + "-rigged.glb");
    } catch (err) {
      setImportErr(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(null);
    }
  }, [name]);

  // ---- manual creature-rig handlers ----
  // An attached model can seed the rig only when it exposes a bone skeleton.
  const hasImportedSkeleton = (info?.boneCount ?? 0) > 0;

  const startPlacing = useCallback(
    (source: RigSource) => {
      const eng = engineRef.current;
      if (!eng) return;
      const cells = eng.exportCells();
      if (cells.length === 0) return;
      let joints: RigJoint[];
      if (source === "model") {
        const m = importedRef.current;
        if (!m) return;
        joints = modelToJoints(m, cells, dim);
        if (joints.length === 0) return;
      } else {
        joints = templateToJoints(source, cells, dim);
      }
      if (gizmoOn) {
        eng.setGizmo(false);
        setGizmoOn(false);
      }
      if (rigPreview) {
        eng.hideRiggedPreview();
        if (riggedRootRef.current) {
          disposeRiggedRoot(riggedRootRef.current);
          riggedRootRef.current = null;
        }
        rigResultRef.current = null;
        setRigPreview(false);
        setRigPlaying(false);
        setRigClips([]);
        setRigClip("");
      }
      eng.enterRigMode(joints);
      setRigSource(source);
      setPlacing(true);
    },
    [dim, gizmoOn, rigPreview],
  );

  const cancelPlacing = useCallback(() => {
    engineRef.current?.exitRigMode();
    setPlacing(false);
  }, []);

  const buildManualRig = useCallback(async () => {
    const eng = engineRef.current;
    if (!eng) return;
    const cells = eng.exportCells();
    const joints = eng.getRigJoints();
    eng.exitRigMode();
    setPlacing(false);
    if (cells.length === 0) return;
    setBusy("rig");
    setImportErr(null);
    await new Promise((r) => setTimeout(r, 16));
    try {
      const { result, model } = assembleManualRig(cells, dim, joints);
      rigResultRef.current = result;
      rigModelRef.current = model;
      const { root, clips } = buildRiggedRoot(result, model);
      if (riggedRootRef.current) disposeRiggedRoot(riggedRootRef.current);
      riggedRootRef.current = root;
      eng.showRiggedPreview(root, clips);
      const names = eng.getPreviewClips();
      setRigClips(names);
      const first = names[0] ?? "";
      setRigClip(first);
      setRigPreview(true);
      if (first) {
        eng.playClip(first);
        setRigPlaying(true);
      } else {
        setRigPlaying(false);
      }
    } catch (err) {
      setImportErr(err instanceof Error ? err.message : "Rig build failed");
    } finally {
      setBusy(null);
    }
  }, [dim]);

  const stopRigPreview = useCallback(() => {
    engineRef.current?.hideRiggedPreview();
    if (riggedRootRef.current) {
      disposeRiggedRoot(riggedRootRef.current);
      riggedRootRef.current = null;
    }
    rigResultRef.current = null;
    rigModelRef.current = null;
    setRigPreview(false);
    setRigPlaying(false);
    setRigClips([]);
    setRigClip("");
  }, []);

  const newCharacter = useCallback(() => {
    if (placing) cancelPlacing();
    if (rigPreview) stopRigPreview();
    if (gizmoOn) {
      engineRef.current?.setGizmo(false);
      setGizmoOn(false);
    }
    engineRef.current?.clear();
    setName("New Character");
    setCurrentId(null);
  }, [placing, cancelPlacing, rigPreview, gizmoOn, stopRigPreview]);

  const saveCharacter = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    const cells = eng.exportCells();
    const id = currentId ?? newId();
    const rec = upsert({ id, name: name.trim() || "Unnamed", dim, cells });
    setCurrentId(rec.id);
  }, [currentId, dim, name, newId, upsert]);

  const loadPrefab = useCallback(
    (p: CharacterPrefab) => {
      if (placing) cancelPlacing();
      if (rigPreview) stopRigPreview();
      if (gizmoOn) {
        engineRef.current?.setGizmo(false);
        setGizmoOn(false);
      }
      engineRef.current?.loadCells(p.cells, p.dim);
      setDim(p.dim);
      setName(p.name);
      setCurrentId(p.id);
    },
    [placing, cancelPlacing, rigPreview, gizmoOn, stopRigPreview],
  );

  const duplicatePrefab = useCallback(
    (id: string) => {
      const made = duplicate(id);
      if (made) loadPrefab(made);
    },
    [duplicate, loadPrefab],
  );

  const deletePrefab = useCallback(
    (id: string) => {
      remove(id);
      if (id === currentId) setCurrentId(null);
    },
    [currentId, remove],
  );

  const tools = tab === "paint" ? PAINT_TOOLS : BUILD_TOOLS;

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-background text-foreground">
      {/* top bar */}
      <header className="flex items-center justify-between border-b border-border bg-card px-4 py-2">
        <div className="flex items-center gap-3">
          <img
            src="/brand/voxel-grudge-logo.png"
            alt="Voxel Grudge"
            className="h-8 w-8 object-contain"
          />
          <div>
            <h1 className="text-sm font-bold leading-none tracking-tight">
              Character Builder
            </h1>
            <p className="text-[11px] leading-none text-muted-foreground">
              Model & paint reusable voxel prefabs
            </p>
          </div>
          <Link
            href="/"
            className="ml-3 flex items-center gap-1.5 rounded-md bg-secondary px-3 py-1.5 text-xs font-medium hover:bg-muted"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            World
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <Stat label="Voxels" value={`${count.toLocaleString()} / ${CHAR_MAX_VOXELS.toLocaleString()}`} />
          <div className="mx-1 h-6 w-px bg-border" />
          <button
            onClick={newCharacter}
            className="flex items-center gap-1.5 rounded-md bg-secondary px-3 py-1.5 text-xs font-medium hover:bg-muted"
          >
            <Plus className="h-3.5 w-3.5" />
            New
          </button>
          <button
            onClick={saveCharacter}
            className="flex items-center gap-1.5 rounded-md bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* left: tabs + tools + library */}
        <aside className="flex w-60 flex-col gap-4 overflow-y-auto border-r border-border bg-card p-3">
          <div className="grid grid-cols-2 gap-1 rounded-md bg-secondary p-1">
            {(["build", "paint"] as BuilderTab[]).map((t) => (
              <button
                key={t}
                onClick={() => chooseTab(t)}
                className={`rounded px-2 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  tab === t
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <Section title="Import model">
            <input
              ref={fileInputRef}
              type="file"
              accept={MODEL_ACCEPT}
              onChange={onFile}
              className="hidden"
            />
            <button
              onClick={pickFile}
              disabled={busy === "import"}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {busy === "import" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              GLB / GLTF / FBX / OBJ
            </button>

            {importErr && (
              <p className="mt-2 rounded border border-red-500/40 bg-red-500/10 px-2 py-1.5 text-[11px] text-red-300">
                {importErr}
              </p>
            )}

            {info && (
              <div className="mt-3 space-y-2">
                <div className="rounded-md border border-border bg-secondary p-2 text-[11px] text-muted-foreground">
                  <InfoRow label="Format" value={info.format.toUpperCase()} />
                  <InfoRow label="Meshes" value={String(info.meshCount)} />
                  <InfoRow
                    label="Triangles"
                    value={info.triangleCount.toLocaleString()}
                  />
                  <InfoRow label="Bones" value={String(info.boneCount)} />
                  <InfoRow label="Clips" value={String(info.clips.length)} />
                  <InfoRow
                    label="Textured"
                    value={info.hasTextures ? "yes" : "no"}
                  />
                </div>

                {previewLoaded && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted-foreground">
                      Orient
                    </span>
                    <button
                      onClick={() => rotateOrient("x")}
                      title="Tip 90° (pitch)"
                      className="flex items-center gap-1 rounded border border-border bg-secondary px-2 py-1 text-[11px] hover:bg-muted"
                    >
                      <RotateCw className="h-3 w-3" /> Tip
                    </button>
                    <button
                      onClick={() => rotateOrient("y")}
                      title="Turn 90° (yaw)"
                      className="flex items-center gap-1 rounded border border-border bg-secondary px-2 py-1 text-[11px] hover:bg-muted"
                    >
                      <RotateCw className="h-3 w-3" /> Turn
                    </button>
                    <button
                      onClick={() => rotateOrient("z")}
                      title="Roll 90° (lean left/right)"
                      className="flex items-center gap-1 rounded border border-border bg-secondary px-2 py-1 text-[11px] hover:bg-muted"
                    >
                      <RotateCw className="h-3 w-3" /> Roll
                    </button>
                    <button
                      onClick={resetOrient}
                      title="Reset orientation"
                      className="rounded border border-border bg-secondary px-2 py-1 text-[11px] hover:bg-muted"
                    >
                      Reset
                    </button>
                  </div>
                )}

                {previewLoaded && info.clips.length > 0 && (
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedClip}
                      onChange={(e) => changeClip(e.target.value)}
                      className="min-w-0 flex-1 rounded border border-border bg-secondary px-2 py-1 text-[11px] text-foreground"
                    >
                      {info.clips.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={togglePlay}
                      title={playing ? "Pause" : "Play"}
                      className="flex items-center justify-center rounded border border-border bg-secondary p-1.5 hover:bg-muted"
                    >
                      {playing ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                )}

                <button
                  onClick={convertToVoxels}
                  disabled={busy !== null || !previewLoaded}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {busy === "convert" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" />
                  )}
                  Convert to voxels
                </button>

                {capped && (
                  <p className="text-[11px] text-amber-300">
                    Reached the {CHAR_MAX_VOXELS.toLocaleString()} voxel cap —
                    try a smaller grid or lower detail.
                  </p>
                )}

                <button
                  onClick={exportGlb}
                  disabled={busy !== null || !hasResult}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-secondary px-3 py-2 text-xs font-semibold hover:bg-muted disabled:opacity-50"
                >
                  {busy === "export" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Export voxel GLB
                </button>

                <button
                  onClick={clearImport}
                  className="flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                  Remove import
                </button>
              </div>
            )}
          </Section>

          <Section title="AI image → character">
            <input
              ref={imageInputRef}
              type="file"
              accept={IMAGE_ACCEPT}
              onChange={onImageFile}
              className="hidden"
            />
            <p className="mb-2 text-[11px] leading-relaxed text-muted-foreground">
              Import a photo or drawing, strip its background with AI, then turn
              the subject into an editable voxel character.
            </p>
            <button
              onClick={pickImage}
              disabled={busy === "image"}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {busy === "image" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ImagePlus className="h-3.5 w-3.5" />
              )}
              Import image
            </button>

            {imageErr && (
              <p className="mt-2 rounded border border-red-500/40 bg-red-500/10 px-2 py-1.5 text-[11px] text-red-300">
                {imageErr}
              </p>
            )}

            {origImageUrl && (
              <div className="mt-3 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <figure className="space-y-1">
                    <img
                      src={origImageUrl}
                      alt="Imported original"
                      className="aspect-square w-full rounded border border-border bg-secondary object-contain"
                    />
                    <figcaption className="text-center text-[10px] text-muted-foreground">
                      Original
                    </figcaption>
                  </figure>
                  <figure className="space-y-1">
                    {cutoutUrl ? (
                      <img
                        src={cutoutUrl}
                        alt="Background removed"
                        className="aspect-square w-full rounded border border-border bg-[conic-gradient(#33384a_90deg,#272b38_0_180deg,#33384a_0_270deg,#272b38_0)] bg-[length:12px_12px] object-contain"
                      />
                    ) : (
                      <div className="flex aspect-square w-full items-center justify-center rounded border border-dashed border-border bg-secondary text-[10px] text-muted-foreground">
                        no cutout
                      </div>
                    )}
                    <figcaption className="text-center text-[10px] text-muted-foreground">
                      Cutout
                    </figcaption>
                  </figure>
                </div>

                <button
                  onClick={removeBg}
                  disabled={busy !== null}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {busy === "bg" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Scissors className="h-3.5 w-3.5" />
                  )}
                  {cutoutUrl ? "Redo background removal" : "Remove background"}
                </button>

                {bgProgress && (
                  <div className="space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded bg-secondary">
                      <div
                        className="h-full bg-primary transition-[width]"
                        style={{ width: `${Math.round(bgProgress.ratio * 100)}%` }}
                      />
                    </div>
                    <p className="text-center text-[10px] text-muted-foreground">
                      {bgProgress.phase === "fetch"
                        ? "Downloading AI model…"
                        : "Removing background…"}
                    </p>
                  </div>
                )}

                {cutoutUrl && (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-muted-foreground">
                        Thickness
                      </span>
                      <input
                        type="range"
                        min={1}
                        max={8}
                        step={1}
                        value={imageDepth}
                        onChange={(e) => setImageDepth(Number(e.target.value))}
                        className="min-w-0 flex-1"
                      />
                      <span className="w-6 text-right text-[11px] tabular-nums text-foreground">
                        {imageDepth}
                      </span>
                    </div>

                    <button
                      onClick={buildFromImage}
                      disabled={busy !== null}
                      className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                    >
                      {busy === "imgvox" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      Build voxel character
                    </button>

                    {imageCapped && (
                      <p className="text-[11px] text-amber-300">
                        Reached the {CHAR_MAX_VOXELS.toLocaleString()} voxel cap —
                        try a smaller grid or thinner slab.
                      </p>
                    )}
                  </>
                )}

                <button
                  onClick={clearImageImport}
                  className="flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                  Clear image
                </button>
              </div>
            )}
          </Section>

          <Section title="Tools">
            <div className="grid grid-cols-3 gap-2">
              {tools.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  onClick={() => chooseTool(id)}
                  title={label}
                  className={`flex flex-col items-center gap-1 rounded-md border px-2 py-2 text-[11px] font-medium transition-colors ${
                    tool === id
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border bg-secondary text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                onClick={() => engineRef.current?.undo()}
                disabled={!canUndo}
                title="Undo (Ctrl+Z)"
                className="flex items-center justify-center gap-1.5 rounded-md border border-border bg-secondary px-2 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo
              </button>
              <button
                onClick={() => engineRef.current?.redo()}
                disabled={!canRedo}
                title="Redo (Ctrl+Y)"
                className="flex items-center justify-center gap-1.5 rounded-md border border-border bg-secondary px-2 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Redo2 className="h-3.5 w-3.5" />
                Redo
              </button>
            </div>
          </Section>

          <Section title="Rig & animate">
            {placing ? (
              <div className="space-y-2">
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Placing the <span className="text-foreground">{rigSource === "model" ? "imported" : RIG_TEMPLATES[rigSource].label}</span>{" "}
                  skeleton. Click a joint handle, then drag the arrows to move it
                  over your build. Build the rig when the joints line up.
                </p>
                <button
                  onClick={buildManualRig}
                  disabled={busy !== null}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {busy === "rig" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Bone className="h-3.5 w-3.5" />
                  )}
                  Build &amp; preview
                </button>
                <button
                  onClick={cancelPlacing}
                  className="flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                  Cancel
                </button>
              </div>
            ) : !rigPreview ? (
              <div className="space-y-2">
                <button
                  onClick={toggleGizmo}
                  disabled={previewLoaded || count === 0}
                  title="Turn the build, snaps to 90° steps"
                  className={`flex w-full items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    gizmoOn
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border bg-secondary text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Rotate3d className="h-3.5 w-3.5" />
                  {gizmoOn ? "Turning… (drag rings)" : "Turn"}
                </button>

                <button
                  onClick={autoRigPreview}
                  disabled={busy !== null || previewLoaded || count === 0}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {busy === "rig" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <PersonStanding className="h-3.5 w-3.5" />
                  )}
                  Auto-rig &amp; preview
                </button>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Fits the shared humanoid skeleton onto your build so it can play
                  the idle/walk/run clips. Best for upright, roughly human-shaped
                  characters — the fit is approximate.
                </p>

                <div className="mt-1 space-y-2 border-t border-border pt-2">
                  <p className="text-[11px] font-semibold text-muted-foreground">
                    Manual creature rig
                  </p>
                  <select
                    value={rigSource}
                    onChange={(e) => setRigSource(e.target.value as RigSource)}
                    disabled={previewLoaded || count === 0}
                    className="w-full rounded border border-border bg-secondary px-2 py-1 text-[11px] text-foreground disabled:opacity-50"
                  >
                    {(Object.keys(RIG_TEMPLATES) as RigTemplateId[]).map((id) => (
                      <option key={id} value={id}>
                        {RIG_TEMPLATES[id].label}
                      </option>
                    ))}
                    <option value="model" disabled={!hasImportedSkeleton}>
                      {hasImportedSkeleton
                        ? "From attached model"
                        : "From attached model (import a rigged model)"}
                    </option>
                  </select>
                  <button
                    onClick={() => startPlacing(rigSource)}
                    disabled={
                      busy !== null ||
                      previewLoaded ||
                      count === 0 ||
                      (rigSource === "model" && !hasImportedSkeleton)
                    }
                    className="flex w-full items-center justify-center gap-2 rounded-md border border-border bg-secondary px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                  >
                    <Bone className="h-3.5 w-3.5" />
                    Place joints
                  </button>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Drop a biped or quadruped skeleton — or one extracted from an
                    attached rigged model — onto your build, nudge the joints into
                    place, then build to bind the voxels and play idle/walk/attack
                    clips.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <select
                    value={rigClip}
                    onChange={(e) => changeRigClip(e.target.value)}
                    disabled={rigClips.length === 0}
                    className="min-w-0 flex-1 rounded border border-border bg-secondary px-2 py-1 text-[11px] text-foreground disabled:opacity-50"
                  >
                    {rigClips.length === 0 ? (
                      <option value="">No clips</option>
                    ) : (
                      rigClips.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    onClick={toggleRigPlay}
                    disabled={rigClips.length === 0}
                    title={rigPlaying ? "Pause" : "Play"}
                    className="flex items-center justify-center rounded border border-border bg-secondary p-1.5 hover:bg-muted disabled:opacity-50"
                  >
                    {rigPlaying ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                <button
                  onClick={exportRiggedGlb}
                  disabled={busy !== null}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {busy === "export" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Export rigged GLB
                </button>

                <button
                  onClick={stopRigPreview}
                  className="flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                  Stop preview
                </button>
              </div>
            )}
          </Section>

          <Section title="Library">
            {prefabs.length === 0 ? (
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                No saved prefabs yet. Build a character and press Save to add it
                here.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {prefabs.map((p) => (
                  <li
                    key={p.id}
                    className={`group rounded-md border px-2 py-1.5 text-xs transition-colors ${
                      p.id === currentId
                        ? "border-primary bg-primary/10"
                        : "border-border bg-secondary"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <button
                        onClick={() => loadPrefab(p)}
                        className="min-w-0 flex-1 truncate text-left font-medium hover:text-primary"
                        title="Load"
                      >
                        {p.name}
                      </button>
                      <div className="flex shrink-0 items-center gap-1 opacity-70 group-hover:opacity-100">
                        <IconBtn title="Duplicate" onClick={() => duplicatePrefab(p.id)}>
                          <Copy className="h-3 w-3" />
                        </IconBtn>
                        <IconBtn title="Rename" onClick={() => promptRename(p, rename)}>
                          <Paintbrush className="h-3 w-3" />
                        </IconBtn>
                        <IconBtn title="Delete" onClick={() => deletePrefab(p.id)}>
                          <Trash2 className="h-3 w-3" />
                        </IconBtn>
                      </div>
                    </div>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">
                      {p.dim}³ · {(p.cells.length / 4).toLocaleString()} voxels
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </aside>

        {/* center: viewport */}
        <main className="relative min-w-0 flex-1">
          <div ref={mountRef} className="absolute inset-0" />
          {count === 0 && (
            <div className="pointer-events-none absolute inset-x-0 top-6 flex justify-center">
              <span className="rounded-full bg-card/80 px-4 py-1.5 text-xs text-muted-foreground backdrop-blur">
                Click the floor to place your first block · drag to orbit
              </span>
            </div>
          )}
        </main>

        {/* right: appearance */}
        <aside className="flex w-72 flex-col gap-4 overflow-y-auto border-l border-border bg-card p-3">
          <Section title="Name">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              className="w-full rounded-md border border-border bg-secondary px-2 py-1.5 text-sm outline-none focus:border-primary"
              placeholder="Character name"
            />
          </Section>

          <Section title="Color">
            <div className="grid grid-cols-10 gap-1">
              {PALETTE.map((b) => (
                <button
                  key={b.hex}
                  title={b.name}
                  onClick={() => chooseColor(b.hex)}
                  className={`aspect-square rounded ${
                    color.toLowerCase() === b.hex.toLowerCase()
                      ? "ring-2 ring-primary ring-offset-1 ring-offset-card"
                      : ""
                  }`}
                  style={{ backgroundColor: b.hex }}
                />
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="color"
                value={color}
                onChange={(e) => chooseColor(e.target.value)}
                className="h-8 w-10 cursor-pointer rounded border border-border bg-secondary"
              />
              <span className="font-mono text-xs uppercase text-muted-foreground">
                {color}
              </span>
            </div>
          </Section>

          <Section title="Symmetry">
            <button
              onClick={toggleMirror}
              className={`flex w-full items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                mirror
                  ? "border-primary bg-primary/15 text-foreground"
                  : "border-border bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              <FlipHorizontal2 className="h-4 w-4" />
              Mirror X {mirror ? "on" : "off"}
            </button>
          </Section>

          <Section title="Grid size">
            <div className="grid grid-cols-3 gap-2">
              {DIMS.map((d) => (
                <button
                  key={d}
                  onClick={() => changeDim(d)}
                  className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                    dim === d
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border bg-secondary text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {d}³
                </button>
              ))}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
              Shrinking the grid trims voxels outside the new bounds.
            </p>
          </Section>
        </aside>
      </div>
    </div>
  );
}

function promptRename(
  p: CharacterPrefab,
  rename: (id: string, name: string) => void,
): void {
  const next = window.prompt("Rename prefab", p.name);
  if (next != null && next.trim()) rename(p.id, next.trim());
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col items-end leading-none">
      <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className="text-xs font-semibold tabular-nums">{value}</span>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-0.5">
      <span>{label}</span>
      <span className="font-medium text-foreground">{value}</span>
    </div>
  );
}

function IconBtn({
  title,
  onClick,
  children,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      {children}
    </button>
  );
}
