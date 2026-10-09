import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { supabase } from "../lib/supabase";
import {
  authErrorMessage,
  validateLogIn,
  validateSignUp,
  type AuthErrors,
  type AuthForm,
  type AuthMode,
} from "../utils/authValidation";

/** The create-account and log-in form: its fields, checks, focus, and the request to Supabase. */
export function useAuthForm(mode: AuthMode) {
  const [form, setForm] = useState<AuthForm>({ fullName: "", email: "", password: "" });
  const [errors, setErrors] = useState<AuthErrors>({});
  const [failure, setFailure] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const fullNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const failureRef = useRef<HTMLParagraphElement>(null);

  // Another tab starts without the last one's messages.
  const [shownMode, setShownMode] = useState(mode);
  if (shownMode !== mode) {
    setShownMode(mode);
    setErrors({});
    setFailure(undefined);
  }

  // The tab on screen, so an answer for a tab the user has since left is dropped.
  const shownModeRef = useRef(mode);
  useEffect(() => {
    shownModeRef.current = mode;
  }, [mode]);

  // The button was disabled while sending, so focus moves to what went wrong.
  useEffect(() => {
    if (failure) failureRef.current?.focus();
  }, [failure]);

  const change = (field: keyof AuthForm) => (event: ChangeEvent<HTMLInputElement>) => {
    const { value } = event.target;
    setForm((current) => ({ ...current, [field]: value }));
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const signingUp = mode === "signUp";
    const found = signingUp ? validateSignUp(form) : validateLogIn(form);
    setErrors(found);
    setFailure(undefined);
    const firstInvalid = [found.fullName && fullNameRef, found.email && emailRef, found.password && passwordRef].find(
      Boolean
    );
    if (firstInvalid) {
      firstInvalid.current?.focus();
      return;
    }

    const report = (message: string) => {
      if (shownModeRef.current === mode) setFailure(message);
    };
    setBusy(true);
    // Password managers save what's sent from a password field.
    setShowPassword(false);
    try {
      const email = form.email.trim();
      const { data, error } = signingUp
        ? await supabase.auth.signUp({
            email,
            password: form.password,
            options: { data: { full_name: form.fullName.trim() } },
          })
        : await supabase.auth.signInWithPassword({ email, password: form.password });
      // On success, the session listener signs the user in and the landing page moves on.
      if (error) report(authErrorMessage(error));
      // Only when the Supabase project requires email confirmation (it's off in development).
      else if (!data.session) report("Check your email to confirm your account, then log in.");
    } catch (error) {
      report(authErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return {
    form,
    errors,
    failure,
    busy,
    showPassword,
    toggleShowPassword: () => setShowPassword((shown) => !shown),
    change,
    submit,
    fullNameRef,
    emailRef,
    passwordRef,
    failureRef,
  };
}
