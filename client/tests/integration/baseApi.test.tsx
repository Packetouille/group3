import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, it } from "vitest";
import { useGetHealthQuery } from "../../src/store/api/baseApi";
import { renderWithProviders } from "../render";
import { server } from "../server";

function Health() {
  const { data } = useGetHealthQuery();
  return <p>{data ? `Database ${data.database}` : "Checking"}</p>;
}

it("reaches the API and unwraps its { success, data } response", async () => {
  server.use(
    http.get("/api/health", () => HttpResponse.json({ success: true, data: { status: "ok", database: "up" } }))
  );
  renderWithProviders(<Health />);
  expect(await screen.findByText("Database up")).toBeInTheDocument();
});
