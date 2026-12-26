import type { ContractAuditReport } from "./types";

export interface SamplePreviewItem {
  id: "offer" | "nda" | "vendor";
  label: string;
  filename: string;
  data: ContractAuditReport;
}

export const SAMPLE_PREVIEWS: SamplePreviewItem[] = [
  {
    id: "offer",
    label: "Startup Offer Letter",
    filename: "sample-startup-offer-letter.pdf",
    data: {
      document_type: "Employment Offer Letter",
      parties_involved: ["Northstar AI Labs Inc.", "Priya Nair"],
      effective_date_or_duration: "Starts 2027-01-18 · At-will",
      risk_level: "HIGH",
      risk_score: 82,
      executive_summary:
        "Competitive cash and equity package, but several clauses heavily favor the employer: an 18-month worldwide non-compete, off-hours IP capture with no prior-inventions carve-out, a 100% 24-month bonus clawback, and a 90-day vs. 0-day notice imbalance.",
      red_flags: [
        {
          clause_title: "18-Month Global Non-Compete",
          severity: "HIGH",
          explanation:
            "Restricts joining or advising any AI, cloud, or software company worldwide for 18 months post-exit without paid garden leave.",
          negotiation_tip:
            "Ask to strike the non-compete entirely or narrow it to named direct competitors for 6 months with full base salary continuation.",
        },
        {
          clause_title: "Off-Hours IP Assignment Overreach",
          severity: "HIGH",
          explanation:
            "Captures open-source work and personal projects created off-hours on personal devices without permitting a prior-inventions exclusion list.",
          negotiation_tip:
            "Add a standard prior-inventions schedule and exclude unrelated work created off company time and equipment.",
        },
        {
          clause_title: "24-Month Gross Bonus Clawback",
          severity: "MEDIUM",
          explanation:
            "Triggers 100% repayment of the gross $20,000 signing bonus—even if terminated involuntarily—within just 15 days.",
          negotiation_tip:
            "Limit repayment strictly to voluntary resignation or termination for cause, prorated monthly over 12 months on a net-of-tax basis.",
        },
      ],
      key_obligations: [
        "Give 90 days written notice before voluntary resignation.",
        "Sign mandatory individual arbitration waiver before start date.",
        "Complete 1-year cliff before initial 25% option vesting.",
      ],
    },
  },
  {
    id: "nda",
    label: "Freelance NDA",
    filename: "sample-freelance-nda.pdf",
    data: {
      document_type: "Freelance NDA",
      parties_involved: ["Meridian Media Group LLC", "Jordan Lee"],
      effective_date_or_duration: "Effective 2026-12-20 · Perpetual",
      risk_level: "HIGH",
      risk_score: 74,
      executive_summary:
        "One-sided confidentiality agreement containing perpetual non-disclosure obligations, a $50,000 per-incident liquidated damages penalty, personal device audit rights, and a complete ban on portfolio references.",
      red_flags: [
        {
          clause_title: "$50,000 Liquidated Damages Penalty",
          severity: "HIGH",
          explanation:
            "Imposes an automatic $50,000 charge per alleged breach without requiring proof of actual financial loss.",
          negotiation_tip:
            "Remove liquidated damages and tie any recovery to actual, directly proven damages with a reasonable liability cap.",
        },
        {
          clause_title: "Personal Laptop Audit Rights",
          severity: "MEDIUM",
          explanation:
            "Grants the client permission to inspect your personal laptop at your expense on 48 hours notice.",
          negotiation_tip:
            "Replace physical device audits with a written certificate of destruction confirming deletion of client files.",
        },
      ],
      key_obligations: [
        "Delete all backups and certify destruction within 24 hours of termination.",
        "Obtain written board approval before citing the client in a portfolio.",
      ],
    },
  },
  {
    id: "vendor",
    label: "Vendor Contract",
    filename: "sample-vendor-contract.pdf",
    data: {
      document_type: "Vendor Contract",
      parties_involved: ["CloudForge Software Corp.", "Brightline Retail Inc."],
      effective_date_or_duration: "24-month term · Auto-renews",
      risk_level: "MEDIUM",
      risk_score: 64,
      executive_summary:
        "Standard enterprise MSA tilted toward the vendor via a 120-day certified-mail cancellation window, asymmetric liability cap ($5,000 vendor vs. uncapped customer), and broad data reuse permissions.",
      red_flags: [
        {
          clause_title: "120-Day Auto-Renewal Cancellation Trap",
          severity: "MEDIUM",
          explanation:
            "Locks the customer into another 24-month $120,000 commitment unless canceled by certified mail four months before renewal.",
          negotiation_tip:
            "Reduce notice to 30 days via email or switch renewal to affirmative opt-in rather than automatic 24-month lock-in.",
        },
        {
          clause_title: "Asymmetric Liability Cap",
          severity: "HIGH",
          explanation:
            "Caps vendor liability at 1 month of fees ($5,000) while leaving customer liability and indemnification completely uncapped.",
          negotiation_tip:
            "Make the liability cap mutual at 12 months of fees paid, with carve-outs only for confidentiality breaches and willful misconduct.",
        },
      ],
      key_obligations: [
        "Submit cancellation by certified mail at least 120 days before term end.",
        "Pay invoices on time to avoid 2.5% monthly late interest and $500 fees.",
      ],
    },
  },
];
