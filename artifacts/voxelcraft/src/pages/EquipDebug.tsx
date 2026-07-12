/**
 * Dev-only visual harness for the character equipment system. Renders a row
 * of box_hero rigs with held weapons / armor boxes / cosmetics attached using
 * the EXACT same constants + math as voxelEngine.applyEquipmentTo, so that
 * transforms tuned here (in characterEquipment.ts) are what the game shows.
 * Routes: /#/equipdebug (overview) and /#/equipdebug/<n> (close-up of rig n).
 * Not linked from any UI.
 */
import { useEffect, useRef, useState } from "react";
import { useRoute } from "wouter";
import * as THREE from "three";
import {
  CHARACTERS,
  findModelDef,
  getTemplate,
  instantiate,
} from "@/lib/modelLibrary";
import {
  ARMOR_PIECES,
  ARMOR_SLOTS,
  COSMETIC_ATTACH,
  HAND_GRIP,
  findBone,
  tierTint,
  type AttachPoint,
  type BoneLike,
  type EquipmentSummary,
} from "@/lib/characterEquipment";
import { CharacterAnimator } from "@/lib/characterAnimator";

const FACE_YAW = Math.PI; // mirrors HUMANOID_FACE_YAW in voxelEngine

interface RigSpec {
  label: string;
  /** yaw of the whole holder so we can see front/back/side */
  yaw: number;
  held: string | null;
  eq: EquipmentSummary;
  base?: string;
}

const FULL: EquipmentSummary = {
  armor: { helmet: "iron", chest: "gold", legs: "diamond", boots: "leather" },
  cosmetics: { hat: "pirate_hat", back: "cape" },
};
const NONE: EquipmentSummary = { armor: {}, cosmetics: {} };

const RIGS: RigSpec[] = [
  { label: "0 sword+armor front", yaw: 0, held: "knight_sword", eq: FULL },
  { label: "1 back (cape)", yaw: Math.PI, held: "knight_sword", eq: FULL },
  { label: "2 right side (grip)", yaw: -Math.PI / 2, held: "knight_sword", eq: FULL },
  { label: "3 staff front", yaw: 0, held: "runed_staff", eq: NONE },
  { label: "4 crossbow side", yaw: -Math.PI / 2, held: "crossbow", eq: NONE },
  { label: "5 sword idle side", yaw: -Math.PI / 2, held: "knight_sword", eq: NONE, base: "SwordIdle" },
];
const SPACING = 2.6;

function boneComp(root: THREE.Object3D, bone: THREE.Object3D): number {
  root.updateWorldMatrix(true, true);
  const bs = bone.getWorldScale(new THREE.Vector3()).x || 1e-6;
  const rs = root.getWorldScale(new THREE.Vector3()).x || 1;
  return rs / bs;
}

function buildCrossbow(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.55, metalness: 0.35 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x8f949c, roughness: 0.55, metalness: 0.35 });
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.52), wood);
  stock.position.z = -0.1;
  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.05), metal);
  bow.position.z = -0.32;
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.4), metal);
  rail.position.set(0, 0.05, -0.14);
  g.add(stock, bow, rail);
  return g;
}

/** Mirror of voxelEngine.applyEquipmentTo (sync-await variant + diagnostics). */
/** Objects to measure (world bbox) after the pose settles. */
const tracked: { label: string; obj: THREE.Object3D }[] = [];

async function dress(
  root: THREE.Object3D,
  eq: EquipmentSummary,
  held: string | null,
  diag: string[],
) {
  const asBone = (o: THREE.Object3D) => o as unknown as BoneLike;
  for (const slot of ARMOR_SLOTS) {
    const tier = eq.armor[slot];
    if (!tier) continue;
    for (const spec of ARMOR_PIECES[slot]) {
      const bone = findBone(asBone(root), spec.point) as unknown as THREE.Object3D | null;
      if (!bone) { diag.push(`${slot}:no-bone`); continue; }
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(...spec.size),
        new THREE.MeshStandardMaterial({ color: tierTint(tier), roughness: 0.55, metalness: 0.35 }),
      );
      const comp = boneComp(root, bone);
      mesh.scale.setScalar(comp);
      mesh.position.set(spec.offset[0] * comp, spec.offset[1] * comp, spec.offset[2] * comp);
      bone.add(mesh);
    }
  }
  const attach = async (
    what: string,
    modelKey: string,
    point: AttachPoint,
    offset: [number, number, number],
    rotDeg: [number, number, number],
    scale: number,
  ) => {
    const bone = findBone(asBone(root), point) as unknown as THREE.Object3D | null;
    if (!bone) { diag.push(`${what}:no-bone`); return; }
    let obj: THREE.Object3D | null = null;
    if (modelKey === "crossbow") {
      obj = buildCrossbow();
      const comp = boneComp(root, bone);
      obj.scale.setScalar(scale * comp);
      obj.position.set(offset[0] * comp, offset[1] * comp, offset[2] * comp);
    } else {
      const def = findModelDef(modelKey);
      if (!def) { diag.push(`${what}:no-def(${modelKey})`); return; }
      const tmpl = await getTemplate(def);
      if (!tmpl) { diag.push(`${what}:load-FAIL(${modelKey})`); return; }
      const inst = instantiate(def, tmpl);
      const comp = boneComp(root, bone);
      inst.holder.scale.multiplyScalar(scale * comp);
      inst.holder.position.set(offset[0] * comp, offset[1] * comp, offset[2] * comp);
      obj = inst.holder;
    }
    obj.rotation.set(
      THREE.MathUtils.degToRad(rotDeg[0]),
      THREE.MathUtils.degToRad(rotDeg[1]),
      THREE.MathUtils.degToRad(rotDeg[2]),
    );
    bone.add(obj);
    diag.push(`${what}:ok[${bone.name}]`);
    tracked.push({ label: `${what}(${modelKey})`, obj });
  };
  if (held) await attach("held", held, "handR", HAND_GRIP.offset, HAND_GRIP.rotDeg, HAND_GRIP.scale);
  for (const slot of ["hat", "back"] as const) {
    const mk = eq.cosmetics[slot];
    if (!mk) continue;
    const spec = COSMETIC_ATTACH[slot];
    await attach(slot, mk, spec.point, spec.offset, spec.rotDeg, spec.scale);
  }
}

export default function EquipDebug() {
  const [, params] = useRoute("/equipdebug/:view");
  const view = params?.view != null ? parseInt(params.view, 10) : NaN;
  const mountRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("loading…");

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9db4c8);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    mount.appendChild(renderer.domElement);
    const resize = () => {
      const w = mount.clientWidth, h = mount.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener("resize", resize);

    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(4, 8, 6);
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xaabbff, 0.6);
    fill.position.set(-5, 3, -4);
    scene.add(fill);
    scene.add(new THREE.GridHelper(30, 30, 0x556, 0x445));

    const animators: CharacterAnimator[] = [];
    let disposed = false;

    (async () => {
      const def = CHARACTERS.find((d) => d.key === "box_hero");
      if (!def) { setStatus("no box_hero def"); return; }
      const tmpl = await getTemplate(def);
      if (!tmpl || disposed) { setStatus("template load failed"); return; }
      const diag: string[] = [];
      for (let i = 0; i < RIGS.length; i++) {
        const spec = RIGS[i];
        const inst = instantiate(def, tmpl);
        const model = inst.holder.children[0];
        if (model) model.rotation.y += FACE_YAW;
        inst.holder.position.set((i - (RIGS.length - 1) / 2) * SPACING, 0, 0);
        inst.holder.rotation.y = spec.yaw;
        scene.add(inst.holder);
        if (inst.mixer && inst.actions) {
          const anim = new CharacterAnimator(inst.mixer, inst.actions);
          anim.forceBase(spec.base ?? "Idle");
          animators.push(anim);
        }
        diag.push(`[${i}]`);
        await dress(inst.holder, spec.eq, spec.held, diag);
      }
      // free-standing reference models in front of the row (loading sanity check)
      const refKeys = ["knight_sword", "runed_staff", "pirate_hat", "cape"];
      for (let i = 0; i < refKeys.length; i++) {
        const rdef = findModelDef(refKeys[i]);
        if (!rdef) { diag.push(`ref-${refKeys[i]}:no-def`); continue; }
        const rt = await getTemplate(rdef);
        if (!rt) { diag.push(`ref-${refKeys[i]}:load-FAIL`); continue; }
        const ri = instantiate(rdef, rt);
        ri.holder.position.set((i - 1.5) * 1.2, 0, -2.4);
        scene.add(ri.holder);
        diag.push(`ref-${refKeys[i]}:ok`);
        tracked.push({ label: `ref-${refKeys[i]}`, obj: ri.holder });
      }
      // settle the pose a moment into the idle so arms are natural
      for (const a of animators) a.update(0.4);
      scene.updateMatrixWorld(true);
      const sizes = tracked.map(({ label, obj }) => {
        const b = new THREE.Box3().setFromObject(obj);
        if (b.isEmpty()) return `${label}=EMPTY`;
        const s = b.getSize(new THREE.Vector3());
        const c = b.getCenter(new THREE.Vector3());
        return `${label}=${s.x.toFixed(2)}x${s.y.toFixed(2)}x${s.z.toFixed(2)}@(${c.x.toFixed(1)},${c.y.toFixed(1)},${c.z.toFixed(1)})`;
      });
      tracked.length = 0;
      setStatus("ready " + diag.join(" ") + "\nSIZES: " + sizes.join(" "));
    })();

    if (Number.isFinite(view) && view >= 0 && view < RIGS.length) {
      const x = (view - (RIGS.length - 1) / 2) * SPACING;
      camera.position.set(x, 1.9, 6.2);
      camera.lookAt(x, 1.25, 0);
    } else {
      camera.position.set(0, 1.8, 11.5);
      camera.lookAt(0, 1.1, 0);
    }

    const clock = new THREE.Clock();
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dt = clock.getDelta();
      for (const a of animators) a.update(dt);
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, [view]);

  return (
    <div style={{ position: "fixed", inset: 0 }}>
      <div ref={mountRef} style={{ width: "100%", height: "100%" }} />
      <div
        data-testid="text-equipdebug-status"
        style={{ position: "absolute", bottom: 8, left: 8, right: 8, color: "#fff", fontFamily: "monospace", fontSize: 12, whiteSpace: "pre-wrap", textShadow: "0 1px 2px #000" }}
      >
        equip-debug: {status}
        {"\n"}
        {RIGS.map((r) => r.label).join(" | ")}
      </div>
    </div>
  );
}
