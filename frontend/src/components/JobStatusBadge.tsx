"use client";

import { CheckCircle, CircleNotch, WarningCircle } from "@phosphor-icons/react";
import type { JobStatus } from "@/lib/types";

interface JobStatusBadgeProps {
  status: JobStatus;
}

const STATUS_STYLES: Record<
  JobStatus,
  {
    bg: string;
    fg: string;
    border: string;
    label: string;
  }
> = {
  PROCESSING: {
    bg: "var(--status-processing-bg)",
    fg: "var(--status-processing-fg)",
    border: "var(--status-processing-border)",
    label: "Processing",
  },
  COMPLETED: {
    bg: "var(--status-completed-bg)",
    fg: "var(--status-completed-fg)",
    border: "var(--status-completed-border)",
    label: "Completed",
  },
  FAILED: {
    bg: "var(--status-failed-bg)",
    fg: "var(--status-failed-fg)",
    border: "var(--status-failed-border)",
    label: "Failed",
  },
};

export function JobStatusBadge({ status }: JobStatusBadgeProps) {
  const style = STATUS_STYLES[status];

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide"
      style={{
        backgroundColor: style.bg,
        color: style.fg,
        borderColor: style.border,
      }}
    >
      {status === "PROCESSING" && (
        <CircleNotch
          size={13}
          weight="bold"
          className="animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
      )}
      {status === "COMPLETED" && (
        <CheckCircle size={13} weight="fill" aria-hidden="true" />
      )}
      {status === "FAILED" && (
        <WarningCircle size={13} weight="fill" aria-hidden="true" />
      )}
      <span>{style.label}</span>
    </span>
  );
}
