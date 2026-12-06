"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Plus } from "lucide-react"
import { Navigation } from "@/components/layout/navigation"
import { ReminderEditor, type ReminderSaveInput } from "@/components/admin/seasonal-reminders/reminder-editor"
import { ReminderList } from "@/components/admin/seasonal-reminders/reminder-list"
import { FIELD, FIELD_LABEL, GLASS_BTN, GLASS_CARD } from "@/components/admin/seasonal-reminders/styles"
import {
  SEASONAL_REMINDERS_PER_SEASON,
  SEASONS,
  SEASON_LABELS,
  TEMP_SEASONAL_REMINDERS,
  type Season,
  type SeasonalReminder,
  formatPtDate,
  getSeasonForDate,
  getSeasonWindow,
  getSuggestedSlots,
} from "@/lib/admin/seasonal-reminders"

type EditorState = { mode: "new" } | { mode: "edit"; id: string } | null

const SLOT_TOLERANCE_MS = 3 * 24 * 60 * 60 * 1000

function sortBySchedule(a: SeasonalReminder, b: SeasonalReminder) {
  if (!a.scheduled_at && !b.scheduled_at) return a.created_at.localeCompare(b.created_at)
  if (!a.scheduled_at) return 1
  if (!b.scheduled_at) return -1
  return a.scheduled_at.localeCompare(b.scheduled_at)
}

export default function AdminSeasonalRemindersPage() {
  const [initial] = useState(() => getSeasonForDate(new Date()))
  const [season, setSeason] = useState<Season>(initial.season)
  const [year, setYear] = useState<number>(initial.year)
  // TEMPORARY: local state seeded with placeholder data until the admin API is connected.
  const [reminders, setReminders] = useState<SeasonalReminder[]>(TEMP_SEASONAL_REMINDERS)
  const [editor, setEditor] = useState<EditorState>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const yearOptions = useMemo(() => {
    const years = new Set<number>([initial.year - 1, initial.year, initial.year + 1])
    reminders.forEach((r) => years.add(r.year))
    return [...years].sort((a, b) => a - b)
  }, [reminders, initial.year])

  const seasonReminders = useMemo(
    () => reminders.filter((r) => r.season === season && r.year === year).sort(sortBySchedule),
    [reminders, season, year]
  )

  const seasonWindow = getSeasonWindow(season, year)
  const seasonName = `${SEASON_LABELS[season]} ${year}`
  const prepared = seasonReminders.length

  const suggestedScheduledAt = useMemo(() => {
    const now = Date.now()
    const taken = seasonReminders
      .map((r) => r.scheduled_at)
      .filter((v): v is string => Boolean(v))
      .map((v) => new Date(v).getTime())
    return (
      getSuggestedSlots(season, year).find((slot) => {
        const t = new Date(slot).getTime()
        return t > now && !taken.some((x) => Math.abs(x - t) < SLOT_TOLERANCE_MS)
      }) ?? null
    )
  }, [seasonReminders, season, year])

  const editingReminder =
    editor?.mode === "edit" ? reminders.find((r) => r.id === editor.id) ?? null : null

  const changeFilter = (nextSeason: Season, nextYear: number) => {
    setSeason(nextSeason)
    setYear(nextYear)
    setEditor(null)
    setSuccess(null)
  }

  const handleSave = (input: ReminderSaveInput) => {
    const now = new Date().toISOString()
    if (editingReminder) {
      setReminders((prev) =>
        prev.map((r) =>
          r.id === editingReminder.id
            ? { ...r, ...input, failure_reason: null, sent_at: null, updated_at: now }
            : r
        )
      )
    } else {
      const created: SeasonalReminder = {
        id: `temp-${crypto.randomUUID()}`,
        season,
        year,
        ...input,
        sent_at: null,
        failure_reason: null,
        created_at: now,
        updated_at: now,
      }
      setReminders((prev) => [...prev, created])
    }
    setSuccess(input.status === "scheduled" ? "Reminder scheduled." : "Draft saved.")
    setEditor(null)
  }

  const handleDelete = (reminder: SeasonalReminder) => {
    const ok = confirm(`Delete this reminder?\n\n"${reminder.message}"\n\nThis cannot be undone.`)
    if (!ok) return
    setReminders((prev) => prev.filter((r) => r.id !== reminder.id))
    if (editor?.mode === "edit" && editor.id === reminder.id) setEditor(null)
    setSuccess("Reminder deleted.")
  }

  return (
    <div className="min-h-screen text-white">
      <Navigation />

      <main className="app-main mx-auto flex max-w-4xl flex-col gap-6 px-4 pb-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <Link
              href="/admin"
              className={`mb-1 inline-flex w-fit items-center gap-2 px-3 py-2 ${GLASS_BTN}`}
            >
              <ArrowLeft className="size-4" />
              Back to admin
            </Link>
            <h1 className="text-2xl font-semibold tracking-tight">Seasonal Reminders</h1>
            <p className="max-w-xl text-pretty text-sm leading-relaxed text-white/70">
              Six short push notifications per season, about one every two weeks. A subtle moment
              of spiritual awareness and an invitation back into the app.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditor({ mode: "new" })
              setSuccess(null)
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 ${GLASS_BTN}`}
          >
            <Plus className="size-4" />
            New reminder
          </button>
        </div>

        <div
          role="note"
          className="rounded-xl border border-amber-200/30 bg-amber-200/10 px-4 py-3 text-sm leading-relaxed text-amber-100"
        >
          <span className="font-semibold">Temporary data.</span> This section is not yet connected
          to the backend. Reminders shown here are placeholders and changes reset when the page
          reloads. Nothing is sent.
        </div>

        <section aria-label="Filters" className={`${GLASS_CARD} flex flex-col gap-4 p-5 sm:p-6`}>
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex min-w-36 flex-1 flex-col gap-2 sm:flex-none">
              <label htmlFor="season-filter" className={FIELD_LABEL}>
                Season
              </label>
              <select
                id="season-filter"
                value={season}
                onChange={(e) => changeFilter(e.target.value as Season, year)}
                className={FIELD}
              >
                {SEASONS.map((s) => (
                  <option key={s} value={s} className="bg-neutral-900">
                    {SEASON_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex min-w-28 flex-1 flex-col gap-2 sm:flex-none">
              <label htmlFor="year-filter" className={FIELD_LABEL}>
                Year
              </label>
              <select
                id="year-filter"
                value={year}
                onChange={(e) => changeFilter(season, Number(e.target.value))}
                className={FIELD}
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y} className="bg-neutral-900">
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-1 flex-col gap-2 sm:items-end">
              <p className="text-sm text-white/80">
                <span className="font-mono tabular-nums">
                  {prepared}/{SEASONAL_REMINDERS_PER_SEASON}
                </span>{" "}
                prepared
              </p>
              <div
                className="flex gap-1"
                role="img"
                aria-label={`${prepared} of ${SEASONAL_REMINDERS_PER_SEASON} reminders prepared`}
              >
                {Array.from({ length: SEASONAL_REMINDERS_PER_SEASON }, (_, i) => (
                  <span
                    key={i}
                    className={`h-1.5 w-6 rounded-full ${i < prepared ? "bg-white/80" : "bg-white/15"}`}
                  />
                ))}
              </div>
            </div>
          </div>
          <p className="text-xs text-white/55">
            {seasonName}: {formatPtDate(seasonWindow.start)} –{" "}
            {formatPtDate(new Date(new Date(seasonWindow.end).getTime() - 1).toISOString())} (Pacific
            Time)
          </p>
        </section>

        {success && (
          <p role="status" className="text-sm text-emerald-200">
            {success}
          </p>
        )}

        {editor && (
          <ReminderEditor
            key={editor.mode === "edit" ? editor.id : `new-${season}-${year}`}
            season={season}
            year={year}
            reminder={editingReminder}
            suggestedScheduledAt={editor.mode === "new" ? suggestedScheduledAt : null}
            onSave={handleSave}
            onCancel={() => setEditor(null)}
          />
        )}

        <section aria-labelledby="season-reminders-heading" className="flex flex-col gap-3">
          <h2 id="season-reminders-heading" className="text-sm font-semibold text-white/90">
            {seasonName} reminders
          </h2>
          <ReminderList
            reminders={seasonReminders}
            activeId={editor?.mode === "edit" ? editor.id : null}
            onEdit={(r) => {
              setEditor({ mode: "edit", id: r.id })
              setSuccess(null)
              window.scrollTo({ top: 0, behavior: "smooth" })
            }}
            onDelete={handleDelete}
          />
        </section>
      </main>
    </div>
  )
}
