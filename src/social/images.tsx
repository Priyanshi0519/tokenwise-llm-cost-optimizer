import { ImageResponse } from "next/og";
import type { ReactNode } from "react";
import { socialImageSize } from "./metadata";
import type { reportPreview } from "./report-preview";

type Preview = ReturnType<typeof reportPreview>;
const slate = "#0f172a";
const muted = "#475569";
const emerald = "#047857";
const line = "#ccded8";

function Frame({ children }: { children: ReactNode }) {
  return (
    <div style={{
      display: "flex", flexDirection: "column", width: "100%", height: "100%",
      backgroundColor: "#f4faf7", color: slate, padding: "46px 64px",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 34, fontWeight: 700 }}>
        <div style={{
          display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 3,
          width: 42, height: 42, paddingBottom: 10, backgroundColor: emerald, borderRadius: 10,
        }}>
          <div style={{ width: 4, height: 8, backgroundColor: "#fff" }} />
          <div style={{ width: 4, height: 14, backgroundColor: "#fff" }} />
          <div style={{ width: 4, height: 22, backgroundColor: "#fff" }} />
        </div>
        TokenWise
      </div>
      {children}
    </div>
  );
}

function amountSize(value: string, max: number, width: number) {
  return Math.min(max, Math.floor(width / (value.length * 0.74)));
}

function Cost({ label, amount, width, color }: { label: string; amount: string; width: number; color: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", width: 481 }}>
      <div style={{ fontSize: 23, color: muted }}>{label}</div>
      <div style={{ display: "flex", alignItems: "center", height: 51, fontWeight: 700, fontSize: amountSize(amount, 36, 481) }}>
        {amount}
      </div>
      <div style={{ display: "flex", backgroundColor: "#e6eeea", height: 12, borderRadius: 6 }}>
        <div style={{ width: `${width}%`, height: 12, borderRadius: 6, backgroundColor: color }} />
      </div>
    </div>
  );
}

export function renderReportImage(preview: Preview, headers: Record<string, string>) {
  const percentage = preview.savingsPercentage === null ? null : `${preview.savingsPercentage} savings`;
  const monthly = `${preview.monthlySavings} monthly savings`;
  return new ImageResponse(
    <Frame>
      <div style={{ display: "flex", color: muted, fontSize: 25, marginTop: 32 }}>Projected annual savings</div>
      <div style={{
        display: "flex", alignItems: "center", height: 111, color: emerald, fontWeight: 700,
        fontSize: amountSize(preview.annualSavings, 98, 1072),
      }}>
        {preview.annualSavings}
      </div>
      <div style={{ display: "flex", alignItems: "center", height: 48, gap: 22, fontSize: 26 }}>
        <div style={{ display: "flex", fontSize: amountSize(monthly, 26, 625) }}>
          {monthly}
        </div>
        {percentage && (
          <div style={{
            display: "flex", backgroundColor: "#dcf3e7", color: emerald, borderRadius: 8,
            padding: "6px 14px", fontSize: amountSize(percentage, 24, 320),
          }}>
            {percentage}
          </div>
        )}
      </div>
      <div style={{
        display: "flex", gap: 46, backgroundColor: "#fff", border: `1px solid ${line}`,
        borderRadius: 16, padding: "23px 30px", marginTop: 23,
      }}>
        <Cost label="Current monthly cost" amount={preview.currentMonthly} width={preview.currentWidth} color="#64748b" />
        <Cost label="Optimised monthly cost" amount={preview.optimisedMonthly} width={preview.optimisedWidth} color={emerald} />
      </div>
      <div style={{ display: "flex", fontSize: 20, color: muted, marginTop: 22 }}>
        Projected estimates based on saved pricing and assumptions. Actual costs may vary.
      </div>
    </Frame>,
    { ...socialImageSize, headers },
  );
}

export function renderLandingImage() {
  return new ImageResponse(
    <Frame>
      <div style={{
        display: "flex", flexDirection: "column", justifyContent: "center", flexGrow: 1,
        borderTop: `1px solid ${line}`, marginTop: 39,
      }}>
        <div style={{ fontSize: 27, fontWeight: 700, color: emerald }}>LLM cost optimizer</div>
        <div style={{ fontSize: 77, fontWeight: 700, marginTop: 18 }}>Smarter model choices.</div>
        <div style={{ fontSize: 77, fontWeight: 700, color: emerald }}>Lower AI costs.</div>
        <div style={{ fontSize: 30, color: muted, marginTop: 24 }}>
          Compare models and estimate savings for your workloads.
        </div>
      </div>
    </Frame>,
    { ...socialImageSize, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
