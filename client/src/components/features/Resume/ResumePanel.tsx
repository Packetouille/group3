import {
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  CircleCheck,
  Clock,
  Code,
  FileText,
  Folder,
  GraduationCap,
  LoaderCircle,
  Plus,
  Trash2,
  User,
} from "lucide-react";
import { useId, useState } from "react";
import { useResumeEditor, type ResumeEditor, type SaveStatus } from "../../../hooks/useResumeEditor";
import { useResumeSuggestions } from "../../../hooks/useResumeSuggestions";
import { resumeLimits, type ResumeDocument } from "../../../store/api/resumeApi";
import { formatWhen, sectionText } from "../../../utils/format";
import { Button, IconButton } from "../../ui/Button";
import { ErrorState } from "../../ui/ErrorState";
import { Notice } from "../../ui/Notice";
import { Panel } from "../../ui/Panel";
import { LoadingLines } from "../../ui/Status";
import { TagInput } from "../../ui/TagInput";
import { TextField } from "../../ui/TextField";
import { Items } from "./ResumeItems";

const sections = [
  { key: "contact", icon: User },
  { key: "education", icon: GraduationCap },
  { key: "coursework", icon: BookOpen },
  { key: "skills", icon: Code },
  { key: "projects", icon: Folder },
  { key: "experience", icon: BriefcaseBusiness },
] as const;

type Section = (typeof sections)[number]["key"];

const statuses: Record<SaveStatus, { text: string; tone: string }> = {
  saved: { text: "All changes saved", tone: "text-good" },
  unsaved: { text: "Unsaved changes", tone: "text-muted" },
  saving: { text: "Saving…", tone: "text-muted" },
  // Names the section, from the editor.
  invalid: { text: "Fix the highlighted field to save", tone: "text-warn" },
  failed: { text: "Couldn’t save", tone: "text-bad" },
  conflict: { text: "Couldn’t save", tone: "text-bad" },
};

interface ResumePanelProps {
  // Opens the preview dialog.
  onPreview: () => void;
}

// The resume's editor: a section at a time, saved as it's edited.
export function ResumePanel({ onPreview }: ResumePanelProps) {
  const editor = useResumeEditor();
  const suggestions = useResumeSuggestions(editor.document);
  const [section, setSection] = useState<Section>("contact");
  const detailsId = useId();
  const { document, status } = editor;
  return (
    <Panel
      title="Your resume"
      description="One resume. Always growing."
      icon={<FileText aria-hidden className="size-5 text-brand" />}
      action={
        document && (
          <p className={`flex items-center gap-1.5 text-right text-sm ${statuses[status].tone}`}>
            {status === "saved" && <CircleCheck aria-hidden className="size-4 shrink-0" />}
            {status === "saving" && <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin" />}
            {status === "invalid" && editor.fixIn
              ? `Fix the highlighted field in ${sectionText[editor.fixIn]} to save`
              : statuses[status].text}
          </p>
        )
      }
    >
      {document ? (
        <div className="@container">
          {status === "conflict" ? (
            <Notice
              message="Your resume was saved somewhere else. Load the latest to keep editing; unsaved edits here will be lost."
              action="Load the latest"
              disabled={editor.loadingLatest}
              onAction={editor.loadLatest}
            />
          ) : (
            editor.saveError && <Notice error={editor.saveError} onAction={editor.save} />
          )}
          {/* Leaving a field saves at once. */}
          <div onBlur={editor.leaveField} className="flex flex-col gap-6 @lg:flex-row">
            <nav aria-labelledby={detailsId} className="@lg:w-40 @lg:shrink-0">
              <p id={detailsId} className="text-xs font-semibold tracking-[0.2em] text-muted uppercase">
                Your details
              </p>
              {/* Phones wrap the sections above the editor. */}
              <ul className="mt-3 flex flex-wrap gap-1 @lg:flex-col">
                {sections.map(({ key, icon: Icon }) => (
                  <li key={key}>
                    <button
                      type="button"
                      aria-current={section === key || undefined}
                      onClick={() => setSection(key)}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted hover:bg-canvas hover:text-ink aria-[current=true]:bg-brand-soft aria-[current=true]:font-semibold aria-[current=true]:text-brand"
                    >
                      <Icon aria-hidden className="size-4" />
                      {sectionText[key]}
                      {suggestions.inSection(key) && (
                        <span title="Suggestions waiting" className="ml-auto size-1.5 rounded-full bg-brand" />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="@container min-w-0 flex-1">
              {section === "contact" ? (
                <Contact editor={editor} document={document} />
              ) : section === "coursework" || section === "skills" ? (
                <Names key={section} editor={editor} document={document} section={section} />
              ) : (
                <Items key={section} editor={editor} document={document} section={section} />
              )}
            </div>
          </div>
          {editor.savedAt && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-4">
              <p className="flex items-center gap-2 text-xs text-muted">
                <Clock aria-hidden className="size-4" />
                Saved {formatWhen(editor.savedAt)}
              </p>
              <button
                type="button"
                onClick={onPreview}
                className="flex items-center gap-1 text-sm font-semibold text-brand hover:underline"
              >
                Preview resume
                <ArrowRight aria-hidden className="size-4" />
              </button>
            </div>
          )}
        </div>
      ) : editor.loadError ? (
        <ErrorState error={editor.loadError} onRetry={editor.retryLoad} />
      ) : (
        <LoadingLines label="Loading your resume" />
      )}
    </Panel>
  );
}

interface SectionProps {
  editor: ResumeEditor;
  document: ResumeDocument;
}

function Contact({ editor, document }: SectionProps) {
  const { contact } = document;
  return (
    <div>
      <h3 className="font-semibold text-ink">Contact</h3>
      <div className="mt-4 grid gap-4 @sm:grid-cols-2">
        <TextField
          label="Full name"
          value={contact.fullName}
          maxLength={resumeLimits.text}
          onChange={(event) => editor.setContact("fullName", event.target.value)}
        />
        <TextField
          label="Email"
          type="email"
          value={contact.email}
          error={editor.errors.email}
          maxLength={resumeLimits.text}
          onChange={(event) => editor.setContact("email", event.target.value)}
        />
        <TextField
          label="Phone"
          type="tel"
          placeholder="(410) 555-0100"
          value={contact.phone}
          error={editor.errors.phone}
          maxLength={resumeLimits.phone}
          onChange={(event) => editor.setContact("phone", event.target.value)}
        />
        <TextField
          label="Location"
          placeholder="Baltimore, MD"
          value={contact.location}
          maxLength={resumeLimits.text}
          onChange={(event) => editor.setContact("location", event.target.value)}
        />
      </div>

      <h4 className="mt-6 text-sm font-semibold text-ink">Links</h4>
      {contact.links.length > 0 && (
        <ul className="mt-3 space-y-4">
          {contact.links.map((link) => (
            <li key={link.id} className="flex items-start gap-2">
              <div className="grid min-w-0 flex-1 gap-3 @sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                <TextField
                  label="Label"
                  placeholder="GitHub"
                  value={link.label}
                  maxLength={resumeLimits.text}
                  onChange={(event) => editor.setLink(link.id, "label", event.target.value)}
                />
                <TextField
                  label="URL"
                  type="url"
                  placeholder="https://github.com/you"
                  value={link.url}
                  error={editor.errors[link.id]}
                  onChange={(event) => editor.setLink(link.id, "url", event.target.value)}
                />
              </div>
              <IconButton
                label={`Remove ${link.label || "link"}`}
                className="mt-7.5"
                onClick={() => editor.removeLink(link.id)}
              >
                <Trash2 aria-hidden className="size-4" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      {contact.links.length < resumeLimits.links ? (
        <Button variant="ghost" className="mt-2 -ml-4" onClick={editor.addLink}>
          <Plus aria-hidden className="size-4" />
          Add link
        </Button>
      ) : (
        <p className="mt-3 text-sm text-muted">You can add up to {resumeLimits.links} links.</p>
      )}
    </div>
  );
}

const names = {
  coursework: { label: "Add a course", hint: "Like Database Systems. Press Enter to add it." },
  skills: { label: "Add a skill", hint: "A tool, language, or method, like SQL. Press Enter to add it." },
};

interface NamesProps extends SectionProps {
  section: "coursework" | "skills";
}

// Coursework or skills.
function Names({ editor, document, section }: NamesProps) {
  return (
    <div>
      <h3 className="mb-4 font-semibold text-ink">{sectionText[section]}</h3>
      <TagInput
        {...names[section]}
        tags={document[section].map((item) => item.name)}
        max={resumeLimits.items}
        maxLength={resumeLimits.text}
        onAdd={(name) => editor.addName(section, name)}
        onRemove={(index) => editor.removeName(section, index)}
      />
    </div>
  );
}
