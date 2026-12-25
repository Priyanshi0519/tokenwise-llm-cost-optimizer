"use client";

import { ArrowLeft, ArrowRight, Check, ChevronDown, FlaskConical, Keyboard, Plus, RotateCcw, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  addWorkload, defaultDraft, editWorkload, exampleDraft, isBlankDraft, loadBrowserDraft, MAX_WORKLOADS, removeWorkload,
  replaceWithIntake, saveBrowserDraft, scrubBrowserDraft, updatePreferences, workloadControls,
  type CalculatorDraft, type IntakeDraft, type PreferenceDraft, type WorkloadDraft,
} from "@/calculator/draft";
import { resultForDraft, type CompletedCalculation } from "@/calculator/calculation";
import { validateDraft, type Field } from "@/calculator/validation";
import { confirmIntake, reviewForWorkload } from "@/calculator/provenance";
import { createCalculationRunner } from "@/calculator/worker-client";
import { AiIntake } from "./ai-intake";
import { fieldId } from "./fields";
import { Results } from "./report";
import { LeadForm } from "./lead-form";
import { intentByClassification } from "@/leads/contract";
import { Review, SpendingPanel } from "./workload-review";
import { WorkloadCard } from "./workload-card";

const steps = [["entry", "Workloads"], ["review", "Review"], ["results", "Results"]] as const;
type Step = typeof steps[number][0];
type ConfirmAction = "example" | "reset" | "intake";
const subscribe = () => () => {};
const hydratedSnapshot = () => true;
const serverSnapshot = () => false;

export function Calculator({ aiAvailable }: { aiAvailable: boolean }) {
  const hydrated = useSyncExternalStore(subscribe, hydratedSnapshot, serverSnapshot);
  return hydrated ? <CalculatorFlow aiAvailable={aiAvailable} /> : <p className="calc-note mt-6" role="status">Loading calculator…</p>;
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

function CalculatorFlow({ aiAvailable }: { aiAvailable: boolean }) {
  const [initial] = useState(loadBrowserDraft);
  const [form, setForm] = useState(initial.draft);
  const [notice, setNotice] = useState(initial.notice);
  const [step, setStep] = useState<Step>("entry");
  const [mode, setMode] = useState<"manual" | "ai">("manual");
  const [showErrors, setShowErrors] = useState(false);
  const [completed, setCompleted] = useState<CompletedCalculation | null>(null);
  const [calculationRun, setCalculationRun] = useState(0);
  const [working, setWorking] = useState(false);
  const [runtimeError, setRuntimeError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [pendingAction, setPendingAction] = useState<ConfirmAction>("reset");
  const [pendingIntake, setPendingIntake] = useState<IntakeDraft | null>(null);
  const [runner] = useState(() => createCalculationRunner(
    () => new Worker(new URL("../../calculator/calculator.worker.ts", import.meta.url)),
  ));
  const confirmDialog = useRef<HTMLDialogElement>(null);
  const stepTitle = useRef<HTMLHeadingElement>(null);
  const manualModeButton = useRef<HTMLButtonElement>(null);
  const headingFocus = useRef(false);
  const pendingField = useRef<string | null>(null);
  const formElement = useRef<HTMLFormElement>(null);

  const evaluated = useMemo(() => validateDraft(form), [form]);
  const calculation = resultForDraft(completed, form);
  const extractedCount = Object.keys(form.intake ?? {}).length;

  useEffect(() => {
    if (headingFocus.current) {
      headingFocus.current = false;
      if (!pendingField.current) stepTitle.current?.focus();
    }
  }, [step]);
  useEffect(() => {
    if (pendingField.current) {
      document.getElementById(pendingField.current)?.focus();
      pendingField.current = null;
    }
  }, [form, step]);
  useEffect(() => () => runner.cancel(), [runner]);
  useEffect(() => {
    const message = scrubBrowserDraft();
    if (message) queueMicrotask(() => setNotice(message));
  }, []);

  function goTo(next: Step) {
    if (next !== step) headingFocus.current = true;
    setStep(next);
  }

  function stop() {
    runner.cancel();
    setWorking(false);
    setAnnouncement("");
  }

  function update(next: CalculatorDraft, resetStorage = false) {
    if (next === form) return;
    const stale = completed !== null;
    stop();
    setForm(next);
    setCompleted(null);
    setRuntimeError("");
    if (stale) setAnnouncement("Inputs changed. Previous results have been cleared.");
    setNotice(saveBrowserDraft(resetStorage ? null : next));
  }

  function changeLine(line: WorkloadDraft, field: Field) {
    update(editWorkload(form, line, field));
  }

  function add(source?: WorkloadDraft) {
    const next = addWorkload(form, source);
    if (next === form) return;
    pendingField.current = fieldId(next.workloads[next.workloads.length - 1], "name");
    update(next);
    setAnnouncement(source ? "Workload duplicated." : "Workload added.");
  }

  function remove(index: number) {
    const next = removeWorkload(form, form.workloads[index].id);
    if (next === form) return;
    pendingField.current = fieldId(next.workloads[Math.min(index, next.workloads.length - 1)], "name");
    update(next);
    setAnnouncement("Workload removed.");
  }

  function applyIntake(extracted: IntakeDraft, confirmed = false) {
    const result = replaceWithIntake(form, extracted, confirmed);
    if (result.kind === "confirmation_required") {
      setPendingIntake(extracted);
      setPendingAction("intake");
      confirmDialog.current?.showModal();
      return;
    }
    pendingField.current = fieldId(result.draft.workloads[0], "name");
    update(result.draft);
    setMode("manual");
    setShowErrors(false);
    setAnnouncement(`${extracted.workloads.length} extracted ${extracted.workloads.length === 1 ? "workload" : "workloads"} ready to edit.`);
  }

  function replace(action: ConfirmAction) {
    if (action === "intake") {
      if (pendingIntake) applyIntake(pendingIntake, true);
      return;
    }
    const next = action === "example" ? exampleDraft() : defaultDraft();
    if (step === "entry") pendingField.current = fieldId(next.workloads[0], "name");
    update(next, action === "reset");
    setShowErrors(false);
    setMode("manual");
    setAnnouncement(action === "example" ? "Example workload loaded." : "Calculator cleared.");
    goTo("entry");
  }

  function confirm(action: ConfirmAction) {
    if (action === "example" && isBlankDraft(form)) {
      replace(action);
      return;
    }
    setPendingAction(action);
    confirmDialog.current?.showModal();
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!evaluated.canReview) {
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
    if (!evaluated.submission || runner.running) return;
    setWorking(true);
    setRuntimeError("");
    const source = form;
    runner.run(evaluated.submission, calculation => {
      setWorking(false);
      setCompleted({ source, calculation });
      setCalculationRun(run => run + 1);
      setAnnouncement("Calculation complete.");
      goTo("results");
    }, message => {
      setWorking(false);
      setRuntimeError(message);
    });
  }

  function edit(workloadId?: string) {
    const line = form.workloads.find(workload => workload.id === workloadId);
    if (line) {
      pendingField.current = fieldId(line, "modelKey");
      setMode("manual");
    }
    stop();
    setCompleted(null);
    setRuntimeError("");
    setShowErrors(!evaluated.canReview);
    goTo("entry");
  }

  function switchToManual() {
    setMode("manual");
    manualModeButton.current?.focus();
  }

  const canAdd = form.workloads.length < MAX_WORKLOADS;
  const leadClassification = calculation?.classification;
  const actions = !working && evaluated.submission && calculation?.result.kind === "success" &&
    leadClassification && leadClassification !== "incomplete" ? {
      [leadClassification]: <LeadForm key={calculationRun} result={calculation.result}
        submission={evaluated.submission} intent={intentByClassification[leadClassification]} />,
    } : undefined;
  const reviewButton = <button type="submit" form="workload-entry" className="action action-primary">Review workloads<ArrowRight size={17} aria-hidden="true" /></button>;
  const calculationButton = <button type="button" className="action action-primary" onClick={calculate} disabled={working || !evaluated.submission}
    aria-describedby={step === "review" ? "spending-status" : undefined}>
    {working ? "Calculating…" : step === "results" ? "Recalculate" : "Calculate savings"}
    {!working && <ArrowRight size={17} aria-hidden="true" />}
  </button>;
  return (
    <>
      {step === "entry" && <div className="calc-mode" role="group" aria-label="Workload entry methods">
        <button type="button" className={mode === "manual" ? "calc-mode-active" : undefined} aria-pressed={mode === "manual"}
          ref={manualModeButton} onClick={switchToManual}><Keyboard size={17} aria-hidden="true" /> Manual entry</button>
        <button type="button" className={mode === "ai" ? "calc-mode-active" : undefined} aria-pressed={mode === "ai"}
          onClick={() => setMode("ai")}><Sparkles size={16} aria-hidden="true" /> AI-assisted{!aiAvailable && <small>Unavailable</small>}</button>
      </div>}
      <WorkflowNav step={step} />
      <p role="status" className="sr-only">{step === "results" && working ? "Calculating portfolio savings." : announcement}</p>
      {notice && <p className="calc-note mb-4" role="status">{notice}</p>}
      {form.example && <p className="calc-example mb-4"><FlaskConical className="shrink-0" size={16} aria-hidden="true" /> Started with example data. Estimates use your current inputs.</p>}
      {runtimeError && <p className="calc-error calc-note mb-4" role="alert">{runtimeError}</p>}
      {step === "entry" && mode === "ai" && <AiIntake available={aiAvailable} onExtract={applyIntake} onManual={switchToManual} />}
      {step === "entry" && mode === "manual" && (
        <div className="calc-layout">
          <form ref={formElement} id="workload-entry" noValidate onSubmit={review} className="min-w-0 space-y-4">
            <div className="calc-section-head">
              <div className="min-w-0">
                <h2 tabIndex={-1} ref={stepTitle}>Your workloads</h2>
                <p>Describe one model and usage pattern per workload. Fields marked * are required.</p>
              </div>
              <button type="button" className="action action-secondary" onClick={() => confirm("example")}><FlaskConical size={16} aria-hidden="true" />Load example</button>
            </div>
            {extractedCount > 0 && <p className="calc-note">{extractedCount} AI-assisted {extractedCount === 1 ? "workload" : "workloads"}. Check the field labels and fill in any missing details.</p>}
            {showErrors && !evaluated.canReview && <p className="calc-error calc-note" role="alert">
              {evaluated.formError ?? "Check the highlighted fields before continuing."}
            </p>}
            {evaluated.lines.map((entry, index) => (
              <WorkloadCard key={entry.line.id} evaluation={entry} index={index} prefs={form.preferences}
                provenance={reviewForWorkload(form.intake, entry.line.id)} showErrors={showErrors}
                onChange={changeLine} onDuplicate={() => add(entry.line)} onRemove={() => remove(index)}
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
          <SpendingPanel evaluation={evaluated} intake={form.intake} working={working}>{reviewButton}</SpendingPanel>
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
              <button type="button" className="action action-secondary" onClick={() => edit()}><ArrowLeft size={17} aria-hidden="true" />Edit workloads</button>
            </div>
            <Review lines={evaluated.lines} preferences={form.preferences} intake={form.intake} />
            {form.intake && <div className="calc-card calc-card-body">
              <label className="calc-check font-semibold">
                <input type="checkbox" checked={!evaluated.needsConfirmation}
                  disabled={working || (evaluated.needsConfirmation && !evaluated.canReview)} onChange={event => {
                    const checked = event.target.checked;
                    if (!form.intake || (checked && !evaluated.canReview)) return;
                    const intake = checked ? confirmIntake(form.intake) : Object.fromEntries(
                      Object.entries(form.intake).map(([id, review]) => [id, { ...review, reviewed: false }]),
                    );
                    update({ ...form, intake });
                  }} />
                I reviewed the extracted workloads and confirm the values, suggested defaults, and any optional fields left blank.
              </label>
            </div>}
            {!evaluated.canReview && <p className="calc-error calc-note" role="alert">Edit the workloads to resolve the highlighted usage or pricing inputs before calculating.</p>}
            <div className="hidden lg:flex lg:justify-end">{calculationButton}</div>
          </section>
          <SpendingPanel evaluation={evaluated} intake={form.intake} working={working}>{calculationButton}</SpendingPanel>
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
              <button type="button" className="action action-secondary" onClick={() => edit()}><ArrowLeft size={17} aria-hidden="true" />Edit workloads</button>
              {calculationButton}
              <button type="button" className="action action-secondary" onClick={() => confirm("reset")}><RotateCcw size={16} aria-hidden="true" />Start over</button>
            </div>
          </div>
          <Results calculation={calculation} names={new Map(evaluated.lines.map(({ line, name }, index) => [line.id, name || `Workload ${index + 1}`]))}
            onEdit={edit} actions={actions} />
        </section>
      )}
      <dialog ref={confirmDialog} className="calc-dialog" aria-labelledby="confirm-title" aria-describedby="confirm-help" onClose={() => setPendingIntake(null)}>
        <h2 id="confirm-title" className="text-lg font-bold">{pendingAction === "reset" ? "Clear the calculator?" : "Replace your workloads?"}</h2>
        <p id="confirm-help" className="mt-2 text-sm text-slate-600">
          {pendingAction === "example" ? "Loading the example replaces your current workloads and portfolio settings." : pendingAction === "intake"
            ? `Replace your current workloads with ${pendingIntake?.workloads.length ?? 0} extracted ${pendingIntake?.workloads.length === 1 ? "workload" : "workloads"}?`
            : "This removes all workloads and preferences saved in this browser."}
        </p>
        <form method="dialog" className="mt-5 flex flex-wrap justify-end gap-2">
          <button className="action action-secondary" autoFocus>Cancel</button>
          <button className="action action-primary" type="button" onClick={() => { confirmDialog.current?.close(); replace(pendingAction); }}>
            {pendingAction === "example" ? "Replace with example" : pendingAction === "intake" ? "Use extracted workloads" : "Clear saved inputs"}
          </button>
        </form>
      </dialog>
    </>
  );
}
