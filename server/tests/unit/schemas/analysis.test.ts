import { randomUUID } from "node:crypto";
import { AnalysisResult, analysisResultSchema } from "../../../src/schemas/analysis";

const comparison = (): AnalysisResult => ({
  fitLabel: "good",
  summary: "Your project work shows most of the core skills.",
  requirements: [
    {
      requirement: "React",
      postingExcerpt: "Experience with React",
      assessment: "demonstrated",
      explanation: "Listed in the Campus Inventory Tracker's technologies.",
      resumeEvidence: [{ section: "projects", itemId: randomUUID(), field: "technologies", quote: "React" }],
    },
    {
      requirement: "Automated testing",
      postingExcerpt: "Familiarity with automated testing",
      assessment: "missing",
      explanation: "No automated testing experience appears in the saved resume.",
      resumeEvidence: [],
    },
    {
      requirement: "Work authorization",
      postingExcerpt: "Must be authorized to work in the US",
      assessment: "unverified",
      explanation: "The resume does not establish whether this requirement is met.",
      resumeEvidence: [],
    },
  ],
});

describe("analysisResultSchema", () => {
  it("accepts a comparison and an insufficient-evidence result with no requirements", () => {
    expect(analysisResultSchema.safeParse(comparison()).success).toBe(true);
    const insufficient = { fitLabel: "insufficient_evidence", summary: "", requirements: [] };
    expect(analysisResultSchema.safeParse(insufficient).success).toBe(true);
  });

  it("requires resume evidence for a demonstrated requirement", () => {
    const result = comparison();
    result.requirements[0]!.resumeEvidence = [];
    expect(analysisResultSchema.safeParse(result).success).toBe(false);
  });

  it("requires evidence to name its item, an explanation, and requirements behind a fit label", () => {
    const noItem = comparison();
    delete noItem.requirements[0]!.resumeEvidence[0]!.itemId;
    expect(analysisResultSchema.safeParse(noItem).success).toBe(false);
    const contact = comparison();
    contact.requirements[0]!.resumeEvidence = [{ section: "contact", field: "location", quote: "Baltimore, MD" }];
    expect(analysisResultSchema.safeParse(contact).success).toBe(true);
    const noExplanation = comparison();
    noExplanation.requirements[1]!.explanation = "";
    expect(analysisResultSchema.safeParse(noExplanation).success).toBe(false);
    expect(analysisResultSchema.safeParse({ fitLabel: "strong", summary: "", requirements: [] }).success).toBe(false);
  });

  it("rejects an unknown fit label, assessment, or resume section", () => {
    expect(analysisResultSchema.safeParse({ ...comparison(), fitLabel: "great" }).success).toBe(false);
    const result = comparison();
    result.requirements[1]!.assessment = "maybe" as never;
    expect(analysisResultSchema.safeParse(result).success).toBe(false);
    const evidence = comparison();
    evidence.requirements[0]!.resumeEvidence[0]!.section = "hobbies" as never;
    expect(analysisResultSchema.safeParse(evidence).success).toBe(false);
  });
});
