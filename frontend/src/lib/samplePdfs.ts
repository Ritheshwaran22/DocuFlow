export type SamplePdfId = "invoice" | "resume" | "contract";

interface PdfLine {
  text: string;
  font?: "regular" | "bold";
  size?: number;
  gapAfter?: number;
}

export interface SamplePdfSpec {
  id: SamplePdfId;
  label: string;
  filename: string;
  lines: PdfLine[];
}

function escapePdfString(value: string): string {
  // Strip non-ASCII characters so standard Type1 Helvetica/WinAnsi streams always parse cleanly.
  const ascii = value.replace(/[^\x20-\x7E]/g, " ");
  return ascii.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

function buildMultiLinePdf(lines: PdfLine[]): Uint8Array {
  const encoder = new TextEncoder();
  const commands: string[] = [];

  // Subtle top header rule for crisp visual presentation in embedded PDF viewers.
  commands.push("0.04 0.47 0.34 RG 2 w 54 756 m 558 756 l S");

  let cursorY = 730;
  for (const line of lines) {
    const size = line.size ?? 10.5;
    const fontKey = line.font === "bold" ? "F2" : "F1";
    if (line.text.trim().length > 0 && cursorY >= 48) {
      commands.push("BT");
      commands.push("0.09 0.09 0.11 rg");
      commands.push(`/${fontKey} ${size} Tf`);
      commands.push(`54 ${cursorY.toFixed(1)} Td`);
      commands.push(`(${escapePdfString(line.text)}) Tj`);
      commands.push("ET");
    }
    cursorY -= line.gapAfter ?? Math.round(size * 1.55);
  }

  const streamText = `${commands.join("\n")}\n`;
  const streamBytes = encoder.encode(streamText);

  const objectParts: Uint8Array[] = [
    encoder.encode("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"),
    encoder.encode("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"),
    encoder.encode(
      "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] " +
        "/Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n"
    ),
    encoder.encode("4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"),
    encoder.encode("5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n"),
    concatBytes([
      encoder.encode(`6 0 obj\n<< /Length ${streamBytes.byteLength} >>\nstream\n`),
      streamBytes,
      encoder.encode("endstream\nendobj\n"),
    ]),
  ];

  const header = encoder.encode("%PDF-1.4\n");
  const offsets: number[] = [0];
  let runningOffset = header.byteLength;
  for (const part of objectParts) {
    offsets.push(runningOffset);
    runningOffset += part.byteLength;
  }

  const xrefLines = [
    `xref\n0 ${offsets.length}\n`,
    "0000000000 65535 f \n",
    ...offsets.slice(1).map((pos) => `${String(pos).padStart(10, "0")} 00000 n \n`),
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${runningOffset}\n%%EOF\n`,
  ];

  return concatBytes([header, ...objectParts, encoder.encode(xrefLines.join(""))]);
}

export const SAMPLE_PDF_SPECS: SamplePdfSpec[] = [
  {
    id: "invoice",
    label: "Sample Invoice",
    filename: "sample-invoice-acme-cloud.pdf",
    lines: [
      { text: "INVOICE", font: "bold", size: 20, gapAfter: 24 },
      { text: "Acme Cloud Systems Inc.", font: "bold", size: 13, gapAfter: 16 },
      { text: "450 Mission Street, Suite 1400, San Francisco, CA 94105", size: 10, gapAfter: 14 },
      { text: "billing@acmecloud.example  |  Tax ID: US-94-3829104", size: 10, gapAfter: 26 },
      { text: "Invoice Number: INV-2026-8841", font: "bold", size: 11, gapAfter: 16 },
      { text: "Issue Date: 2026-12-18", size: 10.5, gapAfter: 15 },
      { text: "Due Date: 2027-01-17 (Net 30)", size: 10.5, gapAfter: 24 },
      { text: "Bill To:", font: "bold", size: 11, gapAfter: 15 },
      { text: "Northwind Logistics Corp.", size: 10.5, gapAfter: 14 },
      { text: "Attn: Accounts Payable, 1200 Congress Ave, Austin, TX 78701", size: 10.5, gapAfter: 28 },
      { text: "Description                                  Qty    Unit Price     Amount", font: "bold", size: 10, gapAfter: 18 },
      { text: "Production Compute Cluster (us-east-1)        1     $2,400.00   $2,400.00", size: 10, gapAfter: 16 },
      { text: "Managed PostgreSQL HA Replica                 1       $980.00     $980.00", size: 10, gapAfter: 16 },
      { text: "Encrypted Object Storage (18 TB)             18        $25.00     $450.00", size: 10, gapAfter: 16 },
      { text: "Priority Support & SLA Package                1       $450.00     $450.00", size: 10, gapAfter: 28 },
      { text: "Subtotal: $4,280.00 USD", size: 11, gapAfter: 16 },
      { text: "Tax (0% Cloud SaaS Exempt): $0.00 USD", size: 10.5, gapAfter: 18 },
      { text: "TOTAL DUE: $4,280.00 USD", font: "bold", size: 14, gapAfter: 28 },
      { text: "Payment Terms: Wire or ACH transfer within 30 calendar days.", size: 10, gapAfter: 14 },
      { text: "Thank you for your business with Acme Cloud Systems.", size: 10, gapAfter: 14 },
    ],
  },
  {
    id: "resume",
    label: "Sample Tech Resume",
    filename: "sample-resume-maya-krishnan.pdf",
    lines: [
      { text: "MAYA KRISHNAN", font: "bold", size: 20, gapAfter: 20 },
      { text: "Senior Full-Stack & Applied AI Engineer", font: "bold", size: 12, gapAfter: 16 },
      { text: "Bengaluru, India  |  maya.krishnan@example.com  |  github.com/mayakrishnan", size: 10, gapAfter: 26 },
      { text: "SUMMARY", font: "bold", size: 11.5, gapAfter: 16 },
      { text: "Product-focused software engineer with 6+ years building TypeScript web platforms,", size: 10.5, gapAfter: 15 },
      { text: "Python APIs, and event-driven AI extraction pipelines on AWS for finance teams.", size: 10.5, gapAfter: 24 },
      { text: "EXPERIENCE", font: "bold", size: 11.5, gapAfter: 16 },
      { text: "Staff Software Engineer - Meridian Cloud Technologies (2023 - Present)", font: "bold", size: 10.5, gapAfter: 15 },
      { text: "- Architected serverless document ingestion handling 1.2M PDFs per month on S3/Lambda.", size: 10, gapAfter: 14 },
      { text: "- Built real-time Next.js dashboard reducing analyst review time by 64 percent.", size: 10, gapAfter: 20 },
      { text: "Software Engineer - FinSight Analytics (2020 - 2023)", font: "bold", size: 10.5, gapAfter: 15 },
      { text: "- Developed FastAPI microservices and PostgreSQL indexing pipelines for audit search.", size: 10, gapAfter: 14 },
      { text: "- Led SOC 2 automation and CI/CD test coverage using pytest and GitHub Actions.", size: 10, gapAfter: 24 },
      { text: "EDUCATION", font: "bold", size: 11.5, gapAfter: 16 },
      { text: "B.Tech in Computer Science & Engineering - NIT Tiruchirappalli (2016 - 2020)", size: 10.5, gapAfter: 15 },
      { text: "Academic Standing: CGPA 9.1 / 10.0 (First Class with Distinction)", font: "bold", size: 10.5, gapAfter: 24 },
      { text: "TECHNICAL SKILLS", font: "bold", size: 11.5, gapAfter: 16 },
      { text: "Python, TypeScript, Next.js, React, FastAPI, AWS Lambda, DynamoDB, S3, Docker, PyTorch", size: 10, gapAfter: 24 },
      { text: "CERTIFICATIONS", font: "bold", size: 11.5, gapAfter: 16 },
      { text: "AWS Certified Solutions Architect - Associate  |  Date Updated: 2026-11-18", size: 10, gapAfter: 14 },
    ],
  },
  {
    id: "contract",
    label: "Sample Service Contract",
    filename: "sample-contract-helios-msa.pdf",
    lines: [
      { text: "MASTER SERVICES AGREEMENT", font: "bold", size: 19, gapAfter: 24 },
      { text: "Agreement Reference: MSA-2026-114", font: "bold", size: 11, gapAfter: 15 },
      { text: "Effective Date: 2026-12-01", size: 10.5, gapAfter: 24 },
      { text: "BETWEEN:", font: "bold", size: 11, gapAfter: 15 },
      { text: "Provider: Brightline Systems LLC, 800 Market Street, Wilmington, DE 19801", size: 10.5, gapAfter: 15 },
      { text: "Client: Helios Analytics Corp., 2100 Ross Avenue, Dallas, TX 75201", size: 10.5, gapAfter: 24 },
      { text: "1. SCOPE OF SERVICES", font: "bold", size: 11.5, gapAfter: 15 },
      { text: "Provider agrees to deliver managed cloud document processing software, API access,", size: 10.5, gapAfter: 14 },
      { text: "and enterprise technical support with a 99.9 percent monthly uptime SLA.", size: 10.5, gapAfter: 22 },
      { text: "2. TERM AND FEES", font: "bold", size: 11.5, gapAfter: 15 },
      { text: "Initial Term: 12 months commencing on December 1, 2026.", size: 10.5, gapAfter: 14 },
      { text: "Total Annual Contract Value: $48,000.00 USD (billed quarterly in advance).", font: "bold", size: 10.5, gapAfter: 22 },
      { text: "3. DATA PROTECTION AND CONFIDENTIALITY", font: "bold", size: 11.5, gapAfter: 15 },
      { text: "All uploaded customer documents remain the sole property of Client and are processed", size: 10.5, gapAfter: 14 },
      { text: "exclusively to perform requested extractions. Data is encrypted at rest and in transit.", size: 10.5, gapAfter: 22 },
      { text: "4. TERMINATION AND RENEWAL", font: "bold", size: 11.5, gapAfter: 15 },
      { text: "Either party may terminate prior to annual renewal with 30 days written notice.", size: 10.5, gapAfter: 14 },
      { text: "Governing Law: State of Delaware, United States.", size: 10.5, gapAfter: 26 },
      { text: "Authorized Signatures: Elena Vance (Brightline Systems)  |  David Park (Helios Analytics)", font: "bold", size: 10, gapAfter: 14 },
    ],
  },
];

export function createSamplePdfFile(id: SamplePdfId): File {
  const spec = SAMPLE_PDF_SPECS.find((item) => item.id === id) ?? SAMPLE_PDF_SPECS[0];
  const bytes = buildMultiLinePdf(spec.lines);
  return new File([bytes.slice()], spec.filename, {
    type: "application/pdf",
    lastModified: Date.now(),
  });
}
