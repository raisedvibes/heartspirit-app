import type { SeasonalReminderStatus } from "@/lib/admin/seasonal-reminders"

const STATUS_STYLES: Record<SeasonalReminderStatus, { label: string; className: string }> = {
  draft: { label: "Draft", className: "border-white/25 bg-white/10 text-white/80" },
  scheduled: { label: "Scheduled", className: "border-sky-200/40 bg-sky-200/10 text-sky-100" },
  sending: { label: "Sending", className: "border-amber-200/40 bg-amber-200/10 text-amber-100" },
  sent: { label: "Sent", className: "border-emerald-200/40 bg-emerald-200/10 text-emerald-100" },
  failed: { label: "Failed", className: "border-red-200/40 bg-red-200/10 text-red-100" },
}

export function StatusBadge({ status }: { status: SeasonalReminderStatus }) {
  const s = STATUS_STYLES[status]
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${s.className}`}
    >
      {s.label}
    </span>
  )
}
