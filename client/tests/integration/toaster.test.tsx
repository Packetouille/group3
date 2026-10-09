import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Toaster, toastDuration } from "../../src/components/ui/Toaster";
import { showToast } from "../../src/store/slices/toastsSlice";
import { renderWithProviders } from "../render";

afterEach(() => {
  vi.useRealTimers();
});

it("announces a toast, and removes it after a few seconds", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const { store } = renderWithProviders(<Toaster />);
  act(() => {
    store.dispatch(showToast("Can't reach the server."));
  });
  const toast = screen.getByText("Can't reach the server.");
  expect(toast.closest("[aria-live]")).toHaveAttribute("aria-live", "polite");

  await act(() => vi.advanceTimersByTimeAsync(toastDuration - 1));
  expect(toast).toBeInTheDocument();
  await act(() => vi.advanceTimersByTimeAsync(1));
  expect(toast).not.toBeInTheDocument();
});

it("keeps each toast's own timer when another toast arrives", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const { store } = renderWithProviders(<Toaster />);
  act(() => {
    store.dispatch(showToast("Can't reach the server."));
  });
  await act(() => vi.advanceTimersByTimeAsync(toastDuration - 1000));
  act(() => {
    store.dispatch(showToast("That took too long. Please try again."));
  });
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(screen.queryByText("Can't reach the server.")).not.toBeInTheDocument();
  expect(screen.getByText("That took too long. Please try again.")).toBeInTheDocument();
});

it("waits while the toast has focus, so it can be read and dismissed", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const { store } = renderWithProviders(<Toaster />);
  act(() => {
    store.dispatch(showToast("Can't reach the server."));
  });
  act(() => screen.getByRole("button", { name: "Dismiss" }).focus());
  // The pointer passing over and leaving doesn't end the wait while focus stays.
  fireEvent.mouseEnter(screen.getByText("Can't reach the server."));
  fireEvent.mouseLeave(screen.getByText("Can't reach the server."));
  await act(() => vi.advanceTimersByTimeAsync(toastDuration * 2));
  expect(screen.getByText("Can't reach the server.")).toBeInTheDocument();

  act(() => screen.getByRole("button", { name: "Dismiss" }).blur());
  await act(() => vi.advanceTimersByTimeAsync(toastDuration));
  expect(screen.queryByText("Can't reach the server.")).not.toBeInTheDocument();
});

it("removes a toast when it's dismissed, leaving the others", async () => {
  const { store, user } = renderWithProviders(<Toaster />);
  act(() => {
    store.dispatch(showToast("Can't reach the server."));
    store.dispatch(showToast("That took too long. Please try again."));
  });
  await user.click(screen.getAllByRole("button", { name: "Dismiss" })[0]);
  expect(screen.queryByText("Can't reach the server.")).not.toBeInTheDocument();
  expect(screen.getByText("That took too long. Please try again.")).toBeInTheDocument();
});
