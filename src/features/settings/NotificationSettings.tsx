import { BellRing } from 'lucide-react'

// Phone notifications are being finished; until then this page says so instead of being empty.
export default function NotificationSettings() {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-sheet p-5">
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-indigo-soft text-indigo">
        <BellRing className="size-[18px]" />
      </span>
      <div className="min-w-0">
        <h2 className="font-medium">Phone notifications are on the way</h2>
        <p className="mt-1 text-sm text-slate">
          Soon you can turn on a notification for every change, even when the app is closed. Until then, new things show up in the Inbox.
        </p>
      </div>
    </div>
  )
}
