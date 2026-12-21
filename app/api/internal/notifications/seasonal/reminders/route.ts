import { createHash, timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { runSeasonalReminders } from "@/lib/server/notifications/seasonal"

export const dynamic = "force-dynamic"
export const maxDuration = 60

function isSchedulerAuthorized(authorization: string | null): boolean {
  // Supabase Vault holds the random bearer token. Vercel needs only its verifier.
  const verifier = process.env.SEASONAL_REMINDERS_CRON_SECRET_SHA256
  if (!verifier || !/^[a-f0-9]{64}$/.test(verifier)) return false
  const match = authorization?.match(/^Bearer ([a-f0-9]{64})$/)
  if (!match) return false
  const received = createHash("sha256").update(match[1], "utf8").digest()
  return timingSafeEqual(received, Buffer.from(verifier, "hex"))
}

export async function GET(req: Request) {
  if (!isSchedulerAuthorized(req.headers.get("authorization"))) {
    return NextResponse.json({error:"Unauthorized"},{status:401})
  }
  if (process.env.VERCEL_ENV !== "production" || process.env.SEASONAL_REMINDERS_ENABLED !== "true") {
    return NextResponse.json({ok:true,enabled:false})
  }
  try {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}})
    return NextResponse.json({ok:true,...await runSeasonalReminders(db)})
  } catch (error) {
    console.error("Seasonal reminder processing failed",error)
    return NextResponse.json({error:"Seasonal reminder processing failed"},{status:500})
  }
}
