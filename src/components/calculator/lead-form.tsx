"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Script from "next/script";
import type { Calculation } from "@/calculator/calculation";
import type { CalculatorSubmission } from "@/calculator/validation";
import {
  contactSchema, portfolioForSubmission, reviewedReport, spendBands, type LeadIntent,
} from "@/leads/contract";
import { projectPublicReport } from "@/leads/public-report";
import { savedReportSchema, type SavedReport } from "@/leads/delivery-contract";
import { SavedReportActions } from "./saved-report-actions";

const copy = {
  report: ["Save my report", "", "save your estimate"],
  price_alert: ["Tell me when prices drop for my stack", "Your signup for future price-drop notifications was saved. Notification delivery is currently unavailable.", "record your opt-in for future price-drop notifications"],
  consultation: ["Register interest in a Meterline call", "Your interest in a Meterline call was saved for this demo. Meterline is fictional.", "record your interest in a Meterline call"],
} as const;

const failureMessages: Record<string, string> = {
  rate_limited: "Too many attempts. Wait a few minutes and try again.",
  report_version_mismatch: "This estimate has changed. Recalculate before submitting.",
  report_unresolved: "Finish pricing every workload and recalculate before submitting.",
  submission_conflict: "This submission conflicts with a previous one. Recalculate to start a new submission.",
};
const temporaryFailure = "Saving is temporarily unavailable. Your estimate is still here. Try again.";

type TurnstileApi = {
  render: (container: HTMLElement, options: {
    sitekey: string; action: "lead_submission"; callback: (token: string) => void;
    "expired-callback": () => void; "timeout-callback": () => void; "error-callback": () => void;
  }) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};
declare global { interface Window { turnstile?: TurnstileApi } }

export function LeadForm({ result, submission, intent }: {
  result: Extract<Calculation["result"], { kind: "success" }>;
  submission: CalculatorSubmission;
  intent: LeadIntent;
}) {
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState<SavedReport | null>(null);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const active = useRef<AbortController | null>(null);
  const lastAttempt = useRef<{ contact: string; id: string } | null>(null);
  const widgetHost = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const challengeToken = useRef("");
  const [scriptReady, setScriptReady] = useState(false);
  const [challengeError, setChallengeError] = useState(false);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const [button, success, purpose] = copy[intent];

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!siteKey || !scriptReady || !widgetHost.current || !window.turnstile || widgetId.current) return;
    widgetId.current = window.turnstile.render(widgetHost.current, {
      sitekey: siteKey,
      action: "lead_submission",
      callback: token => { challengeToken.current = token; setChallengeError(false); },
      "expired-callback": () => { challengeToken.current = ""; setChallengeError(true); },
      "timeout-callback": () => { challengeToken.current = ""; setChallengeError(true); },
      "error-callback": () => { challengeToken.current = ""; setChallengeError(true); },
    });
    return () => {
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [scriptReady, siteKey]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current || saved) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const contact = contactSchema.safeParse({
      intent, email: data.get("email"), company: data.get("company"), role: data.get("role"),
      spendBand: data.get("spendBand") || undefined, acknowledged: data.has("acknowledged"),
      alertConsent: data.has("alertConsent"),
    });
    setError("");
    if (!contact.success) {
      const errors: Record<string, string> = {};
      for (const { path, message } of contact.error.issues) errors[String(path[0])] ??= message;
      setFields(errors);
      const first = Object.keys(errors)[0];
      form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    if (siteKey && !challengeToken.current) {
      setChallengeError(true);
      setError("Complete the verification challenge before saving.");
      return;
    }
    setFields({});
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    try {
      const contactKey = JSON.stringify(contact.data);
      if (lastAttempt.current?.contact !== contactKey) {
        lastAttempt.current = { contact: contactKey, id: crypto.randomUUID() };
      }
      const reviewed = await reviewedReport(projectPublicReport(result));
      if (controller.signal.aborted) return;
      const response = await fetch("/api/leads", {
        method: "POST", headers: { "Content-Type": "application/json" },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(25_000)]),
        body: JSON.stringify({
          turnstileToken: siteKey ? challengeToken.current : undefined,
          idempotencyId: lastAttempt.current.id, reviewed,
          portfolio: portfolioForSubmission(submission), contact: contact.data,
        }),
      });
      const body: unknown = await response.json();
      if (controller.signal.aborted) return;
      const confirmation = savedReportSchema.safeParse(body);
      if (response.ok && confirmation.success) {
        lastAttempt.current = null;
        setSaved(confirmation.data);
      } else {
        const code = body && typeof body === "object" && "code" in body && typeof body.code === "string" ? body.code : "";
        setError(code === "challenge_invalid" ? "Verification expired or was rejected. Complete the challenge and try again."
          : Object.hasOwn(failureMessages, code) ? failureMessages[code] : temporaryFailure);
      }
    } catch {
      if (!controller.signal.aborted) setError(temporaryFailure);
    } finally {
      challengeToken.current = "";
      if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current);
      if (!controller.signal.aborted) setPending(false);
      active.current = null;
    }
  }

  function field(name: string) {
    return { id: `lead-${name}`, name, "aria-invalid": !!fields[name],
      "aria-describedby": fields[name] ? `lead-${name}-error` : undefined };
  }
  function fieldError(name: string) {
    return fields[name] && <p className="calc-error" id={`lead-${name}-error`}>{fields[name]}</p>;
  }

  return (
    <div className="w-full min-w-0 space-y-3">
      {saved ? <SavedReportActions saved={saved} message={success} /> :
        <form className="space-y-4" onSubmit={submit} noValidate aria-label={button} aria-describedby="lead-privacy">
          {siteKey && <>
            <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive"
              onReady={() => setScriptReady(true)} onError={() => setChallengeError(true)} />
            <div ref={widgetHost} aria-label="Human verification" />
            {challengeError && <p className="calc-error" role="status">Verification needs attention. Complete the challenge again.</p>}
          </>}
          <p id="lead-privacy" className="text-sm text-slate-600">
            We store your email and any company, role and spending band you provide to {purpose}.
            Supabase stores these details separately from the shareable workload estimates and model recommendations.
            Contact details and original workload names stay out of the public report. Anyone with the link can view
            the estimate. When email is enabled, Brevo sends the report link to the address you enter.
          </p>
          <fieldset disabled={pending} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                ["email", "Email (required)", "email", "email", 254],
                ["company", "Company (optional)", "text", "organization", 120],
                ["role", "Role (optional)", "text", "organization-title", 100],
              ] as const).map(([name, label, type, autocomplete, maxLength]) => <div className="min-w-0" key={name}>
                <label className="calc-label" htmlFor={`lead-${name}`}>{label}</label>
                <input className="calc-control" {...field(name)} type={type} autoComplete={autocomplete} maxLength={maxLength} required={name === "email"} />
                {fieldError(name)}
              </div>)}
              <div className="min-w-0">
                <label className="calc-label" htmlFor="lead-spendBand">Monthly AI spending (optional)</label>
                <select className="calc-control" {...field("spendBand")} defaultValue="">
                  <option value="">Choose a range</option>
                  {Object.entries(spendBands).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                {fieldError("spendBand")}
              </div>
            </div>
            {intent === "price_alert" && <div>
              <label className="calc-check">
                <input type="checkbox" {...field("alertConsent")} required />
                I opt in to future price-drop notifications for my stack. (Required)
              </label>
              {fieldError("alertConsent")}
            </div>}
            <div>
              <label className="calc-check">
                <input type="checkbox" {...field("acknowledged")} required />
                I agree to save a report that anyone with the link can view. (Required)
              </label>
              {fieldError("acknowledged")}
            </div>
            <button className="action action-primary" type="submit">{pending ? "Saving…" : button}</button>
          </fieldset>
          {Object.keys(fields).length > 0 && <p className="sr-only" role="alert">Check the highlighted report fields before saving.</p>}
          {error && <p className="calc-error" role="alert">{error}</p>}
          <p className="sr-only" role="status">{pending ? "Saving your submission." : ""}</p>
        </form>}
    </div>
  );
}
