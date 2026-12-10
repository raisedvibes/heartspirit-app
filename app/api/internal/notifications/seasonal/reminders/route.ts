import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { runSeasonalReminders } from "@/lib/server/notifications/seasonal"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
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
