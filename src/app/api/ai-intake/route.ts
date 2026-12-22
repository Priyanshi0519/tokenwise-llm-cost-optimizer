import { postIntake } from "@/ai-intake/live";

export async function POST(request: Request) {
  return postIntake(request);
}
