import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { MonthField } from "../../src/components/ui/MonthField";

it("keeps half a date as no date, and lets a date that arrives later replace it", async () => {
  const onChange = vi.fn();
  const { rerender } = render(<MonthField label="End date" value="2026-01" onChange={onChange} />);
  const user = userEvent.setup();
  const field = within(screen.getByRole("group", { name: "End date" }));

  await user.selectOptions(field.getByRole("combobox", { name: "Year" }), "Year");
  expect(onChange).toHaveBeenLastCalledWith(null);
  rerender(<MonthField label="End date" value={null} onChange={onChange} />);
  expect(field.getByRole("combobox", { name: "Month" })).toHaveValue("01");
  expect(field.getByRole("combobox", { name: "Year" })).toHaveValue("");

  // Another copy's date, from Load the latest.
  rerender(<MonthField label="End date" value="2026-03" onChange={onChange} />);
  expect(field.getByRole("combobox", { name: "Month" })).toHaveValue("03");
  expect(field.getByRole("combobox", { name: "Year" })).toHaveValue("2026");
  await user.selectOptions(field.getByRole("combobox", { name: "Year" }), "2025");
  expect(onChange).toHaveBeenLastCalledWith("2025-03");
});
