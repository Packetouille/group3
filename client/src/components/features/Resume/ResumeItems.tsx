import { ArrowDown, ArrowUp, ChevronDown, Plus, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { useKeepFocus } from "../../../hooks/useKeepFocus";
import type { BulletSection, ItemSection, ResumeEditor, ResumeItem } from "../../../hooks/useResumeEditor";
import { useResumeSuggestions } from "../../../hooks/useResumeSuggestions";
import {
  resumeLimits,
  type Education,
  type Experience,
  type Project,
  type ResumeDocument,
} from "../../../store/api/resumeApi";
import { monthRange, newItemText, sectionText } from "../../../utils/format";
import { Button, IconButton } from "../../ui/Button";
import { MonthField } from "../../ui/MonthField";
import { TagInput } from "../../ui/TagInput";
import { TextArea } from "../../ui/TextArea";
import { TextField } from "../../ui/TextField";

interface Row {
  name: string;
  detail: string;
  dates: string;
}

// What an entry's row shows: its name, what goes under it, and its dates.
const rows: { [S in ItemSection]: (item: ResumeItem<S>) => Row } = {
  education: (item) => ({
    name: item.school,
    detail: [item.degree, item.major].filter(Boolean).join(", "),
    dates: monthRange(item.startMonth, item.endMonth, item.inProgress ? "expected" : undefined),
  }),
  projects: (item) => ({
    name: item.name,
    detail: item.context,
    dates: monthRange(item.startMonth, item.endMonth, item.ongoing ? "present" : undefined),
  }),
  experience: (item) => ({
    name: item.title,
    detail: [item.organization, item.location].filter(Boolean).join(" · "),
    dates: monthRange(item.startMonth, item.endMonth, item.current ? "present" : undefined),
  }),
};

interface ItemsProps {
  editor: ResumeEditor;
  document: ResumeDocument;
  section: ItemSection;
}

// Education, projects, or experience: a row per entry, which opens its fields in place.
export function Items({ editor, document, section }: ItemsProps) {
  // The open entry: one at a time, and only its fields are drawn. One just added starts at its first field.
  const [openId, setOpenId] = useState<string>();
  const [addedId, setAddedId] = useState<string>();
  const keepFocus = useKeepFocus();
  const suggestions = useResumeSuggestions(document);
  const items: ResumeItem[] = document[section];
  const noun = newItemText[section];
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-ink">{sectionText[section]}</h3>
        {items.length < resumeLimits.items ? (
          <Button
            variant="ghost"
            className="-mr-4"
            onClick={() => {
              const id = editor.addItem(section);
              setOpenId(id);
              setAddedId(id);
            }}
          >
            <Plus aria-hidden className="size-4" />
            Add {noun}
          </Button>
        ) : (
          <p className="text-sm text-muted">
            You can add up to {resumeLimits.items} {noun}s.
          </p>
        )}
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted">No {noun}s yet.</p>
      ) : (
        <ul className="divide-y divide-line-soft rounded-lg border border-line-soft">
          {items.map((item, index) => {
            const row = (rows[section] as (item: ResumeItem) => Row)(item);
            const fix = editor.errors[item.id];
            const waiting = suggestions.forItem(item.id);
            return (
              <li key={item.id}>
                {/* No `name` group: the browser would close a new entry as it's added, so state keeps one open. */}
                <details
                  open={item.id === openId}
                  onToggle={(event) => {
                    const { open } = event.currentTarget;
                    setOpenId((current) => (open ? item.id : current === item.id ? undefined : current));
                  }}
                  className="group"
                >
                  {/* Dates sit beside the name, or under it in a narrow editor; a chip goes under the name. */}
                  <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg px-4 py-3 hover:bg-canvas @sm:grid-flow-col @sm:grid-cols-[minmax(0,1fr)] [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-ink">{row.name || `New ${noun}`}</span>
                      {fix ? (
                        <span className="block text-sm font-medium text-warn">Fix the link</span>
                      ) : (
                        row.detail && <span className="block truncate text-sm text-muted">{row.detail}</span>
                      )}
                      {waiting.length > 0 && (
                        <span className="mt-1.5 flex">
                          {/* A button inside the summary opens the review without opening or closing the row. */}
                          <button
                            type="button"
                            onClick={() => suggestions.openReview(waiting.map(({ id }) => id))}
                            className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-1 text-xs font-semibold whitespace-nowrap text-brand hover:bg-brand/15"
                          >
                            <Sparkles aria-hidden className="size-3.5" />
                            {waiting.length} {waiting.length === 1 ? "suggestion" : "suggestions"}
                          </button>
                        </span>
                      )}
                    </span>
                    {row.dates && (
                      <span className="col-start-1 row-start-2 text-sm whitespace-nowrap text-muted @sm:col-start-auto @sm:row-start-auto">
                        {row.dates}
                      </span>
                    )}
                    <ChevronDown
                      aria-hidden
                      className="col-start-2 row-start-1 size-4 text-muted transition-transform group-open:rotate-180 @sm:col-start-auto @sm:row-start-auto"
                    />
                  </summary>
                  {item.id === openId && (
                    <div className="border-t border-line-soft px-4 py-4">
                      {section === "education" ? (
                        <EducationFields editor={editor} item={item as Education} first={item.id === addedId} />
                      ) : section === "projects" ? (
                        <ProjectFields editor={editor} item={item as Project} first={item.id === addedId} />
                      ) : (
                        <ExperienceFields editor={editor} item={item as Experience} first={item.id === addedId} />
                      )}
                      <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line-soft pt-4">
                        <Button
                          variant="secondary"
                          disabled={index === 0}
                          onClick={(event) => keepFocus(event, () => editor.moveItem(section, item.id, -1))}
                        >
                          <ArrowUp aria-hidden className="size-4" />
                          Move up
                        </Button>
                        <Button
                          variant="secondary"
                          disabled={index === items.length - 1}
                          onClick={(event) => keepFocus(event, () => editor.moveItem(section, item.id, 1))}
                        >
                          <ArrowDown aria-hidden className="size-4" />
                          Move down
                        </Button>
                        <button
                          type="button"
                          onClick={() =>
                            editor.removeItem(section, item.id, row.name ? `“${row.name}”` : `this ${noun}`)
                          }
                          className="ml-auto inline-flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-bad hover:bg-bad-soft"
                        >
                          <Trash2 aria-hidden className="size-4" />
                          Delete {noun}
                        </button>
                      </div>
                    </div>
                  )}
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

interface FieldsProps<T> {
  editor: ResumeEditor;
  item: T;
  // A new entry starts at its first field.
  first: boolean;
}

function EducationFields({ editor, item, first }: FieldsProps<Education>) {
  const set = (changes: Partial<Education>) => editor.setItem("education", item.id, changes);
  return (
    <div className="grid gap-4 @sm:grid-cols-2">
      <TextField
        className="@sm:col-span-2"
        label="School"
        autoFocus={first}
        value={item.school}
        maxLength={resumeLimits.text}
        onChange={(event) => set({ school: event.target.value })}
      />
      <TextField
        label="Degree"
        placeholder="B.S."
        value={item.degree}
        maxLength={resumeLimits.text}
        onChange={(event) => set({ degree: event.target.value })}
      />
      <TextField
        label="Major"
        placeholder="Computer Science"
        value={item.major}
        maxLength={resumeLimits.text}
        onChange={(event) => set({ major: event.target.value })}
      />
      <MonthField label="Start date" value={item.startMonth} onChange={(startMonth) => set({ startMonth })} />
      <MonthField
        label={item.inProgress ? "Expected end" : "End date"}
        value={item.endMonth}
        onChange={(endMonth) => set({ endMonth })}
      />
      <Check
        label="In progress"
        checked={item.inProgress}
        onChange={(on) => editor.setUntilNow("education", item.id, on)}
      />
    </div>
  );
}

function ProjectFields({ editor, item, first }: FieldsProps<Project>) {
  const set = (changes: Partial<Project>) => editor.setItem("projects", item.id, changes);
  return (
    <div className="grid gap-4 @sm:grid-cols-2">
      <TextField
        label="Project name"
        autoFocus={first}
        value={item.name}
        maxLength={resumeLimits.text}
        onChange={(event) => set({ name: event.target.value })}
      />
      <TextField
        label="Context"
        placeholder="Class project, Database Systems"
        value={item.context}
        maxLength={resumeLimits.text}
        onChange={(event) => set({ context: event.target.value })}
      />
      <MonthField label="Start date" value={item.startMonth} onChange={(startMonth) => set({ startMonth })} />
      {!item.ongoing && (
        <MonthField label="End date" value={item.endMonth} onChange={(endMonth) => set({ endMonth })} />
      )}
      <Check label="Ongoing" checked={item.ongoing} onChange={(on) => editor.setUntilNow("projects", item.id, on)} />
      <div className="@sm:col-span-2">
        <TagInput
          label="Add a technology"
          hint="Like React or SQL. Press Enter to add it."
          tags={item.technologies}
          max={resumeLimits.technologies}
          maxLength={resumeLimits.text}
          onAdd={(name) => editor.addTechnology(item.id, name)}
          onRemove={(index) => editor.removeTechnology(item.id, index)}
        />
      </div>
      <TextField
        className="@sm:col-span-2"
        label="Link"
        type="url"
        placeholder="https://github.com/you/project"
        value={item.url}
        error={editor.errors[item.id]}
        onChange={(event) => set({ url: event.target.value })}
      />
      <Bullets editor={editor} section="projects" item={item} legend="What you built" />
    </div>
  );
}

function ExperienceFields({ editor, item, first }: FieldsProps<Experience>) {
  const set = (changes: Partial<Experience>) => editor.setItem("experience", item.id, changes);
  return (
    <div className="grid gap-4 @sm:grid-cols-2">
      <TextField
        label="Job title"
        autoFocus={first}
        value={item.title}
        maxLength={resumeLimits.text}
        onChange={(event) => set({ title: event.target.value })}
      />
      <TextField
        label="Organization"
        value={item.organization}
        maxLength={resumeLimits.text}
        onChange={(event) => set({ organization: event.target.value })}
      />
      <TextField
        className="@sm:col-span-2"
        label="Location"
        placeholder="Baltimore, MD"
        value={item.location}
        maxLength={resumeLimits.text}
        onChange={(event) => set({ location: event.target.value })}
      />
      <MonthField label="Start date" value={item.startMonth} onChange={(startMonth) => set({ startMonth })} />
      {!item.current && (
        <MonthField label="End date" value={item.endMonth} onChange={(endMonth) => set({ endMonth })} />
      )}
      <Check
        label="I work here now"
        checked={item.current}
        onChange={(on) => editor.setUntilNow("experience", item.id, on)}
      />
      <Bullets editor={editor} section="experience" item={item} legend="What you did" />
    </div>
  );
}

interface CheckProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function Check({ label, checked, onChange }: CheckProps) {
  return (
    <label className="flex items-center gap-2 text-sm text-ink @sm:col-span-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 accent-brand"
      />
      {label}
    </label>
  );
}

interface BulletsProps {
  editor: ResumeEditor;
  section: BulletSection;
  item: Project | Experience;
  legend: string;
}

function Bullets({ editor, section, item, legend }: BulletsProps) {
  const { bullets } = item;
  const keepFocus = useKeepFocus();
  return (
    <fieldset className="min-w-0 @sm:col-span-2">
      <legend className="text-sm font-semibold text-ink">{legend}</legend>
      <p className="mt-1 text-xs text-muted">Be specific about your contribution and the tools you used.</p>
      {bullets.length > 0 && (
        <ol className="mt-3 space-y-3">
          {bullets.map((bullet, index) => (
            <li key={bullet.id} className="flex items-start gap-1">
              <TextArea
                className="min-w-0 flex-1"
                label={`Bullet ${index + 1}`}
                hideLabel
                rows={2}
                value={bullet.text}
                maxLength={resumeLimits.bulletText}
                onChange={(event) => editor.setBullet(section, item.id, bullet.id, event.target.value)}
              />
              <div className="flex flex-col">
                <IconButton
                  label="Move bullet up"
                  disabled={index === 0}
                  onClick={(event) => keepFocus(event, () => editor.moveBullet(section, item.id, bullet.id, -1))}
                >
                  <ArrowUp aria-hidden className="size-4" />
                </IconButton>
                <IconButton
                  label="Move bullet down"
                  disabled={index === bullets.length - 1}
                  onClick={(event) => keepFocus(event, () => editor.moveBullet(section, item.id, bullet.id, 1))}
                >
                  <ArrowDown aria-hidden className="size-4" />
                </IconButton>
                <IconButton label="Remove bullet" onClick={() => editor.removeBullet(section, item.id, bullet.id)}>
                  <Trash2 aria-hidden className="size-4" />
                </IconButton>
              </div>
            </li>
          ))}
        </ol>
      )}
      {bullets.length < resumeLimits.bullets ? (
        <Button variant="ghost" className="mt-2 -ml-4" onClick={() => editor.addBullet(section, item.id)}>
          <Plus aria-hidden className="size-4" />
          Add bullet
        </Button>
      ) : (
        <p className="mt-3 text-sm text-muted">You can add up to {resumeLimits.bullets} bullets.</p>
      )}
    </fieldset>
  );
}
