import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { requireAdmin } from "@/lib/admin/requireAdmin"
import { z } from "zod"

export const dynamic = "force-dynamic"
const table = "seasonal_reminders"
// A failed send can have accepted or uncertain deliveries. Never allow a resend of that record.
const editable = ["draft", "scheduled"]
const input = z.object({
  season: z.enum(["spring","summer","autumn","winter"]),
  year: z.number().int().min(1).max(9999),
  message: z.string().trim().min(1),
  scheduled_at: z.string().datetime({offset:true}).nullable(),
  status: z.enum(["draft","scheduled"]),
}).strict()
const identifier = z.string().uuid()
const reply = (data: unknown, status = 200) => NextResponse.json(data, {status, headers: {"Cache-Control":"no-store"}})
const db = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {auth:{persistSession:false,autoRefreshToken:false}})
const failure = (error: unknown) => { console.error("Seasonal reminders:", error); return reply({error:"Unable to access reminders. Please try again."},500) }

export async function GET() {
  try {
    const admin = await requireAdmin()
    if (!admin.ok) return reply({error:admin.error},admin.status)
    const client = db()
    const reminders = []
    for (let offset=0;;offset+=500) {
      const {data,error} = await client.from(table).select("*").order("id").range(offset,offset+499)
      if (error) return failure(error)
      reminders.push(...(data ?? []))
      if (!data || data.length<500) break
    }
    const totals = new Map<string, { attempted: number; accepted: number; failed: number }>()
    for (let offset=0;;offset+=500) {
      const {data,error} = await client.from("push_delivery_attempts")
        .select("source_id,ticket_status").eq("source","seasonal_reminder")
        .order("id").range(offset,offset+499)
      if (error) return failure(error)
      for (const attempt of data ?? []) {
        const count = totals.get(attempt.source_id) ?? {attempted:0,accepted:0,failed:0}
        count.attempted++
        if (attempt.ticket_status === "ok") count.accepted++
        if (attempt.ticket_status === "error") count.failed++
        totals.set(attempt.source_id,count)
      }
      if (!data || data.length<500) break
    }
    const deliveryEnabled = process.env.VERCEL_ENV === "production" &&
      process.env.SEASONAL_REMINDERS_ENABLED === "true" &&
      /^[a-f0-9]{64}$/.test(process.env.SEASONAL_REMINDERS_CRON_SECRET_SHA256 ?? "")
    return reply({deliveryEnabled,reminders:reminders.map(r=>({...r,delivery:totals.get(r.id) ?? null}))})
  } catch (error) { return failure(error) }
}

async function write(req: Request, method: "POST"|"PATCH"|"DELETE") {
  try {
    const admin = await requireAdmin()
    if (!admin.ok) return reply({error:admin.error},admin.status)
    // JSON-only mutations prevent cross-site form submissions.
    if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return reply({error:"JSON required."},415)
    const body = await req.json().catch(()=>null)
    if (!body || typeof body !== "object" || Array.isArray(body)) return reply({error:"Invalid request."},400)
    const {id, ...fields} = body
    if (method !== "POST" && !identifier.safeParse(id).success) return reply({error:"Invalid reminder ID."},400)
    const client = db()
    if (method === "DELETE") {
      const {data,error} = await client.from(table).delete().eq("id",id).in("status",editable).select("id").maybeSingle()
      if (error) return failure(error)
      return data ? reply({id:data.id}) : reply({error:"Reminder no longer exists or cannot be deleted."},409)
    }
    const parsed = input.safeParse(fields)
    if (!parsed.success) return reply({error:"Provide a valid season, year, message and date."},400)
    const values = parsed.data
    if (values.status === "scheduled" && (!values.scheduled_at || Date.parse(values.scheduled_at)<=Date.now())) return reply({error:"Scheduled time must be in the future."},400)
    const row = {...values, updated_at:new Date().toISOString(), sent_at:null, failure_reason:null}
    const {data,error} = method === "POST"
      ? await client.from(table).insert(row).select("*").single()
      : await client.from(table).update(row).eq("id",id).in("status",editable).select("*").maybeSingle()
    if (error) return failure(error)
    return data ? reply({reminder:data},method==="POST"?201:200) : reply({error:"Reminder no longer exists or cannot be edited."},409)
  } catch (error) { return failure(error) }
}
export const POST = (req: Request) => write(req,"POST")
export const PATCH = (req: Request) => write(req,"PATCH")
export const DELETE = (req: Request) => write(req,"DELETE")
