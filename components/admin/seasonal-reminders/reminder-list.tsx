import { Pencil, Trash2 } from "lucide-react"
import {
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
        <p className="text-sm text-white/70">No reminders for this season yet.</p>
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
                {r.status === "failed" && (r.delivery?.accepted ?? 0) > 0 ? (
                  <span className="rounded-full border border-amber-200/30 bg-amber-200/10 px-2 py-0.5 text-xs text-amber-100">Partially Sent</span>
                ) : <StatusBadge status={r.status} />}
                <span className="text-xs text-white/65">{formatPt(r.scheduled_at)}</span>
              </div>
              <p className="text-pretty break-words text-sm leading-relaxed text-white">{r.message}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/50">
                <span className="font-mono tabular-nums">
                  {countReminderChars(r.message)} characters
                </span>
                {r.status === "sent" && r.sent_at && <span>Sent {formatPt(r.sent_at)}</span>}
                {r.status === "failed" && r.failure_reason && (
                  <span className="text-red-200/90">{r.failure_reason}</span>
                )}
              </div>
              {r.delivery && (
                <div className="flex flex-col gap-1 border-t border-white/10 pt-2">
                  <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
                    <div><dt className="text-white/55">Attempted</dt><dd className="tabular-nums text-white">{r.delivery.attempted}</dd></div>
                    <div><dt className="text-white/55">Accepted</dt><dd className="tabular-nums text-emerald-200">{r.delivery.accepted}</dd></div>
                    <div><dt className="text-white/55">Failed</dt><dd className="tabular-nums text-white">{r.delivery.failed}</dd></div>
                  </dl>
                  <p className="text-xs text-white/50">Recorded Expo ticket results, not confirmed device delivery or reads.</p>
                </div>
              )}
              {r.status === "failed" && <p className="text-xs text-white/55">Locked to prevent duplicate delivery.</p>}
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
