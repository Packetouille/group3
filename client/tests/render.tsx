import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router";
import { makeStore } from "../src/store";

/** Renders with a fresh store and a router at `route`, and returns a user to click and type with. */
export function renderWithProviders(ui: ReactElement, { route = "/", store = makeStore() } = {}) {
  return {
    store,
    user: userEvent.setup(),
    ...render(
      <Provider store={store}>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </Provider>
    ),
  };
}
