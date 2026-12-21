"use client"

import { useId, useState } from "react"
import { CalendarClock, FileText, Send, X } from "lucide-react"
import {
  SEASON_LABELS,
  type Season,
  type SeasonalReminder,
  countReminderChars,
  formatPtDate,
  getSeasonWindow,
  isWithinSeason,
  ptLocalToUtcIso,
  utcIsoToPtLocal,
} from "@/lib/admin/seasonal-reminders"
import { NotificationPreview } from "./notification-preview"
import { FIELD, FIELD_LABEL, GLASS_BTN, GLASS_CARD } from "./styles"

export type ReminderSaveInput = {
  message: string
  scheduled_at: string | null
  status: "draft" | "scheduled"
}

type Props = {
  season: Season
  year: number
  reminder: SeasonalReminder | null
  busy: boolean
  deliveryEnabled: boolean
  onSendNow: (message: string) => void
  onSave: (input: ReminderSaveInput) => void
  onCancel: () => void
}

export function ReminderEditor({ season, year, reminder, busy, deliveryEnabled, onSendNow, onSave, onCancel }: Props) {
  const ids = useId()
  const messageId = `${ids}-message`
  const counterId = `${ids}-counter`
  const scheduleId = `${ids}-schedule`

  const [message, setMessage] = useState(reminder?.message ?? "")
  const [scheduleLocal, setScheduleLocal] = useState(utcIsoToPtLocal(reminder?.scheduled_at ?? null))
  const [error, setError] = useState<string | null>(null)

  const charCount = countReminderChars(message)
  const scheduledIso = scheduleLocal ? ptLocalToUtcIso(scheduleLocal) : null
  const outsideSeason = scheduledIso ? !isWithinSeason(scheduledIso, season, year) : false
  const seasonWindow = getSeasonWindow(season, year)
  const seasonName = `${SEASON_LABELS[season]} ${year}`

  const handleMessageChange = (value: string) => {
    setMessage(value)
    setError(null)
  }

  const submit = (status: ReminderSaveInput["status"]) => {
    const trimmed = message.trim()
    if (!trimmed) {
      setError("Write a message before saving.")
      return
    }
    if (scheduleLocal && !scheduledIso) {
      setError("Enter a valid date and time.")
      return
    }
    if (status === "scheduled") {
      if (!scheduledIso) {
        setError("Choose a date and time to schedule this reminder.")
        return
      }
      if (new Date(scheduledIso).getTime() <= Date.now()) {
        setError("Scheduled time must be in the future.")
        return
      }
    }
    onSave({ message: trimmed, scheduled_at: scheduledIso, status })
  }

  const sendNow = () => {
    const trimmed = message.trim()
    if (!trimmed) {
      setError("Write a message before sending.")
      return
    }
    onSendNow(trimmed)
  }

  return (
    <section aria-labelledby={`${ids}-title`} className={`${GLASS_CARD} p-5 sm:p-6`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id={`${ids}-title`} className="text-base font-semibold">
            {reminder ? "Edit reminder" : "New reminder"}
          </h2>
          <p className="text-xs text-white/60">{seasonName}</p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className={`inline-flex items-center justify-center p-2 ${GLASS_BTN}`}
          aria-label="Close editor"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="mt-5 grid gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <div className="flex items-end justify-between gap-3">
              <label htmlFor={messageId} className={FIELD_LABEL}>
                Message
              </label>
              <span
                id={counterId}
                aria-live="polite"
                className="font-mono text-xs tabular-nums text-white/60"
              >
                {charCount} {charCount === 1 ? "character" : "characters"}
              </span>
            </div>
            <textarea
              id={messageId}
              disabled={busy}
              value={message}
              onChange={(e) => handleMessageChange(e.target.value)}
              rows={4}
              aria-describedby={`${counterId} ${messageId}-hint`}
              className={`${FIELD} resize-y py-3 leading-relaxed`}
              placeholder="An invitation into a moment of awareness…"
            />
            <p id={`${messageId}-hint`} className="text-xs leading-relaxed text-white/55">
              The full message appears in the app when the notification is tapped.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor={scheduleId} className={FIELD_LABEL}>
              Date and time (Pacific Time)
            </label>
            <input
              id={scheduleId}
              type="datetime-local"
              disabled={busy}
              value={scheduleLocal}
              onChange={(e) => {
                setScheduleLocal(e.target.value)
                setError(null)
              }}
              className={FIELD}
            />
            <p className={`text-xs ${outsideSeason ? "text-amber-200" : "text-white/55"}`}>
              {outsideSeason
                ? `This date falls outside ${seasonName} (${formatPtDate(seasonWindow.start)} – ${formatPtDate(
                    new Date(new Date(seasonWindow.end).getTime() - 1).toISOString()
                  )}).`
                : "Times are always entered and sent in Pacific Time. Optional for drafts."}
            </p>
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-200">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => submit("draft")}
              className={`inline-flex items-center gap-2 px-4 py-2 ${GLASS_BTN}`}
            >
              <FileText className="size-4" />
              {reminder?.status === "scheduled" ? "Unschedule & save draft" : "Save as draft"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => submit("scheduled")}
              className="inline-flex items-center gap-2 rounded-xl border border-white/40 bg-white/85 px-4 py-2 font-medium text-black transition hover:bg-white"
            >
              <CalendarClock className="size-4" />
              Schedule
            </button>
            <button
              type="button"
              disabled={busy || !deliveryEnabled}
              onClick={sendNow}
              className={`inline-flex items-center gap-2 px-4 py-2 disabled:cursor-not-allowed disabled:opacity-50 ${GLASS_BTN}`}
            >
              <Send className="size-4" />
              Send now
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-white/90">Notification preview</h3>
          <NotificationPreview message={message} />
        </div>
      </div>
    </section>
  )
}
