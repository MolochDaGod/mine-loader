/**
 * Interact / context-menu types (uMMORPG Interactable → web harvest RMB).
 */

import type { ProfessionId } from "../harvest/professions";

export type InteractTargetKind =
  | "chest"
  | "forge"
  | "boat"
  | "raft"
  | "deck"
  | "harvest"
  | "prop"
  | "building"
  | "workbench"
  | "unit"
  | "item"
  | "vendor"
  | "cannon";

export type InteractActionId =
  | "open_chest"
  | "view_inventory"
  | "move_item"
  | "board"
  | "dismount"
  | "build_chest_on_deck"
  | "place_on_deck"
  | "view_deck"
  | "harvest_now"
  | "assign_auto_harvest"
  | "open_forge"
  | "start_job_lumber"
  | "start_job_ore"
  | "start_job_mystic"
  | "start_job_cooking"
  | "start_job_crafting"
  | "inspect"
  | "upgrade_raft"
  | "assign_auto_profession"
  | "talk_vendor"
  | "open_shop"
  | "fire_cannon";

export interface InteractTarget {
  kind: InteractTargetKind;
  /** Stable id (editorId, instanceId, deck id, …) */
  id: string;
  label: string;
  /** World position for menu anchor / unit pathing */
  pos: { x: number; y: number; z: number };
  /** Optional model / def keys */
  modelKey?: string;
  defId?: string;
  /** Deck this object sits on */
  deckId?: string;
  /** Profession hint for harvest / jobs */
  profession?: ProfessionId;
}

export interface InteractAction {
  id: InteractActionId;
  label: string;
  emoji: string;
  /** Disabled reason if not usable */
  disabled?: string;
  /** Nested group title (e.g. "Start task") */
  group?: string;
}

export interface InteractMenuPayload {
  target: InteractTarget;
  actions: InteractAction[];
  /** Screen position (CSS pixels) for the dropdown */
  screen: { x: number; y: number };
  /** When opened (ms) */
  at: number;
}

export type WorkbenchJobFamily =
  | "lumber"
  | "ore"
  | "mystic"
  | "cooking"
  | "crafting";

export interface WorkbenchJobDef {
  family: WorkbenchJobFamily;
  name: string;
  emoji: string;
  profession: ProfessionId;
  /** Seconds at skill level 1 */
  durationSec: number;
  input: { itemId: string; count: number };
  output: { itemId: string; name: string; emoji: string; count: number };
  xp: number;
}

export interface WorkbenchJobInstance {
  id: string;
  family: WorkbenchJobFamily;
  stationId: string;
  startedAt: number;
  endsAt: number;
  /** Optional RTS unit instance id performing the job */
  unitId?: string;
  status: "running" | "done" | "cancelled";
}

export type VehicleControlKind = "oar" | "wheel" | "workbench" | "harvest" | "none";

export interface SeatSpec {
  id: string;
  /** Local offset from vehicle root */
  offset: { x: number; y: number; z: number };
  control: VehicleControlKind;
  /** Animation clip name candidates (uMMORPG-style) */
  sitClips: string[];
  controlClips: string[];
}

export type UnitOrderKind =
  | "idle"
  | "auto_harvest"
  | "auto_profession"
  | "guard"
  | "follow";

export interface UnitOrder {
  unitId: string;
  kind: UnitOrderKind;
  /** Harvest def slug or job family filter */
  filter?: string;
  targetPos?: { x: number; y: number; z: number };
  targetId?: string;
  issuedAt: number;
}
