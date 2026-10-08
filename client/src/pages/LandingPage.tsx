import { ArrowRight, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Navigate, useSearchParams } from "react-router";
import { AuthCard } from "../components/auth/AuthCard";
import { Logo } from "../components/ui/Logo";
import { Spinner } from "../components/ui/Status";
import { useAppSelector } from "../store/hooks";
import { redirectTarget, type AuthMode } from "../utils/authValidation";

const steps = [
  {
    title: "Start with what you know.",
    text: "Add your education, skills, and projects. Every experience has a place.",
  },
  {
    title: "Make your progress count.",
    text: "Share something new. Review thoughtful, grounded resume suggestions.",
  },
  {
    title: "Find your next opening.",
    text: "Explore potential job matches, see why they fit, and take the next step.",
  },
];

export function LandingPage() {
  const status = useAppSelector((state) => state.auth.status);
  const [searchParams] = useSearchParams();
  // Someone sent here from a signed-in page has an account already.
  const [mode, setMode] = useState<AuthMode>(searchParams.has("redirect") ? "logIn" : "signUp");

  // Also where a new sign-in lands, once the session listener reports it.
  if (status === "signedIn") return <Navigate to={redirectTarget(searchParams.get("redirect"))} replace />;
  // A returning visitor's saved session may need a refresh first; showing the page meanwhile would flash it.
  if (status === "loading") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-paper">
        <Spinner />
      </main>
    );
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-paper">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <Logo />
        <nav aria-label="Main" className="flex items-center gap-8">
          <a href="#how-it-works" className="hidden text-sm text-muted hover:text-ink sm:block">
            How it works
          </a>
          <a
            href="#auth-card"
            onClick={() => setMode("logIn")}
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-canvas"
          >
            Log in
            <ArrowRight aria-hidden className="size-4" />
          </a>
        </nav>
      </header>

      <main>
        <div className="mx-auto grid max-w-7xl gap-12 px-6 pt-6 pb-16 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:gap-16 lg:pt-16">
          <section>
            <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-brand uppercase">
              <span aria-hidden className="size-1.5 rounded-full bg-brand" />
              Big ambitions. Real experience.
            </p>
            <h1 className="mt-6 text-5xl leading-[1.05] font-semibold tracking-[-0.035em] text-ink sm:text-6xl xl:text-[4.25rem]">
              You’ve done more than you think. <span className="block text-brand">Let it open doors.</span>
            </h1>
            <p className="mt-8 max-w-xl text-lg text-muted">
              Turn your classes, projects, and everyday wins into a resume that grows with you. Then find opportunities
              that fit.
            </p>
            <div className="mt-10 border-l-2 border-brand-soft pl-6">
              <p className="text-xs font-semibold tracking-[0.15em] text-muted uppercase">From your experience</p>
              <p className="mt-2 text-muted">“I built a class project with React and SQL to track inventory.”</p>
              <p className="mt-4 text-xs font-semibold tracking-[0.15em] text-brand uppercase">To a stronger resume</p>
              <p className="mt-2 text-ink">Built an inventory tracking application using React and SQL.</p>
            </div>
            <p className="mt-6 flex items-center gap-2 text-sm text-muted">
              <ShieldCheck aria-hidden className="size-4 text-good" />
              Your experience. AI suggestions. Always your final say.
            </p>
          </section>

          <div className="relative isolate">
            <div aria-hidden className="absolute -inset-6 -z-10 rounded-[45%] bg-brand-soft/70 sm:-inset-10" />
            <AuthCard mode={mode} onModeChange={setMode} />
          </div>
        </div>

        <section id="how-it-works" className="mx-auto max-w-7xl px-6">
          <h2 className="sr-only">How it works</h2>
          <ol className="grid gap-8 border-t border-line-soft py-12 md:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-brand-soft bg-white text-sm text-brand">
                  0{index + 1}
                </span>
                <div>
                  <h3 className="font-semibold text-ink">{step.title}</h3>
                  <p className="mt-2 text-muted">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="mx-auto max-w-7xl px-6">
        <div className="flex w-full items-center justify-between gap-4 border-t border-line-soft py-8">
          <p className="font-semibold text-ink">A little progress. A lot of possibility.</p>
          <p className="text-xs text-muted">© 2026 ResumeIQ</p>
        </div>
      </footer>
    </div>
  );
}
