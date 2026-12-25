import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import { App } from "./App";

test("zeigt den Plattformnamen als Hauptüberschrift", () => {
  render(<App />);

  expect(
    screen.getByRole("heading", { level: 1, name: "GameHub" }),
  ).toBeInTheDocument();
});
