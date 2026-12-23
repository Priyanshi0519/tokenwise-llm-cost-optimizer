import { handleLead } from "@/leads/handler";
import { leadLimiter } from "@/leads/rate-limit";
import { supabaseLeadWriter } from "@/leads/supabase";

export async function POST(request: Request) {
  return handleLead(request, {
    limit: leadLimiter(process.env),
    save: supabaseLeadWriter(process.env),
  });
}
