import { ChevronDown, LayoutGrid, LogOut, ShieldCheck, User } from "lucide-react";
import { useId } from "react";
import { Link, NavLink, Outlet } from "react-router";
import { usePopoverUnder } from "../../hooks/usePopoverUnder";
import { useReview, type OpenReview } from "../../hooks/useReview";
import { supabase } from "../../lib/supabase";
import { useGetMeQuery } from "../../store/api/profileApi";
import { useAppDispatch } from "../../store/hooks";
import { logOutStarted } from "../../store/slices/authSlice";
import { ReviewDialog } from "../features/Updates/ReviewDialog";
import { Badge } from "../ui/Badge";
import { Logo } from "../ui/Logo";

// The signed-in layout: the header, then the route's page. The review opens from both, so it lives here.
export function AppShell() {
  const review = useReview();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-line-soft bg-white">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center gap-10 px-4 sm:px-6">
          <Link to="/workspace">
            <Logo />
          </Link>
          {/* On small screens the workspace has its own section tabs instead. */}
          <nav aria-label="Main" className="hidden h-full items-center gap-8 sm:flex">
            <NavLink
              to="/workspace"
              className={({ isActive }) =>
                `flex h-full items-center gap-2 border-b-2 text-sm font-medium ${isActive ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"}`
              }
            >
              <LayoutGrid aria-hidden className="size-4" />
              Workspace
            </NavLink>
            <button
              type="button"
              onClick={() => review.open()}
              className="flex items-center gap-2 text-sm font-medium text-muted hover:text-ink"
            >
              Review {review.count > 0 && <Badge tone="brand">{review.count}</Badge>}
            </button>
          </nav>
          <UserMenu />
        </div>
      </header>
      <main className="mx-auto w-full max-w-[90rem] flex-1 px-4 py-8 sm:px-6">
        <Outlet context={review.open satisfies OpenReview} />
      </main>
      <ReviewDialog review={review} />
      <footer className="mx-auto flex w-full max-w-[90rem] items-center gap-2 px-4 pb-8 text-xs text-muted sm:px-6">
        <ShieldCheck aria-hidden className="size-4 shrink-0" />
        Built around your experience. Nothing added without your approval.
      </footer>
    </div>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join("");

// A native popover, so Escape and a click outside close it.
function UserMenu() {
  const menuId = useId();
  const { anchorRef, onBeforeToggle } = usePopoverUnder<HTMLButtonElement>();
  // ProtectedRoute renders the shell only once the profile has loaded.
  const { data } = useGetMeQuery();
  const name = data?.profile?.displayName ?? "Your account";
  const dispatch = useAppDispatch();

  // The session listener signs the app out, and ProtectedRoute then shows the landing page.
  function logOut() {
    dispatch(logOutStarted());
    void supabase.auth.signOut({ scope: "local" });
  }

  return (
    <div className="ml-auto">
      <button
        ref={anchorRef}
        type="button"
        popoverTarget={menuId}
        className="flex items-center gap-3 rounded-lg p-1 text-left hover:bg-canvas"
      >
        <span
          aria-hidden
          className="flex size-10 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand"
        >
          {data?.profile ? initials(data.profile.displayName) : <User className="size-4" />}
        </span>
        <span className="sr-only text-sm font-semibold text-ink sm:not-sr-only">
          <span className="block max-w-40 truncate">{name}</span>
        </span>
        <ChevronDown aria-hidden className="hidden size-4 text-muted sm:block" />
      </button>
      <div
        id={menuId}
        popover="auto"
        onBeforeToggle={onBeforeToggle}
        className="fixed inset-auto m-0 w-60 rounded-xl border border-line-soft bg-white p-2 shadow-lg"
      >
        <p className="truncate px-3 py-2 text-sm font-semibold text-ink">{name}</p>
        <button
          type="button"
          onClick={logOut}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink hover:bg-canvas"
        >
          <LogOut aria-hidden className="size-4 text-muted" />
          Log out
        </button>
      </div>
    </div>
  );
}
