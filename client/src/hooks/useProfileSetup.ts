import { useEffect, useRef } from "react";
import { useGetMeQuery, useSetUpProfileMutation } from "../store/api/profileApi";
import { useAppSelector } from "../store/hooks";

// The name given at sign-up, else the start of the email address.
const setupName = (fullName?: string | null, email?: string | null) =>
  (fullName?.trim() || email?.split("@")[0] || "New user").slice(0, 100);

/** Loads the profile, creating it (and an empty resume) on the first login. */
export function useProfileSetup() {
  const { fullName, email } = useAppSelector((state) => state.auth);
  const me = useGetMeQuery();
  const [setUp, setup] = useSetUpProfileMutation();
  const displayName = setupName(fullName, email);
  const needsSetup = me.data?.profile === null;
  // Once per mount, even when StrictMode runs the effect twice. The server would also accept a repeat.
  const started = useRef(false);

  useEffect(() => {
    if (!needsSetup || started.current) return;
    started.current = true;
    setUp({ displayName });
  }, [needsSetup, setUp, displayName]);

  return {
    ready: !!me.data?.profile,
    error: me.isError ? me.error : setup.isError ? setup.error : undefined,
    retry: () => (me.isError ? me.refetch() : setUp({ displayName })),
  };
}
