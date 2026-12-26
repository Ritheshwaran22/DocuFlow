"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "@phosphor-icons/react";

export type LegalDocKind = "privacy" | "terms";

interface LegalModalProps {
  kind: LegalDocKind | null;
  onClose: () => void;
}

export function LegalModal({ kind, onClose }: LegalModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (kind && !dialog.open) {
      dialog.showModal();
    } else if (!kind && dialog.open) {
      dialog.close();
    }
  }, [kind]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event);
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, []);

  const isPrivacy = kind === "privacy";

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={onClose}
      className="legal-dialog"
    >
      {kind && (
        <div className="flex max-h-[85dvh] flex-col">
          <div
            className="flex items-center justify-between gap-4 border-b px-6 py-4"
            style={{ borderColor: "var(--border)" }}
          >
            <h1 id={titleId} className="text-lg font-semibold tracking-tight">
              {isPrivacy ? "Privacy Policy" : "Terms of Service"}
            </h1>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label={`Close ${isPrivacy ? "Privacy Policy" : "Terms of Service"}`}
              autoFocus
              className="inline-flex min-h-[2.25rem] min-w-[2.25rem] items-center justify-center rounded-lg border transition-transform active:scale-[0.97]"
              style={{
                backgroundColor: "var(--surface-subtle)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              <X size={16} weight="bold" aria-hidden="true" />
            </button>
          </div>

          <div
            className="space-y-4 overflow-y-auto px-6 py-5 text-sm leading-relaxed"
            style={{ color: "var(--text-muted)" }}
          >
            {isPrivacy ? (
              <>
                <p>
                  <strong style={{ color: "var(--text)" }}>Temporary Processing Only.</strong>{" "}
                  Uploaded PDF documents are processed temporarily for the sole purpose of
                  extracting structured fields such as titles, dates, totals, summaries, and
                  key entities.
                </p>
                <p>
                  <strong style={{ color: "var(--text)" }}>No Selling or Sharing.</strong>{" "}
                  DocuFlow never sells, rents, or shares your uploaded documents or extracted
                  data with advertisers or unrelated third parties.
                </p>
                <p>
                  <strong style={{ color: "var(--text)" }}>Local Session History.</strong>{" "}
                  Recent extraction previews are stored strictly inside your own browser&rsquo;s
                  local storage and can be cleared at any time with one click.
                </p>
                <p>
                  <strong style={{ color: "var(--text)" }}>Document Sensitivity.</strong>{" "}
                  Please upload only documents you are authorized to process and avoid submitting
                  passwords, payment card security codes, or other regulated secrets unless your
                  organization has approved this deployment.
                </p>
              </>
            ) : (
              <>
                <p>
                  <strong style={{ color: "var(--text)" }}>Acceptable Use.</strong>{" "}
                  Use DocuFlow only for lawful PDF extraction on documents you own or have
                  permission to process. Do not attempt to upload malicious files or disrupt the
                  service.
                </p>
                <p>
                  <strong style={{ color: "var(--text)" }}>Your Content.</strong>{" "}
                  You retain full ownership of the documents you upload and the extracted results.
                  Uploaded PDFs are handled solely to fulfill your extraction request and are not
                  sold or shared.
                </p>
                <p>
                  <strong style={{ color: "var(--text)" }}>Not Legal Advice.</strong>{" "}
                  DocuFlow provides automated AI risk triage for informational review only and
                  does not constitute formal legal advice. Always consult a qualified attorney
                  before signing high-stakes agreements or disputing contract terms.
                </p>
              </>
            )}
          </div>

          <div
            className="flex justify-end border-t px-6 py-3.5"
            style={{ borderColor: "var(--border)" }}
          >
            <form method="dialog">
              <button
                type="submit"
                className="btn-primary inline-flex min-h-[2.375rem] items-center justify-center rounded-lg px-4 py-1.5 text-sm font-semibold"
              >
                Close
              </button>
            </form>
          </div>
        </div>
      )}
    </dialog>
  );
}
