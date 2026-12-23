"use client";

import { useEffect, useRef, useState } from "react";
import type { EmailStatus, SavedReport } from "@/leads/delivery-contract";

const emailLabels: Record<EmailStatus, string> = {
  accepted: "Email accepted for sending.",
  disabled: "Email sending is disabled.",
  unavailable: "Email delivery is temporarily unavailable.",
  rate_limited: "Email sending is temporarily rate limited.",
  uncertain: "Email delivery status could not be confirmed.",
};

export function SavedReportActions({ saved, message }: { saved: SavedReport; message: string }) {
  const [copyStatus, setCopyStatus] = useState("");
  const confirmation = useRef<HTMLDivElement>(null);

  useEffect(() => { confirmation.current?.focus(); }, []);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(saved.reportUrl);
      setCopyStatus("Report link copied.");
    } catch {
      setCopyStatus("Clipboard unavailable. Select and copy the report URL above.");
    }
  }

  return (
    <div className="min-w-0 space-y-3">
      <div role="status" tabIndex={-1} ref={confirmation}>
        <p className="font-semibold text-brand-dark">Report saved successfully. Your report link is ready.</p>
        {message && <p>{message}</p>}
        <p>{emailLabels[saved.emailStatus]}</p>
      </div>
      <p className="text-sm text-slate-700">Anyone with the link can view the saved estimate.</p>
      <div>
        <label className="calc-label" htmlFor="saved-report-url">Shareable report URL</label>
        <input className="calc-control" id="saved-report-url" type="url" readOnly value={saved.reportUrl}
          onFocus={event => event.currentTarget.select()} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="action action-secondary" type="button" onClick={copyLink}>Copy link</button>
        <a className="action action-primary" href={saved.reportUrl}>View report</a>
      </div>
      <p className="text-sm text-slate-700" role="status">{copyStatus}</p>
    </div>
  );
}
