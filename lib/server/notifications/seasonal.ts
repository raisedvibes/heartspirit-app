import type { SupabaseClient } from "@supabase/supabase-js"
import { isValidExpoPushToken, sendExpoPushMessages } from "./expo"

type Reminder = { id: string; message: string; scheduled_at: string }
type Recipient = { user_id: string; expo_push_token: string }

// Leave room for transport metadata; the full message is included in the data
// so the mobile overlay can render it without a second request.
export function seasonalPayload(id: string, message: string, to: string) {
  return { to, body: message, sound: "default" as const, channelId: "default",
    data: { type: "seasonal_reminder", reminderId: id, message } }
}

async function recipients(db: SupabaseClient) {
  const tokens: Recipient[] = []
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await db.from("user_push_tokens")
      .select("user_id,expo_push_token").order("id").range(offset, offset + 499)
    if (error) throw error
    tokens.push(...(data ?? []))
    if (!data || data.length < 500) break
  }
  const ids = [...new Set(tokens.map(t => t.user_id))]
  const allowed = new Set<string>()
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await db.from("profiles").select("id,notif_practice_updates")
      .in("id", ids.slice(i, i + 100))
    if (error) throw error
    for (const profile of data ?? []) if (profile.notif_practice_updates === true) allowed.add(profile.id)
  }
  const seen = new Set<string>()
  // If a token belongs to multiple accounts, exclude it if any association is opted out.
  const blocked = new Set(tokens.filter(t => !allowed.has(t.user_id)).map(t => t.expo_push_token))
  return tokens.filter(t => {
    if (blocked.has(t.expo_push_token) || seen.has(t.expo_push_token) || !isValidExpoPushToken(t.expo_push_token)) return false
    seen.add(t.expo_push_token)
    return true
  })
}

// Only call this after atomically claiming a reminder as "sending".
// Both automatic and manual delivery share the same opt-in, logging and failure handling.
async function deliverClaimedReminder(db: SupabaseClient, claimed: Reminder, kind: "scheduled" | "manual") {
  let sent = 0, failed = 0
  let reason: string | null = null
  try {
    if (Date.now() - Date.parse(claimed.scheduled_at) > 24 * 60 * 60 * 1000) {
      throw new Error("Scheduled time expired; review and reschedule manually.")
    }
    const audience = await recipients(db)
    if (!audience.length) throw new Error("No eligible registered devices.")
    for (const target of audience) {
      const payload = seasonalPayload(claimed.id,claimed.message,target.expo_push_token)
      if (Buffer.byteLength(JSON.stringify(payload),"utf8") > 3500) throw new Error("Message exceeds safe push payload size. Shorten it before rescheduling.")
      // A single message per request preserves exact ticket-to-device attribution.
      // On an ambiguous transport outcome, stop instead of automatically retrying.
      const response = await sendExpoPushMessages([payload])
      const ticket = response.tickets[0]
      if (!ticket) throw new Error("Missing Expo ticket; delivery outcome uncertain.")
      const accepted = ticket.status === "ok" && !!ticket.id
      if (accepted) sent++; else failed++
      const { error: logError } = await db.from("push_delivery_attempts").insert({
        user_id:target.user_id,expo_push_token:target.expo_push_token,
        source:"seasonal_reminder",source_id:claimed.id,kind,
        expo_ticket_id:ticket.id ?? null,ticket_status:accepted?"ok":"error",
        ticket_error:accepted?null:(ticket.message ?? "Missing ticket ID"),
        ticket_details:ticket.details ?? null,receipt_status:accepted?"pending":null,
      })
      if (logError) throw new Error("Delivery log write failed; review before any resend.")
      if (!accepted && (!ticket.details || !ticket.details.error)) throw new Error("Expo request outcome uncertain; review before any resend.")
    }
    if (failed) reason = sent + " accepted by Expo; " + failed + " failed. Do not resend automatically."
  } catch (e) {
    reason = e instanceof Error ? e.message : "Unexpected delivery error; review before any resend."
  }
  // Failed/partial/uncertain deliveries are never automatically retried.
  const { error: finishError } = await db.from("seasonal_reminders").update({
    status: reason ? "failed" : "sent", sent_at:reason?null:new Date().toISOString(),
    failure_reason:reason,updated_at:new Date().toISOString(),
  }).eq("id",claimed.id).eq("status","sending")
  if (finishError) throw finishError
  return { status: reason ? "failed" as const : "sent" as const, sent, failed, reason }
}

export type ImmediateSeasonalReminder = { id: string; mode: "new" | "edit"; season: "spring" | "summer" | "autumn" | "winter"; year: number; message: string }

export async function sendSeasonalReminderNow(db: SupabaseClient, input: ImmediateSeasonalReminder) {
  const now = new Date().toISOString()
  const { id, mode, season, year, message } = input
  // A client-generated UUID identifies a new send across duplicate requests.
  // Existing drafts/schedules are claimed atomically, so the scheduled worker cannot also send them.
  const row = { season, year, message, status: "sending", scheduled_at: now, updated_at: now, sent_at: null, failure_reason: null }
  const { data: claimed, error } = mode === "new"
    ? await db.from("seasonal_reminders").insert({ id, ...row }).select("id,message,scheduled_at").maybeSingle()
    : await db.from("seasonal_reminders").update(row).eq("id",id).in("status",["draft","scheduled"]).select("id,message,scheduled_at").maybeSingle()
  if (error?.code === "23505" && mode === "new") return null
  if (error) throw error
  if (!claimed) return null
  return deliverClaimedReminder(db, claimed, "manual")
}

export async function runSeasonalReminders(db: SupabaseClient) {
  const now = new Date().toISOString()
  const { data, error } = await db.from("seasonal_reminders").select("id,message,scheduled_at")
    .eq("status","scheduled").lte("scheduled_at",now).order("scheduled_at").limit(5)
  if (error) throw error
  const result = { processed: 0, sent: 0, failed: 0, skipped: 0 }
  for (const candidate of (data ?? []) as Reminder[]) {
    // Atomic conditional update: concurrent invocations cannot claim the same reminder.
    const { data: claimed, error: claimError } = await db.from("seasonal_reminders")
      .update({status:"sending",updated_at:new Date().toISOString()})
      .eq("id",candidate.id).eq("status","scheduled").lte("scheduled_at",now)
      .select("id,message,scheduled_at").maybeSingle()
    if (claimError) throw claimError
    if (!claimed) continue
    result.processed++
    const { sent, failed, reason } = await deliverClaimedReminder(db, claimed, "scheduled")
    result.sent += sent
    result.failed += failed
    if (reason) result.skipped++
  }
  return result
}
