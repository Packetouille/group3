import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { TextField } from "../../src/components/ui/TextField";

it("links the hint to the input, and an error in its place", () => {
  const hint = "Use at least 8 characters.";
  const { rerender } = render(<TextField label="Password" hint={hint} />);
  const input = screen.getByLabelText("Password");
  expect(input).toHaveAccessibleDescription(hint);
  expect(input).not.toBeInvalid();

  const error = "Your password needs at least 8 characters.";
  rerender(<TextField label="Password" hint={hint} error={error} />);
  expect(input).toHaveAccessibleDescription(error);
  expect(input).toBeInvalid();
  expect(screen.queryByText(hint)).not.toBeInTheDocument();
});
