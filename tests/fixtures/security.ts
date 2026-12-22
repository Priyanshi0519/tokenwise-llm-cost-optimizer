import { GROQ_MODEL } from "../../src/ai-intake/providers/groq";

// Synthetic credentials with the recommended Free-plan application quotas.
export const securityEnv = {
  NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "production",
  AI_INTAKE_ENABLED: "true", GROQ_MODEL, GROQ_API_KEY: "mock-groq",
  UPSTASH_REDIS_REST_URL: "https://fake.upstash.io", UPSTASH_REDIS_REST_TOKEN: "mock-redis",
  AI_IP_HMAC_SECRET: "ab".repeat(32), AI_GLOBAL_REQUESTS_PER_MINUTE: "8",
  AI_GLOBAL_TOKENS_PER_MINUTE: "8000", AI_GLOBAL_TOKENS_PER_DAY: "180000",
};
