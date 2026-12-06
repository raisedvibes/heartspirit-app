export const SEASONAL_REMINDER_MAX_CHARS = 80
export const SEASONAL_REMINDERS_PER_SEASON = 6
export const SEASONAL_REMINDER_INTERVAL_DAYS = 14
export const PACIFIC_TIME_ZONE = "America/Los_Angeles"
export const DEFAULT_SEND_TIME_PT = "09:00"

export const SEASONS = ["spring", "summer", "autumn", "winter"] as const
export type Season = (typeof SEASONS)[number]

export const SEASON_LABELS: Record<Season, string> = {
  spring: "Spring",
  summer: "Summer",
  autumn: "Autumn",
  winter: "Winter",
}

export type SeasonalReminderStatus = "draft" | "scheduled" | "sent" | "failed"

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
  created_at: string
  updated_at: string
}

/** Counts user-perceived characters (code points), so emoji are not double-counted. */
export function countReminderChars(value: string): number {
  return Array.from(value).length
}

export function clampReminderMessage(value: string): string {
  const chars = Array.from(value)
  return chars.length > SEASONAL_REMINDER_MAX_CHARS
    ? chars.slice(0, SEASONAL_REMINDER_MAX_CHARS).join("")
    : value
}

export function isReminderEditable(status: SeasonalReminderStatus): boolean {
  return status !== "sent"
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
  return new Date(utc).toISOString()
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

/** Suggested send slots: one every two weeks from the season start, at the default PT time. */
export function getSuggestedSlots(season: Season, year: number): string[] {
  const { start } = getSeasonWindow(season, year)
  const startLocal = utcIsoToPtLocal(start).slice(0, 10)
  const [y, m, d] = startLocal.split("-").map(Number)
  return Array.from({ length: SEASONAL_REMINDERS_PER_SEASON }, (_, i) => {
    const day = new Date(Date.UTC(y, m - 1, d + i * SEASONAL_REMINDER_INTERVAL_DAYS))
    const local = `${day.toISOString().slice(0, 10)}T${DEFAULT_SEND_TIME_PT}`
    return ptLocalToUtcIso(local)!
  })
}

/* ---------- TEMPORARY DATA ----------
 * Placeholder reminders used until the admin API and Supabase table exist.
 * Remove TEMP_SEASONAL_REMINDERS once /api/admin/seasonal-reminders/list is connected.
 */
function tempReminder(
  id: string,
  season: Season,
  year: number,
  ptLocal: string | null,
  message: string,
  status: SeasonalReminderStatus,
  failure_reason: string | null = null
): SeasonalReminder {
  const scheduled_at = ptLocal ? ptLocalToUtcIso(ptLocal) : null
  return {
    id: `temp-${id}`,
    season,
    year,
    message,
    scheduled_at,
    status,
    sent_at: status === "sent" ? scheduled_at : null,
    failure_reason,
    created_at: "2026-09-01T16:00:00.000Z",
    updated_at: "2026-09-01T16:00:00.000Z",
  }
}

export const TEMP_SEASONAL_REMINDERS: SeasonalReminder[] = [
  tempReminder("a1", "autumn", 2026, "2026-09-22T09:00", "The light is shifting. Pause and notice what is ready to be released.", "sent"),
  tempReminder("a2", "autumn", 2026, "2026-10-06T09:00", "Take one slow breath. Let it reach all the way down.", "sent"),
  tempReminder("a3", "autumn", 2026, "2026-10-20T09:00", "Like the trees, you are allowed to let go gently.", "sent"),
  tempReminder("a4", "autumn", 2026, "2026-11-03T09:00", "Gratitude is a quiet doorway. Step through it for a moment today.", "failed", "Expo push request failed (503)"),
  tempReminder("a5", "autumn", 2026, "2026-11-17T09:00", "The evenings grow long. Make a little room for stillness.", "sent"),
  tempReminder("a6", "autumn", 2026, "2026-12-01T09:00", "What is your heart quietly asking of you right now?", "sent"),
  tempReminder("w1", "winter", 2026, "2026-12-21T09:00", "The longest night holds the return of light. Rest within it.", "scheduled"),
  tempReminder("w2", "winter", 2026, "2027-01-04T09:00", "A new year begins in stillness. Listen inward.", "scheduled"),
  tempReminder("w3", "winter", 2026, null, "Warmth begins within. Place a hand on your heart.", "draft"),
]
