import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import type { WorkloadDraft } from "@/calculator/draft";
import { decimalInputPattern, type Field, type FieldErrors } from "@/calculator/validation";
import { intakeOriginLabel, optionalIntakeFields, type IntakeField, type WorkloadProvenance } from "@/calculator/provenance";

export const fieldId = (line: WorkloadDraft, field: Field) => `workload-${line.id}-${field}`;

export function ProvenanceBadge({ label, highlight, id }: { label: string; highlight?: boolean; id?: string }) {
  return <span id={id} className={highlight ? "calc-chip calc-chip-warning" : "calc-chip calc-chip-neutral"}>{label}</span>;
}

export function Fields({ line, errors, onChange, provenance }: {
  line: WorkloadDraft;
  errors?: FieldErrors;
  onChange: (line: WorkloadDraft, field: Field) => void;
  provenance?: WorkloadProvenance;
}) {
  // Bind ids, values and accessible descriptions once for the workload's controls.
  function props(field: Field, help?: string) {
    const id = fieldId(line, field);
    const error = errors?.[field];
    const intakeField = field as IntakeField;
    const source = provenance?.fields[intakeField];
    const sourceLabel = source && provenance ? intakeOriginLabel(provenance, intakeField) : undefined;
    return {
      id, error, help, sourceLabel, highlight: !!source && (sourceLabel === "Provided estimate" ||
        (source !== "provided" && !(source === "missing" && optionalIntakeFields.has(intakeField)))),
      attributes: {
        id, "aria-invalid": !!error,
        "aria-describedby": [sourceLabel && `${id}-source`, help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(" ") || undefined,
      },
    };
  }
  function value(field: Field) {
    return field.startsWith("current.") ? line.current[field.slice(8) as keyof WorkloadDraft["current"]]
      : String(line[field as keyof WorkloadDraft] ?? "");
  }
  function update(field: Field, next: string) {
    if (field.startsWith("current.")) onChange({ ...line, current: { ...line.current, [field.slice(8)]: next } }, field);
    else onChange({ ...line, [field]: next }, field);
  }
  return {
    text(field: Field, label: string, options: {
      help?: string; placeholder?: string; mode?: "numeric" | "decimal"; type?: "datetime-local";
      required?: boolean; slider?: boolean; maxLength?: number;
    } = {}) {
      const { attributes, ...description } = props(field, options.help);
      const rawValue = value(field);
      const sliderValue = decimalInputPattern.test(rawValue.trim()) && Number(rawValue) <= 100 ? Number(rawValue) : 0;
      return (
        <FieldFrame label={label} required={options.required} {...description}>
          <input className="calc-control" {...attributes} type={options.type ?? "text"}
            inputMode={options.mode} step={options.type ? "any" : undefined} value={rawValue}
            required={options.required} placeholder={options.placeholder}
            maxLength={options.maxLength ?? 64} onChange={event => update(field, event.target.value)} />
          {options.slider && <input className="calc-slider" type="range" min="0" max="100" step="any" value={sliderValue}
            aria-label={`${label} slider`} aria-describedby={attributes["aria-describedby"]} aria-invalid={attributes["aria-invalid"]}
            onChange={event => update(field, event.target.value)} />}
        </FieldFrame>
      );
    },
    select(field: Field, label: string, options: readonly (readonly [string, string])[], settings: {
      help?: string; required?: boolean; disabled?: boolean; onSelect?: (value: string) => void;
    } = {}) {
      const { attributes, ...description } = props(field, settings.help);
      const selected = value(field);
      const unknown = selected && !options.some(([key]) => key === selected);
      return (
        <FieldFrame label={label} required={settings.required} {...description}>
          <div className="relative">
            <select className="calc-control calc-select" {...attributes} value={selected}
              required={settings.required} disabled={settings.disabled}
              onChange={event => (settings.onSelect ?? (next => update(field, next)))(event.target.value)}>
              {unknown && <option value={selected} disabled>Unavailable selection</option>}
              {options.map(([key, display]) => <option value={key} key={key}>{display}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute top-3.5 right-3 text-slate-500" size={16} aria-hidden="true" />
          </div>
        </FieldFrame>
      );
    },
  };
}

function FieldFrame({ id, label, required, help, error, sourceLabel, highlight, children }: {
  id: string; label: string; required?: boolean; help?: string; error?: string; sourceLabel?: string; highlight?: boolean; children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <div className="calc-label-row">
        <label htmlFor={id}>{label}{required && <span aria-hidden="true"> *</span>}</label>
        {sourceLabel && <ProvenanceBadge id={`${id}-source`} label={sourceLabel} highlight={highlight} />}
      </div>
      {children}
      {help && <p className="calc-help" id={`${id}-help`}>{help}</p>}
      {error && <p className="calc-error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

export function Disclosure({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <details id={id} className="calc-disclosure group">
      <summary className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 font-semibold text-sm">
        {title}<ChevronDown className="shrink-0 text-brand-dark group-open:rotate-180" size={17} aria-hidden="true" />
      </summary>
      <div className="space-y-4 border-t border-line px-4 py-4">{children}</div>
    </details>
  );
}
