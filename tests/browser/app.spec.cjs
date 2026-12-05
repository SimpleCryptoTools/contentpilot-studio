const { test, expect } = require("@playwright/test");

test("ContentPilot loads and language toggle switches direction", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#languageButton")).toBeVisible();
  await expect(page.locator("#authEmail")).toBeVisible();
  await page.locator("#languageButton").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.locator("#languageButton").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "fa");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("ContentPilot auth form toggles login/register mode", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#authEmail")).toBeVisible();
  await page.locator("#authToggle").click();
  await expect(page.locator("#authPassword")).toBeVisible();
});

test("ContentPilot has no horizontal page overflow", async ({ page }) => {
  await page.goto("/");
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    page: document.documentElement.scrollWidth
  }));
  expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport + 1);
});
