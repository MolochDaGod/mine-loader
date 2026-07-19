/**
 * Vehicle / station seats — uMMORPG mount seat + control anim mapping.
 * Hands on oars, wheels, workbench, or harvest tools.
 */

import type { SeatSpec, VehicleControlKind } from "./types";

/** Default seat layouts by watercraft / station model key. */
export const SEAT_PRESETS: Record<string, SeatSpec[]> = {
  home_raft: [
    {
      id: "pilot",
      offset: { x: 0, y: 0.55, z: 0.2 },
      control: "oar",
      sitClips: ["Sit", "Sitting", "Seated", "Idle"],
      controlClips: ["Row", "Paddle", "Sit"],
    },
  ],
  upgraded_raft: [
    {
      id: "pilot",
      offset: { x: 0, y: 0.7, z: 0.15 },
      control: "oar",
      sitClips: ["Sit", "Sitting", "Idle"],
      controlClips: ["Row", "Paddle", "Sit"],
    },
  ],
  dock_boat: [
    {
      id: "pilot",
      offset: { x: 0, y: 0.65, z: 0.3 },
      control: "oar",
      sitClips: ["Sit", "Idle"],
      controlClips: ["Row", "Paddle"],
    },
  ],
  /** Boats isolated from viking_fisherman_house dock prefab */
  viking_fisherman_house: [
    {
      id: "pilot",
      offset: { x: 2.2, y: 0.55, z: 5.5 },
      control: "oar",
      sitClips: ["Sit", "Idle"],
      controlClips: ["Row", "Paddle"],
    },
    {
      id: "passenger",
      offset: { x: 2.0, y: 0.5, z: 4.8 },
      control: "none" as VehicleControlKind,
      sitClips: ["Sit", "Idle"],
      controlClips: ["Sit", "Idle"],
    },
  ],
  boat: [
    {
      id: "pilot",
      offset: { x: 0, y: 0.9, z: 0.4 },
      control: "wheel",
      sitClips: ["Sit", "Idle"],
      controlClips: ["Steer", "Sit", "Idle"],
    },
  ],
  rowboat: [
    {
      id: "pilot",
      offset: { x: 0, y: 0.45, z: 0.1 },
      control: "oar",
      sitClips: ["Sit", "Idle"],
      controlClips: ["Row", "Paddle"],
    },
  ],
  forge: [
    {
      id: "smith",
      offset: { x: 0, y: 0, z: -0.8 },
      control: "workbench",
      sitClips: ["Idle", "Stand"],
      controlClips: ["Craft", "Work", "Hammer", "Idle"],
    },
  ],
  anvil: [
    {
      id: "smith",
      offset: { x: 0, y: 0, z: -0.5 },
      control: "workbench",
      sitClips: ["Idle"],
      controlClips: ["Craft", "Hammer", "Idle"],
    },
  ],
  workbench: [
    {
      id: "crafter",
      offset: { x: 0, y: 0, z: -0.7 },
      control: "workbench",
      sitClips: ["Idle", "Stand"],
      controlClips: ["Craft", "Work", "Hammer", "Idle"],
    },
  ],
  workbench_advanced: [
    {
      id: "crafter",
      offset: { x: 0, y: 0, z: -0.7 },
      control: "workbench",
      sitClips: ["Idle", "Stand"],
      controlClips: ["Craft", "Work", "Hammer", "Idle"],
    },
  ],
};

export function seatsForModel(modelKey: string): SeatSpec[] {
  return SEAT_PRESETS[modelKey] ?? [
    {
      id: "default",
      offset: { x: 0, y: 0.5, z: 0 },
      control: "none",
      sitClips: ["Sit", "Idle"],
      controlClips: ["Idle"],
    },
  ];
}

export function primarySeat(modelKey: string): SeatSpec {
  return seatsForModel(modelKey)[0]!;
}

/** Hand prop hint for control kind (attach to R_hand_container when available). */
export function handPropForControl(
  control: VehicleControlKind,
): string | null {
  switch (control) {
    case "oar":
      return "oar";
    case "wheel":
      return null; // wheel is vehicle-mounted
    case "workbench":
      return "hammer";
    case "harvest":
      return null; // use held tool
    default:
      return null;
  }
}

/**
 * Animation intent while seated and moving / working.
 * Mirrors uMMORPG: base Sit layer + control overlay when active.
 */
export function seatAnimIntent(
  modelKey: string,
  opts: { moving?: boolean; working?: boolean },
): { clips: string[]; control: VehicleControlKind } {
  const seat = primarySeat(modelKey);
  if (opts.working || (opts.moving && seat.control !== "none")) {
    return { clips: seat.controlClips, control: seat.control };
  }
  return { clips: seat.sitClips, control: seat.control };
}
