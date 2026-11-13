import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useGetResumeQuery, useSaveResumeMutation, type ResumeDocument, type ResumeLink } from "../store/api/resumeApi";
import { formatPhone, resumeErrors } from "../utils/resumeValidation";

type ContactField = "fullName" | "email" | "phone" | "location";
type NameSection = "coursework" | "skills";

// Typing saves after this pause; leaving a field saves at once.
const savePause = 1000;

interface Draft {
  document: ResumeDocument;
  // The server's version of `saved`, which the next save sends.
  version: number;
  // The document as last saved; edits are unsaved while `document` differs from it.
  saved: ResumeDocument;
}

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
  const server = resume.data;

  // The draft shows while it's ahead of the saved resume: it has edits, or a save the resume hasn't reloaded yet.
  const ahead = draft && (draft.document !== draft.saved || !server || draft.version > server.version) ? draft : null;
  const current =
    ahead ?? (server ? { document: server.document, version: server.version, saved: server.document } : null);
  const unsaved = current !== null && current.document !== current.saved;
  const errors = current ? resumeErrors(current.document) : {};
  const invalid = Object.keys(errors).length > 0;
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
    if (document === current.saved || conflict || invalid || (tidy && failed)) return;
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
  useEffect(() => {
    if (!unsaved || saving.isLoading || failedAgain) return;
    const timer = setTimeout(saveLater, savePause);
    return () => clearTimeout(timer);
  }, [current?.document, unsaved, saving.isLoading, failedAgain]);

  function edit(change: (document: ResumeDocument) => ResumeDocument) {
    if (current) setDraft({ ...current, document: change(current.document) });
  }

  const editLinks = (change: (links: ResumeLink[]) => ResumeLink[]) =>
    edit((document) => ({ ...document, contact: { ...document.contact, links: change(document.contact.links) } }));

  return {
    document: current?.document,
    savedAt: server?.savedAt,
    loadError: resume.isError ? resume.error : undefined,
    retryLoad: resume.refetch,
    status,
    saveError: status === "failed" ? saving.error : undefined,
    // What to show under a field to fix before saving, by "email", "phone", or a link's id.
    errors,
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
    addLink: () => editLinks((links) => [...links, { id: crypto.randomUUID(), label: "", url: "" }]),
    setLink: (id: string, field: "label" | "url", value: string) =>
      editLinks((links) => links.map((link) => (link.id === id ? { ...link, [field]: value } : link))),
    removeLink: (id: string) => editLinks((links) => links.filter((link) => link.id !== id)),
    // A name that's already listed isn't added twice.
    addName: (section: NameSection, name: string) =>
      edit((document) =>
        document[section].some((item) => item.name.toLowerCase() === name.toLowerCase())
          ? document
          : { ...document, [section]: [...document[section], { id: crypto.randomUUID(), name }] }
      ),
    removeName: (section: NameSection, index: number) =>
      edit((document) => ({ ...document, [section]: document[section].filter((_, at) => at !== index) })),
  };
}
