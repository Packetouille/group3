import type { ThunkAction, UnknownAction } from "@reduxjs/toolkit";
import type { RootState } from "../index";
import { baseApi } from "../api/baseApi";
import { signedIn, signedOut } from "../slices/authSlice";
import { resetToasts } from "../slices/toastsSlice";

// The parts of a Supabase session the app keeps.
interface Session {
  user: { id: string; email?: string; user_metadata: { full_name?: unknown } };
}

/** Runs on every session event. A different user first gets an empty cache, so no data crosses accounts. */
export const sessionChanged =
  (session: Session | null): ThunkAction<void, RootState, unknown, UnknownAction> =>
  (dispatch, getState) => {
    const user = session?.user;
    if (user?.id !== getState().auth.userId) {
      dispatch(baseApi.util.resetApiState());
      dispatch(resetToasts());
    }
    if (!user) {
      dispatch(signedOut());
      return;
    }
    const fullName = user.user_metadata.full_name;
    dispatch(
      signedIn({ userId: user.id, email: user.email ?? null, fullName: typeof fullName === "string" ? fullName : null })
    );
  };
