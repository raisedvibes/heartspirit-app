import Image from "next/image"

const APP_ICON_SRC = "/admin/heartspirit-app-icon.png"
const APP_NAME = "Heartspirit"

export function NotificationPreview({ message }: { message: string }) {
  const text = message.trim() || "Your reminder message will appear here."
  const isPlaceholder = !message.trim()

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-white/55">iOS</p>
        <div className="flex items-start gap-3 rounded-2xl border border-white/15 bg-white/15 p-3 backdrop-blur-xl">
          <Image
            src={APP_ICON_SRC}
            alt=""
            width={38}
            height={38}
            className="size-9 shrink-0 rounded-lg"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="sr-only">{APP_NAME}</span>
              <span aria-hidden="true" className="text-[13px] font-semibold text-white/90">
                {APP_NAME}
              </span>
              <span className="text-xs text-white/55">now</span>
            </div>
            <p
              className={`text-sm leading-snug text-pretty break-words ${isPlaceholder ? "text-white/45 italic" : "text-white"}`}
            >
              {text}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-white/55">Android</p>
        <div className="flex flex-col gap-1.5 rounded-2xl border border-white/15 bg-black/35 p-3">
          <div className="flex items-center gap-2 text-xs text-white/60">
            <Image src={APP_ICON_SRC} alt="" width={16} height={16} className="size-4 rounded-full" />
            <span>{APP_NAME}</span>
            <span aria-hidden="true">{"·"}</span>
            <span>now</span>
          </div>
          <p
            className={`text-sm leading-snug text-pretty break-words ${isPlaceholder ? "text-white/45 italic" : "text-white"}`}
          >
            {text}
          </p>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-white/55">
        No title is sent. The app name and icon are shown by the device. Long messages may be
        shortened in the banner; tapping opens the app, which shows the full message.
      </p>
    </div>
  )
}
