import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Waits until the page is still: no toasts on screen and no fade or slide
 * animation running. axe reads colours as they are at that moment, so a
 * half-faded toast or card can look like a contrast problem that isn't real.
 */
async function settle(page: Page) {
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, {
    timeout: 15_000,
  });
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) =>
          a.playState !== "running" ||
          a.effect?.getTiming().iterations === Infinity,
      ),
  );
}

/** Fails on serious or critical WCAG 2.1 A/AA problems, naming the elements involved. */
async function expectNoSeriousViolations(page: Page) {
  await settle(page);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  const report = serious.flatMap((v) =>
    v.nodes.map(
      (n) =>
        `${v.id} at ${n.target.join(" ")}: ${n.failureSummary?.replace(/\s+/g, " ")}`,
    ),
  );
  expect(report, `on ${page.url()}`).toEqual([]);
}

// Map tiles come from openstreetmap.org; tests don't need them, so skip the download.
test.beforeEach(async ({ page }) => {
  await page.route("https://tile.openstreetmap.org/**", (route) => route.abort());
});

async function seed(page: Page) {
  await page.goto("/#/books/new");
  await page.getByLabel("Title").fill("Make It Stick");
  await page.getByRole("textbox", { name: "Author 1" }).fill("Peter C. Brown");
  await page.getByLabel("Total pages").fill("336");
  await page.getByLabel("Status", { exact: true }).selectOption("reading");
  await page.getByLabel("Genre").fill("Psychology");
  await page.getByRole("button", { name: "Add book" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Make It Stick" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add note or quote" }).click();
  await page
    .getByRole("textbox", { name: "Note", exact: true })
    .fill("Retrieval beats rereading.");
  await page.getByRole("button", { name: "Add note", exact: true }).click();
  await expect(page.getByText("Retrieval beats rereading.")).toBeVisible();
}

for (const theme of ["light", "dark"] as const) {
  test(`main screens have no serious accessibility problems (${theme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await page.goto("/");
    await expectNoSeriousViolations(page);
    await seed(page);
    await expectNoSeriousViolations(page);

    for (const path of [
      "/#/",
      "/#/books",
      "/#/reading",
      "/#/notes",
      "/#/settings",
      "/#/books/new",
      "/#/libraries",
      "/#/libraries/mythic-society-library",
      "/#/libraries/state-central-library",
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoSeriousViolations(page);
    }

    await page.goto("/#/books");
    await page.getByRole("button", { name: "List view" }).click();
    await page.getByRole("button", { name: "Filters" }).click();
    await expectNoSeriousViolations(page);
    await page.getByRole("button", { name: "Spine view" }).click();
    await expectNoSeriousViolations(page);
    await page.getByRole("button", { name: "Grid view" }).click();
  });
}

test("the main screens fit a phone screen without sideways scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await seed(page);
  for (const path of [
    "/#/",
    "/#/books",
    "/#/notes",
    "/#/settings",
    "/#/books/new",
    "/#/libraries",
    "/#/libraries/mythic-society-library",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
  }
});
