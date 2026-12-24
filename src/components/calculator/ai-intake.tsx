import { ArrowRight, Keyboard, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { intakeMessages, MAX_AI_WORKLOADS, MAX_DESCRIPTION_LENGTH, type IntakeErrorCode } from "@/ai-intake/contract";
import { intakeDraftSchema, MAX_WORKLOADS, type IntakeDraft } from "@/calculator/draft";

export function AiIntake({ available, onExtract, onManual }: {
  available: boolean; onExtract: (draft: IntakeDraft) => void; onManual: () => void;
}) {
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const tooLong = description.length > MAX_DESCRIPTION_LENGTH;
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => {
    active.current?.abort();
    active.current = null;
  }, []);

  function cancel() {
    active.current?.abort();
    active.current = null;
    setLoading(false);
  }

  async function extract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!available || active.current || !description.trim() || tooLong) return;
    const controller = new AbortController();
    active.current = controller;
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/ai-intake", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description }), signal: controller.signal,
      });
      const result = await response.json();
      if (active.current !== controller) return;
      if (!response.ok || result?.ok !== true) {
        const code: unknown = result?.error?.code;
        setError(typeof code === "string" && Object.hasOwn(intakeMessages, code)
          ? intakeMessages[code as IntakeErrorCode] : intakeMessages.provider_unavailable);
        return;
      }
      const draft = intakeDraftSchema.safeParse(result.draft).data;
      if (draft) onExtract(draft);
      else setError(intakeMessages.invalid_extraction);
    } catch {
      if (active.current === controller) setError(intakeMessages.provider_unavailable);
    } finally {
      if (active.current === controller) {
        active.current = null;
        setLoading(false);
      }
    }
  }

  return (
    <section className="calc-card max-w-3xl" aria-labelledby="ai-intake-heading">
      <div className="calc-card-body space-y-5">
        <div className="flex items-start gap-3">
          <span className="icon-tile shrink-0"><Sparkles size={19} aria-hidden="true" /></span>
          <div className="calc-section-head block">
            <h2 id="ai-intake-heading">Describe your AI workloads</h2>
            <p>Describe up to {MAX_AI_WORKLOADS} workloads and review the extracted details before calculating savings. Manual entry supports up to {MAX_WORKLOADS} workloads.</p>
          </div>
        </div>
        {!available && <p className="calc-note" role="status">{intakeMessages.feature_disabled}</p>}
        <form className="space-y-4" onSubmit={extract}>
          <div>
            <label className="calc-label" htmlFor="ai-description">Workload description (required)</label>
            <textarea id="ai-description" className="calc-control resize-y py-3" rows={6} required
              aria-describedby={`ai-example ai-privacy ai-description-count${tooLong ? " ai-description-error" : ""}`}
              aria-invalid={tooLong || undefined} placeholder="Describe one or more workloads…"
              value={description} readOnly={loading} onChange={event => {
                setDescription(event.target.value);
                setError("");
              }} />
            <p id="ai-description-count" className="calc-help text-right tabular-nums">{description.length.toLocaleString()} / {MAX_DESCRIPTION_LENGTH.toLocaleString()} characters</p>
            {tooLong && <p id="ai-description-error" className="calc-note calc-error" role="alert">{intakeMessages.invalid_input}</p>}
            <p id="ai-example" className="calc-help"><strong>Example</strong> Our OpenAI code review assistant uses GPT-6.2 Sol for 100k requests per month, averaging 2k input and 500 output tokens per request. Half the requests can be batched.</p>
          </div>
          <p id="ai-privacy" className="calc-help"><strong>Privacy.</strong> Extracting workloads sends your description to Groq. Draft fields are saved in this browser. Unreviewed AI names and unresolved model labels stay in this session, and text you enter or confirm can be saved. Keep sensitive information out of the form. Use Clear form to remove the saved draft.</p>
          {error && <p className="calc-note calc-error" role="alert">{error}</p>}
          <p className="sr-only" role="status">{loading ? "Extracting workloads." : ""}</p>
          <div className="flex flex-wrap gap-2.5">
            <button type="submit" className="action action-primary" disabled={!available || loading || !description.trim() || tooLong}>
              {loading ? "Extracting workloads…" : "Extract workloads"}<ArrowRight size={17} aria-hidden="true" />
            </button>
            {loading && <button type="button" className="action action-secondary" onClick={cancel}>Cancel extraction</button>}
            <button type="button" className="action action-secondary" onClick={onManual}><Keyboard size={17} aria-hidden="true" />Use manual entry</button>
          </div>
        </form>
      </div>
    </section>
  );
}
