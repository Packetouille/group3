import { ArrowRight, CircleCheck, Eye, EyeOff } from "lucide-react";
import { useAuthForm } from "../../hooks/useAuthForm";
import type { AuthMode } from "../../utils/authValidation";
import { Button, IconButton } from "../ui/Button";
import { SegmentedControl } from "../ui/SegmentedControl";
import { TextField } from "../ui/TextField";

const modes = [
  { value: "signUp", label: "Create account" },
  { value: "logIn", label: "Log in" },
] as const;

interface AuthCardProps {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
}

export function AuthCard({ mode, onModeChange }: AuthCardProps) {
  const {
    form,
    errors,
    failure,
    busy,
    showPassword,
    toggleShowPassword,
    change,
    submit,
    fullNameRef,
    emailRef,
    passwordRef,
    failureRef,
  } = useAuthForm(mode);
  const signingUp = mode === "signUp";

  return (
    <div id="auth-card" className="rounded-3xl border border-line-soft bg-white p-6 shadow-xl shadow-brand/5 sm:p-10">
      <SegmentedControl label="Create an account or log in" options={modes} value={mode} onChange={onModeChange} />
      <h2 className="mt-8 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
        {signingUp ? "Your next chapter starts here." : "Welcome back."}
      </h2>
      <p className="mt-2 text-muted">
        {signingUp ? "A stronger resume, one experience at a time." : "Pick up where you left off."}
      </p>

      <form noValidate onSubmit={submit} className="mt-8 flex flex-col gap-5">
        {signingUp && (
          <TextField
            ref={fullNameRef}
            label="Full name"
            autoComplete="name"
            placeholder="Jordan Rivera"
            value={form.fullName}
            onChange={change("fullName")}
            error={errors.fullName}
          />
        )}
        <TextField
          ref={emailRef}
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@university.edu"
          value={form.email}
          onChange={change("email")}
          error={errors.email}
        />
        <TextField
          ref={passwordRef}
          label="Password"
          type={showPassword ? "text" : "password"}
          autoComplete={signingUp ? "new-password" : "current-password"}
          placeholder={signingUp ? "Create a password" : "Your password"}
          hint={signingUp ? "Use at least 8 characters." : undefined}
          value={form.password}
          onChange={change("password")}
          error={errors.password}
          trailing={
            <IconButton label={showPassword ? "Hide password" : "Show password"} onClick={toggleShowPassword}>
              {showPassword ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
            </IconButton>
          }
        />
        {failure && (
          <p
            ref={failureRef}
            role="alert"
            tabIndex={-1}
            className="rounded-lg bg-bad-soft px-3.5 py-2.5 text-sm font-medium text-bad"
          >
            {failure}
          </p>
        )}
        <Button type="submit" busy={busy} className="mt-1 h-12">
          {signingUp ? "Create your free account" : "Log in"}
          <ArrowRight aria-hidden className="size-4" />
        </Button>
      </form>

      {signingUp && (
        <p className="mt-8 flex items-center justify-center gap-2 border-t border-line-soft pt-6 text-sm text-muted">
          <CircleCheck aria-hidden className="size-4 text-good" />
          Free. No credit card needed.
        </p>
      )}
    </div>
  );
}
