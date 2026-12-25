import { handleLead } from "@/leads/handler";
import { leadLimiter } from "@/leads/rate-limit";
import { supabaseLeadWriter } from "@/leads/supabase";
import { appOrigin } from "@/leads/app-origin";
import { reportDelivery } from "@/leads/deliver-report";
import { turnstileVerifier } from "@/leads/turnstile";

export async function POST(request: Request) {
  return handleLead(request, {
    limit: leadLimiter(process.env),
    save: supabaseLeadWriter(process.env),
    origin: appOrigin(process.env.APP_BASE_URL),
    deliver: reportDelivery(process.env),
    verifyChallenge: turnstileVerifier(process.env, appOrigin(process.env.APP_BASE_URL)),
  });
}
