import { z } from "zod";

export function isLocalReportHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return host === "localhost" || host.endsWith(".localhost") || /^127(?:\.\d{1,3}){3}$/.test(host) ||
    host === "[::1]" || /^\[::ffff:7f[0-9a-f]{2}:[0-9a-f]+\]$/.test(host);
}

export const publicIdSchema = z.uuidv4().transform(value => value.toLowerCase());
export const emailStatusSchema = z.enum(["accepted", "disabled", "unavailable", "rate_limited", "uncertain"]);
export type EmailStatus = z.infer<typeof emailStatusSchema>;

export const savedReportSchema = z.strictObject({
  code: z.literal("saved"),
  publicId: publicIdSchema,
  reportUrl: z.url().refine(value => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return !url.username && !url.password && !url.search && !url.hash &&
      (url.protocol === "https:" || (url.protocol === "http:" && isLocalReportHost(url.hostname)));
  }),
  emailStatus: emailStatusSchema,
}).refine(value => URL.canParse(value.reportUrl) && new URL(value.reportUrl).pathname === `/report/${value.publicId}`);

export type SavedReport = z.infer<typeof savedReportSchema>;
