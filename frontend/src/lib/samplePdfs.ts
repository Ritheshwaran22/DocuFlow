export type SamplePdfId = "offer" | "nda" | "vendor";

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

  commands.push("0.04 0.47 0.34 RG 2 w 54 756 m 558 756 l S");

  let cursorY = 730;
  for (const line of lines) {
    const size = line.size ?? 10.2;
    const fontKey = line.font === "bold" ? "F2" : "F1";
    if (line.text.trim().length > 0 && cursorY >= 46) {
      commands.push("BT");
      commands.push("0.09 0.09 0.11 rg");
      commands.push(`/${fontKey} ${size} Tf`);
      commands.push(`54 ${cursorY.toFixed(1)} Td`);
      commands.push(`(${escapePdfString(line.text)}) Tj`);
      commands.push("ET");
    }
    cursorY -= line.gapAfter ?? Math.round(size * 1.52);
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
    id: "offer",
    label: "Sample Startup Offer Letter",
    filename: "sample-startup-offer-letter.pdf",
    lines: [
      { text: "EMPLOYMENT OFFER LETTER", font: "bold", size: 19, gapAfter: 24 },
      { text: "Northstar AI Labs Inc.  |  San Francisco, CA", font: "bold", size: 12, gapAfter: 16 },
      { text: "Candidate: Priya Nair  |  Role: Senior ML Platform Engineer", size: 10.5, gapAfter: 14 },
      { text: "Effective Start Date: 2027-01-18  |  Employment Type: At-Will", size: 10.5, gapAfter: 24 },
      { text: "1. COMPENSATION & SIGNING BONUS CLAWBACK", font: "bold", size: 11, gapAfter: 15 },
      { text: "Base salary is $165,000/year with 0.25% stock options vesting over 4 years (1-year cliff).", size: 10, gapAfter: 14 },
      { text: "A $20,000 signing bonus is payable on day 30. If Employee resigns or is terminated for any", size: 10, gapAfter: 13 },
      { text: "reason within 24 months, Employee must repay 100% of the gross bonus within 15 days.", size: 10, gapAfter: 22 },
      { text: "2. INTELLECTUAL PROPERTY ASSIGNMENT", font: "bold", size: 11, gapAfter: 15 },
      { text: "Employee irrevocably assigns to Company all inventions, code, research, and open-source", size: 10, gapAfter: 13 },
      { text: "contributions created during employment, including work done off-hours on personal devices,", size: 10, gapAfter: 13 },
      { text: "whether or not related to Company's current business. No prior-inventions schedule applies.", size: 10, gapAfter: 22 },
      { text: "3. NON-COMPETE & NON-SOLICITATION", font: "bold", size: 11, gapAfter: 15 },
      { text: "For 18 months after separation, Employee shall not join, advise, or build any software, AI,", size: 10, gapAfter: 13 },
      { text: "or cloud analytics company worldwide, without paid garden leave or geographic limitation.", size: 10, gapAfter: 22 },
      { text: "4. NOTICE PERIOD & TERMINATION", font: "bold", size: 11, gapAfter: 15 },
      { text: "Employee must provide 90 days written notice before resigning. Company may terminate", size: 10, gapAfter: 13 },
      { text: "employment immediately without notice or severance pay at its sole discretion.", size: 10, gapAfter: 22 },
      { text: "5. MANDATORY ARBITRATION & GOVERNING LAW", font: "bold", size: 11, gapAfter: 15 },
      { text: "All disputes are subject to binding individual arbitration in Delaware. Class actions waived.", size: 10, gapAfter: 22 },
      { text: "Offer expires 2027-01-05. Signed: Elena Vance, VP Engineering (Northstar AI Labs Inc.)", font: "bold", size: 9.8, gapAfter: 14 },
    ],
  },
  {
    id: "nda",
    label: "Sample Freelance NDA",
    filename: "sample-freelance-nda.pdf",
    lines: [
      { text: "NON-DISCLOSURE & CONFIDENTIALITY AGREEMENT", font: "bold", size: 17, gapAfter: 24 },
      { text: "Effective Date: 2026-12-20  |  Term: Perpetual Obligations", font: "bold", size: 10.5, gapAfter: 16 },
      { text: "Disclosing Party: Meridian Media Group LLC (New York, NY)", size: 10.5, gapAfter: 14 },
      { text: "Receiving Party: Jordan Lee, Independent Design Consultant", size: 10.5, gapAfter: 24 },
      { text: "1. BROAD CONFIDENTIAL INFORMATION DEFINITION", font: "bold", size: 11, gapAfter: 15 },
      { text: "Confidential Information includes all oral, visual, or written material shared by Meridian,", size: 10, gapAfter: 13 },
      { text: "whether marked confidential or not, including general industry ideas and public mockups.", size: 10, gapAfter: 22 },
      { text: "2. PERPETUAL NON-DISCLOSURE & PORTFOLIO BAN", font: "bold", size: 11, gapAfter: 15 },
      { text: "Consultant's confidentiality obligations survive indefinitely (perpetually) with no expiration.", size: 10, gapAfter: 13 },
      { text: "Consultant may never reference Meridian's name, project screenshots, or anonymized metrics in", size: 10, gapAfter: 13 },
      { text: "any personal portfolio, resume, or case study without written board approval.", size: 10, gapAfter: 22 },
      { text: "3. LIQUIDATED DAMAGES & ONE-WAY INDEMNITY", font: "bold", size: 11, gapAfter: 15 },
      { text: "Any alleged breach triggers automatic liquidated damages of $50,000 per incident regardless", size: 10, gapAfter: 13 },
      { text: "of proven harm. Consultant shall indemnify Meridian for all legal fees and indirect damages.", size: 10, gapAfter: 22 },
      { text: "4. RETURN OF MATERIALS & AUDIT RIGHTS", font: "bold", size: 11, gapAfter: 15 },
      { text: "Within 24 hours of termination, Consultant must delete all backups and certify destruction.", size: 10, gapAfter: 13 },
      { text: "Meridian may inspect Consultant's personal laptop upon 48 hours notice at Consultant's cost.", size: 10, gapAfter: 22 },
      { text: "5. DISPUTE VENUE", font: "bold", size: 11, gapAfter: 15 },
      { text: "Exclusive venue: state or federal courts in New York County. Only Meridian may seek injunctions.", size: 10, gapAfter: 22 },
      { text: "Prepared by Meridian Legal Ops - Reference: NDA-2026-409", font: "bold", size: 9.8, gapAfter: 14 },
    ],
  },
  {
    id: "vendor",
    label: "Sample Vendor Contract",
    filename: "sample-vendor-contract.pdf",
    lines: [
      { text: "ENTERPRISE VENDOR MASTER SERVICES AGREEMENT", font: "bold", size: 16.5, gapAfter: 24 },
      { text: "Agreement ID: MSA-2026-908  |  Effective Date: 2027-01-01", font: "bold", size: 10.5, gapAfter: 16 },
      { text: "Vendor: CloudForge Software Corp.  |  Customer: Brightline Retail Inc.", size: 10.5, gapAfter: 24 },
      { text: "1. TERM & AUTOMATIC RENEWAL TRAP", font: "bold", size: 11, gapAfter: 15 },
      { text: "Initial Term is 24 months at $60,000/year. Agreement automatically renews for successive", size: 10, gapAfter: 13 },
      { text: "24-month periods unless Customer sends certified mail cancellation at least 120 days prior.", size: 10, gapAfter: 22 },
      { text: "2. UNILATERAL PRICING & LATE FEES", font: "bold", size: 11, gapAfter: 15 },
      { text: "Vendor may increase renewal or usage fees by up to 25% upon 15 days email notice.", size: 10, gapAfter: 13 },
      { text: "Unpaid invoices accrue 2.5% monthly interest plus $500 administrative collection fees.", size: 10, gapAfter: 22 },
      { text: "3. ASYMMETRIC LIABILITY CAP", font: "bold", size: 11, gapAfter: 15 },
      { text: "Vendor's total liability for service outages, data loss, or breach is capped at 1 month of fees", size: 10, gapAfter: 13 },
      { text: "($5,000). Customer's liability and indemnification obligations remain completely uncapped.", size: 10, gapAfter: 22 },
      { text: "4. EARLY TERMINATION PENALTY", font: "bold", size: 11, gapAfter: 15 },
      { text: "If Customer terminates early for convenience, 100% of remaining contract fees become due", size: 10, gapAfter: 13 },
      { text: "immediately. No SLA credits or refunds apply for downtime under 12 consecutive hours.", size: 10, gapAfter: 22 },
      { text: "5. CUSTOMER DATA & MODEL TRAINING RIGHTS", font: "bold", size: 11, gapAfter: 15 },
      { text: "Customer grants Vendor a perpetual, royalty-free license to retain and reuse aggregated", size: 10, gapAfter: 13 },
      { text: "transaction records and feedback to train Vendor's commercial analytics products.", size: 10, gapAfter: 22 },
      { text: "Authorized Signers: David Park (CloudForge)  |  Sarah Chen (Brightline Retail)", font: "bold", size: 9.8, gapAfter: 14 },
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
