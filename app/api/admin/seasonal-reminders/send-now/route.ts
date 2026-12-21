import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { requireAdmin } from "@/lib/admin/requireAdmin"
import { seasonalPayload, sendSeasonalReminderNow } from "@/lib/server/notifications/seasonal"
import { z } from "zod"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const input = z.object({
  id: z.string().uuid(),
  mode: z.enum(["new", "edit"]),
  season: z.enum(["spring", "summer", "autumn", "winter"]),
  year: z.number().int().min(1).max(9999),
  message: z.string().trim().min(1),
}).strict()
const reply = (data: unknown, status = 200) => NextResponse.json(data, {status, headers: {"Cache-Control":"no-store"}})

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin()
    if (!admin.ok) return reply({error:admin.error},admin.status)
    if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      return reply({error:"JSON required."},415)
    }
    // Never broadcast from preview or when seasonal delivery is disabled.
    if (process.env.VERCEL_ENV !== "production" ||
        process.env.SEASONAL_REMINDERS_ENABLED !== "true" ||
        !/^[a-f0-9]{64}$/.test(process.env.SEASONAL_REMINDERS_CRON_SECRET_SHA256 ?? "")) {
      return reply({error:"Seasonal delivery is not enabled."},403)
    }
    const parsed = input.safeParse(await req.json().catch(()=>null))
    if (!parsed.success) return reply({error:"Provide a valid reminder and message."},400)
    const values = parsed.data
    // The actual per-device transport limit is also checked in the shared delivery worker.
    if (Buffer.byteLength(JSON.stringify(seasonalPayload(values.id,values.message,"")),"utf8") > 3500) {
      return reply({error:"Message is too long for a push notification. Shorten it before sending."},400)
    }
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}})
    const result = await sendSeasonalReminderNow(db, values)
    if (!result) return reply({error:"This reminder was already claimed or is no longer editable. Check the delivery status before sending again."},409)
    return reply({id:values.id,...result})
  } catch (error) {
    console.error("Seasonal Send now failed",error)
    return reply({error:"Unable to confirm the send. Refresh the reminder list and check its status before sending again."},500)
  }
}
