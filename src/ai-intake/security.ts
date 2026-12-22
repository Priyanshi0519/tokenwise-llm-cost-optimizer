import { securityConfig } from "../security/config";
import { createGuard } from "../security/guard";
import { redisRest } from "../security/redis";

export type { IntakeSecurity } from "../security/guard";

export function liveIntakeSecurity(env: Record<string, string | undefined>) {
  const config = securityConfig(env);
  return config ? createGuard(config, redisRest(config)) : null;
}
