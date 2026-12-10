export const PACIFIC_TIME_ZONE = "America/Los_Angeles"

export const SEASONS = ["spring", "summer", "autumn", "winter"] as const
export type Season = (typeof SEASONS)[number]

export const SEASON_LABELS: Record<Season, string> = {
  spring: "Spring",
  summer: "Summer",
  autumn: "Autumn",
  winter: "Winter",
}

export type SeasonalReminderStatus = "draft" | "scheduled" | "sending" | "sent" | "failed"

export type SeasonalReminder = {
  id: string
  season: Season
  year: number
  message: string
  /** UTC ISO timestamp. Entered and displayed in Pacific Time. */
  scheduled_at: string | null
  status: SeasonalReminderStatus
  sent_at: string | null
  failure_reason: string | null
  delivery?: { attempted: number; accepted: number; failed: number } | null
  created_at: string
  updated_at: string
}

/** Counts user-perceived characters (code points), so emoji are not double-counted. */
export function countReminderChars(value: string): number {
  return Array.from(value).length
}

export function isReminderEditable(status: SeasonalReminderStatus): boolean {
  return status === "draft" || status === "scheduled"
}

/* ---------- Pacific Time helpers ---------- */

const ptPartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: PACIFIC_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
})

function getPtParts(date: Date) {
  const parts = ptPartsFormatter.formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0)
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  }
}

function ptOffsetMs(date: Date): number {
  const p = getPtParts(date)
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - date.getTime()
}

/** `YYYY-MM-DDTHH:mm` wall-clock time in Pacific Time → UTC ISO string. */
export function ptLocalToUtcIso(local: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local)
  if (!match) return null
  const [, y, mo, d, h, mi] = match.map(Number)
  const wallClockAsUtc = Date.UTC(y, mo - 1, d, h, mi)
  const firstOffset = ptOffsetMs(new Date(wallClockAsUtc))
  let utc = wallClockAsUtc - firstOffset
  const secondOffset = ptOffsetMs(new Date(utc))
  if (secondOffset !== firstOffset) utc = wallClockAsUtc - secondOffset
  const result = new Date(utc).toISOString()
  return utcIsoToPtLocal(result) === local ? result : null
}

/** UTC ISO string → `YYYY-MM-DDTHH:mm` in Pacific Time, for `<input type="datetime-local" />`. */
export function utcIsoToPtLocal(iso: string | null): string {
  if (!iso) return ""
  const p = getPtParts(new Date(iso))
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`
}

const ptDisplayFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: PACIFIC_TIME_ZONE,
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

const ptShortDateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: PACIFIC_TIME_ZONE,
  month: "short",
  day: "numeric",
  year: "numeric",
})

export function formatPt(iso: string | null): string {
  if (!iso) return "Not scheduled"
  return `${ptDisplayFormatter.format(new Date(iso))} PT`
}

export function formatPtDate(iso: string): string {
  return ptShortDateFormatter.format(new Date(iso))
}

/* ---------- Season windows ---------- */

/**
 * Approximate equinox/solstice boundaries (Pacific Time). Winter is labelled by the
 * year in which it begins, e.g. Winter 2026 = Dec 21, 2026 – Mar 19, 2027.
 */
const SEASON_BOUNDS: Record<Season, { start: [number, number]; end: [number, number]; endYearOffset: number }> = {
  spring: { start: [3, 20], end: [6, 21], endYearOffset: 0 },
  summer: { start: [6, 21], end: [9, 22], endYearOffset: 0 },
  autumn: { start: [9, 22], end: [12, 21], endYearOffset: 0 },
  winter: { start: [12, 21], end: [3, 20], endYearOffset: 1 },
}

function ptMidnightIso(year: number, month: number, day: number): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  return ptLocalToUtcIso(`${year}-${pad(month)}-${pad(day)}T00:00`)!
}

/** Returns the season window as UTC ISO strings: start inclusive, end exclusive. */
export function getSeasonWindow(season: Season, year: number): { start: string; end: string } {
  const b = SEASON_BOUNDS[season]
  return {
    start: ptMidnightIso(year, b.start[0], b.start[1]),
    end: ptMidnightIso(year + b.endYearOffset, b.end[0], b.end[1]),
  }
}

export function isWithinSeason(iso: string, season: Season, year: number): boolean {
  const { start, end } = getSeasonWindow(season, year)
  const t = new Date(iso).getTime()
  return t >= new Date(start).getTime() && t < new Date(end).getTime()
}

export function getSeasonForDate(date: Date): { season: Season; year: number } {
  const { year } = getPtParts(date)
  for (const season of SEASONS) {
    if (isWithinSeason(date.toISOString(), season, year)) return { season, year }
  }
  return { season: "winter", year: year - 1 }
}
