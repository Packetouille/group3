import { Download } from "lucide-react";
import { createPortal } from "react-dom";
import { page, useOnePage } from "../../../hooks/useOnePage";
import { usePrintResume } from "../../../hooks/usePrintResume";
import type { ResumePreview, Template } from "../../../hooks/useResumePreview";
import { formatWhen } from "../../../utils/format";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { ErrorState } from "../../ui/ErrorState";
import { Notice } from "../../ui/Notice";
import { EmptyState, LoadingLines } from "../../ui/Status";
import { ResumeSheet } from "./ResumeSheet";

const templates: { value: Template; label: string; rule: string }[] = [
  { value: "classic", label: "Classic", rule: "bg-ink" },
  { value: "modern", label: "Modern", rule: "bg-brand" },
];

interface ExportDialogProps {
  preview: ResumePreview;
}

// The saved resume as it will look on paper, in the template the person picks (design 05).
export function ExportDialog({ preview }: ExportDialogProps) {
  const { ref, template, setTemplate, saving, savedAt, printed, loadError } = preview;
  const { frameRef, sheetRef, size, fits, height, scale } = useOnePage(printed, template);
  const print = usePrintResume(printed?.contact.fullName);
  const ready = Boolean(printed) && !saving && fits;
  return (
    <Dialog
      ref={ref}
      wide
      eyebrow="Your experience, ready to share"
      title="A clean resume. A confident next step."
      description="Choose a template for your current resume."
    >
      <div className="flex flex-col md:flex-row">
        <aside className="p-6 md:w-80 md:shrink-0">
          <fieldset>
            <legend className="font-semibold text-ink">Choose your template</legend>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {templates.map(({ value, label, rule }) => (
                <label
                  key={value}
                  className="flex cursor-pointer flex-col items-center gap-3 rounded-xl border border-line bg-white p-4 text-sm text-muted has-checked:border-2 has-checked:border-brand has-checked:text-brand has-focus-visible:outline-2 has-focus-visible:outline-brand"
                >
                  <input
                    type="radio"
                    name="template"
                    value={value}
                    checked={template === value}
                    onChange={() => setTemplate(value)}
                    className="sr-only"
                  />
                  <span aria-hidden className="w-full space-y-2">
                    <span className={`block h-1 rounded-full ${rule}`} />
                    {[0, 1, 2, 3, 4].map((line) => (
                      <span key={line} className="block h-px bg-line" />
                    ))}
                  </span>
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="mt-6 text-muted">Simple, readable layouts that keep the focus on your experience.</p>
          {printed && !saving && (
            <div className="mt-4">
              {fits ? (
                <p className="text-sm text-muted">US Letter · 1 page</p>
              ) : (
                <Notice message="Your resume runs past one page. Shorten a few bullets or remove an older entry in Your resume, then come back." />
              )}
            </div>
          )}
          {savedAt && <p className="mt-1 text-sm text-muted">Your saved resume, as of {formatWhen(savedAt)}</p>}
          <Button onClick={print} disabled={!ready} className="mt-6 w-full">
            <Download aria-hidden className="size-4" />
            Download PDF
          </Button>
          <p className="mt-2 text-xs text-muted">Opens your browser’s print window. Choose Save as PDF.</p>
          <p className="mt-6 text-xs text-muted">Your pending suggestions are left out until you approve them.</p>
        </aside>
        <div ref={frameRef} className="min-w-0 flex-1 bg-canvas p-4 sm:p-6">
          {saving ? (
            <p role="status" className="py-8 text-center text-sm text-muted">
              Saving your resume…
            </p>
          ) : printed ? (
            // The page at true size, scaled down to fit; the box around it takes the scaled size.
            <div className="mx-auto overflow-hidden" style={{ width: page.width * scale, height: height * scale }}>
              <div
                className="relative min-h-[11in] w-[8.5in] origin-top-left bg-white ring-1 ring-line-soft ring-inset p-[0.5in]"
                style={{ transform: `scale(${scale})` }}
              >
                <ResumeSheet ref={sheetRef} resume={printed} template={template} size={size} />
                {!fits && (
                  <p className="absolute inset-x-0 top-[11in] border-t-2 border-dashed border-bad px-[0.5in] pt-1 text-right text-sm font-semibold text-bad">
                    Page 1 ends here
                  </p>
                )}
              </div>
            </div>
          ) : printed === null ? (
            <EmptyState title="Your resume is empty." description="Add your details in Your resume first." />
          ) : loadError ? (
            <ErrorState error={loadError} onRetry={preview.retryLoad} retryDisabled={preview.retrying} />
          ) : (
            <LoadingLines label="Loading your resume" />
          )}
        </div>
      </div>
      {/* Only this prints: one US Letter page at the size the preview settled on. */}
      {printed &&
        createPortal(
          <div data-print-copy className="hidden print:block">
            <div className="h-[11in] w-[8.5in] overflow-hidden bg-white p-[0.5in]">
              <ResumeSheet resume={printed} template={template} size={size} />
            </div>
          </div>,
          document.body
        )}
    </Dialog>
  );
}
