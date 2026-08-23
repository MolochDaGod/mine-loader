/**
 * Fleet game clock snapshot for REST GET /api/time.
 * SSOT: GrudgeBuilder `shared/definitions/gameClock.ts` — same epoch, 6h day,
 * 8-day week. Do not invent a second calendar.
 */

export const GAME_CLOCK = {
  realMsPerGameDay: 6 * 60 * 60 * 1000,
  gameDaysPerWeek: 8,
  epochMs: Date.UTC(2026, 0, 1, 0, 0, 0),
  daysPerSeason: 96,
  daysPerYear: 384,
  dayNames: [
    "Oathday",
    "Gravesday",
    "Forge Day",
    "Tide Day",
    "Balance Day",
    "Ashday",
    "Skywatch",
    "Night's End",
  ] as const,
  bells: ["Dawn", "Rise", "Heat", "Ash", "Dusk", "Night"] as const,
  seasons: [
    "Dawnfall Spring",
    "Iron Sun Summer",
    "Hollow Harvest Autumn",
    "Black Frost Winter",
  ] as const,
} as const;

const TIDE = { baseHeight: -0.85, amplitude: 0.22, cyclesPerGameDay: 2 };

export function getGameTimeOfDay(wallMs = Date.now()): number {
  const elapsed = wallMs - GAME_CLOCK.epochMs;
  const day = GAME_CLOCK.realMsPerGameDay;
  const mod = ((elapsed % day) + day) % day;
  return mod / day;
}

export function getGameClockSnapshot(wallMs = Date.now()) {
  const timeOfDay = getGameTimeOfDay(wallMs);
  const day = GAME_CLOCK.realMsPerGameDay;
  const dayIndex = Math.floor((wallMs - GAME_CLOCK.epochMs) / day);
  const dayOfWeek =
    ((dayIndex % GAME_CLOCK.gameDaysPerWeek) + GAME_CLOCK.gameDaysPerWeek) %
    GAME_CLOCK.gameDaysPerWeek;
  const dayOfYear =
    ((dayIndex % GAME_CLOCK.daysPerYear) + GAME_CLOCK.daysPerYear) %
    GAME_CLOCK.daysPerYear;
  const seasonIndex = Math.floor(dayOfYear / GAME_CLOCK.daysPerSeason);
  const dayInSeason = (dayOfYear % GAME_CLOCK.daysPerSeason) + 1;
  const weekInSeason = Math.floor((dayInSeason - 1) / GAME_CLOCK.gameDaysPerWeek) + 1;
  const year = Math.floor(dayIndex / GAME_CLOCK.daysPerYear) + 1;
  const bellIndex = Math.min(5, Math.floor(timeOfDay * 6));
  const tidePhase =
    (((wallMs - GAME_CLOCK.epochMs) % (day / TIDE.cyclesPerGameDay)) +
      day / TIDE.cyclesPerGameDay) %
    (day / TIDE.cyclesPerGameDay);
  const tideNorm = tidePhase / (day / TIDE.cyclesPerGameDay);
  const tideHeight =
    TIDE.baseHeight +
    Math.sin(timeOfDay * Math.PI * 2 * TIDE.cyclesPerGameDay) * TIDE.amplitude;
  const msIntoDay = ((wallMs - GAME_CLOCK.epochMs) % day + day) % day;
  const dayName = GAME_CLOCK.dayNames[dayOfWeek];
  const bellName = GAME_CLOCK.bells[bellIndex];
  const seasonName = GAME_CLOCK.seasons[seasonIndex];

  return {
    wallMs,
    timeOfDay,
    hourOfDay: timeOfDay * 24,
    dayOfWeek,
    dayName,
    weekIndex: Math.floor(dayIndex / GAME_CLOCK.gameDaysPerWeek),
    dayIndex,
    bellIndex,
    bellName,
    year,
    dayOfYear,
    seasonIndex,
    seasonName,
    dayInSeason,
    weekInSeason,
    tideHeight,
    tidePhase: tideNorm,
    tideRising: Math.cos(timeOfDay * Math.PI * 2 * TIDE.cyclesPerGameDay) > 0,
    msToNextMidnight: day - msIntoDay,
    longForm: `Year ${year}, ${seasonName} ${dayInSeason}, Week ${weekInSeason}, ${dayName}, Bell of ${bellName}`,
    shortForm: `Y${year} / S${seasonIndex + 1} / W${weekInSeason} / D${dayOfWeek + 1} / H${bellIndex}`,
    locomotion: {
      walkMps: 1.8,
      sprintMps: 4.8,
      unit: "m/s" as const,
    },
  };
}
