import "server-only";
import { publicIdSchema } from "./delivery-contract";

export function appOrigin(value: string | undefined): string | null {
  if (!value || !/^https?:\/\/[a-z0-9.\-:[\]]+\/?$/i.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || (url.protocol === "http:" && url.hostname === "localhost")) {
      return url.origin;
    }
  } catch {
    // Invalid host or port.
  }
  return null;
}

export function publicReportUrl(origin: string, publicId: string) {
  return new URL(`/report/${publicIdSchema.parse(publicId)}`, origin).href;
}
