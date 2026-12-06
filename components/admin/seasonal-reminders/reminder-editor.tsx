"use client"

import { useId, useState } from "react"
import { CalendarClock, FileText, X } from "lucide-react"
import {
  SEASONAL_REMINDER_MAX_CHARS,
  SEASON_LABELS,
  type Season,
  type SeasonalReminder,
  clampReminderMessage,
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
  suggestedScheduledAt: string | null
  onSave: (input: ReminderSaveInput) => void
  onCancel: () => void
}

export function ReminderEditor({ season, year, reminder, suggestedScheduledAt, onSave, onCancel }: Props) {
  const ids = useId()
  const messageId = `${ids}-message`
  const counterId = `${ids}-counter`
  const scheduleId = `${ids}-schedule`

  const [message, setMessage] = useState(reminder?.message ?? "")
  const [scheduleLocal, setScheduleLocal] = useState(
    utcIsoToPtLocal(reminder?.scheduled_at ?? suggestedScheduledAt)
  )
  const [error, setError] = useState<string | null>(null)
  const [trimmedNotice, setTrimmedNotice] = useState(false)

  const charCount = countReminderChars(message)
  const atLimit = charCount >= SEASONAL_REMINDER_MAX_CHARS
  const scheduledIso = scheduleLocal ? ptLocalToUtcIso(scheduleLocal) : null
  const outsideSeason = scheduledIso ? !isWithinSeason(scheduledIso, season, year) : false
  const seasonWindow = getSeasonWindow(season, year)
  const seasonName = `${SEASON_LABELS[season]} ${year}`

  const handleMessageChange = (value: string) => {
    const clamped = clampReminderMessage(value)
    setTrimmedNotice(clamped !== value)
    setMessage(clamped)
    setError(null)
  }

  const submit = (status: ReminderSaveInput["status"]) => {
    const trimmed = message.trim()
    if (!trimmed) {
      setError("Write a message before saving.")
      return
    }
    if (countReminderChars(trimmed) > SEASONAL_REMINDER_MAX_CHARS) {
      setError(`Message must be ${SEASONAL_REMINDER_MAX_CHARS} characters or fewer.`)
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
                className={`font-mono text-xs tabular-nums ${atLimit ? "text-amber-200" : "text-white/60"}`}
              >
                {charCount}/{SEASONAL_REMINDER_MAX_CHARS}
                <span className="sr-only"> characters used</span>
              </span>
            </div>
            <textarea
              id={messageId}
              value={message}
              onChange={(e) => handleMessageChange(e.target.value)}
              rows={3}
              aria-describedby={counterId}
              className={`${FIELD} resize-none py-3 leading-relaxed`}
              placeholder="A short invitation into a moment of awareness…"
            />
            <p className="text-xs text-white/55">
              {trimmedNotice
                ? `Trimmed to ${SEASONAL_REMINDER_MAX_CHARS} characters.`
                : "Includes spaces and punctuation. This is the only text in the notification."}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor={scheduleId} className={FIELD_LABEL}>
              Date and time (Pacific Time)
            </label>
            <input
              id={scheduleId}
              type="datetime-local"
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
              onClick={() => submit("draft")}
              className={`inline-flex items-center gap-2 px-4 py-2 ${GLASS_BTN}`}
            >
              <FileText className="size-4" />
              {reminder?.status === "scheduled" ? "Unschedule & save draft" : "Save as draft"}
            </button>
            <button
              type="button"
              onClick={() => submit("scheduled")}
              className="inline-flex items-center gap-2 rounded-xl border border-white/40 bg-white/85 px-4 py-2 font-medium text-black transition hover:bg-white"
            >
              <CalendarClock className="size-4" />
              Schedule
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
