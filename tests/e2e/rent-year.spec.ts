import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "playwright/test";

// Effective HUD fiscal years: FY2027 almost everywhere, FY2026 where HUD keeps
// it in effect, and MSAs that mix both. Expected values come from the
// committed catalog, so the browser is checked against the generated data.
interface RentRecord {
  fmr_0: number;
  fmr_1: number;
  fmr_fy: number[];
  hud_areas: { name: string; fy: number }[];
}
const rentCatalog = JSON.parse(
  readFileSync(path.join(process.cwd(), "public/data/rent.json"), "utf8"),
) as {
  meta: { fiscalYear: string; heldOverFiscalYear: string; heldOverAreas: { metro: boolean }[] };
  areas: Record<string, RentRecord>;
};
const { fiscalYear, heldOverFiscalYear } = rentCatalog.meta;
const heldOverMetroCount = rentCatalog.meta.heldOverAreas.filter(({ metro }) => metro).length;

const SAN_FRANCISCO = "41860"; // FY2027 only
const OXNARD = "37100"; // FY2026 held over for the whole MSA
const SAN_JOSE = "41940"; // held-over San Jose HMFA + FY2027 San Benito County
const LOS_ANGELES = "31080"; // FY2027 Los Angeles HMFA + held-over Santa Ana HMFA
const BOSTON = "14460"; // FY2027 maximum; Portsmouth-Rochester HMFA held over
const ATLANTIC_CITY = "12100"; // studio from Cape May County, 1BR+ from Atlantic City

// Studio rents, all MSAs listed regardless of salary.
const QUERY = "/?salary=150000&level=L3&rent=true&br=0";

function money(value: number) {
  return `$${value.toLocaleString("en-US")}/mo`;
}

function fmrCell(page: Page, msa: string) {
  return page.locator(`#msa-row-${msa} td`).nth(1);
}

async function loadApp(page: Page, url = QUERY) {
  await page.goto(url);
  await expect(page.getByRole("application", { name: "Interactive prevailing wage map" }))
    .toBeVisible();
  await expect(page.locator(`#msa-row-${SAN_JOSE}`)).toBeVisible();
}

async function openMobileFilters(page: Page) {
  const disclosure = page.getByRole("button", { name: /Filters/ });
  if (await disclosure.isVisible().catch(() => false)) {
    if ((await disclosure.getAttribute("aria-expanded")) !== "true") {
      await disclosure.click();
    }
  }
}

test("data metadata and the fixtures this spec relies on agree", () => {
  expect(fiscalYear).toBe("2027");
  expect(heldOverFiscalYear).toBe("2026");
  expect(rentCatalog.areas[SAN_FRANCISCO].fmr_fy).toEqual([2027, 2027, 2027, 2027, 2027]);
  expect(rentCatalog.areas[OXNARD].fmr_fy).toEqual([2026, 2026, 2026, 2026, 2026]);
  expect(rentCatalog.areas[BOSTON].fmr_fy).toEqual([2027, 2027, 2027, 2027, 2027]);
  for (const msa of [SAN_JOSE, LOS_ANGELES, BOSTON]) {
    expect(new Set(rentCatalog.areas[msa].hud_areas.map(({ fy }) => fy))).toEqual(
      new Set([2026, 2027]),
    );
  }
});

test("sidebar names the effective year and the held-over areas", async ({ page }) => {
  await loadApp(page);
  await openMobileFilters(page);
  await expect(page.getByText(`Highest HUD area FMR (Studio), FY${fiscalYear}`)).toBeVisible();
  await expect(page.getByTestId("rent-year-note")).toHaveText(
    `HUD FY${fiscalYear} FMRs, effective October 1, 2026. ${heldOverMetroCount} metro HUD ` +
      `areas keep FY${heldOverFiscalYear} while HUD reevaluates them. Results mark those ` +
      `values FY${heldOverFiscalYear}, and "mixed" for MSAs that combine both years.`,
  );
});

test("results mark held-over and mixed-year rents and leave FY2027 rents plain", async ({
  page,
}) => {
  await loadApp(page);

  const sf = fmrCell(page, SAN_FRANCISCO);
  await expect(sf).toHaveText(money(rentCatalog.areas[SAN_FRANCISCO].fmr_0));
  await expect(sf.getByTestId("fmr-year")).toHaveCount(0);
  await expect(sf).toHaveAttribute(
    "title",
    /^HUD FY2027 FMR; from San Francisco, CA HUD Metro FMR Area$/,
  );

  const oxnard = fmrCell(page, OXNARD);
  await expect(oxnard.getByTestId("fmr-year")).toHaveText("FY2026");
  await expect(oxnard).toHaveAttribute("title", "HUD FY2026 FMR, still in effect");

  const sanJose = fmrCell(page, SAN_JOSE);
  await expect(sanJose).toContainText(money(rentCatalog.areas[SAN_JOSE].fmr_0));
  await expect(sanJose.getByTestId("fmr-year")).toHaveText("FY2026 · mixed");
  await expect(sanJose).toHaveAttribute(
    "title",
    "HUD FY2026 FMR, still in effect; from San Jose-Sunnyvale-Santa Clara, CA HUD Metro " +
      "FMR Area; this MSA mixes FY2026 and FY2027 HUD areas",
  );

  const losAngeles = fmrCell(page, LOS_ANGELES);
  await expect(losAngeles.getByTestId("fmr-year")).toHaveText("FY2026 · mixed");
  await expect(losAngeles).toHaveAttribute("title", /from Santa Ana-Anaheim-Irvine/);

  // Mixed MSA whose value is FY2027: the badge comes from "mixed" alone.
  const boston = fmrCell(page, BOSTON);
  await expect(boston.getByTestId("fmr-year")).toHaveText(`FY${fiscalYear} · mixed`);
  await expect(boston).toHaveAttribute(
    "title",
    "HUD FY2027 FMR; from Boston-Cambridge-Quincy, MA-NH HUD Metro FMR Area; " +
      "this MSA mixes FY2026 and FY2027 HUD areas",
  );
});

test("the source HUD area follows the selected bedroom count", async ({ page }) => {
  await loadApp(page);
  await expect(fmrCell(page, ATLANTIC_CITY)).toHaveAttribute(
    "title",
    "HUD FY2027 FMR; from Cape May County, NJ HUD Metro FMR Area",
  );
  await loadApp(page, QUERY.replace("br=0", "br=1"));
  const oneBedroom = fmrCell(page, ATLANTIC_CITY);
  await expect(oneBedroom).toHaveText(money(rentCatalog.areas[ATLANTIC_CITY].fmr_1));
  await expect(oneBedroom).toHaveAttribute(
    "title",
    "HUD FY2027 FMR; from Atlantic City-Hammonton, NJ HUD Metro FMR Area",
  );
});

test("CSV export carries the HUD year behind each rent", async ({ page }) => {
  await loadApp(page);
  await openMobileFilters(page);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const download = await downloadPromise;
  const csv = readFileSync(await download.path(), "utf8");
  const [header, ...lines] = csv.split("\n");
  expect(header).toContain("Studio FMR ($/mo),FMR HUD Year,");
  const sanJose = lines.find((line) => line.startsWith('"San Jose'));
  expect(sanJose).toContain(
    `${rentCatalog.areas[SAN_JOSE].fmr_0},"HUD FY2026 FMR, still in effect; from San Jose`,
  );
  const sanFrancisco = lines.find((line) => line.startsWith('"San Francisco'));
  expect(sanFrancisco).toContain(',"HUD FY2027 FMR; from San Francisco, CA HUD Metro FMR Area",');
});

test("map tooltip names the effective year for a mixed MSA", async ({ page }, testInfo) => {
  test.skip(
    !["laptop", "desktop"].includes(testInfo.project.name),
    "Polygon hit-testing needs the desktop map layout",
  );
  await loadApp(page);
  const search = page.getByRole("combobox", { name: "Search metro areas" });
  await search.fill("San Jose");
  await page.getByRole("option", { name: /San Jose/ }).first().click();
  await page.waitForTimeout(600); // setView animation

  const map = page.getByRole("application", { name: "Interactive prevailing wage map" });
  const box = (await map.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const tooltip = page.locator(".leaflet-tooltip");
  await expect(tooltip).toContainText("San Jose");
  await expect(tooltip).toContainText(
    "HUD FY2026 FMR, still in effect; from San Jose-Sunnyvale-Santa Clara, CA HUD Metro FMR " +
      "Area; this MSA mixes FY2026 and FY2027 HUD areas",
  );
});

test("static methodology and SEO text state the same effective years", async ({ page }) => {
  const summary =
    "HUD FY2027 Fair Market Rents, effective October 1, 2026, except in the 11 metropolitan " +
    "HUD areas where HUD keeps FY2026 FMRs in effect while it reevaluates them";
  await page.goto("/");
  await expect(page.getByText(summary, { exact: false }).first()).toBeAttached();
  const jsonLd = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(jsonLd.join("\n")).toContain(`Rent data uses ${summary}`);
  await expect(
    page.getByText("HUD FY2027 Fair Market Rents (FY2026 where still in effect)").first(),
  ).toBeAttached();

  await page.goto("/about");
  await expect(page.locator("main")).toContainText("FY2027 FMRs, effective October 1, 2026");
  await expect(page.locator("main")).toContainText("ZIP-level Small Area FMRs");

  await page.goto("/guide");
  await expect(page.getByText(`The rent layer uses ${summary}.`)).toBeAttached();

  for (const url of ["/", "/about", "/guide"]) {
    await page.goto(url);
    expect(await page.content()).not.toMatch(/HUD FY ?2026 (area )?(Fair Market Rents?|FMR)\b/);
  }
});
