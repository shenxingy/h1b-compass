import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test as base, type Page, type Route } from "playwright/test";

// Rent-load failures log "Failed to load resource" by design; anything else in
// the console or an unhandled page error is a regression.
const test = base.extend<{ relevantErrors: string[] }>({
  relevantErrors: [
    async ({ page }, useFixture) => {
      const errors: string[] = [];
      page.on("console", (message) => {
        if (message.type() !== "error") return;
        if (/Failed to load resource|net::ERR_/.test(message.text())) return;
        errors.push(`console: ${message.text()}`);
      });
      page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
      await useFixture(errors);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

const RENT_ROUTE = "**/data/rent.json";
const rentCatalog = JSON.parse(
  readFileSync(path.join(process.cwd(), "public/data/rent.json"), "utf8"),
) as { meta: { fiscalYear: string }; areas: Record<string, { fmr_1: number }> };

// San Francisco-Oakland-Fremont, CA: rent + wages exist; 1BR FMR from the
// committed catalog so the test reads the real value the app should show.
const MSA = "41860";
const REAL_FMR = `$${rentCatalog.areas[MSA].fmr_1.toLocaleString("en-US")}/mo`;
const QUERY = "/?salary=150000&level=L3&q=true&rent=true&br=1";
const HEALTHY_HINT = `Highest HUD area FMR (1BR), FY${rentCatalog.meta.fiscalYear}`;

async function loadApp(page: Page, url = QUERY) {
  await page.goto(url);
  await expect(page.getByRole("application", { name: "Interactive prevailing wage map" }))
    .toBeVisible();
  await expect(page.locator(`#msa-row-${MSA}`)).toBeVisible();
}

async function openMobileFilters(page: Page) {
  const disclosure = page.getByRole("button", { name: /Filters/ });
  if (await disclosure.isVisible().catch(() => false)) {
    if ((await disclosure.getAttribute("aria-expanded")) !== "true") {
      await disclosure.click();
    }
  }
}

function rentAlert(page: Page) {
  return page.getByRole("alert").filter({ hasText: /rent data/i });
}

function fmrCell(page: Page) {
  return page.locator(`#msa-row-${MSA} td`).nth(1);
}

async function readWageState(page: Page) {
  return {
    rows: await page.locator("tbody tr").count(),
    qualifying: await page.getByText(/^\d+ qualifying$/).first().textContent(),
    salary: await page.getByRole("slider", { name: "Annual salary" }).inputValue(),
  };
}

test("a 503 shows an accessible failure, and one retry loads real rent in place", async ({
  page,
}) => {
  let failing = true;
  let retryRequests = 0;
  await page.route(RENT_ROUTE, async (route: Route) => {
    if (failing) {
      await route.fulfill({ status: 503, body: "Service Unavailable" });
      return;
    }
    retryRequests += 1;
    // Hold the retry open so a second click lands while it is in flight.
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });

  await loadApp(page);

  // Collapsed mobile summary still says rent is missing.
  const disclosure = page.getByRole("button", { name: /Filters/ });
  if (await disclosure.isVisible()) {
    await expect(page.getByText("Rent data unavailable", { exact: true }).first()).toBeVisible();
  }
  await openMobileFilters(page);

  const alert = rentAlert(page);
  await expect(alert).toHaveText("Couldn't load rent data (HTTP 503).");
  const rentSwitch = page.getByRole("switch", { name: /Rent layer/ });
  await expect(rentSwitch).toContainText("Rent data unavailable");
  await expect(rentSwitch).not.toContainText("HUD");
  await expect(fmrCell(page)).toHaveText("—");

  // Wage map, list and filters stay usable while rent is down.
  const wagesBefore = await readWageState(page);
  expect(wagesBefore.rows).toBeGreaterThan(0);
  await page.getByRole("combobox", { name: "Bedroom count" }).click();
  await page.getByRole("option", { name: "1 bedroom", exact: true }).click();
  await expect(page).toHaveURL(/br=1/);

  const urlBefore = page.url();
  await page.evaluate(() => {
    (window as unknown as { __sameDocument: boolean }).__sameDocument = true;
  });

  failing = false;
  await page.getByRole("button", { name: "Retry" }).dblclick();

  await expect(alert).toHaveCount(0);
  await expect(fmrCell(page)).toHaveText(REAL_FMR);
  await expect(rentSwitch).toContainText(HEALTHY_HINT);
  expect(retryRequests).toBe(1);

  // Same document, same query, same wage results.
  expect(
    await page.evaluate(
      () => (window as unknown as { __sameDocument?: boolean }).__sameDocument,
    ),
  ).toBe(true);
  expect(page.url()).toBe(urlBefore);
  expect(await readWageState(page)).toEqual(wagesBefore);
  await expect(rentSwitch).toHaveAttribute("aria-checked", "true");
});

for (const failure of [
  {
    name: "network error",
    message: "Couldn't load rent data (network error).",
    handle: (route: Route) => route.abort("connectionrefused"),
  },
  {
    name: "invalid JSON",
    message: "Couldn't load rent data (invalid data).",
    handle: (route: Route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: "{not json" }),
  },
  {
    name: "wrong payload shape",
    message: "Couldn't load rent data (invalid data).",
    handle: (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ areas: { [MSA]: { fmr_1: "expensive" } } }),
      }),
  },
  ...[
    { name: "malformed HUD area list", hudAreas: {} },
    {
      name: "missing HUD area code",
      hudAreas: [{ name: "Area", fy: 2027, fmr: [800, 900, 1000, 1100, 1200] }],
    },
    {
      name: "invalid HUD area bedroom values",
      hudAreas: [{ code: "area", name: "Area", fy: 2027, fmr: null }],
    },
  ].map(({ name, hudAreas }) => ({
    name,
    message: "Couldn't load rent data (invalid data).",
    handle: (route: Route) => route.fulfill({
      json: { areas: { [MSA]: { ...rentCatalog.areas[MSA], hud_areas: hudAreas } } },
    }),
  })),
]) {
  test(`${failure.name} is reported as a rent failure`, async ({ page }) => {
    await page.route(RENT_ROUTE, failure.handle);
    await loadApp(page);
    await openMobileFilters(page);
    await expect(rentAlert(page)).toHaveText(failure.message);
    await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
    await expect(fmrCell(page)).toHaveText("—");
  });
}

test("a successful load with missing areas is not a failure", async ({ page }) => {
  const areas = { ...rentCatalog.areas };
  delete areas[MSA];
  await page.route(RENT_ROUTE, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ meta: rentCatalog.meta, areas }),
    }),
  );
  await loadApp(page);
  await openMobileFilters(page);

  await expect(page.getByRole("switch", { name: /Rent layer/ })).toContainText(HEALTHY_HINT);
  await expect(rentAlert(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);
  await expect(page.getByText("Rent data unavailable")).toHaveCount(0);
  await expect(fmrCell(page)).toHaveText("—");
  await expect(page.getByText("No rent data", { exact: true })).toBeVisible();
});

test("a healthy load needs no retry and keeps the HUD label", async ({ page }) => {
  await loadApp(page);
  await openMobileFilters(page);
  await expect(page.getByRole("switch", { name: /Rent layer/ })).toContainText(HEALTHY_HINT);
  await expect(rentAlert(page)).toHaveCount(0);
  await expect(fmrCell(page)).toHaveText(REAL_FMR);
});
