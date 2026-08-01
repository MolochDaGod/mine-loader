import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { colorOf, packColor } from "../core/constants";
import { UndoHistory } from "../edit/UndoHistory";
import { hexToInt, intToHex, normalizeHex } from "../palette";
import { CHAR_MAX_VOXELS, clampDim } from "@/character/types";

export type CharTool = "build" | "erase" | "paint" | "pick";

export interface CharEditorState {
  voxelCount: number;
  pickedColor: string;
  canUndo: boolean;
  canRedo: boolean;
}

/** Movement (px) beyond which a pointer gesture is treated as an orbit drag, not a click. */
const DRAG_THRESHOLD = 5;

/**
 * Self-contained voxel character editor: its own THREE scene/camera/renderer and
 * a bounded cubic grid. Deliberately independent of the world Engine — it must
 * never import Engine.ts. Voxels live in a flat Uint32Array (0 = empty, else
 * packColor(rgb)) and render as one InstancedMesh of unit cubes with per-instance
 * color, rebuilt on each edit (cheap at the capped voxel count).
 */
export class CharacterEditor {
  private dim: number;
  private grid: Uint32Array;
  private count = 0;
  /** Transactional edit history (Ctrl+Z / Ctrl+Y). One tx per click gesture. */
  private readonly history = new UndoHistory();

  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly controls: OrbitControls;
  private readonly ro: ResizeObserver;
  private raf = 0;
  private disposed = false;

  private readonly mesh: THREE.InstancedMesh;
  private readonly instanceCell: number[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();

  // ---- imported-model preview (for the voxelizer) ----
  private previewModel?: THREE.Object3D;
  private mixer?: THREE.AnimationMixer;
  private previewClips: THREE.AnimationClip[] = [];
  private previewAction?: THREE.AnimationAction;
  private orientX = 0;
  private orientY = 0;
  private orientZ = 0;
  private readonly clock = new THREE.Clock();

  private ground!: THREE.Mesh;
  private gridHelper?: THREE.GridHelper;
  private boxHelper?: THREE.LineSegments;

  // ---- transform gizmo (turn the build, baked to 90° steps) ----
  private transform?: TransformControls;
  private gizmoHelper?: THREE.Object3D;
  private pivot?: THREE.Group;
  private gizmoOn = false;
  /** True while the rigged animated preview is showing (static mesh hidden). */
  private riggedPreview = false;

  // ---- manual joint-placement rig mode ----
  private rigOn = false;
  private rigGroup?: THREE.Group;
  private jointHandles: THREE.Mesh[] = [];
  private rigJoints: { name: string; parent: string | null; pos: THREE.Vector3 }[] = [];
  private boneLines?: THREE.LineSegments;
  private boneLinePos?: THREE.Float32BufferAttribute;
  private rigTransform?: TransformControls;
  private rigGizmoHelper?: THREE.Object3D;
  private selectedJoint = -1;
  private onRigChange?: () => void;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private downX = 0;
  private downY = 0;
  private downBtn = -1;

  tool: CharTool = "build";
  color = "#9aa3ad";
  mirror = false;

  private readonly container: HTMLElement;
  private readonly onChange?: (s: CharEditorState) => void;

  constructor(
    container: HTMLElement,
    opts: { dim: number; onChange?: (s: CharEditorState) => void },
  ) {
    this.container = container;
    this.dim = clampDim(opts.dim);
    this.onChange = opts.onChange;
    this.grid = new Uint32Array(this.dim ** 3);

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;

    this.scene.background = new THREE.Color("#0d1017");

    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 2000);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    // The wheel ORBITS the camera (look around) instead of dollying — left-drag
    // already orbits and edits voxels on click, so a non-drag way to look is
    // wanted. Native zoom is disabled and re-bound to Ctrl/Cmd + wheel so it is
    // still reachable. See `onWheel`.
    this.controls.enableZoom = false;

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x33384a, 1.0));
    const dir = new THREE.DirectionalLight(0xffffff, 1.5);
    dir.position.set(this.dim, this.dim * 2, this.dim * 0.6);
    this.scene.add(dir);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.25));

    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, CHAR_MAX_VOXELS);
    this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.mesh);

    this.rebuildScaffold();
    this.frame();

    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", this.onPointerDown);
    el.addEventListener("pointerup", this.onPointerUp);
    el.addEventListener("wheel", this.onWheel, { passive: false });
    window.addEventListener("keydown", this.onKeyDown);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);

    this.animate();
    this.emit();
  }

  // ---- camera wheel ------------------------------------------------------

  /**
   * Wheel = orbit the camera around the look target (horizontal swipe / shift+
   * wheel = look left/right, vertical wheel = look up/down). Ctrl/Cmd + wheel
   * dollies (zoom) so zoom isn't lost. Distinct from the left-drag orbit (which
   * also edits voxels on a click), giving a drag-free way to look around.
   */
  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (this.gizmoOn) return; // let the rotate gizmo own input while it's active
    const target = this.controls.target;
    const offset = this.camera.position.clone().sub(target);

    if (e.ctrlKey || e.metaKey) {
      // Dolly: scale the camera-to-target distance, clamped to a sane range.
      const factor = e.deltaY > 0 ? 1.1 : 1 / 1.1;
      const len = THREE.MathUtils.clamp(offset.length() * factor, this.dim * 0.4, this.dim * 6);
      offset.setLength(len);
      this.camera.position.copy(target).add(offset);
      return;
    }

    // Normalize for deltaMode: a real mouse wheel usually reports LINE units
    // (deltaY ≈ ±3), trackpads report PIXELS. Without this a wheel "notch"
    // barely rotates. Scale lines→~16px, pages→viewport-ish.
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const dx = e.deltaX * unit;
    const dy = e.deltaY * unit;

    // Orbit: deltaX (trackpad / shift+wheel) yaws, deltaY pitches.
    const sph = new THREE.Spherical().setFromVector3(offset);
    const K = 0.0022;
    sph.theta -= dx * K;
    sph.phi -= dy * K;
    const EPS = 0.05;
    sph.phi = THREE.MathUtils.clamp(sph.phi, EPS, Math.PI - EPS);
    offset.setFromSpherical(sph);
    this.camera.position.copy(target).add(offset);
    this.camera.lookAt(target);
  };

  // ---- undo / redo -------------------------------------------------------

  /** Ctrl+Z / Ctrl+Y (and Ctrl+Shift+Z) — standard editor undo/redo. */
  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const t = e.target;
    if (
      t instanceof HTMLElement &&
      (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)
    )
      return;
    if (e.code === "KeyZ" && e.shiftKey) this.redo();
    else if (e.code === "KeyZ") this.undo();
    else if (e.code === "KeyY") this.redo();
    else return;
    e.preventDefault();
  };

  undo(): void {
    const ok = this.history.undo((x, y, z, v) => {
      if (this.inBounds(x, y, z)) this.grid[this.pack(x, y, z)] = v;
    });
    if (ok) {
      this.rebuild();
      this.emit();
    }
  }

  redo(): void {
    const ok = this.history.redo((x, y, z, v) => {
      if (this.inBounds(x, y, z)) this.grid[this.pack(x, y, z)] = v;
    });
    if (ok) {
      this.rebuild();
      this.emit();
    }
  }

  /** Record + apply one grid write (routes ALL edits through the history). */
  private writeCell(x: number, y: number, z: number, v: number): void {
    const idx = this.pack(x, y, z);
    this.history.record(x, y, z, this.grid[idx], v);
    this.grid[idx] = v;
  }

  // ---- public API --------------------------------------------------------

  setTool(t: CharTool): void {
    this.tool = t;
  }

  setColor(hex: string): void {
    this.color = normalizeHex(hex, this.color);
  }

  setMirror(on: boolean): void {
    this.mirror = on;
  }

  setDim(dimInput: number): void {
    const dim = clampDim(dimInput);
    const old = this.dim;
    if (dim === old) return;
    this.history.clear(); // grid re-indexed — recorded coords are moot
    const oldGrid = this.grid;
    this.dim = dim;
    this.grid = new Uint32Array(dim ** 3);
    for (let z = 0; z < old; z++) {
      for (let y = 0; y < old; y++) {
        for (let x = 0; x < old; x++) {
          const v = oldGrid[x + y * old + z * old * old];
          if (v && x < dim && y < dim && z < dim) {
            this.grid[this.pack(x, y, z)] = v;
          }
        }
      }
    }
    this.rebuildScaffold();
    this.frame();
    this.rebuild();
    this.emit();
  }

  clear(): void {
    // Recorded as one transaction so an accidental Clear is a Ctrl+Z away.
    this.history.begin();
    for (let i = 0; i < this.grid.length; i++) {
      if (this.grid[i]) {
        const { x, y, z } = this.unpack(i);
        this.history.record(x, y, z, this.grid[i], 0);
      }
    }
    this.history.commit();
    this.grid.fill(0);
    this.rebuild();
    this.emit();
  }

  /** Export filled voxels as flat [x, y, z, rgb] groups. */
  exportCells(): number[] {
    const out: number[] = [];
    const { dim, grid } = this;
    for (let z = 0; z < dim; z++) {
      for (let y = 0; y < dim; y++) {
        for (let x = 0; x < dim; x++) {
          const v = grid[x + y * dim + z * dim * dim];
          if (v) out.push(x, y, z, colorOf(v));
        }
      }
    }
    return out;
  }

  /** Replace the working grid with a saved prefab. */
  loadCells(cells: number[], dimInput: number): void {
    this.history.clear(); // grid replaced wholesale
    const dim = clampDim(dimInput);
    this.dim = dim;
    this.grid = new Uint32Array(dim ** 3);
    for (let i = 0; i + 3 < cells.length; i += 4) {
      const x = cells[i];
      const y = cells[i + 1];
      const z = cells[i + 2];
      const rgb = cells[i + 3];
      if (this.inBounds(x, y, z)) {
        this.grid[this.pack(x, y, z)] = packColor(rgb & 0xffffff);
      }
    }
    this.rebuildScaffold();
    this.frame();
    this.rebuild();
    this.emit();
  }

  getVoxelCount(): number {
    return this.count;
  }

  // ---- transform gizmo (turn the build) ----------------------------------

  /**
   * Toggle a rotate gizmo on the build. While on, normal editing is suspended;
   * dragging the gizmo turns the voxel mesh and on release the rotation is
   * snapped to the nearest 90° and baked losslessly into the voxel grid.
   */
  setGizmo(on: boolean): void {
    if (on === this.gizmoOn) return;
    this.gizmoOn = on;

    if (on) {
      const h = this.dim * 0.4;
      if (!this.pivot) {
        this.pivot = new THREE.Group();
        this.scene.add(this.pivot);
      }
      this.pivot.position.set(0, h, 0);
      this.pivot.quaternion.identity();
      // Reparent the voxel mesh under the pivot, preserving world position.
      this.scene.remove(this.mesh);
      this.mesh.position.set(0, -h, 0);
      this.pivot.add(this.mesh);

      if (!this.transform) {
        const tc = new TransformControls(this.camera, this.renderer.domElement);
        tc.setMode("rotate");
        tc.setSpace("local");
        tc.addEventListener("dragging-changed", this.onGizmoDrag);
        this.transform = tc;
        this.gizmoHelper = tc.getHelper();
        this.scene.add(this.gizmoHelper);
      }
      this.transform.attach(this.pivot);
      this.transform.enabled = true;
      if (this.gizmoHelper) this.gizmoHelper.visible = true;
    } else {
      if (this.transform) {
        this.transform.detach();
        this.transform.enabled = false;
      }
      if (this.gizmoHelper) this.gizmoHelper.visible = false;
      // Reparent the mesh back to the scene at world origin.
      if (this.pivot) {
        this.pivot.remove(this.mesh);
        this.pivot.quaternion.identity();
      }
      this.mesh.position.set(0, 0, 0);
      if (!this.mesh.parent) this.scene.add(this.mesh);
      this.controls.enabled = true;
    }
  }

  isGizmoOn(): boolean {
    return this.gizmoOn;
  }

  private readonly onGizmoDrag = (e: { value: unknown }): void => {
    // Freeze the orbit camera while a gizmo handle is being dragged.
    const dragging = e.value === true;
    this.controls.enabled = !dragging;
    if (!dragging) this.snapAndBake();
  };

  /** Snap the live pivot rotation to 90° steps and bake it into the grid. */
  private snapAndBake(): void {
    if (!this.pivot) return;
    const e = new THREE.Euler().setFromQuaternion(this.pivot.quaternion, "XYZ");
    const step = Math.PI / 2;
    const sx = Math.round(e.x / step);
    const sy = Math.round(e.y / step);
    const sz = Math.round(e.z / step);
    this.pivot.quaternion.identity();
    this.bakeRotation(sx, sy, sz);
  }

  /** Rotate the voxel grid by 90°·(sx,sy,sz) about its center, then floor-align
   *  and recenter so the build keeps its feet on the floor and stays in bounds. */
  private bakeRotation(sx: number, sy: number, sz: number): void {
    if (!sx && !sy && !sz) return;
    const d = this.dim;
    const c = (d - 1) / 2;
    const R = new THREE.Matrix4().makeRotationFromEuler(
      new THREE.Euler(sx * (Math.PI / 2), sy * (Math.PI / 2), sz * (Math.PI / 2), "XYZ"),
    );

    const cells = this.exportCells();
    if (cells.length === 0) return;

    const v = new THREE.Vector3();
    const rot: { x: number; y: number; z: number; rgb: number }[] = [];
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxZ = -Infinity;
    for (let i = 0; i + 3 < cells.length; i += 4) {
      v.set(cells[i] - c, cells[i + 1] - c, cells[i + 2] - c).applyMatrix4(R);
      const nx = Math.round(v.x + c);
      const ny = Math.round(v.y + c);
      const nz = Math.round(v.z + c);
      rot.push({ x: nx, y: ny, z: nz, rgb: cells[i + 3] });
      if (nx < minX) minX = nx;
      if (nx > maxX) maxX = nx;
      if (ny < minY) minY = ny;
      if (nz < minZ) minZ = nz;
      if (nz > maxZ) maxZ = nz;
    }

    const shiftY = -minY;
    const shiftX = Math.round(c - (minX + maxX) / 2);
    const shiftZ = Math.round(c - (minZ + maxZ) / 2);

    this.history.clear(); // grid rebuilt wholesale by the rotation bake
    const g = new Uint32Array(d ** 3);
    let cnt = 0;
    for (const cell of rot) {
      const x = cell.x + shiftX;
      const y = cell.y + shiftY;
      const z = cell.z + shiftZ;
      if (!this.inBounds(x, y, z)) continue;
      const idx = this.pack(x, y, z);
      if (!g[idx]) cnt++;
      g[idx] = packColor(cell.rgb & 0xffffff);
    }
    this.grid = g;
    this.count = cnt;
    this.rebuild();
    this.emit();
  }

  // ---- manual joint-placement rig mode -----------------------------------

  /**
   * Enter joint-placement mode: draws a draggable handle per joint plus the bone
   * lines between them, over the (still visible) static voxel mesh. Click a
   * handle to select it, then drag the translate gizmo to move the joint. Voxel
   * editing is suspended until {@link exitRigMode}.
   */
  enterRigMode(
    joints: { name: string; parent: string | null; pos: { x: number; y: number; z: number } }[],
    onChange?: () => void,
  ): void {
    this.exitRigMode();
    if (this.gizmoOn) this.setGizmo(false);
    if (this.riggedPreview) this.hideRiggedPreview();
    this.rigOn = true;
    this.onRigChange = onChange;
    this.mesh.visible = true;

    this.rigGroup = new THREE.Group();
    this.scene.add(this.rigGroup);

    const r = Math.max(0.4, this.dim * 0.04);
    const geo = new THREE.SphereGeometry(r, 16, 12);
    this.rigJoints = joints.map((j, i) => {
      const pos = new THREE.Vector3(j.pos.x, j.pos.y, j.pos.z);
      const handle = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: 0x8b5cf6, depthTest: false, transparent: true }),
      );
      handle.renderOrder = 10;
      handle.position.copy(pos);
      handle.userData.jointIndex = i;
      this.rigGroup!.add(handle);
      this.jointHandles.push(handle);
      return { name: j.name, parent: j.parent, pos };
    });

    const segCount = this.rigJoints.filter(
      (j) => j.parent && this.rigJoints.some((p) => p.name === j.parent),
    ).length;
    const lineGeo = new THREE.BufferGeometry();
    this.boneLinePos = new THREE.Float32BufferAttribute(new Float32Array(segCount * 6), 3);
    this.boneLinePos.setUsage(THREE.DynamicDrawUsage);
    lineGeo.setAttribute("position", this.boneLinePos);
    this.boneLines = new THREE.LineSegments(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0xc4b5fd, depthTest: false, transparent: true }),
    );
    this.boneLines.renderOrder = 9;
    this.rigGroup.add(this.boneLines);
    this.refreshBoneLines();

    const tc = new TransformControls(this.camera, this.renderer.domElement);
    tc.setMode("translate");
    tc.setSpace("world");
    tc.addEventListener("dragging-changed", this.onRigDrag);
    tc.addEventListener("objectChange", this.onRigJointMoved);
    this.rigTransform = tc;
    this.rigGizmoHelper = tc.getHelper();
    this.rigGizmoHelper.visible = false;
    this.scene.add(this.rigGizmoHelper);
  }

  /** Current joint placements (editor world space). */
  getRigJoints(): { name: string; parent: string | null; pos: { x: number; y: number; z: number } }[] {
    return this.rigJoints.map((j) => ({
      name: j.name,
      parent: j.parent,
      pos: { x: j.pos.x, y: j.pos.y, z: j.pos.z },
    }));
  }

  isRigMode(): boolean {
    return this.rigOn;
  }

  /** Tear down joint-placement mode and its handles/gizmo. */
  exitRigMode(): void {
    if (!this.rigOn) return;
    this.rigOn = false;
    this.selectedJoint = -1;
    if (this.rigTransform) {
      this.rigTransform.removeEventListener("dragging-changed", this.onRigDrag);
      this.rigTransform.removeEventListener("objectChange", this.onRigJointMoved);
      this.rigTransform.detach();
      this.rigTransform.dispose();
      this.rigTransform = undefined;
    }
    if (this.rigGizmoHelper) {
      this.scene.remove(this.rigGizmoHelper);
      this.rigGizmoHelper = undefined;
    }
    if (this.jointHandles.length) {
      // All handles share one geometry; dispose it once.
      this.jointHandles[0].geometry.dispose();
      for (const h of this.jointHandles) (h.material as THREE.Material).dispose();
    }
    this.jointHandles = [];
    this.rigJoints = [];
    if (this.boneLines) {
      this.boneLines.geometry.dispose();
      (this.boneLines.material as THREE.Material).dispose();
      this.boneLines = undefined;
    }
    this.boneLinePos = undefined;
    if (this.rigGroup) {
      this.scene.remove(this.rigGroup);
      this.rigGroup = undefined;
    }
    this.controls.enabled = true;
    this.onRigChange = undefined;
  }

  private readonly onRigDrag = (e: { value: unknown }): void => {
    this.controls.enabled = e.value !== true;
  };

  private readonly onRigJointMoved = (): void => {
    if (this.selectedJoint < 0) return;
    const handle = this.jointHandles[this.selectedJoint];
    const joint = this.rigJoints[this.selectedJoint];
    if (handle && joint) joint.pos.copy(handle.position);
    this.refreshBoneLines();
    this.onRigChange?.();
  };

  private selectJoint(index: number): void {
    this.selectedJoint = index;
    const handle = this.jointHandles[index];
    if (handle && this.rigTransform) {
      this.rigTransform.attach(handle);
      if (this.rigGizmoHelper) this.rigGizmoHelper.visible = true;
    }
  }

  private refreshBoneLines(): void {
    if (!this.boneLines || !this.boneLinePos) return;
    const arr = this.boneLinePos.array as Float32Array;
    let o = 0;
    for (const j of this.rigJoints) {
      if (!j.parent) continue;
      const parent = this.rigJoints.find((p) => p.name === j.parent);
      if (!parent) continue;
      arr[o++] = parent.pos.x;
      arr[o++] = parent.pos.y;
      arr[o++] = parent.pos.z;
      arr[o++] = j.pos.x;
      arr[o++] = j.pos.y;
      arr[o++] = j.pos.z;
    }
    this.boneLinePos.needsUpdate = true;
    this.boneLines.geometry.computeBoundingSphere();
  }

  // ---- rigged animated preview -------------------------------------------

  /** Show a rigged GLB hierarchy animating in place of the static voxel mesh.
   *  Reuses the imported-model preview machinery; caller owns disposing `root`. */
  showRiggedPreview(root: THREE.Object3D, clips: THREE.AnimationClip[]): void {
    if (this.gizmoOn) this.setGizmo(false);
    // loadPreviewModel calls clearPreview internally, which restores the static
    // mesh + flag; hide the mesh AFTER so it stays hidden during the preview.
    this.loadPreviewModel(root, clips);
    this.mesh.visible = false;
    this.riggedPreview = true;
  }

  /** Tear down the rigged preview and restore the static voxel mesh. */
  hideRiggedPreview(): void {
    this.clearPreview();
  }

  isRiggedPreview(): boolean {
    return this.riggedPreview;
  }

  // ---- imported-model preview --------------------------------------------

  /** Show an imported model fitted inside the grid box (for voxelization). */
  loadPreviewModel(root: THREE.Object3D, clips: THREE.AnimationClip[]): void {
    this.clearPreview();
    this.previewModel = root;
    this.previewClips = clips;
    this.orientX = 0;
    this.orientY = 0;
    this.orientZ = 0;
    this.scene.add(root);
    this.fitPreview();
    if (clips.length) {
      this.mixer = new THREE.AnimationMixer(root);
    }
  }

  /** Returns clip names available on the current preview model. */
  getPreviewClips(): string[] {
    return this.previewClips.map((c) => c.name || "clip");
  }

  hasPreview(): boolean {
    return !!this.previewModel;
  }

  /** Play a clip by name (or first clip if name omitted). */
  playClip(name?: string): void {
    if (!this.mixer || !this.previewClips.length) return;
    const clip = name
      ? this.previewClips.find((c) => (c.name || "clip") === name)
      : this.previewClips[0];
    if (!clip) return;
    this.previewAction?.stop();
    this.previewAction = this.mixer.clipAction(clip);
    this.previewAction.reset();
    this.previewAction.paused = false;
    this.previewAction.play();
  }

  pauseClip(): void {
    if (this.previewAction) this.previewAction.paused = true;
  }

  /** Rotate the preview model (90° steps) so it can be stood upright. */
  orientPreview(rotXDeg: number, rotYDeg: number, rotZDeg = 0): void {
    this.orientX = rotXDeg;
    this.orientY = rotYDeg;
    this.orientZ = rotZDeg;
    this.fitPreview();
  }

  /** Remove the preview model from the scene (caller disposes the asset). */
  clearPreview(): void {
    if (this.previewAction) {
      this.previewAction.stop();
      this.previewAction = undefined;
    }
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = undefined;
    }
    if (this.previewModel) {
      this.scene.remove(this.previewModel);
      this.previewModel = undefined;
    }
    this.previewClips = [];
    // Defensive: if a rigged preview was active, restore the static voxel mesh
    // so any teardown path (not just hideRiggedPreview) leaves a usable editor.
    if (this.riggedPreview) {
      this.riggedPreview = false;
      this.mesh.visible = true;
    }
  }

  private fitPreview(): void {
    const root = this.previewModel;
    if (!root) return;
    const d = this.dim;
    root.position.set(0, 0, 0);
    root.scale.set(1, 1, 1);
    root.rotation.set(
      (this.orientX * Math.PI) / 180,
      (this.orientY * Math.PI) / 180,
      (this.orientZ * Math.PI) / 180,
    );
    root.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    const maxE = Math.max(size.x, size.y, size.z) || 1;
    const s = (d - 1) / maxE;
    root.scale.setScalar(s);
    root.updateMatrixWorld(true);

    const box2 = new THREE.Box3().setFromObject(root);
    root.position.set(
      -(box2.min.x + box2.max.x) / 2,
      -box2.min.y,
      -(box2.min.z + box2.max.z) / 2,
    );
    root.updateMatrixWorld(true);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.clearPreview();
    this.exitRigMode();
    this.ro.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener("pointerdown", this.onPointerDown);
    el.removeEventListener("pointerup", this.onPointerUp);
    el.removeEventListener("wheel", this.onWheel);
    window.removeEventListener("keydown", this.onKeyDown);
    this.controls.dispose();

    if (this.transform) {
      this.transform.removeEventListener("dragging-changed", this.onGizmoDrag);
      this.transform.detach();
      this.transform.dispose();
    }
    if (this.gizmoHelper) {
      this.scene.remove(this.gizmoHelper);
      this.gizmoHelper = undefined;
    }
    if (this.pivot) {
      this.pivot.remove(this.mesh);
      this.scene.remove(this.pivot);
      this.pivot = undefined;
    }

    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    if (this.gridHelper) disposeObj(this.gridHelper);
    if (this.boxHelper) disposeObj(this.boxHelper);
    if (this.ground) disposeObj(this.ground);

    this.renderer.dispose();
    if (el.parentNode) el.parentNode.removeChild(el);
  }

  // ---- scaffold / framing ------------------------------------------------

  private rebuildScaffold(): void {
    if (this.gridHelper) {
      this.scene.remove(this.gridHelper);
      disposeObj(this.gridHelper);
    }
    if (this.boxHelper) {
      this.scene.remove(this.boxHelper);
      disposeObj(this.boxHelper);
    }
    if (this.ground) {
      this.scene.remove(this.ground);
      disposeObj(this.ground);
    }
    const d = this.dim;

    this.gridHelper = new THREE.GridHelper(d, d, 0x3a4252, 0x252b38);
    this.gridHelper.position.y = 0.002;
    this.scene.add(this.gridHelper);

    const boxGeo = new THREE.BoxGeometry(d, d, d);
    const edges = new THREE.EdgesGeometry(boxGeo);
    boxGeo.dispose();
    this.boxHelper = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0x2b3346 }),
    );
    this.boxHelper.position.set(0, d / 2, 0);
    this.scene.add(this.boxHelper);

    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(d, d),
      new THREE.MeshBasicMaterial({ color: 0x161c28, transparent: true, opacity: 0.55 }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.scene.add(this.ground);

    this.controls.target.set(0, d * 0.4, 0);
  }

  private frame(): void {
    const d = this.dim;
    this.camera.position.set(d * 1.1, d * 1.05, d * 1.5);
    this.controls.target.set(0, d * 0.4, 0);
    this.controls.update();
  }

  // ---- rendering ---------------------------------------------------------

  private rebuild(): void {
    const { dim, grid } = this;
    let n = 0;
    this.instanceCell.length = 0;
    for (let z = 0; z < dim; z++) {
      for (let y = 0; y < dim; y++) {
        for (let x = 0; x < dim; x++) {
          const idx = x + y * dim + z * dim * dim;
          const v = grid[idx];
          if (!v) continue;
          if (n >= CHAR_MAX_VOXELS) break;
          this.dummy.position.set(x - dim / 2 + 0.5, y + 0.5, z - dim / 2 + 0.5);
          this.dummy.updateMatrix();
          this.mesh.setMatrixAt(n, this.dummy.matrix);
          this.tmpColor.setHex(colorOf(v));
          this.mesh.setColorAt(n, this.tmpColor);
          this.instanceCell[n] = idx;
          n++;
        }
      }
    }
    this.count = n;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.computeBoundingSphere();
  }

  // ---- interaction -------------------------------------------------------

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.downBtn = e.button;
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.gizmoOn || this.riggedPreview) return; // turning/previewing, not editing
    if (e.button !== 0 || this.downBtn !== 0) return;
    if (Math.abs(e.clientX - this.downX) > DRAG_THRESHOLD) return;
    if (Math.abs(e.clientY - this.downY) > DRAG_THRESHOLD) return;
    if (this.rigOn) {
      this.pickJoint(e);
      return; // placing joints, not editing voxels
    }
    this.applyAt(e);
  };

  /** Pick a joint handle on click and attach the translate gizmo to it. */
  private pickJoint(e: PointerEvent): void {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    this.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.jointHandles, false);
    if (!hits.length) return;
    const idx = hits[0].object.userData.jointIndex as number | undefined;
    if (idx != null) this.selectJoint(idx);
  }

  private applyAt(e: PointerEvent): void {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    this.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const hits = this.raycaster.intersectObjects([this.mesh, this.ground], false);
    if (!hits.length) return;
    const hit = hits[0];

    let x: number;
    let y: number;
    let z: number;

    if (hit.object === this.mesh && hit.instanceId != null) {
      const packed = this.instanceCell[hit.instanceId];
      if (packed === undefined) return;
      const c = this.unpack(packed);
      x = c.x;
      y = c.y;
      z = c.z;
      if (this.tool === "build" && hit.face) {
        x += Math.round(hit.face.normal.x);
        y += Math.round(hit.face.normal.y);
        z += Math.round(hit.face.normal.z);
      }
    } else {
      // Ground hit: only meaningful when building the first/base layer.
      if (this.tool !== "build") return;
      x = Math.floor(hit.point.x + this.dim / 2);
      y = 0;
      z = Math.floor(hit.point.z + this.dim / 2);
    }

    this.editCell(x, y, z);
  }

  private editCell(x: number, y: number, z: number): void {
    if (!this.inBounds(x, y, z)) return;
    if (this.tool === "pick") {
      const v = this.grid[this.pack(x, y, z)];
      if (v) {
        this.color = intToHex(colorOf(v));
        this.emit();
      }
      return;
    }
    // One undo transaction per click (a mirrored edit is a single gesture).
    this.history.begin();
    switch (this.tool) {
      case "build":
        this.place(x, y, z);
        if (this.mirror) this.place(this.dim - 1 - x, y, z);
        break;
      case "erase":
        this.writeCell(x, y, z, 0);
        if (this.mirror) this.writeCell(this.dim - 1 - x, y, z, 0);
        break;
      case "paint":
        this.paint(x, y, z);
        if (this.mirror) this.paint(this.dim - 1 - x, y, z);
        break;
    }
    this.history.commit();
    this.rebuild();
    this.emit();
  }

  private place(x: number, y: number, z: number): void {
    const idx = this.pack(x, y, z);
    if (this.grid[idx]) {
      this.writeCell(x, y, z, packColor(hexToInt(this.color)));
      return;
    }
    if (this.count >= CHAR_MAX_VOXELS) return;
    this.writeCell(x, y, z, packColor(hexToInt(this.color)));
    this.count++;
  }

  private paint(x: number, y: number, z: number): void {
    const idx = this.pack(x, y, z);
    if (this.grid[idx]) this.writeCell(x, y, z, packColor(hexToInt(this.color)));
  }

  // ---- helpers -----------------------------------------------------------

  private pack(x: number, y: number, z: number): number {
    return x + y * this.dim + z * this.dim * this.dim;
  }

  private unpack(packed: number): { x: number; y: number; z: number } {
    const d = this.dim;
    return {
      x: packed % d,
      y: Math.floor(packed / d) % d,
      z: Math.floor(packed / (d * d)),
    };
  }

  private inBounds(x: number, y: number, z: number): boolean {
    const d = this.dim;
    return x >= 0 && x < d && y >= 0 && y < d && z >= 0 && z < d;
  }

  private resize(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private readonly animate = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.animate);
    const dt = this.clock.getDelta();
    if (this.mixer) this.mixer.update(dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  private emit(): void {
    this.onChange?.({
      voxelCount: this.count,
      pickedColor: this.color,
      canUndo: this.history.canUndo,
      canRedo: this.history.canRedo,
    });
  }
}

function disposeObj(o: THREE.Object3D): void {
  o.traverse((c) => {
    const mesh = c as Partial<THREE.Mesh>;
    mesh.geometry?.dispose?.();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else mat?.dispose();
  });
}
