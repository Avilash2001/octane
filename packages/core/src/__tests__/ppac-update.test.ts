import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  overdueManualRates,
  readPpacMetroTopRow,
  updateRateSheet,
  type RateSheetUpdate,
} from "../ppac-update.ts";
import { checkRateSheet, type RateSheet } from "../rate-sheet.ts";
import { RATE_SHEET_10_DEC } from "./rate-sheet-fixture.ts";

/**
 * Real `pdftotext -layout` output of PPAC's metro price PDF posted 10 Dec 2026
 * (1796882559_PP_9_a_DailyPriceMSHSD_Metro_10.12.2026.pdf), whole, with LF
 * line endings. The split-row fixture is lines 201–352 of it, verbatim: the
 * April–June 2026 rows that split across lines, and a page break.
 */
const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const REAL = fixture("ppac-metro-2026-12-10.txt");
const SPLIT_ROWS = fixture("ppac-metro-split-rows-2026-04-to-06.txt");

const REAL_LINES = REAL.split("\n");
/** The real first-page heading: "Table Posted", petrol/diesel headings, metro columns. */
const HEADING = REAL_LINES.slice(0, 9);
const TOP_ROW_INDEX = 9;

const METROS = ["Delhi", "Mumbai", "Chennai", "Kolkata"];
const PPAC_10_DEC = {
  petrol: { Delhi: 102.12, Mumbai: 111.21, Chennai: 107.77, Kolkata: 113.51 },
  diesel: { Delhi: 95.2, Mumbai: 97.83, Chennai: 99.55, Kolkata: 99.82 },
};

const NOW = new Date("2026-12-19T07:30:00.000Z");

/** The real text with its top row rewritten. */
function withTopRow(edit: (row: string) => string): string {
  const lines = [...REAL_LINES];
  lines[TOP_ROW_INDEX] = edit(lines[TOP_ROW_INDEX]!);
  return lines.join("\n");
}

/** A deep copy of the 10 Dec 2026 test sheet, edited. */
function sheetWith(edit: (sheet: RateSheet) => void): RateSheet {
  const sheet = structuredClone(RATE_SHEET_10_DEC) as RateSheet;
  edit(sheet);
  return sheet;
}

function cityOf(sheet: RateSheet, name: string) {
  const city = sheet.cities.find((c) => c.city === name);
  assert.ok(city, `no ${name}`);
  return city;
}

function assertFailClosed(update: RateSheetUpdate, failure: string): string {
  assert.equal(update.result, "fail-closed", JSON.stringify(update));
  assert.ok(!("sheet" in update), "a fail-closed result carries no sheet");
  assert.equal(update.revised, false);
  return update.result === "fail-closed" ? (assert.equal(update.failure, failure), update.reason) : "";
}

describe("readPpacMetroTopRow", () => {
  it("reads the real 10 Dec 2026 top row", () => {
    assert.match(REAL_LINES[TOP_ROW_INDEX]!, /^10-Dec-26 /);
    const top = readPpacMetroTopRow(REAL);
    assert.ok(top.ok, top.ok ? "" : top.reason);
    assert.deepEqual(top.row, { postingDate: "2026-12-10", ...PPAC_10_DEC });
  });

  it("reads CRLF text (pdftotext on Windows) the same", () => {
    assert.deepEqual(readPpacMetroTopRow(REAL.replace(/\n/g, "\r\n")), readPpacMetroTopRow(REAL));
  });

  it("accepts a top row that repeats the posting date for diesel", () => {
    const top = readPpacMetroTopRow(withTopRow((row) => row.replace(/ {20}95\.20/, "  10-Dec-26  95.20")));
    assert.ok(top.ok, top.ok ? "" : top.reason);
    assert.deepEqual(top.row.diesel, PPAC_10_DEC.diesel);
  });

  it("never reads a split April–June 2026 row as the top row", () => {
    // Pose every price line of the real split rows as the top row, under the
    // real heading with "Table Posted" moved to that line's own date.
    const lines = SPLIT_ROWS.split("\n");
    let posed = 0;
    lines.forEach((line, i) => {
      if (!/\d\.\d\d/.test(line)) return;
      const date = /^(\d{1,2}-[A-Z][a-z]{2}-\d{2})\s/.exec(line)?.[1] ?? "10-Dec-26";
      const heading = HEADING.map((h) => h.replace(/10-Dec-26/, date));
      const top = readPpacMetroTopRow([...heading, ...lines.slice(i)].join("\n"));
      assert.equal(top.ok, false, `read "${line.trim()}" as ${JSON.stringify(top)}`);
      posed++;
    });
    assert.ok(posed > 100, `only ${posed} rows posed`);
  });

  it("fails closed on the split rows under the real heading", () => {
    const top = readPpacMetroTopRow([...HEADING, SPLIT_ROWS].join("\n"));
    assert.equal(top.ok, false);
  });

  it("fails closed when the column headings change", () => {
    const swapped = REAL.replace("Delhi      Mumbai", "Mumbai      Delhi");
    assert.notEqual(swapped, REAL);
    const top = readPpacMetroTopRow(swapped);
    assert.ok(!top.ok);
    assert.match(top.reason, /column headings/);
  });
});

describe("updateRateSheet", () => {
  it("returns no price change for the posting date already seen, moving only checkedAt", () => {
    assert.equal(RATE_SHEET_10_DEC.lastPostingDate, "2026-12-10");
    const update = updateRateSheet(RATE_SHEET_10_DEC, REAL, NOW);
    assert.equal(update.result, "no-price-change");
    assert.equal(update.revised, false);
    assert.ok(update.result === "no-price-change");
    assert.deepEqual(update.sheet, { ...RATE_SHEET_10_DEC, checkedAt: "2026-12-19T07:30:00.000Z" });
  });

  it("returns no price change for a later posting with the same prices, moving lastPostingDate", () => {
    const previous = sheetWith((s) => (s.lastPostingDate = "2026-12-09"));
    const update = updateRateSheet(previous, REAL, NOW);
    assert.ok(update.result === "no-price-change", JSON.stringify(update));
    assert.equal(update.revised, false);
    assert.deepEqual(update.sheet, {
      ...previous,
      checkedAt: "2026-12-19T07:30:00.000Z",
      lastPostingDate: "2026-12-10",
    });
  });

  describe("on a revision", () => {
    // Before the fourth May 2026 hike: Delhi ₹99.51 / ₹92.49. Pune was already
    // Derived; Bengaluru and the rest are Manual, as in the 10 Dec 2026 sheet.
    const previous = sheetWith((s) => {
      s.lastPostingDate = "2026-05-24";
      const metros = {
        Delhi: [99.51, 92.49],
        Mumbai: [108.6, 95.12],
        Chennai: [105.16, 96.84],
        Kolkata: [110.64, 97.02],
      } as const;
      for (const [city, [petrol, diesel]] of Object.entries(metros)) {
        cityOf(s, city).petrol = { value: petrol, kind: "published", setOn: "2026-05-24" };
        cityOf(s, city).diesel = { value: diesel, kind: "published", setOn: "2026-05-24" };
      }
      cityOf(s, "Pune").petrol = { value: 109.3, kind: "derived", setOn: "2026-05-24" };
      cityOf(s, "Pune").diesel = { value: 95.84, kind: "derived", setOn: "2026-05-24" };
    });
    const before = structuredClone(previous);
    const update = updateRateSheet(previous, REAL, NOW);
    const sheet = update.result === "revision" ? update.sheet : undefined;

    it("returns a revision with the revision flag set", () => {
      assert.equal(update.result, "revision", JSON.stringify(update));
      assert.equal(update.revised, true);
      assert.equal(sheet?.lastPostingDate, "2026-12-10");
      assert.equal(sheet?.checkedAt, "2026-12-19T07:30:00.000Z");
    });

    it("makes the metros Published at PPAC's prices", () => {
      for (const city of METROS) {
        const c = cityOf(sheet!, city);
        for (const fuel of ["petrol", "diesel"] as const) {
          const value = PPAC_10_DEC[fuel][city as keyof typeof PPAC_10_DEC.petrol];
          assert.deepEqual(c[fuel], { value, kind: "published", setOn: "2026-12-10" }, `${city} ${fuel}`);
        }
      }
    });

    it("moves the other 10 cities by exactly Delhi's change and makes them Derived", () => {
      const others = previous.cities.filter((c) => !METROS.includes(c.city));
      assert.equal(others.length, 10);
      for (const old of others) {
        const c = cityOf(sheet!, old.city);
        // Delhi moved +₹2.61 petrol and +₹2.71 diesel; compare in paise.
        assert.equal(Math.round(c.petrol.value * 100), Math.round(old.petrol.value * 100) + 261, old.city);
        assert.equal(Math.round(c.diesel.value * 100), Math.round(old.diesel.value * 100) + 271, old.city);
        assert.equal(Number(c.petrol.value.toFixed(2)), c.petrol.value, `${old.city} petrol has float noise`);
        assert.deepEqual([c.petrol.kind, c.diesel.kind], ["derived", "derived"], old.city);
        assert.deepEqual([c.petrol.setOn, c.diesel.setOn], ["2026-12-10", "2026-12-10"], old.city);
      }
    });

    it("makes a previously Manual city Derived", () => {
      assert.equal(cityOf(previous, "Bengaluru").petrol.kind, "manual");
      assert.deepEqual(cityOf(sheet!, "Bengaluru").petrol, { value: 114.29, kind: "derived", setOn: "2026-12-10" });
      assert.deepEqual(cityOf(sheet!, "Bengaluru").diesel, { value: 102.27, kind: "derived", setOn: "2026-12-10" });
    });

    it("never touches CNG", () => {
      for (const old of previous.cities) assert.deepEqual(cityOf(sheet!, old.city).cng, old.cng, old.city);
    });

    it("returns a sheet that passes the check, and leaves the previous sheet alone", () => {
      const checked = checkRateSheet(JSON.parse(JSON.stringify(sheet)));
      assert.ok(checked.ok, checked.ok ? "" : checked.reason);
      assert.deepEqual(previous, before);
    });
  });

  it("accepts a move of exactly ₹10/L", () => {
    const previous = sheetWith((s) => {
      s.lastPostingDate = "2026-12-09";
      cityOf(s, "Delhi").petrol.value = 92.12;
    });
    const update = updateRateSheet(previous, REAL, NOW);
    assert.equal(update.result, "revision", JSON.stringify(update));
  });

  describe("the 60-day Manual Rate flag", () => {
    // Every CNG price in the 10 Dec 2026 sheet is Manual, set 11 Dec 2026.
    it("is clear at 60 days", () => {
      const update = updateRateSheet(RATE_SHEET_10_DEC, REAL, new Date("2027-02-09T23:59:00Z"));
      assert.equal(update.result, "no-price-change");
      assert.equal(update.manualRateOverdue, false);
    });

    it("is set once a Manual Rate is more than 60 days old", () => {
      const update = updateRateSheet(RATE_SHEET_10_DEC, REAL, new Date("2027-02-10T07:30:00Z"));
      assert.equal(update.result, "no-price-change");
      assert.equal(update.manualRateOverdue, true);
    });

    it("is clear when only Published and Derived rates are old", () => {
      const previous = sheetWith((s) => {
        for (const c of s.cities) {
          for (const fuel of ["petrol", "diesel", "cng"] as const) {
            c[fuel].setOn = fuel === "cng" ? "2027-01-30" : "2026-06-01";
            if (c[fuel].kind === "manual" && fuel !== "cng") c[fuel].kind = "derived";
          }
        }
      });
      const update = updateRateSheet(previous, REAL, new Date("2027-02-10T07:30:00Z"));
      assert.equal(update.manualRateOverdue, false);
    });

    it("comes back with a fail-closed result too, from the previous sheet", () => {
      const update = updateRateSheet(RATE_SHEET_10_DEC, "", new Date("2027-02-10T07:30:00Z"));
      assertFailClosed(update, "no-top-row");
      assert.equal(update.manualRateOverdue, true);
    });

    it("names exactly the overdue Manual Rates", () => {
      const previous = sheetWith((s) => {
        cityOf(s, "Pune").cng.setOn = "2026-11-01";
        cityOf(s, "Bengaluru").petrol.setOn = "2026-11-01";
        cityOf(s, "Delhi").petrol.setOn = "2026-11-01"; // Published: never overdue
      });
      const overdue = overdueManualRates(previous, new Date("2027-01-01T07:30:00Z"));
      assert.deepEqual(
        overdue.map((o) => `${o.city} ${o.fuel} ${o.rate.setOn}`),
        ["Bengaluru petrol 2026-11-01", "Pune cng 2026-11-01"]
      );
    });
  });

  describe("fails closed", () => {
    const previous = sheetWith((s) => (s.lastPostingDate = "2026-12-09"));

    it("when there is no top row", () => {
      assertFailClosed(updateRateSheet(previous, "", NOW), "no-top-row");
      assertFailClosed(
        updateRateSheet(previous, "<html><body>Service Unavailable</body></html>", NOW),
        "no-top-row"
      );
      // Drop the real top row: the next row is 9 Dec's, which isn't the posting date.
      const lines = [...REAL_LINES];
      lines.splice(TOP_ROW_INDEX, 1);
      const reason = assertFailClosed(updateRateSheet(previous, lines.join("\n"), NOW), "no-top-row");
      assert.match(reason, /posting date/);
    });

    it("when the top row doesn't parse", () => {
      const text = withTopRow((row) => row.replace("107.77", "     "));
      assertFailClosed(updateRateSheet(previous, text, NOW), "no-top-row");
    });

    it("when a metro price is outside ₹60–200/L", () => {
      const low = withTopRow((row) => row.replace("99.82", "59.82"));
      assert.match(assertFailClosed(updateRateSheet(previous, low, NOW), "out-of-range"), /Kolkata diesel/);
      const high = withTopRow((row) => row.replace("111.21", "211.21"));
      assert.match(assertFailClosed(updateRateSheet(previous, high, NOW), "out-of-range"), /Mumbai petrol/);
    });

    it("when a price moves more than ₹10/L", () => {
      const jumped = sheetWith((s) => {
        s.lastPostingDate = "2026-12-09";
        cityOf(s, "Chennai").diesel.value = 89.54;
      });
      const reason = assertFailClosed(updateRateSheet(jumped, REAL, NOW), "jump");
      assert.match(reason, /Chennai diesel/);
    });

    it("when the posting date is earlier than the last one seen", () => {
      const later = sheetWith((s) => (s.lastPostingDate = "2026-12-11"));
      const reason = assertFailClosed(updateRateSheet(later, REAL, NOW), "earlier-posting-date");
      assert.match(reason, /2026-12-10.*2026-12-11/);
    });
  });
});
