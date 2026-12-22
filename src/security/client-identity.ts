import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import type { SecurityConfig } from "./config";

function normalise(ip: string) {
  if (ip.includes("%")) return null;
  switch (isIP(ip)) {
    case 4: return ip;
    case 6: {
      const canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
      const mapped = /^::ffff:([a-f0-9]+):([a-f0-9]+)$/.exec(canonical);
      if (!mapped) return canonical;
      const high = parseInt(mapped[1], 16);
      const low = parseInt(mapped[2], 16);
      return [high >> 8, high & 255, low >> 8, low & 255].join(".");
    }
    default: return null;
  }
}

export function clientKey(headers: Headers, config: Pick<SecurityConfig, "secret" | "local">) {
  const identity = config.local ? "local-shared" : normalise(headers.get("x-vercel-forwarded-for") ?? "");
  if (!identity) return null;
  return createHmac("sha256", Buffer.from(config.secret, "hex")).update(identity).digest("hex");
}
