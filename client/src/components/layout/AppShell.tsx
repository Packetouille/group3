import { ChevronDown, LayoutGrid, LogOut, ShieldCheck, User } from "lucide-react";
import { useEffect, useId, useRef, type ToggleEvent } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router";
import { supabase } from "../../lib/supabase";
import { useGetReviewQuery } from "../../store/api/notesApi";
import { useGetMeQuery } from "../../store/api/profileApi";
import { Badge } from "../ui/Badge";
import { Logo } from "../ui/Logo";
import { Skeleton } from "../ui/Status";

// The signed-in layout: the header, then the route's page.
export function AppShell() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-line-soft bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-10 px-4 sm:px-6">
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
            <ReviewCount />
          </nav>
          <UserMenu />
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>
      <footer className="mx-auto flex w-full max-w-7xl items-center gap-2 px-4 pb-8 text-xs text-muted sm:px-6">
        <ShieldCheck aria-hidden className="size-4 shrink-0" />
        Built around your experience. Nothing added without your approval.
      </footer>
    </div>
  );
}

// Suggestions and questions waiting for review. E5 makes this open the review dialog.
function ReviewCount() {
  const { data } = useGetReviewQuery();
  return (
    <span className="flex items-center gap-2 text-sm font-medium text-muted">
      Review
      {!!data?.count && <Badge tone="brand">{data.count}</Badge>}
    </span>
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
  const buttonRef = useRef<HTMLButtonElement>(null);
  const stopClosingOnResize = useRef<() => void>(undefined);
  useEffect(() => () => stopClosingOnResize.current?.(), []);
  const navigate = useNavigate();
  const { data, isLoading } = useGetMeQuery();
  const name = data?.profile?.displayName ?? "Your account";

  // Opens under the button; a popover is placed against the window, so a resize closes it.
  function placeMenu(event: ToggleEvent<HTMLDivElement>) {
    stopClosingOnResize.current?.();
    if (event.newState !== "open" || !buttonRef.current) return;
    const menu = event.currentTarget;
    const { bottom, right } = buttonRef.current.getBoundingClientRect();
    menu.style.top = `${bottom + 8}px`;
    menu.style.right = `${document.documentElement.clientWidth - right}px`;
    const close = () => menu.hidePopover();
    window.addEventListener("resize", close);
    stopClosingOnResize.current = () => window.removeEventListener("resize", close);
  }

  async function logOut() {
    await supabase.auth.signOut({ scope: "local" });
    navigate("/");
  }

  return (
    <div className="ml-auto">
      <button
        ref={buttonRef}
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
        {/* Always present, so the button has a name while the profile loads. */}
        <span className={`text-sm font-semibold text-ink ${isLoading ? "sr-only" : "sr-only sm:not-sr-only"}`}>
          <span className="block max-w-40 truncate">{name}</span>
        </span>
        {isLoading && <Skeleton className="hidden h-4 w-24 sm:block" />}
        <ChevronDown aria-hidden className="hidden size-4 text-muted sm:block" />
      </button>
      <div
        id={menuId}
        popover="auto"
        onBeforeToggle={placeMenu}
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
