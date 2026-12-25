import "server-only";
import { isIP } from "node:net";
import { isLocalReportHost, publicIdSchema } from "./delivery-contract";

export function appOrigin(value: string | undefined, env = process.env): string | null {
  if (!value || !/^https?:\/\/[a-z0-9.\-:[\]]+\/?$/i.test(value)) return null;
  try {
    const url = new URL(value);
    const local = isLocalReportHost(url.hostname);
    const localExecution = !env.VERCEL && !env.VERCEL_ENV && (env.NODE_ENV === "development" || env.NODE_ENV === "test");
    if (local) return localExecution ? url.origin : null;
    const host = url.hostname.replace(/\.$/, "");
    const validHost = isIP(host.replace(/^\[|\]$/g, "")) ||
      /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(host);
    if (url.protocol === "https:" && validHost && !["0.0.0.0", "[::]"].includes(host)) return url.origin;
  } catch {
    // Invalid host or port.
  }
  return null;
}

export function publicReportUrl(origin: string, publicId: string) {
  return new URL(`/report/${publicIdSchema.parse(publicId)}`, origin).href;
}
