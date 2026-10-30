import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export interface SignedInUser {
  userId: string;
  email: string | null;
  // The name given at sign-up, for first-login setup.
  fullName: string | null;
}

export interface AuthState extends Partial<SignedInUser> {
  // "loading" until supabase-js reports the saved session, if there is one.
  status: "loading" | "signedOut" | "signedIn";
  // Set by Log out, so the next login starts fresh instead of returning to the page left behind.
  loggedOut?: boolean;
}

const initialState: AuthState = { status: "loading" };

// Tokens never come here: supabase-js keeps the session.
const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    signedIn: (_state, action: PayloadAction<SignedInUser>): AuthState => ({ status: "signedIn", ...action.payload }),
    // Log out was chosen; the session listener signs the app out next.
    logOutStarted: (state) => {
      state.loggedOut = true;
    },
    signedOut: (state): AuthState =>
      state.loggedOut ? { status: "signedOut", loggedOut: true } : { status: "signedOut" },
  },
});

export const { signedIn, logOutStarted, signedOut } = authSlice.actions;
export default authSlice.reducer;
