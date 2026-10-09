import { ChartColumn } from "lucide-react";
import { Panel } from "../../ui/Panel";
import { EmptyState } from "../../ui/Status";

// Picking a job and comparing it with the resume come in E6.
export function AnalyzerPanel() {
  return (
    <Panel
      title="Resume analyzer"
      description="Your resume, compared with a job"
      icon={<ChartColumn aria-hidden className="size-5 text-brand" />}
    >
      <EmptyState
        title="Pick a job to compare"
        description="Choose an opening to see which of its requirements your resume shows."
      />
    </Panel>
  );
}
