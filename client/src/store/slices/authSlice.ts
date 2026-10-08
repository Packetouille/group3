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
}

const initialState: AuthState = { status: "loading" };

// Tokens never come here: supabase-js keeps the session.
const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    signedIn: (_state, action: PayloadAction<SignedInUser>): AuthState => ({ status: "signedIn", ...action.payload }),
    signedOut: (): AuthState => ({ status: "signedOut" }),
  },
});

export const { signedIn, signedOut } = authSlice.actions;
export default authSlice.reducer;
