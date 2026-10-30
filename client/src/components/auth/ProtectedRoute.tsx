import type { ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { useProfileSetup } from "../../hooks/useProfileSetup";
import { useAppSelector } from "../../store/hooks";
import { ErrorState } from "../ui/ErrorState";
import { Spinner } from "../ui/Status";

// For signed-in pages. Nothing inside renders, so no request goes out, until the session and the profile are ready.
export function ProtectedRoute() {
  const { status, userId, loggedOut } = useAppSelector((state) => state.auth);
  const location = useLocation();
  if (status === "loading") return <FullPage />;
  if (status === "signedOut") {
    // After Log out, back to the page itself, without details like the selected job.
    const from = loggedOut ? location.pathname : location.pathname + location.search + location.hash;
    const redirect = new URLSearchParams({ redirect: from });
    return <Navigate to={`/?${redirect}`} replace />;
  }
  // A fresh setup for each account.
  return <ProfileReady key={userId} />;
}

function ProfileReady() {
  const { ready, error, retry } = useProfileSetup();
  // A failed refresh keeps the loaded profile, so the page stays.
  if (ready) return <Outlet />;
  if (error) {
    return (
      <FullPage>
        <ErrorState error={error} onRetry={retry} />
      </FullPage>
    );
  }
  return <FullPage />;
}

interface FullPageProps {
  children?: ReactNode;
}

function FullPage({ children = <Spinner /> }: FullPageProps) {
  return <main className="flex min-h-screen items-center justify-center p-6">{children}</main>;
}
