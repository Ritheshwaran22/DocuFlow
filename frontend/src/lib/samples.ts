import type { ExtractedDocument } from "./types";

export interface SamplePreviewItem {
  id: "invoice" | "resume" | "contract";
  label: string;
  filename: string;
  data: ExtractedDocument;
}

export const SAMPLE_PREVIEWS: SamplePreviewItem[] = [
  {
    id: "invoice",
    label: "Invoice",
    filename: "acme-cloud-invoice-dec.pdf",
    data: {
      document_type: "Invoice",
      title_or_vendor: "Acme Cloud Systems",
      date: "2026-12-01",
      total_or_key_metric: "$4,280.00 USD",
      summary:
        "Monthly infrastructure invoice covering compute clusters, managed database replicas, and encrypted object storage for December 2026. Payment due net-30.",
      entities: [
        "Acme Cloud Systems",
        "INV-2026-4419",
        "Net 30",
        "USD",
        "Northwind Corp",
        "us-east-1",
      ],
    },
  },
  {
    id: "resume",
    label: "Resume",
    filename: "product-engineer-cv.pdf",
    data: {
      document_type: "Resume",
      title_or_vendor: "Maya Krishnan",
      date: "2026-11-18",
      total_or_key_metric: "6+ Years Experience",
      summary:
        "Full-stack product engineer specializing in TypeScript, Python APIs, and applied AI workflows. Led search and document automation launches serving enterprise finance teams.",
      entities: [
        "Maya Krishnan",
        "TypeScript",
        "Python",
        "Next.js",
        "FastAPI",
        "AWS",
        "B.Tech Computer Science",
      ],
    },
  },
  {
    id: "contract",
    label: "Contract",
    filename: "annual-msa-agreement.pdf",
    data: {
      document_type: "Contract",
      title_or_vendor: "Brightline Legal × Helios Labs",
      date: "2026-10-15",
      total_or_key_metric: "12-Month Term",
      summary:
        "Master Services Agreement defining software licensing scope, 99.9% uptime SLA commitments, data confidentiality terms, and annual auto-renewal notice periods.",
      entities: [
        "Brightline Legal",
        "Helios Labs",
        "MSA-2026-089",
        "99.9% SLA",
        "30-Day Notice",
        "Delaware",
      ],
    },
  },
];
