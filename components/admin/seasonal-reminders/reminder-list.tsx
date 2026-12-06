import { Pencil, Trash2 } from "lucide-react"
import {
  SEASONAL_REMINDER_MAX_CHARS,
  type SeasonalReminder,
  countReminderChars,
  formatPt,
  isReminderEditable,
} from "@/lib/admin/seasonal-reminders"
import { StatusBadge } from "./status-badge"
import { GLASS_BTN, GLASS_CARD } from "./styles"

type Props = {
  reminders: SeasonalReminder[]
  activeId: string | null
  onEdit: (reminder: SeasonalReminder) => void
  onDelete: (reminder: SeasonalReminder) => void
}

export function ReminderList({ reminders, activeId, onEdit, onDelete }: Props) {
  if (!reminders.length) {
    return (
      <div className={`${GLASS_CARD} p-6 text-center`}>
        <p className="text-sm text-white/70">No reminders prepared for this season yet.</p>
      </div>
    )
  }

  return (
    <ol className="flex flex-col gap-3">
      {reminders.map((r) => {
        const editable = isReminderEditable(r.status)
        const isActive = r.id === activeId
        return (
          <li
            key={r.id}
            className={`${GLASS_CARD} flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between ${
              isActive ? "border-white/50" : ""
            }`}
          >
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={r.status} />
                <span className="text-xs text-white/65">{formatPt(r.scheduled_at)}</span>
              </div>
              <p className="text-pretty break-words text-sm leading-relaxed text-white">{r.message}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/50">
                <span className="font-mono tabular-nums">
                  {countReminderChars(r.message)}/{SEASONAL_REMINDER_MAX_CHARS}
                </span>
                {r.status === "sent" && r.sent_at && <span>Sent {formatPt(r.sent_at)}</span>}
                {r.status === "failed" && r.failure_reason && (
                  <span className="text-red-200/90">{r.failure_reason}</span>
                )}
              </div>
            </div>

            {editable && (
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => onEdit(r)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm ${GLASS_BTN}`}
                >
                  <Pencil className="size-3.5" />
                  Edit
                  <span className="sr-only"> reminder: {r.message}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(r)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-red-100 ${GLASS_BTN}`}
                >
                  <Trash2 className="size-3.5" />
                  Delete
                  <span className="sr-only"> reminder: {r.message}</span>
                </button>
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
