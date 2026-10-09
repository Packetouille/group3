import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode, type ReactElement } from "react";
import { Provider } from "react-redux";
import { screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { makeStore } from "../src/store";
import { sessionChanged } from "../src/store/thunks/authThunks";
import { johnSession } from "./server";

interface RenderOptions {
  route?: string;
  // null is signed out; "loading" is before supabase-js has reported the saved session.
  session?: Parameters<typeof sessionChanged>[0] | "loading";
  store?: ReturnType<typeof makeStore>;
}

/** Renders like main.tsx, with a fresh store (signed in as John by default) and a router at `route`. */
export function renderWithProviders(
  ui: ReactElement,
  { route = "/", session = johnSession, store = makeStore() }: RenderOptions = {}
) {
  // What the session listener in main.tsx would do.
  if (session !== "loading") store.dispatch(sessionChanged(session));
  return {
    store,
    user: userEvent.setup(),
    ...render(
      <StrictMode>
        <Provider store={store}>
          <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
        </Provider>
      </StrictMode>
    ),
  };
}

// Render next to the app to see where it navigated.
export function CurrentUrl() {
  const { pathname, search, hash } = useLocation();
  return <output aria-label="Current URL">{pathname + search + hash}</output>;
}

export const currentUrl = () => screen.getByRole("status", { name: "Current URL" });
