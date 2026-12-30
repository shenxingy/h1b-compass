import { expect, test as base, type Page } from "playwright/test";

const test = base.extend<{ relevantErrors: string[] }>({
  relevantErrors: [
    async ({ page }, useFixture) => {
      const errors: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") {
          errors.push(`console: ${message.text()}`);
        }
      });
      page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
      await useFixture(errors);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

async function loadApp(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("application", { name: "Interactive prevailing wage map" }))
    .toBeVisible();
  await expect(page.getByText("846 official OFLC occupations")).toHaveCount(1);
}

async function openMobileFilters(page: Page) {
  const disclosure = page.getByRole("button", { name: /Filters/ });
  if (await disclosure.isVisible().catch(() => false)) {
    if ((await disclosure.getAttribute("aria-expanded")) !== "true") {
      await disclosure.click();
    }
  }
}

function occupationTrigger(page: Page) {
  return page.getByRole("button", {
    name: /Software Developers|Data Scientists|Financial and Investment Analysts|Environmental Engineers/,
  });
}

async function expectSelectAttachedToTrigger(page: Page, triggerName: string) {
  const trigger = page.getByRole("combobox", { name: triggerName });
  const popup = page.locator('[data-slot="select-content"][data-open]');
  // The menu grows from 95% while it opens, so its box is only final once its animations have ended.
  await popup.evaluate((element) =>
    Promise.all(element.getAnimations().map((animation) => animation.finished)),
  );
  const [triggerBox, popupBox, side] = await Promise.all([
    trigger.boundingBox(),
    popup.boundingBox(),
    popup.getAttribute("data-side"),
  ]);

  expect(triggerBox).not.toBeNull();
  expect(popupBox).not.toBeNull();
  expect(Math.abs(popupBox!.x - triggerBox!.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(popupBox!.width - triggerBox!.width)).toBeLessThanOrEqual(2);
  if (side === "bottom") {
    expect(Math.abs(popupBox!.y - (triggerBox!.y + triggerBox!.height + 4)))
      .toBeLessThanOrEqual(2);
  } else {
    expect(side).toBe("top");
    expect(Math.abs(triggerBox!.y - (popupBox!.y + popupBox!.height + 4)))
      .toBeLessThanOrEqual(2);
  }
}

test("responsive shell has no viewport overflow or header overlap", async ({ page }) => {
  await loadApp(page);
  const metrics = await page.evaluate(() => {
    const brand = document.querySelector("header h1")!.getBoundingClientRect();
    const search = document
      .querySelector('input[aria-label="Search metro areas"]')!
      .getBoundingClientRect();
    const share = document
      .querySelector('button[aria-label="Copy shareable link"]')!
      .getBoundingClientRect();
    const feedback = document
      .querySelector('a[aria-label="Email H1B Compass feedback"]')!
      .getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      brandSearchOverlap: brand.right - search.left,
      searchFeedbackOverlap: search.right - feedback.left,
      feedbackShareOverlap: feedback.right - share.left,
      mapHeight: document
        .querySelector('[aria-label="Interactive prevailing wage map"]')!
        .getBoundingClientRect().height,
    };
  });
  expect(metrics.overflow).toBeLessThanOrEqual(0);
  expect(metrics.brandSearchOverlap).toBeLessThanOrEqual(0);
  expect(metrics.searchFeedbackOverlap).toBeLessThanOrEqual(0);
  expect(metrics.feedbackShareOverlap).toBeLessThanOrEqual(0);
  expect(metrics.mapHeight).toBeGreaterThanOrEqual(200);
  await expect(page.getByRole("link", { name: "Email H1B Compass feedback" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Email H1B Compass feedback" })).toHaveAttribute(
    "href",
    /mailto:shenxyalex@gmail\.com\?subject=%5BH1B%20Compass%5D%20Feedback/,
  );
  await expect(page.getByRole("button", { name: "Copy shareable link" })).toBeVisible();
  await expect(page.locator(".leaflet-control-zoom-in")).toBeVisible();
  await expect(page.locator(".leaflet-control-zoom-out")).toBeVisible();
});

test("occupation collections, search, keyboard, close, and scroll restoration work", async ({
  page,
}) => {
  await loadApp(page);
  await openMobileFilters(page);

  await occupationTrigger(page).click();
  const search = page.getByRole("combobox", { name: "Search occupations" });
  await expect(search).toBeFocused();
  await expect(page.getByRole("button", { name: "All occupations" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("combobox", { name: "Occupation group" })).toHaveValue("all");

  await page.getByRole("button", { name: "Technology & Analytics", exact: true }).click();
  await expect(page.getByText("26 matches", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Environment & Climate", exact: true }).click();
  await expect(page.getByText("15 matches", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Energy-related", exact: true }).click();
  await expect(page.getByText("21 matches", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Finance, Insurance & Economics", exact: true }).click();
  await expect(page.getByText("31 matches", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "All occupations" }).click();
  await search.fill("no-such-occupation-xyz");
  await expect(page.getByText("No matching occupations")).toBeVisible();
  await search.fill("machine learning engineer");
  await expect(page.getByRole("option", { name: /15-2051.*Data Scientists/ })).toBeVisible();
  await search.press("Enter");
  await expect(page).toHaveURL(/soc=15-2051/);
  await expect(page.getByRole("application", { name: "Interactive prevailing wage map" }))
    .toBeVisible();
  await expect(page.getByRole("button", { name: /Data Scientists/ })).toBeInViewport();

  await page.getByRole("button", { name: /Data Scientists/ }).click();
  await page.getByRole("combobox", { name: "Search occupations" }).press("Escape");
  await expect(page.getByRole("dialog", { name: "Choose an occupation" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Data Scientists/ })).toBeFocused();

  await page.getByRole("button", { name: /Data Scientists/ }).click();
  await page.getByRole("application", { name: "Interactive prevailing wage map" })
    .click({ position: { x: 20, y: 80 } });
  await expect(page.getByRole("dialog", { name: "Choose an occupation" })).toHaveCount(0);

  await page.getByRole("button", { name: /Data Scientists/ }).click();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Choose an occupation" })).toHaveCount(0);
});

test("wage level, switches, origin, radius, rent, and bedroom controls update state", async ({
  page,
}) => {
  await loadApp(page);
  await openMobileFilters(page);

  const salary = page.getByRole("slider", { name: "Annual salary" });
  await salary.press("ArrowRight");
  await expect(page).toHaveURL(/salary=115000/);

  await page.getByRole("combobox", { name: "Wage level" }).click();
  await page.getByRole("option", { name: /^L4/ }).click();
  await expect(page).toHaveURL(/level=L4/);

  const qualifying = page.getByRole("switch", { name: /Qualifying areas only/ });
  await qualifying.click();
  await expect(qualifying).toHaveAttribute("aria-checked", "true");
  await expect(page).toHaveURL(/q=true/);

  const drive = page.getByRole("switch", { name: /Drive zone filter/ });
  await drive.click();
  await expect(drive).toHaveAttribute("aria-checked", "true");
  await page.getByRole("combobox", { name: "Origin city" }).click();
  await page.getByRole("option", { name: "Austin, TX" }).click();
  await expect(page).toHaveURL(/origin=Austin/);
  const radius = page.getByRole("slider", { name: "Maximum drive distance" });
  await radius.press("ArrowRight");
  await expect(page).toHaveURL(/radius=325/);

  const rent = page.getByRole("switch", { name: /Rent layer/ });
  await rent.click();
  await expect(rent).toHaveAttribute("aria-checked", "true");
  await page.getByRole("combobox", { name: "Bedroom count" }).click();
  await page.getByRole("option", { name: "Studio", exact: true }).click();
  await expect(page).toHaveURL(/br=0/);
  await expect(page.getByText("Highest HUD area FMR (Studio), FY2027")).toBeVisible();
  await expect(page.getByText("Fill color = highest Studio FMR in MSA")).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Studio FMR" })).toBeVisible();
});

test("the legend says that red areas do not qualify", async ({ page }) => {
  // A surplus below 0 is drawn red: the prevailing wage is higher than the salary.
  await loadApp(page);
  await openMobileFilters(page);
  const legend = page.locator("div", { has: page.getByText("Fill color = wage surplus") }).last();
  const red = legend.locator('span[style*="rgb(220, 38, 38)"]');
  await expect(red).toHaveCount(1);
  await expect(red.locator("xpath=..")).toHaveText("Prevailing wage above your salary");
  await expect(page.getByText(/below your salary/i)).toHaveCount(0);
});

test("an open select tracks its visible trigger and hides with it", async ({
  page,
}, testInfo) => {
  await loadApp(page);
  await openMobileFilters(page);

  const sidebar = page.locator("aside");
  const wageLevel = page.getByRole("combobox", { name: "Wage level" });
  await wageLevel.scrollIntoViewIfNeeded();
  const initialScrollTop = await sidebar.evaluate((element) => element.scrollTop);
  await wageLevel.click();
  await expect(page.locator('[data-slot="select-content"][data-open]')).toBeVisible();
  await expectSelectAttachedToTrigger(page, "Wage level");

  await sidebar.evaluate((element) => element.scrollBy(0, 90));
  await expect
    .poll(() => sidebar.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(initialScrollTop);
  await expectSelectAttachedToTrigger(page, "Wage level");

  await sidebar.evaluate((element) => element.scrollBy(0, 1_000));
  await expect(page.locator('[data-slot="select-content"][data-open]')).toBeHidden();

  await sidebar.evaluate((element, scrollTop) => {
    element.scrollTop = scrollTop as number;
  }, initialScrollTop);
  await expect(page.locator('[data-slot="select-content"][data-open]')).toBeVisible();
  await expectSelectAttachedToTrigger(page, "Wage level");

  if (testInfo.project.name === "desktop") {
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(wageLevel).toBeHidden();
    await expect(page.locator('[data-slot="select-content"][data-open]')).toBeHidden();
    return;
  }

  await page.keyboard.press("Escape");
  await expect(wageLevel).toBeFocused();
});

test("metro search keyboard flow, clear button, and repeated selection work", async ({
  page,
}) => {
  await loadApp(page);
  const search = page.getByRole("combobox", { name: "Search metro areas" });
  await search.fill("San Francisco");
  await expect(page.getByRole("listbox", { name: "Matching metro areas" })).toBeVisible();
  await search.press("ArrowDown");
  await search.press("ArrowUp");
  await search.press("Enter");
  await expect(search).toHaveValue(/San Francisco/);
  await expect(page.locator("#msa-row-41860")).toHaveClass(/bg-blue-50/);

  await page.getByRole("button", { name: "Clear metro search" }).click();
  await expect(search).toHaveValue("");
  await search.fill("San Francisco");
  await search.press("Enter");
  await expect(page.locator("#msa-row-41860")).toHaveClass(/bg-blue-50/);
});

test("share, CSV download, map zoom, and polygon tooltip work", async ({ page }) => {
  await loadApp(page);
  const share = page.getByRole("button", { name: "Copy shareable link" });
  await share.click();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("/");

  await openMobileFilters(page);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^h1b-msas-110000\.csv$/);

  const zoomIn = page.locator(".leaflet-control-zoom-in");
  const beforeZoom = await zoomIn.getAttribute("aria-disabled");
  await zoomIn.click();
  expect(await zoomIn.getAttribute("aria-disabled")).toBe(beforeZoom);
  await page.locator(".leaflet-control-zoom-out").click();
  await page.waitForTimeout(400);

  const polygon = page.locator(".leaflet-overlay-pane svg path").first();
  await polygon.dispatchEvent("click");
  await expect(page.locator(".leaflet-tooltip")).toBeVisible();
});

test("rapid occupation switching settles on the final selection", async ({ page }) => {
  await loadApp(page);
  await openMobileFilters(page);
  for (const [collection, option] of [
    ["Environment & Climate", /17-2081.*Environmental Engineers/],
    ["Finance, Insurance & Economics", /13-2051.*Financial and Investment Analysts/],
    ["Technology & Analytics", /15-1252.*Software Developers/],
  ] as const) {
    await occupationTrigger(page).click();
    await page.getByRole("button", { name: collection, exact: true }).click();
    await page.getByRole("option", { name: option }).click();
  }
  await expect(page).not.toHaveURL(/soc=/);
  await expect(page.getByRole("button", { name: /Software Developers/ })).toBeVisible();
  expect(await page.getByText("393 total").allTextContents()).not.toHaveLength(0);
});

test("salary extremes, zero results, and rent-filter independence work", async ({
  page,
}) => {
  await loadApp(page);
  await openMobileFilters(page);

  const salary = page.getByRole("slider", { name: "Annual salary" });
  await salary.press("End");
  await expect(page).toHaveURL(/salary=300000/);
  await salary.press("Home");
  await expect(page).toHaveURL(/salary=60000/);

  await page.getByRole("combobox", { name: "Wage level" }).click();
  await page.getByRole("option", { name: /^L4/ }).click();
  await page.getByRole("switch", { name: /Qualifying areas only/ }).click();
  await expect(page.getByText("No areas match current filters")).toBeVisible();

  await page.getByRole("switch", { name: /Rent layer/ }).click();
  await expect(page.getByText(/areas$/).first()).toBeVisible();
  await expect(page.getByText("No areas match current filters")).toHaveCount(0);
});

test("every occupation group, select option, and switch supports a complete round trip", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop");
  await loadApp(page);

  await occupationTrigger(page).click();
  const occupationGroup = page.getByRole("combobox", { name: "Occupation group" });
  const groupValues = await occupationGroup.locator("option").evaluateAll((options) =>
    options.map((option) => (option as HTMLOptionElement).value),
  );
  expect(groupValues).toHaveLength(23);
  for (const groupValue of groupValues) {
    await occupationGroup.selectOption(groupValue);
    await expect(occupationGroup).toHaveValue(groupValue);
    expect(
      await page.getByRole("listbox", { name: "Occupations" }).getByRole("option").count(),
    ).toBeGreaterThan(0);
  }
  await page.getByRole("button", { name: "Close", exact: true }).click();

  const wageLevel = page.getByRole("combobox", { name: "Wage level" });
  for (const level of ["L1", "L2", "L3", "L4"]) {
    await wageLevel.click();
    await page.getByRole("option", { name: new RegExp(`^${level}`) }).click();
    await expect(wageLevel).toContainText(level);
  }

  for (const name of [
    /Qualifying areas only/,
    /Drive zone filter/,
    /Rent layer/,
  ]) {
    const toggle = page.getByRole("switch", { name });
    if ((await toggle.getAttribute("aria-checked")) !== "true") await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
  }

  const drive = page.getByRole("switch", { name: /Drive zone filter/ });
  await drive.click();
  const origin = page.getByRole("combobox", { name: "Origin city" });
  for (const city of [
    "San Francisco, CA",
    "Seattle, WA",
    "Austin, TX",
    "New York, NY",
    "Boston, MA",
    "Chicago, IL",
    "Los Angeles, CA",
    "Denver, CO",
    "Atlanta, GA",
    "Dallas, TX",
    "Washington, DC",
    "Portland, OR",
    "Phoenix, AZ",
    "Miami, FL",
  ]) {
    await origin.click();
    await page.getByRole("option", { name: city, exact: true }).click();
    await expect(origin).toContainText(city);
  }
  await drive.click();

  const rent = page.getByRole("switch", { name: /Rent layer/ });
  await rent.click();
  const bedrooms = page.getByRole("combobox", { name: "Bedroom count" });
  for (const label of ["Studio", "1 bedroom", "2 bedrooms", "3 bedrooms", "4 bedrooms"]) {
    await bedrooms.click();
    await page.getByRole("option", { name: label, exact: true }).click();
    await expect(bedrooms).toContainText(label);
  }
  await rent.click();
});

test("mobile filter disclosure is honest and preserves selected summary", async ({
  page,
}, testInfo) => {
  test.skip(!["small-phone", "phone"].includes(testInfo.project.name));
  await loadApp(page);
  const disclosure = page.getByRole("button", { name: /Filters/ });
  await expect(disclosure).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText("$110,000", { exact: true }).first()).toBeVisible();
  await disclosure.click();
  await expect(disclosure).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("slider", { name: "Annual salary" })).toBeVisible();
  await disclosure.click();
  await expect(page.getByRole("slider", { name: "Annual salary" })).not.toBeVisible();
});

test("static pages and footer links remain responsive and current", async ({ page }) => {
  for (const route of ["/about", "/guide"]) {
    await page.goto(route);
    await expect(page.locator("h1")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    await expect(page.getByText(/393 US Metropolitan|393 metro areas/).first()).toBeVisible();
  }
  await page.goto("/");
  await page.getByRole("link", { name: "About & Methodology" }).last().scrollIntoViewIfNeeded();
  await expect(page.getByRole("link", { name: "About & Methodology" }).last()).toBeVisible();
  await expect(page.getByRole("link", { name: "Worksite Selection Guide" }).last()).toHaveAttribute(
    "href",
    "/guide",
  );
  await expect(page.getByRole("link", { name: "GitHub (Source)" }).last()).toHaveAttribute(
    "href",
    /github\.com/,
  );
  await expect(page.getByRole("link", { name: "Report a bug" }).last()).toHaveAttribute(
    "href",
    /mailto:shenxyalex@gmail\.com\?subject=%5BH1B%20Compass%5D%20Bug%20report/,
  );
  await expect(page.getByRole("link", { name: "Request a feature" }).last()).toHaveAttribute(
    "href",
    /mailto:shenxyalex@gmail\.com\?subject=%5BH1B%20Compass%5D%20Feature%20request/,
  );
  await expect(page.getByRole("link", { name: "shenxyalex@gmail.com" }).last()).toHaveAttribute(
    "href",
    "mailto:shenxyalex@gmail.com",
  );
});

test("canonical, Open Graph, robots, and sitemap use the production domain", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://h1b.alexshen.dev",
  );
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    "content",
    "https://h1b.alexshen.dev",
  );

  const robots = await page.request.get("/robots.txt");
  expect(await robots.text()).toContain(
    "Sitemap: https://h1b.alexshen.dev/sitemap.xml",
  );
  const sitemap = await page.request.get("/sitemap.xml");
  expect(await sitemap.text()).toContain("<loc>https://h1b.alexshen.dev</loc>");
});

test("invalid occupation URL falls back without a broken state", async ({ page }) => {
  await page.goto("/?soc=00-0000");
  await expect(page.getByRole("application", { name: "Interactive prevailing wage map" }))
    .toBeVisible();
  await openMobileFilters(page);
  await expect(page.getByRole("button", { name: /Software Developers/ })).toBeVisible();
  expect(await page.getByText("393 total").allTextContents()).not.toHaveLength(0);
});
