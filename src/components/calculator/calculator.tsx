"use client";

import { ArrowLeft, ArrowRight, Check, ChevronDown, FlaskConical, Keyboard, Plus, RotateCcw, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  addWorkload, defaultDraft, exampleDraft, MAX_WORKLOADS, readDraft, removeWorkload, serialiseDraft, STORAGE_KEY,
  updatePreferences, workloadControls, type CalculatorDraft, type PreferenceDraft, type WorkloadDraft,
} from "@/calculator/draft";
import { calculationFailure, resultForDraft, type CompletedCalculation, type WorkerReply } from "@/calculator/calculation";
import { validateDraft } from "@/calculator/validation";
import { fieldId } from "./fields";
import { Results, Review, SpendingPanel } from "./report";
import { WorkloadCard } from "./workload-card";

const steps = [["entry", "Workloads"], ["review", "Review"], ["results", "Results"]] as const;
type Step = typeof steps[number][0];
type ConfirmAction = "example" | "reset";
const subscribe = () => () => {};
const hydratedSnapshot = () => true;
const serverSnapshot = () => false;

function loadForm() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const saved = readDraft(raw);
    return {
      draft: saved ?? defaultDraft(),
      notice: raw !== null && !saved ? "The saved draft could not be restored. You can enter new workloads." : "",
    };
  } catch {
    return { draft: defaultDraft(), notice: "Browser storage is unavailable. Changes will last until this page closes." };
  }
}

export function Calculator() {
  const hydrated = useSyncExternalStore(subscribe, hydratedSnapshot, serverSnapshot);
  return hydrated ? <CalculatorFlow /> : <p className="calc-note mt-6" role="status">Loading calculator…</p>;
}

function PortfolioSettings({ form, onChange }: { form: CalculatorDraft; onChange: (prefs: PreferenceDraft) => void }) {
  const { preferences } = form;
  const timed = form.workloads.some(line => workloadControls(line, preferences).timed);
  const settings: { key: keyof PreferenceDraft; label: string; help: string }[] = [
    { key: "allowCrossProvider", label: "Allow switching providers", help: "Compare eligible models across providers. Evaluate migration and data-handling requirements before switching." },
    { key: "includePreview", label: "Include preview models", help: "Allow publicly priced preview models in current model selection and recommendations." },
  ];
  if (timed || preferences.assumePeak) settings.push({
    key: "assumePeak", label: "Allow conservative peak pricing", help: "Use the peak rate when a time-dependent price cannot be resolved from the schedule or holiday status.",
  });
  return (
    <details id="portfolio-settings" className="calc-disclosure group">
      <summary className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 text-sm font-semibold">
        Advanced portfolio settings<ChevronDown className="text-brand-dark group-open:rotate-180" size={17} aria-hidden="true" />
      </summary>
      <div className="space-y-4 border-t border-line p-4">
        {settings.map(({ key, label, help }) => (
          <div key={key}>
            <label className="flex min-h-8 cursor-pointer items-center gap-2 text-sm font-semibold">
              <input className="size-4 accent-brand-dark" type="checkbox" checked={preferences[key]} aria-describedby={`setting-${key}`}
                onChange={event => onChange({ ...preferences, [key]: event.target.checked })} />
              {label}
            </label>
            <p id={`setting-${key}`} className="pl-6 text-xs leading-relaxed text-slate-600">{help}</p>
          </div>
        ))}
      </div>
    </details>
  );
}

function WorkflowNav({ step }: { step: Step }) {
  const active = steps.findIndex(([key]) => key === step);
  return (
    <nav className="calc-workflow" aria-label="Calculator progress">
      <ol>
        {steps.map(([key, label], index) => (
          <li key={key} aria-current={key === step ? "step" : undefined}>
            <span className="calc-step-number" aria-hidden="true">{index < active ? <Check size={14} /> : index + 1}</span>{label}
            {index < active && <span className="sr-only"> (complete)</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function CalculatorFlow() {
  const [initial] = useState(loadForm);
  const [form, setForm] = useState(initial.draft);
  const [notice, setNotice] = useState(initial.notice);
  const [step, setStep] = useState<Step>("entry");
  const [showErrors, setShowErrors] = useState(false);
  const [completed, setCompleted] = useState<CompletedCalculation | null>(null);
  const [working, setWorking] = useState(false);
  const [runtimeError, setRuntimeError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [pendingAction, setPendingAction] = useState<ConfirmAction>("reset");
  const worker = useRef<Worker | null>(null);
  const confirmDialog = useRef<HTMLDialogElement>(null);
  const stepTitle = useRef<HTMLHeadingElement>(null);
  const headingFocus = useRef(false);
  const pendingField = useRef<string | null>(null);
  const formElement = useRef<HTMLFormElement>(null);

  const evaluated = useMemo(() => validateDraft(form), [form]);
  const calculation = resultForDraft(completed, form);

  useEffect(() => {
    if (headingFocus.current) {
      headingFocus.current = false;
      stepTitle.current?.focus();
    }
  }, [step]);
  useEffect(() => {
    if (pendingField.current) {
      document.getElementById(pendingField.current)?.focus();
      pendingField.current = null;
    }
  }, [form]);
  useEffect(() => () => worker.current?.terminate(), []);

  function goTo(next: Step) {
    if (next !== step) headingFocus.current = true;
    setStep(next);
  }

  function stop() {
    worker.current?.terminate();
    worker.current = null;
    setWorking(false);
  }

  function update(next: CalculatorDraft, resetStorage = false) {
    if (next === form) return;
    const stale = completed !== null;
    stop();
    setForm(next);
    setCompleted(null);
    setRuntimeError("");
    if (stale) setAnnouncement("Inputs changed. Previous results have been cleared.");
    try {
      if (resetStorage) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, serialiseDraft(next));
      setNotice("");
    } catch {
      setNotice("Browser storage is unavailable. Changes will last until this page closes.");
    }
  }

  function changeLine(line: WorkloadDraft) {
    update({ ...form, workloads: form.workloads.map(item => item.id === line.id ? line : item) });
  }

  function add(source?: WorkloadDraft) {
    const next = addWorkload(form, source);
    if (next === form) return;
    pendingField.current = fieldId(next.workloads[next.workloads.length - 1], "name");
    setAnnouncement(source ? "Workload duplicated." : "Workload added.");
    update(next);
  }

  function remove(index: number) {
    const next = removeWorkload(form, form.workloads[index].id);
    if (next === form) return;
    pendingField.current = fieldId(next.workloads[Math.min(index, next.workloads.length - 1)], "name");
    setAnnouncement("Workload removed.");
    update(next);
  }

  function replace(action: ConfirmAction) {
    const next = action === "example" ? exampleDraft() : defaultDraft();
    if (step === "entry") pendingField.current = fieldId(next.workloads[0], "name");
    update(next, action === "reset");
    setShowErrors(false);
    setAnnouncement(action === "example" ? "Example workload loaded." : "Calculator cleared.");
    goTo("entry");
  }

  function confirm(action: ConfirmAction) {
    if (action === "example" && serialiseDraft(form) === serialiseDraft(defaultDraft(form.workloads[0].id))) {
      replace(action);
      return;
    }
    setPendingAction(action);
    confirmDialog.current?.showModal();
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!evaluated.submission) {
      setShowErrors(true);
      setAnnouncement("Check the highlighted fields before continuing.");
      requestAnimationFrame(() => {
        const invalid = formElement.current?.querySelector<HTMLElement>('[aria-invalid="true"]:not(:disabled), .calc-error[tabindex]');
        for (let element = invalid?.parentElement; element; element = element.parentElement) {
          if (element instanceof HTMLDetailsElement) element.open = true;
        }
        (invalid ?? stepTitle.current)?.focus();
      });
      return;
    }
    setShowErrors(false);
    goTo("review");
  }

  function calculate() {
    if (!evaluated.submission || worker.current) return;
    setWorking(true);
    setRuntimeError("");
    const source = form;
    const fail = (message = calculationFailure) => {
      stop();
      setRuntimeError(message);
    };
    try {
      const active = new Worker(new URL("../../calculator/calculator.worker.ts", import.meta.url));
      worker.current = active;
      active.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if (worker.current !== active) return;
        if ("error" in data) {
          fail(data.error);
          return;
        }
        stop();
        setCompleted({ source, calculation: data.calculation });
        setAnnouncement("Calculation complete.");
        goTo("results");
      };
      active.onerror = () => { if (worker.current === active) fail(); };
      active.onmessageerror = () => { if (worker.current === active) fail(); };
      active.postMessage(evaluated.submission);
    } catch {
      fail();
    }
  }

  function edit() {
    stop();
    setRuntimeError("");
    goTo("entry");
  }

  const canAdd = form.workloads.length < MAX_WORKLOADS;
  const reviewButton = <button type="submit" form="workload-entry" className="action action-primary">Review workloads<ArrowRight size={17} aria-hidden="true" /></button>;
  const calculationButton = <button type="button" className="action action-primary" onClick={calculate} disabled={working}>
    {working ? "Calculating…" : step === "results" ? "Recalculate" : "Calculate savings"}
    {!working && <ArrowRight size={17} aria-hidden="true" />}
  </button>;
  return (
    <>
      <div className="calc-mode" aria-label="Workload entry methods">
        <span className="calc-mode-active"><Keyboard size={17} aria-hidden="true" /> Manual entry</span>
        <span><Sparkles size={16} aria-hidden="true" /> AI-assisted <small>Coming soon</small></span>
      </div>
      <WorkflowNav step={step} />
      <p role="status" aria-live="polite" className="sr-only">{working ? "Calculating portfolio savings." : announcement}</p>
      {notice && <p className="calc-note mb-4" role="status">{notice}</p>}
      {form.example && <p className="calc-example mb-4"><FlaskConical size={16} aria-hidden="true" /> Example loaded. You can edit every field.</p>}
      {runtimeError && <p className="calc-error calc-note mb-4" role="alert">{runtimeError}</p>}
      {step === "entry" && (
        <div className="calc-layout">
          <form ref={formElement} id="workload-entry" noValidate onSubmit={review} className="min-w-0 space-y-4">
            <div className="calc-section-head">
              <div className="min-w-0">
                <h2 tabIndex={-1} ref={stepTitle}>Your workloads</h2>
                <p>Describe one model and usage pattern per workload.</p>
              </div>
              <button type="button" className="action action-secondary" onClick={() => confirm("example")}><FlaskConical size={16} aria-hidden="true" />Load example</button>
            </div>
            {showErrors && !evaluated.submission && <p className="calc-error calc-note" role="alert">
              {evaluated.formError ?? "Check the highlighted fields before continuing."}
            </p>}
            {evaluated.lines.map((entry, index) => (
              <WorkloadCard key={entry.line.id} evaluation={entry} index={index} prefs={form.preferences}
                showErrors={showErrors} onChange={changeLine} onDuplicate={() => add(entry.line)} onRemove={() => remove(index)}
                canAdd={canAdd} canRemove={form.workloads.length > 1} />
            ))}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <button type="button" className="action action-secondary" onClick={() => add()} disabled={!canAdd}><Plus size={18} aria-hidden="true" />Add workload</button>
              <p className="text-xs text-slate-600">{form.workloads.length} of {MAX_WORKLOADS} workloads{canAdd ? "" : " · limit reached"}</p>
            </div>
            <PortfolioSettings form={form} onChange={prefs => update(updatePreferences(form, prefs))} />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button type="button" className="action action-secondary" onClick={() => confirm("reset")}><RotateCcw size={16} aria-hidden="true" />Clear form</button>
              <div className="hidden lg:block">{reviewButton}</div>
            </div>
          </form>
          <SpendingPanel lines={evaluated.lines}>{reviewButton}</SpendingPanel>
        </div>
      )}
      {step === "review" && (
        <div className="calc-layout">
          <section className="min-w-0 space-y-4" aria-labelledby="review-heading">
            <div className="calc-section-head">
              <div>
                <h2 id="review-heading" tabIndex={-1} ref={stepTitle}>Review workloads</h2>
                <p>Check your usage inputs and scenario assumptions before calculating.</p>
              </div>
              <button type="button" className="action action-secondary" onClick={edit}><ArrowLeft size={17} aria-hidden="true" />Edit workloads</button>
            </div>
            <Review lines={evaluated.lines} preferences={form.preferences} />
            <div className="hidden lg:flex lg:justify-end">{calculationButton}</div>
          </section>
          <SpendingPanel lines={evaluated.lines}>{calculationButton}</SpendingPanel>
        </div>
      )}
      {step === "results" && calculation && (
        <section className="space-y-4" aria-labelledby="results-heading">
          <div className="calc-section-head">
            <div>
              <h2 id="results-heading" tabIndex={-1} ref={stepTitle}>Optimisation results</h2>
              <p>Estimated costs and recommendations for your submitted workloads.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="action action-secondary" onClick={edit}><ArrowLeft size={17} aria-hidden="true" />Edit workloads</button>
              {calculationButton}
              <button type="button" className="action action-secondary" onClick={() => confirm("reset")}><RotateCcw size={16} aria-hidden="true" />Start over</button>
            </div>
          </div>
          <Results calculation={calculation} entries={evaluated.lines} />
        </section>
      )}
      <dialog ref={confirmDialog} className="calc-dialog" aria-labelledby="confirm-title" aria-describedby="confirm-help">
        <h2 id="confirm-title" className="text-lg font-bold">{pendingAction === "example" ? "Replace your workloads?" : "Clear the calculator?"}</h2>
        <p id="confirm-help" className="mt-2 text-sm text-slate-600">
          {pendingAction === "example" ? "Loading the example replaces your current workloads and portfolio settings." : "This removes all workloads and preferences saved in this browser."}
        </p>
        <form method="dialog" className="mt-5 flex flex-wrap justify-end gap-2">
          <button className="action action-secondary" autoFocus>Cancel</button>
          <button className="action action-primary" type="button" onClick={() => { confirmDialog.current?.close(); replace(pendingAction); }}>
            {pendingAction === "example" ? "Replace with example" : "Clear saved inputs"}
          </button>
        </form>
      </dialog>
    </>
  );
}
