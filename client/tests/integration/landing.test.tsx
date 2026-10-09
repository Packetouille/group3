import { act, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import App from "../../src/App";
import { renderWithProviders } from "../render";
import { session, supabase } from "../supabase";

const renderLanding = () => renderWithProviders(<App />, { session: null });
const createAccount = () => screen.getByRole("button", { name: "Create your free account" });

it("checks each field before creating an account, and focuses the first problem", async () => {
  const { user } = renderLanding();
  await user.type(screen.getByLabelText("Password"), "short");
  await user.click(createAccount());

  expect(screen.getByLabelText("Full name")).toHaveAccessibleDescription("Enter your name.");
  expect(screen.getByLabelText("Full name")).toHaveFocus();
  expect(screen.getByLabelText("Email address")).toHaveAccessibleDescription("Enter your email address.");
  expect(screen.getByLabelText("Password")).toHaveAccessibleDescription("Use at least 8 characters.");
  expect(supabase.auth.signUp).not.toHaveBeenCalled();
});

it("creates the account with the name, and shows it's busy until Supabase answers", async () => {
  let answer = () => {};
  supabase.auth.signUp.mockImplementation(
    () => new Promise((resolve) => (answer = () => resolve(session("test-token"))))
  );
  const { user } = renderLanding();
  await user.type(screen.getByLabelText("Full name"), "  Jane Doe ");
  await user.type(screen.getByLabelText("Email address"), "jane.doe@example.com");
  await user.type(screen.getByLabelText("Password"), "correct horse");
  await user.click(createAccount());

  expect(supabase.auth.signUp).toHaveBeenCalledWith({
    email: "jane.doe@example.com",
    password: "correct horse",
    options: { data: { full_name: "Jane Doe" } },
  });
  expect(createAccount()).toBeDisabled();
  await act(async () => answer());
  expect(createAccount()).toBeEnabled();
});

it("says in plain words when the account already exists, and moves focus there", async () => {
  supabase.auth.signUp.mockResolvedValueOnce({
    data: { session: null },
    error: { code: "user_already_exists", message: "User already registered" },
  });
  const { user } = renderLanding();
  await user.type(screen.getByLabelText("Full name"), "John Doe");
  await user.type(screen.getByLabelText("Email address"), "john.doe@example.com");
  await user.type(screen.getByLabelText("Password"), "correct horse");
  await user.click(createAccount());

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("An account with that email already exists. Log in instead.");
  expect(alert).toHaveFocus();
});

it.each([
  [{ code: "invalid_credentials", message: "Invalid login credentials" }, "That email and password don't match."],
  [{ name: "AuthRetryableFetchError", message: "Failed to fetch" }, "Can't reach the sign-in service."],
  [{ code: "unexpected_failure", message: "Database error" }, "Something went wrong. Please try again."],
])("logs in from the header link, and explains a refusal: %j", async (error, message) => {
  supabase.auth.signInWithPassword.mockResolvedValueOnce({ data: { session: null }, error });
  const { user } = renderLanding();
  await user.click(screen.getByRole("link", { name: "Log in" }));
  expect(screen.getByRole("radio", { name: "Log in" })).toBeChecked();
  expect(screen.queryByLabelText("Full name")).not.toBeInTheDocument();

  await user.type(screen.getByLabelText("Email address"), "john.doe@example.com");
  await user.type(screen.getByLabelText("Password"), "not-his-password");
  await user.click(screen.getByRole("button", { name: "Log in" }));
  expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
    email: "john.doe@example.com",
    password: "not-his-password",
  });
  expect(await screen.findByRole("alert")).toHaveTextContent(message);
});

it("drops an answer that arrives after switching tabs", async () => {
  let answer = () => {};
  supabase.auth.signInWithPassword.mockImplementation(
    () =>
      new Promise(
        (resolve) =>
          (answer = () =>
            resolve({
              data: { session: null },
              error: { code: "invalid_credentials", message: "Invalid login credentials" },
            }))
      )
  );
  const { user } = renderLanding();
  await user.click(screen.getByRole("radio", { name: "Log in" }));
  await user.type(screen.getByLabelText("Email address"), "john.doe@example.com");
  await user.type(screen.getByLabelText("Password"), "not-his-password");
  await user.click(screen.getByRole("button", { name: "Log in" }));

  await user.click(screen.getByRole("radio", { name: "Create account" }));
  await act(async () => answer());
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(createAccount()).toBeEnabled();
});

it("starts the other tab without the last one's messages, keeping what was typed", async () => {
  const { user } = renderLanding();
  await user.type(screen.getByLabelText("Email address"), "jane");
  await user.click(createAccount());
  const message = "Enter an email address like you@university.edu.";
  expect(screen.getByLabelText("Email address")).toHaveAccessibleDescription(message);

  await user.click(screen.getByRole("radio", { name: "Log in" }));
  expect(screen.getByLabelText("Email address")).not.toHaveAttribute("aria-invalid");
  expect(screen.queryByText(message)).not.toBeInTheDocument();
  expect(screen.getByLabelText("Email address")).toHaveValue("jane");
});

it("asks to confirm the email when Supabase signs up without signing in", async () => {
  supabase.auth.signUp.mockResolvedValueOnce({ data: { session: null }, error: null });
  const { user } = renderLanding();
  await user.type(screen.getByLabelText("Full name"), "Jane Doe");
  await user.type(screen.getByLabelText("Email address"), "jane.doe@example.com");
  await user.type(screen.getByLabelText("Password"), "correct horse");
  await user.click(createAccount());
  expect(await screen.findByRole("alert")).toHaveTextContent("Check your email to confirm your account, then log in.");
});

it("hides the password again when the form is sent", async () => {
  const { user } = renderLanding();
  await user.click(screen.getByRole("button", { name: "Show password" }));
  await user.type(screen.getByLabelText("Full name"), "Jane Doe");
  await user.type(screen.getByLabelText("Email address"), "jane.doe@example.com");
  await user.type(screen.getByLabelText("Password"), "correct horse");
  await user.click(createAccount());
  expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
});

it("shows the password on request", async () => {
  const { user } = renderLanding();
  expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
  await user.click(screen.getByRole("button", { name: "Show password" }));
  expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
  await user.click(screen.getByRole("button", { name: "Hide password" }));
  expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
});
