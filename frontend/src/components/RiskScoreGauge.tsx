"use client";

import { ShieldCheck, ShieldWarning, WarningOctagon } from "@phosphor-icons/react";
import type { RiskLevel } from "@/lib/types";

interface RiskScoreGaugeProps {
  score: number;
  level: RiskLevel;
}

export function getRiskPalette(level: RiskLevel) {
  if (level === "HIGH") {
    return {
      bg: "var(--status-failed-bg)",
      fg: "var(--status-failed-fg)",
      border: "var(--status-failed-border)",
      stroke: "var(--risk-high-stroke)",
      label: "HIGH RISK",
      Icon: WarningOctagon,
    };
  }
  if (level === "MEDIUM") {
    return {
      bg: "var(--risk-medium-bg)",
      fg: "var(--risk-medium-fg)",
      border: "var(--risk-medium-border)",
      stroke: "var(--risk-medium-stroke)",
      label: "MEDIUM RISK",
      Icon: ShieldWarning,
    };
  }
  return {
    bg: "var(--status-completed-bg)",
    fg: "var(--status-completed-fg)",
    border: "var(--status-completed-border)",
    stroke: "var(--risk-low-stroke)",
    label: "LOW RISK",
    Icon: ShieldCheck,
  };
}

export function RiskBadge({ level }: { level: RiskLevel }) {
  const palette = getRiskPalette(level);
  const { Icon } = palette;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide"
      style={{
        backgroundColor: palette.bg,
        color: palette.fg,
        borderColor: palette.border,
      }}
    >
      <Icon size={13} weight="fill" aria-hidden="true" />
      <span>{palette.label}</span>
    </span>
  );
}

export function RiskScoreGauge({ score, level }: RiskScoreGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const palette = getRiskPalette(level);

  // Semicircular arc geometry (radius = 44, center = (56, 54))
  const radius = 44;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div className="flex flex-col items-center gap-1.5 shrink-0">
      <div className="relative h-[68px] w-[112px]">
        <svg
          role="img"
          aria-label={`Risk score ${clamped} out of 100, ${palette.label}`}
          viewBox="0 0 112 64"
          className="h-full w-full overflow-visible"
        >
          <path
            d="M 12 54 A 44 44 0 0 1 100 54"
            fill="none"
            stroke="var(--surface-inset)"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M 12 54 A 44 44 0 0 1 100 54"
            fill="none"
            stroke={palette.stroke}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: "stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1)" }}
          />
        </svg>
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center leading-none">
          <span
            className="font-mono text-2xl font-semibold tracking-tight tabular-nums"
            style={{ color: "var(--text)" }}
          >
            {clamped}
          </span>
          <span className="font-mono text-[10px]" style={{ color: "var(--text-soft)" }}>
            / 100
          </span>
        </div>
      </div>
      <RiskBadge level={level} />
    </div>
  );
}
