import { build } from "vite";
import { expect, test } from "vitest";

// Only the finished build replaces what it takes for too new, so the light
// theme can look right during development and still be broken for players.
test("the build keeps the colors that change with the theme", async () => {
  const result = await build({ logLevel: "silent", build: { write: false } });
  const files = [result].flat().flatMap((part) => {
    if (!("output" in part)) throw new Error("The build is still watching");
    return part.output;
  });
  const styles = files
    .flatMap((file) =>
      file.type === "asset" && file.fileName.endsWith(".css")
        ? [String(file.source)]
        : [],
    )
    .join("");
  expect(styles).toContain("light-dark(");
  expect(styles).not.toContain("--lightningcss-");
});
