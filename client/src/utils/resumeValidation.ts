import type { ResumeDocument } from "../store/api/resumeApi";

// The server's checks (Zod 4's z.email(), and z.url() limited to http and https), so a save it would refuse waits.
const emailPattern =
  /^(?:[A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

export const isEmail = (email: string) => emailPattern.test(email);

export const isWebUrl = (url: string) => /^https?:\/\//i.test(url.trim()) && URL.canParse(url.trim());

// Ours, not the server's (it takes any text): digits with the usual separators, 10 to 15 of them.
export function isPhone(phone: string) {
  const digits = phone.replace(/\D/g, "").length;
  return /^\+?[\d\s().-]+$/.test(phone.trim()) && digits >= 10 && digits <= 15;
}

/** A US number ("6462805433", "+1 646 280 5433") as "(646) 280-5433"; anything else as typed. */
export function formatPhone(phone: string) {
  const us = isPhone(phone) && phone.replace(/[^\d+]/g, "").match(/^(?:\+?1)?(\d{3})(\d{3})(\d{4})$/);
  return us ? `(${us[1]}) ${us[2]}-${us[3]}` : phone;
}

/** The fields to fix before saving, by "email", "phone", or the link's or project's id, with what to show. */
export function resumeErrors({ contact, projects }: ResumeDocument) {
  const errors: Record<string, string> = {};
  if (contact.email && !isEmail(contact.email)) errors.email = "Enter an email like name@example.com.";
  if (contact.phone && !isPhone(contact.phone)) errors.phone = "Enter a phone number like (410) 555-0100.";
  for (const link of contact.links) {
    if (link.url && !isWebUrl(link.url)) errors[link.id] = "Enter a full link, starting with https://.";
  }
  for (const project of projects) {
    if (project.url && !isWebUrl(project.url)) errors[project.id] = "Enter a full link, starting with https://.";
  }
  return errors;
}
