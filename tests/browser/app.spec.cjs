const { test, expect } = require("@playwright/test");
test("ContentPilot loads the account form", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#languageButton")).toBeVisible();
  await expect(page.locator("#authEmail")).toBeVisible();
  await expect(page.locator("#authPassword")).toBeVisible();
  await expect(page.locator("#authSubmit")).toBeVisible();
});
test("ContentPilot has no horizontal page overflow", async ({ page }) => {
  await page.goto("/");
  const dimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }));
  expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport + 1);
});
