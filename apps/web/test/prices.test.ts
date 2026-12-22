// Today's prices (spec #63, stories 26-28): the Local Benchmark Prices of every
// Benchmark City. The page is served with the Rate Sheet's copy from build
// time, so it is never empty; its script then downloads the published sheet.
//
// To see what a visitor would, the tests run the built page's own script on the
// built page, with a stand-in for the network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mock, test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import type { HTMLElement } from "node-html-parser";
import { LAUNCH_STAGES, builtFiles, builtPage, outPath, textOf } from "./built-site.ts";
import { RATE_SHEET_URL, absoluteUrlsIn, isConsoleNotice, isOwnUrl, isXmlNamespace } from "./outside-world.ts";

const STAGE = "before-production";

type RateKind = "published" | "derived" | "manual";
interface Rate {
  value: number;
  kind: RateKind;
  setOn: string;
}
interface Sheet {
  checkedAt: string;
  source: string;
  cities: { city: string; petrol: Rate; diesel: Rate; cng: Rate }[];
}

/** The Rate Sheet as GitHub Pages serves it, which is also the copy the site is built with. */
const repoSheet = (): Sheet =>
  JSON.parse(readFileSync(new URL("../../../docs/rate-sheet-v1.json", import.meta.url), "utf8"));

/** The app's wording for each kind of rate (spec #63, story 27). */
const LABELS: Record<RateKind, string> = { published: "PPAC", derived: "Estimated", manual: "Checked by hand" };

const asShown = (rate: Rate) => `\u20b9${rate.value.toFixed(2)} ${LABELS[rate.kind]}`;

/** "19 Dec 2026", as the day falls in India. */
const indianDay = (iso: string) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatToParts(new Date(iso));
  return ["day", "month", "year"].map((type) => parts.find((p) => p.type === type)!.value).join(" ");
};

function priceTable(doc: HTMLElement): HTMLElement {
  const table = doc.querySelectorAll("table").find((t) => /Local Benchmark Price/.test(textOf(t)));
  assert.ok(table, "the page has a table of Local Benchmark Prices");
  return table;
}

/** What the table says, row by row: { Delhi: ["₹102.12 PPAC", ...], ... }, in the order it says it. */
const pricesOn = (doc: HTMLElement) =>
  Object.fromEntries(
    priceTable(doc)
      .querySelectorAll("tr")
      .filter((row) => row.querySelector("td"))
      .map((row) => [textOf(row.querySelector("th")!), row.querySelectorAll("td").map(textOf)]),
  );

test("the page is served with every Benchmark City's prices, labelled as the app labels them", () => {
  const { doc } = builtPage(STAGE, "/");
  const columns = priceTable(doc).querySelectorAll('th[scope="col"]').map(textOf);
  assert.deepEqual(columns.slice(-3), ["Petrol per litre", "Diesel per litre", "CNG per kg"]);

  const shown = pricesOn(doc);
  const { cities } = repoSheet();
  assert.deepEqual(Object.keys(shown), [...cities.map((c) => c.city), "India (Avg)"]);
  for (const c of cities) assert.deepEqual(shown[c.city], [c.petrol, c.diesel, c.cng].map(asShown), c.city);
  for (const price of shown["India (Avg)"]!) assert.match(price, /^\u20b9\d+\.\d\d Estimated$/);
});

test("the served prices carry the date they were checked, and their source", () => {
  const text = textOf(priceTable(builtPage(STAGE, "/").doc));
  // "last checked ..., may be out of date" when the build itself is over a week behind the sheet.
  assert.match(text, new RegExp(`Prices (last )?checked ${indianDay(repoSheet().checkedAt)}`));
  assert.match(text, /Source: PPAC/);
});

/** The feature explorer's slice of the app for prices: three petrol prices and the date they were checked. */
function priceSlice(doc: HTMLElement): { drawn: string; said: string } {
  const slice = doc.querySelector("#features-prices [data-vignette]");
  assert.ok(slice, "the prices group opens on a slice of the app");
  return { drawn: textOf(slice.querySelector('[aria-hidden="true"]')!), said: textOf(slice.querySelector("figcaption")!) };
}

test("the feature explorer shows the same Rate Sheet's petrol prices, labelled and dated", () => {
  const { drawn, said } = priceSlice(builtPage(STAGE, "/").doc);
  const { cities, checkedAt } = repoSheet();
  assert.match(drawn, /Local Benchmark Price \u00b7 Petrol/);
  for (const name of ["Kolkata", "Delhi"]) {
    const { petrol } = cities.find((c) => c.city === name)!;
    assert.ok(drawn.includes(`${name} \u20b9${petrol.value.toFixed(2)} /L ${LABELS[petrol.kind]}`), `${name} in: ${drawn}`);
  }
  assert.match(drawn, /India \(Avg\) \u20b9\d+\.\d\d \/L Estimated/);
  assert.match(drawn, new RegExp(`Prices (last )?checked ${indianDay(checkedAt)}`));
  // A newer sheet changes the figures, so the words leave them to the table of every city.
  assert.match(said, /Kolkata, Delhi and India \(Avg\).*What your city pays/);
  assert.doesNotMatch(said, /\u20b9/);
});

interface Visit {
  doc: HTMLElement;
  /** Every request the page made: its address and the options sent with it. */
  requests: { url: string; init: RequestInit }[];
}

let visits = 0;

/** Opens the landing page on the given day, with `network` answering its requests, and lets it settle. */
async function visit(day: string, network: () => Promise<Response>): Promise<Visit> {
  const { doc } = builtPage(STAGE, "/");
  const scripts = new Map(builtFiles(STAGE, ".js").map((file) => ["/" + file.path, file]));
  const script = doc
    .querySelectorAll("script[src]")
    .map((el) => scripts.get(el.getAttribute("src")!))
    .find((file) => file?.text.includes(RATE_SHEET_URL));
  assert.ok(script, "the page has a script of its own that downloads the Rate Sheet");

  const requests: Visit["requests"] = [];
  const browser = {
    document: doc,
    fetch: (url: string, init: RequestInit = {}) => {
      requests.push({ url: String(url), init });
      return network();
    },
  };
  const node = { document: globalThis.document, fetch: globalThis.fetch };
  mock.timers.enable({ apis: ["Date"], now: new Date(day) });
  const warnings = mock.method(console, "warn", () => {});
  Object.assign(globalThis, browser);
  try {
    // A new query each time, so the module runs afresh.
    await import(`${pathToFileURL(outPath(STAGE, script.path)).href}?visit=${++visits}`);
    for (let i = 0; i < 20; i++) await setImmediate();
  } finally {
    Object.assign(globalThis, node);
    warnings.mock.restore();
    mock.timers.reset();
  }
  return { doc, requests };
}

const answering = (body: unknown) => async () => Response.json(body);

/** A sheet published after the build: checked a day later, with Delhi's and Pune's prices moved. */
function publishedLater(): Sheet {
  const sheet = repoSheet();
  sheet.checkedAt = "2031-03-05T19:00:00.000Z";
  sheet.source = "The Gazette (Government of India)";
  const city = (name: string) => sheet.cities.find((c) => c.city === name)!;
  city("Delhi").petrol = { value: 123.4, kind: "published", setOn: "2031-03-05" };
  city("Pune").diesel = { value: 98.7, kind: "derived", setOn: "2031-03-05" };
  city("Pune").cng = { value: 87, kind: "manual", setOn: "2031-03-01" };
  return sheet;
}

test("the page downloads the published Rate Sheet and shows its prices, labels and date", async () => {
  const { doc } = await visit("2031-03-06T06:00:00Z", answering(publishedLater()));
  const shown = pricesOn(doc);
  assert.equal(shown["Delhi"]![0], "₹123.40 PPAC");
  assert.deepEqual(shown["Pune"]!.slice(1), ["₹98.70 Estimated", "₹87.00 Checked by hand"]);
  // 19:00 UTC on 5 March is already the 6th in India.
  assert.match(textOf(priceTable(doc)), /Prices checked 6 Mar 2031 \u00b7 Source: The Gazette/);
});

test("a newer published sheet reaches the feature explorer's prices too, so the page never shows two for one city", async () => {
  const { drawn } = priceSlice((await visit("2031-03-06T06:00:00Z", answering(publishedLater()))).doc);
  assert.match(drawn, /Delhi \u20b9123\.40 \/L PPAC/);
  assert.match(drawn, /Prices checked 6 Mar 2031/);
});

test("the prices are requested once, from the Rate Sheet's address, with no user data in the request", async () => {
  const { requests } = await visit("2031-03-06T06:00:00Z", answering(publishedLater()));
  assert.deepEqual(
    requests.map((r) => r.url),
    [RATE_SHEET_URL],
  );
  const { init } = requests[0]!;
  assert.equal(init.credentials, "omit", "no cookies");
  assert.equal(init.referrerPolicy, "no-referrer", "not even the page it came from");
  assert.deepEqual([init.method ?? "GET", init.headers, init.body], ["GET", undefined, undefined]);
});

for (const stage of LAUNCH_STAGES) {
  test(`${stage}: no script on the site knows any other outside address, so none can request one`, () => {
    const outside = builtFiles(stage, ".js", ".mjs").flatMap(({ path, text }) =>
      absoluteUrlsIn(text).filter((url) => !isOwnUrl(url) && !isXmlNamespace(url) && !isConsoleNotice(path, url)),
    );
    assert.deepEqual([...new Set(outside)], [RATE_SHEET_URL]);
  });
}

const FAILURES: Record<string, () => Promise<Response>> = {
  "the network is blocked": async () => {
    throw new TypeError("Failed to fetch");
  },
  "GitHub Pages answers with an error": async () => new Response("Not found", { status: 404 }),
  "the answer is not JSON": async () => new Response("<!doctype html>"),
  "the sheet is broken": async () => {
    const sheet = publishedLater();
    sheet.cities.pop();
    return Response.json(sheet);
  },
  "the published sheet is older than the built one": async () =>
    Response.json({ ...publishedLater(), checkedAt: "2026-01-01T08:00:00.000Z" }),
};

for (const [failure, network] of Object.entries(FAILURES)) {
  test(`when ${failure}, the page keeps the prices and the date it was built with`, async () => {
    const served = builtPage(STAGE, "/").doc;
    const { checkedAt } = repoSheet();
    const { doc, requests } = await visit(checkedAt, network);
    assert.equal(requests.length, 1, "it tried");
    assert.deepEqual(pricesOn(doc), pricesOn(served));
    assert.ok(textOf(priceTable(doc)).includes(`Prices checked ${indianDay(checkedAt)}`));
  });
}

test("prices checked over a week ago say they may be out of date, as in the app", async () => {
  const sheet = { ...publishedLater(), checkedAt: "2031-03-05T08:00:00.000Z" };
  const captionOn = async (day: string) => textOf(priceTable((await visit(day, answering(sheet))).doc));
  assert.match(await captionOn("2031-03-12T07:59:00Z"), /Prices checked 5 Mar 2031/);
  assert.match(await captionOn("2031-03-12T08:01:00Z"), /Prices last checked 5 Mar 2031, may be out of date/);
});

const WAITING: Record<string, () => Promise<Response>> = {
  "the network is blocked": FAILURES["the network is blocked"]!,
  "the network has not answered yet": () => new Promise(() => {}),
};

for (const [wait, network] of Object.entries(WAITING)) {
  test(`when ${wait}, an old build's own prices say they may be out of date`, async () => {
    const { checkedAt } = repoSheet();
    const muchLater = new Date(Date.parse(checkedAt) + 30 * 86_400_000).toISOString();
    const { doc } = await visit(muchLater, network);
    assert.ok(
      textOf(priceTable(doc)).includes(`Prices last checked ${indianDay(checkedAt)}, may be out of date`),
    );
  });
}
