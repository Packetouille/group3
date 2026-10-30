import { expect, it } from "vitest";
import { makeStore } from "../../src/store";
import { profileApi } from "../../src/store/api/profileApi";
import { logOutStarted } from "../../src/store/slices/authSlice";
import { showToast } from "../../src/store/slices/toastsSlice";
import { sessionChanged } from "../../src/store/thunks/authThunks";
import { johnSession } from "../server";

const janeSession = {
  user: { id: "7b4c2d63-8e2f-4a1b-9c0d-3e5f7a9b1c2d", email: "jane.doe@example.com", user_metadata: {} },
};

// John is signed in, with his profile cached and a toast showing.
async function johnsStore() {
  const store = makeStore();
  store.dispatch(sessionChanged(johnSession));
  await store.dispatch(profileApi.endpoints.getMe.initiate());
  store.dispatch(showToast("Can't reach the server."));
  return store;
}

const cached = (store: ReturnType<typeof makeStore>) => Object.keys(store.getState().api.queries);

it("clears the previous account's data when another account signs in", async () => {
  const store = await johnsStore();
  expect(cached(store)).toEqual(["getMe(undefined)"]);

  store.dispatch(sessionChanged(janeSession));
  expect(cached(store)).toEqual([]);
  expect(store.getState().toasts.items).toEqual([]);
  expect(store.getState().auth).toEqual({
    status: "signedIn",
    userId: janeSession.user.id,
    email: "jane.doe@example.com",
    fullName: null,
  });
});

it("clears it on sign-out", async () => {
  const store = await johnsStore();
  store.dispatch(sessionChanged(null));
  expect(cached(store)).toEqual([]);
  expect(store.getState().auth).toEqual({ status: "signedOut" });
});

it("keeps it when the same account's token is refreshed", async () => {
  const store = await johnsStore();
  store.dispatch(sessionChanged(johnSession));
  expect(cached(store)).toEqual(["getMe(undefined)"]);
  expect(store.getState().toasts.items).toHaveLength(1);
  expect(store.getState().auth).toMatchObject({ status: "signedIn", fullName: "John Doe" });
});

it("remembers that Log out was chosen until the next login", async () => {
  const store = await johnsStore();
  store.dispatch(logOutStarted());
  store.dispatch(sessionChanged(null));
  expect(store.getState().auth).toEqual({ status: "signedOut", loggedOut: true });

  store.dispatch(sessionChanged(johnSession));
  expect(store.getState().auth).not.toHaveProperty("loggedOut");
});
