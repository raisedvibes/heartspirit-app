"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Plus } from "lucide-react"
import { Navigation } from "@/components/layout/navigation"
import { ReminderEditor, type ReminderSaveInput } from "@/components/admin/seasonal-reminders/reminder-editor"
import { ReminderList } from "@/components/admin/seasonal-reminders/reminder-list"
import { FIELD, FIELD_LABEL, GLASS_BTN, GLASS_CARD } from "@/components/admin/seasonal-reminders/styles"
import {
  SEASONS,
  SEASON_LABELS,
  type Season,
  type SeasonalReminder,
  formatPtDate,
  getSeasonForDate,
  getSeasonWindow,
} from "@/lib/admin/seasonal-reminders"

type EditorState = { mode: "new"; id: string } | { mode: "edit"; id: string } | null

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
  const [reminders, setReminders] = useState<SeasonalReminder[]>([])
  const [editor, setEditor] = useState<EditorState>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const [deliveryEnabled, setDeliveryEnabled] = useState<boolean | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lock = useRef(false)
  const endpoint = "/api/admin/seasonal-reminders"

  useEffect(() => {
    const controller = new AbortController()
    fetch(endpoint, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || "Unable to load reminders.")
        if (!controller.signal.aborted) {
          setReminders(data.reminders)
          setDeliveryEnabled(data.deliveryEnabled === true)
        }
      })
      .catch((err) => { if (!controller.signal.aborted) setError(err.message || "Unable to load reminders.") })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [])

  async function mutate(method: string, body: object) {
    const res = await fetch(endpoint, {
      method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || "Unable to save changes.")
    return data
  }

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
  const statusCounts = [
    { label: "Scheduled", count: seasonReminders.filter((r) => r.status === "scheduled").length },
    { label: "Drafts", count: seasonReminders.filter((r) => r.status === "draft").length },
    { label: "Sent", count: seasonReminders.filter((r) => r.status === "sent").length },
  ]

  const editingReminder =
    editor?.mode === "edit" ? reminders.find((r) => r.id === editor.id) ?? null : null

  const changeFilter = (nextSeason: Season, nextYear: number) => {
    setSeason(nextSeason)
    setYear(nextYear)
    setEditor(null)
    setSuccess(null)
  }

  const handleSave = async (input: ReminderSaveInput) => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError(null)
    setSuccess(null)
    try {
      const data = await mutate(editingReminder ? "PATCH" : "POST", {
        ...input, season, year, ...(editingReminder ? { id: editingReminder.id } : {}),
      })
      const saved: SeasonalReminder = data.reminder
      setReminders(prev => editingReminder ? prev.map(r => r.id === saved.id ? saved : r) : [...prev, saved])
      setSuccess(input.status === "scheduled" ? "Reminder scheduled." : "Draft saved.")
      setEditor(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save reminder.")
    } finally { lock.current = false; setBusy(false) }
  }

  const handleSendNow = async (message: string) => {
    if (!editor || lock.current || deliveryEnabled !== true) return
    if (!confirm("Send this reminder now to all eligible devices with Heartspirit Updates enabled? Any scheduled date will be replaced. This cannot be undone.")) return
    lock.current = true
    setBusy(true)
    setError(null)
    setSuccess(null)
    try {
      const res = await fetch(`${endpoint}/send-now`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editor.id, mode: editor.mode, season, year, message }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Unable to confirm delivery.")
      if (data.status === "sent") {
        setSuccess(`Reminder sent. ${data.sent} accepted by Expo.`)
      } else {
        setError("Delivery was unsuccessful or partial. Review the recorded status before sending another reminder.")
      }
    } catch (err) {
      setError(`${err instanceof Error ? err.message : "Unable to confirm delivery."} Check the reminder list before trying again.`)
    } finally {
      // Never automatically retry an uncertain broadcast or leave an editable copy of it open.
      setEditor(null)
      try {
        const refreshed = await fetch(endpoint, { cache: "no-store" })
        const data = await refreshed.json()
        if (!refreshed.ok) throw new Error("Unable to refresh reminders.")
        setReminders(data.reminders)
        setDeliveryEnabled(data.deliveryEnabled === true)
      } catch {
        setError(prev => `${prev ? prev + " " : ""}Refresh this page to verify the delivery status before sending again.`)
        setDeliveryEnabled(null)
      }
      lock.current = false
      setBusy(false)
    }
  }

  const handleDelete = async (reminder: SeasonalReminder) => {
    if (lock.current || !confirm("Delete this reminder? This cannot be undone.")) return
    lock.current = true
    setBusy(true)
    setError(null)
    setSuccess(null)
    try {
      await mutate("DELETE", { id: reminder.id })
      setReminders(prev => prev.filter(r => r.id !== reminder.id))
      if (editor?.mode === "edit" && editor.id === reminder.id) setEditor(null)
      setSuccess("Reminder deleted.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete reminder.")
    } finally { lock.current = false; setBusy(false) }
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
              Push notifications for each season. A subtle moment of spiritual awareness and an
              invitation back into the app.
            </p>
          </div>

          <button
            type="button"
            disabled={busy || loading}
            onClick={() => {
              setEditor({ mode: "new", id: crypto.randomUUID() })
              setSuccess(null)
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 ${GLASS_BTN}`}
          >
            <Plus className="size-4" />
            New reminder
          </button>
        </div>

        {deliveryEnabled === false && (
          <div
            role="note"
            className="rounded-xl border border-amber-200/30 bg-amber-200/10 px-4 py-3 text-sm leading-relaxed text-amber-100"
          >
            <span className="font-semibold">Delivery not enabled.</span> Reminders are saved permanently. No notifications are sent yet.
          </div>
        )}

        <section aria-label="Filters" className={`${GLASS_CARD} flex flex-col gap-4 p-5 sm:p-6`}>
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex min-w-36 flex-1 flex-col gap-2 sm:flex-none">
              <label htmlFor="season-filter" className={FIELD_LABEL}>
                Season
              </label>
              <select
                disabled={busy}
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
                disabled={busy}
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

            <dl className="flex flex-1 flex-wrap gap-x-6 gap-y-2 sm:justify-end">
              {statusCounts.map(({ label, count }) => (
                <div key={label} className="flex flex-col gap-0.5">
                  <dt className="text-xs text-white/55">{label}</dt>
                  <dd className="font-mono text-lg tabular-nums text-white/90">{count}</dd>
                </div>
              ))}
            </dl>
          </div>
          <p className="text-xs text-white/55">
            {seasonName}: {formatPtDate(seasonWindow.start)} –{" "}
            {formatPtDate(new Date(new Date(seasonWindow.end).getTime() - 1).toISOString())} (Pacific
            Time)
          </p>
        </section>

        {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
        {loading && <p role="status" className="text-sm text-white/70">Loading reminders…</p>}
        {success && (
          <p role="status" className="text-sm text-emerald-200">
            {success}
          </p>
        )}

        {editor && (
          <ReminderEditor
            key={editor.id}
            season={season}
            year={year}
            reminder={editingReminder}
            busy={busy}
            deliveryEnabled={deliveryEnabled === true}
            onSendNow={handleSendNow}
            onSave={handleSave}
            onCancel={() => setEditor(null)}
          />
        )}

        <section aria-labelledby="season-reminders-heading" className="flex flex-col gap-3">
          <h2 id="season-reminders-heading" className="text-sm font-semibold text-white/90">
            {seasonName} reminders
          </h2>
          {!loading && <ReminderList
            reminders={seasonReminders}
            activeId={editor?.mode === "edit" ? editor.id : null}
            onEdit={(r) => {
              if (lock.current) return
              setEditor({ mode: "edit", id: r.id })
              setSuccess(null)
              window.scrollTo({ top: 0, behavior: "smooth" })
            }}
            onDelete={handleDelete}
          />}
        </section>
      </main>
    </div>
  )
}
