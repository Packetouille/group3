import { act, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import App from "../../src/App";
import type { Profile, UpdateProfileRequest } from "../../src/store/api/profileApi";
import { renderWithProviders } from "../render";
import { profile, server } from "../server";

const ok = (data: unknown) => HttpResponse.json({ success: true, data });

/** Answers the profile like the server: PATCH changes what GET returns. Records each PATCH body. */
function serveProfile(start: Profile = profile) {
  let current = start;
  const patches: UpdateProfileRequest[] = [];
  // Replies wait for these while they're set.
  const hold: { patch?: Promise<void>; get?: Promise<void> } = {};
  server.use(
    http.get("/api/me", async () => {
      await hold.get;
      return ok({ profile: current });
    }),
    http.patch("/api/me", async ({ request }) => {
      const { onboardingComplete, ...changes } = (await request.json()) as UpdateProfileRequest;
      patches.push({ ...changes, ...(onboardingComplete && { onboardingComplete }) });
      await hold.patch;
      current = {
        ...current,
        ...changes,
        onboardingCompletedAt: current.onboardingCompletedAt ?? (onboardingComplete ? new Date().toISOString() : null),
      };
      return ok({ profile: current });
    })
  );
  return { patches, hold };
}

// jsdom can't open the popover, so its form is found while hidden.
const roleField = () => screen.getByRole("textbox", { name: "Target role", hidden: true });
const levelField = () => screen.getByRole("combobox", { name: "Level", hidden: true });
const remoteBox = () => screen.getByRole("checkbox", { name: "Open to remote jobs", hidden: true });
const saveButton = () => screen.getByRole("button", { name: "Save", hidden: true });
const held = () => {
  let release = () => {};
  const response = new Promise<void>((resolve) => (release = resolve));
  return { response, release: () => release() };
};
// jsdom can't open or close a popover, so these send the events a browser would.
const toggling = (type: "beforetoggle" | "toggle", newState: "open" | "closed") =>
  act(() => {
    const event = Object.assign(new Event(type), { newState, oldState: newState === "open" ? "closed" : "open" });
    roleField().closest("[popover]")!.dispatchEvent(event);
  });
const opening = (type: "beforetoggle" | "toggle") => toggling(type, "open");
const open = () => {
  opening("beforetoggle");
  opening("toggle");
};
const close = () => {
  toggling("beforetoggle", "closed");
  toggling("toggle", "closed");
};

async function openWorkspace() {
  const rendered = renderWithProviders(<App />, { route: "/workspace" });
  await screen.findByRole("heading", { name: /Let’s build your next chapter/ });
  return rendered;
}

it("shows what the person is looking for, and saves a change with PATCH /api/me", async () => {
  const { patches } = serveProfile();
  const { user } = await openWorkspace();
  const button = screen.getByRole("button", { name: "Looking for Software engineering · Internship" });
  expect(button).toHaveAttribute("popovertarget", roleField().closest("[popover]")!.id);
  expect(roleField()).toHaveValue("Software engineering");
  expect(levelField()).toHaveValue("internship");
  expect(remoteBox()).toBeChecked();

  open();
  await user.clear(roleField());
  await user.type(roleField(), "  Data analysis ");
  await user.selectOptions(levelField(), "Internship or entry level");
  await user.click(remoteBox());
  await user.click(saveButton());

  expect(patches).toEqual([
    { targetRole: "Data analysis", targetLevel: "both", openToRemote: false, onboardingComplete: true },
  ]);
  await vi.waitFor(() => expect(HTMLElement.prototype.hidePopover).toHaveBeenCalledOnce());
  // Back on the button that opened it, since the busy Save button lost focus.
  expect(button).toHaveFocus();
  expect(
    await screen.findByRole("button", { name: "Looking for Data analysis · Internship or entry level" })
  ).toBeInTheDocument();
});

it("keeps what's being saved when the form reopens during the save, and waits for it", async () => {
  const { patches, hold } = serveProfile();
  const save = held();
  const { user } = await openWorkspace();
  hold.patch = save.response;

  open();
  await user.clear(roleField());
  await user.type(roleField(), "Data analysis");
  await user.click(saveButton());
  expect(saveButton()).toBeDisabled();
  expect(roleField()).toHaveAttribute("readonly");
  close();
  open();
  expect(roleField()).toHaveValue("Data analysis");
  expect(saveButton()).toBeDisabled();

  save.release();
  await vi.waitFor(() => expect(HTMLElement.prototype.hidePopover).toHaveBeenCalledOnce());
  expect(patches).toHaveLength(1);
  expect(await screen.findByRole("button", { name: /^Looking for Data analysis/ })).toBeInTheDocument();
});

it("keeps what was saved when the form reopens before the header catches up", async () => {
  const { hold } = serveProfile();
  const { user } = await openWorkspace();
  const reload = held();
  hold.get = reload.response;

  open();
  await user.clear(roleField());
  await user.type(roleField(), "Data analysis");
  await user.click(saveButton());
  await vi.waitFor(() => expect(HTMLElement.prototype.hidePopover).toHaveBeenCalledOnce());
  close();
  // The save is done; the header's reload isn't.
  await vi.waitFor(() => expect(saveButton()).toBeEnabled());
  expect(screen.getByRole("button", { name: /^Looking for Software engineering/ })).toBeInTheDocument();
  open();
  expect(roleField()).toHaveValue("Data analysis");

  reload.release();
  expect(await screen.findByRole("button", { name: /^Looking for Data analysis/ })).toBeInTheDocument();
});

it("leaves a form that was closed during its save alone", async () => {
  const { hold } = serveProfile();
  const save = held();
  const { user } = await openWorkspace();
  hold.patch = save.response;

  open();
  await user.click(saveButton());
  close();
  // Focus moves on to the note box meanwhile.
  const note = screen.getByRole("textbox", { name: "What’s new?" });
  act(() => note.focus());
  save.release();
  expect(await screen.findByRole("button", { name: /^Looking for Software engineering/ })).toBeInTheDocument();
  await vi.waitFor(() => expect(saveButton()).toBeEnabled());
  expect(HTMLElement.prototype.hidePopover).not.toHaveBeenCalled();
  expect(note).toHaveFocus();
});

it("starts the form fresh from the profile each time it opens, ready to type", async () => {
  serveProfile();
  const { user } = await openWorkspace();
  await user.clear(roleField());
  await user.click(saveButton());
  expect(roleField()).toHaveAccessibleDescription("Enter a role, like Software engineering.");

  opening("beforetoggle");
  expect(roleField()).toHaveValue("Software engineering");
  expect(roleField()).not.toHaveAttribute("aria-invalid");
  opening("toggle");
  expect(roleField()).toHaveFocus();
  const { selectionStart, selectionEnd } = roleField() as HTMLInputElement;
  expect([selectionStart, selectionEnd]).toEqual([0, "Software engineering".length]);
});

it("asks for a role before saving", async () => {
  const { patches } = serveProfile();
  const { user } = await openWorkspace();

  await user.clear(roleField());
  await user.type(roleField(), "   ");
  await user.click(saveButton());
  expect(roleField()).toHaveAccessibleDescription("Enter a role, like Software engineering.");
  expect(roleField()).toHaveAttribute("aria-invalid", "true");
  expect(patches).toEqual([]);
  expect(HTMLElement.prototype.hidePopover).not.toHaveBeenCalled();
  await user.type(roleField(), "D");
  expect(roleField()).not.toHaveAttribute("aria-invalid");
});

it("keeps the form open with the reason when the save fails", async () => {
  serveProfile();
  server.use(
    http.patch("/api/me", () =>
      HttpResponse.json({ success: false, error: "Error", message: "Validation failed" }, { status: 400 })
    )
  );
  const { user } = await openWorkspace();

  await user.click(saveButton());
  const popover = within(roleField().closest("[popover]") as HTMLElement);
  expect(await popover.findByRole("alert", { hidden: true })).toHaveTextContent("Validation failed");
  expect(HTMLElement.prototype.hidePopover).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Looking for Software engineering · Internship" })).toBeInTheDocument();

  // Opening it again starts without the old failure.
  opening("beforetoggle");
  expect(popover.queryByRole("alert", { hidden: true })).not.toBeInTheDocument();
});

it("lets a new account add what it's looking for, which the first job search starts from", async () => {
  const { patches } = serveProfile({
    ...profile,
    targetRole: null,
    targetLevel: "internship",
    openToRemote: true,
    onboardingCompletedAt: null,
  });
  const { user } = await openWorkspace();
  expect(screen.getByRole("button", { name: "Add what you’re looking for" })).toBeInTheDocument();
  expect(screen.queryByText("Looking for")).not.toBeInTheDocument();
  expect(roleField()).toHaveValue("");

  open();
  await user.type(roleField(), "Software engineering");
  await user.selectOptions(levelField(), "Entry level");
  await user.click(saveButton());

  expect(patches).toEqual([
    { targetRole: "Software engineering", targetLevel: "entry_level", openToRemote: true, onboardingComplete: true },
  ]);
  expect(
    await screen.findByRole("button", { name: "Looking for Software engineering · Entry level" })
  ).toBeInTheDocument();
  // No search yet, so the openings' filters come from the profile.
  const openings = screen.getByRole("region", { name: "Openings to explore" });
  expect(within(openings).getByRole("combobox", { name: "Role level" })).toHaveValue("entry_level");
});
