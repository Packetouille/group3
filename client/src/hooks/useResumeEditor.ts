import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  useGetResumeQuery,
  useSaveResumeMutation,
  type Bullet,
  type Education,
  type Experience,
  type Project,
  type ResumeDocument,
  type ResumeLink,
} from "../store/api/resumeApi";
import { useAppDispatch } from "../store/hooks";
import { unsavedResumeChanged } from "../store/slices/resumeEditorSlice";
import { formatPhone, resumeErrors } from "../utils/resumeValidation";

type ContactField = "fullName" | "email" | "phone" | "location";
type NameSection = "coursework" | "skills";
export type ItemSection = "education" | "projects" | "experience";
export type BulletSection = "projects" | "experience";
export type ResumeItem<S extends ItemSection = ItemSection> = ResumeDocument[S][number];

// A new, empty entry; a project or job starts with a bullet to fill in.
const emptyItems: { [S in ItemSection]: () => ResumeItem<S> } = {
  education: (): Education => ({
    id: crypto.randomUUID(),
    school: "",
    degree: "",
    major: "",
    startMonth: null,
    endMonth: null,
    inProgress: false,
  }),
  projects: (): Project => ({
    id: crypto.randomUUID(),
    name: "",
    context: "",
    startMonth: null,
    endMonth: null,
    ongoing: false,
    technologies: [],
    url: "",
    bullets: [{ id: crypto.randomUUID(), text: "" }],
  }),
  experience: (): Experience => ({
    id: crypto.randomUUID(),
    title: "",
    organization: "",
    location: "",
    startMonth: null,
    endMonth: null,
    current: false,
    bullets: [{ id: crypto.randomUUID(), text: "" }],
  }),
};

// The box that says an entry hasn't ended: "In progress", "Ongoing", or "I work here now".
const untilNow = { education: "inProgress", projects: "ongoing", experience: "current" } as const;

/** The list with the entry at `index` moved one place up (-1) or down (1). */
function moved<T>(list: T[], index: number, by: -1 | 1) {
  const to = index + by;
  if (index < 0 || to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

// Typing saves after this pause; leaving a field saves at once.
const savePause = 1000;

interface Draft {
  document: ResumeDocument;
  // The server's version of `saved`, which the next save sends.
  version: number;
  // The document as last saved; edits are unsaved while `document` differs from it.
  saved: ResumeDocument;
  // Saved without the pause: a tag or link added or removed, with no typing to wait for.
  quick?: boolean;
}

// An edit that ends where it started (typing, then deleting it) is nothing to save.
const same = (a: ResumeDocument, b: ResumeDocument) => a === b || JSON.stringify(a) === JSON.stringify(b);

export type ResumeEditor = ReturnType<typeof useResumeEditor>;
export type SaveStatus = ResumeEditor["status"];

/**
 * The resume being edited: a working copy that saves itself, one save at a time, and follows the saved resume
 * (an accepted suggestion, say) while it has no unsaved edits.
 */
export function useResumeEditor() {
  const resume = useGetResumeQuery();
  const [saveResume, saving] = useSaveResumeMutation();
  const [draft, setDraft] = useState<Draft | null>(null);
  const dispatch = useAppDispatch();
  const server = resume.data;

  // The draft shows while it's ahead of the saved resume: it has edits, or a save the resume hasn't reloaded yet.
  const ahead =
    draft && (!same(draft.document, draft.saved) || !server || draft.version > server.version) ? draft : null;
  const current: Draft | null =
    ahead ?? (server ? { document: server.document, version: server.version, saved: server.document } : null);
  const unsaved = current !== null && !same(current.document, current.saved);
  const errors = current ? resumeErrors(current.document) : {};
  const invalid = Object.keys(errors).length > 0;
  // The section with a field to fix, which the status names: a project's link, or something in Contact.
  const fixIn: "contact" | "projects" | undefined =
    current && invalid
      ? Object.keys(errors).every((key) => current.document.projects.some((project) => project.id === key))
        ? "projects"
        : "contact"
      : undefined;
  // Saved from another tab, or a suggestion accepted over unsaved edits.
  const conflict = saving.isError && "status" in saving.error && saving.error.status === 409;
  const status = saving.isLoading
    ? "saving"
    : conflict
      ? "conflict"
      : invalid
        ? "invalid"
        : saving.isError
          ? "failed"
          : unsaved
            ? "unsaved"
            : "saved";

  // Leaving a field (tidy) also writes a US phone number the usual way, in the same save.
  async function save(tidy = false) {
    if (!current) return;
    const { contact } = current.document;
    const phone = tidy ? formatPhone(contact.phone) : contact.phone;
    const document =
      phone === contact.phone ? current.document : { ...current.document, contact: { ...contact, phone } };
    if (document !== current.document) setDraft({ ...current, document });
    if (saving.isLoading) {
      leftDuringSave.current ||= tidy;
      return;
    }
    // Leaving fields doesn't resend a save that failed; an edit or Retry does.
    const failed = saving.isError && saving.originalArgs?.document === document;
    if (same(document, current.saved) || conflict || invalid || (tidy && failed)) return;
    leftDuringSave.current = false;
    const result = await saveResume({ document, version: current.version });
    if ("error" in result) return;
    // Rendered at once, so an edit made right after the save builds on its version.
    flushSync(() => setDraft((latest) => latest && { ...latest, version: result.data.version, saved: document }));
    // A field left during the save is saved now, before Accept or Compare can go ahead, by the latest render's save.
    if (leftDuringSave.current) void latestSave.current(true);
  }
  const leftDuringSave = useRef(false);
  const latestSave = useRef(save);
  useLayoutEffect(() => {
    latestSave.current = save;
  });

  const saveLater = useEffectEvent(() => void save());
  // A failed save waits for another edit or Retry, rather than repeating.
  const failedAgain = saving.isError && saving.originalArgs?.document === current?.document;
  const quick = current?.quick ?? false;
  useEffect(() => {
    if (!unsaved || saving.isLoading || failedAgain) return;
    const timer = setTimeout(saveLater, quick ? 0 : savePause);
    return () => clearTimeout(timer);
  }, [current?.document, unsaved, quick, saving.isLoading, failedAgain]);

  // Accepting a suggestion waits while the editor holds edits, such as a field to fix or a failed save.
  useEffect(() => {
    dispatch(unsavedResumeChanged(unsaved));
    return () => {
      dispatch(unsavedResumeChanged(false));
    };
  }, [dispatch, unsaved]);

  function edit(change: (document: ResumeDocument) => ResumeDocument, quick = false) {
    if (current) setDraft({ ...current, document: change(current.document), quick });
  }

  const editLinks = (change: (links: ResumeLink[]) => ResumeLink[], quick = false) =>
    edit(
      (document) => ({ ...document, contact: { ...document.contact, links: change(document.contact.links) } }),
      quick
    );

  function editItems<S extends ItemSection>(
    section: S,
    change: (items: ResumeItem<S>[]) => ResumeItem<S>[],
    quick = false
  ) {
    edit((document) => ({ ...document, [section]: change(document[section] as ResumeItem<S>[]) }), quick);
  }

  const editItem = <S extends ItemSection>(
    section: S,
    id: string,
    change: (item: ResumeItem<S>) => ResumeItem<S>,
    quick = false
  ) => editItems(section, (items) => items.map((item) => (item.id === id ? change(item) : item)), quick);

  const editBullets = (
    section: BulletSection,
    itemId: string,
    change: (bullets: Bullet[]) => Bullet[],
    quick = false
  ) => editItem(section, itemId, (item) => ({ ...item, bullets: change(item.bullets) }), quick);

  return {
    document: current?.document,
    savedAt: server?.savedAt,
    loadError: resume.isError ? resume.error : undefined,
    retryLoad: resume.refetch,
    status,
    saveError: status === "failed" ? saving.error : undefined,
    // What to show under a field to fix before saving, by "email", "phone", or a link's or project's id.
    errors,
    fixIn,
    save: () => void save(),
    leaveField: () => void save(true),
    // Drops the edits for the resume as it's saved now, which the failed save reloaded.
    loadLatest: () => {
      saving.reset();
      setDraft(null);
    },
    loadingLatest: resume.isFetching,
    setContact: (field: ContactField, value: string) =>
      edit((document) => ({ ...document, contact: { ...document.contact, [field]: value } })),
    addLink: () => editLinks((links) => [...links, { id: crypto.randomUUID(), label: "", url: "" }], true),
    setLink: (id: string, field: "label" | "url", value: string) =>
      editLinks((links) => links.map((link) => (link.id === id ? { ...link, [field]: value } : link))),
    removeLink: (id: string) => editLinks((links) => links.filter((link) => link.id !== id), true),
    // A name that's already listed isn't added twice.
    addName: (section: NameSection, name: string) =>
      edit(
        (document) =>
          document[section].some((item) => item.name.toLowerCase() === name.toLowerCase())
            ? document
            : { ...document, [section]: [...document[section], { id: crypto.randomUUID(), name }] },
        true
      ),
    removeName: (section: NameSection, index: number) =>
      edit((document) => ({ ...document, [section]: document[section].filter((_, at) => at !== index) }), true),
    // Adds an empty entry at the top, and returns its id to open it.
    addItem: (section: ItemSection) => {
      const item = emptyItems[section]();
      editItems(section, (items) => [item, ...items], true);
      return item.id;
    },
    setItem: <S extends ItemSection>(section: S, id: string, changes: Partial<ResumeItem<S>>) =>
      editItem(section, id, (item) => ({ ...item, ...changes })),
    // Checking it drops the end date, except in education, where the end becomes the expected one.
    setUntilNow: (section: ItemSection, id: string, on: boolean) =>
      editItem(section, id, (item) => ({
        ...item,
        [untilNow[section]]: on,
        endMonth: on && section !== "education" ? null : item.endMonth,
      })),
    moveItem: (section: ItemSection, id: string, by: -1 | 1) =>
      editItems(
        section,
        (items) =>
          moved(
            items,
            items.findIndex((item) => item.id === id),
            by
          ),
        true
      ),
    // Asks first with the browser's own confirm, since there's no undo. `name` is how the question names it.
    removeItem: (section: ItemSection, id: string, name: string) => {
      if (!window.confirm(`Delete ${name}? You can’t undo this.`)) return;
      editItems(section, (items) => items.filter((item) => item.id !== id), true);
    },
    addBullet: (section: BulletSection, itemId: string) =>
      editBullets(section, itemId, (bullets) => [...bullets, { id: crypto.randomUUID(), text: "" }], true),
    setBullet: (section: BulletSection, itemId: string, bulletId: string, text: string) =>
      editBullets(section, itemId, (bullets) =>
        bullets.map((bullet) => (bullet.id === bulletId ? { ...bullet, text } : bullet))
      ),
    moveBullet: (section: BulletSection, itemId: string, bulletId: string, by: -1 | 1) =>
      editBullets(
        section,
        itemId,
        (bullets) =>
          moved(
            bullets,
            bullets.findIndex((bullet) => bullet.id === bulletId),
            by
          ),
        true
      ),
    removeBullet: (section: BulletSection, itemId: string, bulletId: string) =>
      editBullets(section, itemId, (bullets) => bullets.filter((bullet) => bullet.id !== bulletId), true),
    // A technology that's already listed isn't added twice.
    addTechnology: (projectId: string, name: string) =>
      editItem(
        "projects",
        projectId,
        (project) =>
          project.technologies.some((technology) => technology.toLowerCase() === name.toLowerCase())
            ? project
            : { ...project, technologies: [...project.technologies, name] },
        true
      ),
    removeTechnology: (projectId: string, index: number) =>
      editItem(
        "projects",
        projectId,
        (project) => ({ ...project, technologies: project.technologies.filter((_, at) => at !== index) }),
        true
      ),
  };
}
