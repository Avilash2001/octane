// Seam 2 of spec #63: the demo model. A scripted series of Fill-Ups goes in,
// and out comes what the page shows at each step. The figures are written out
// here, and also checked against what packages/core returns for the same
// history, so the site can never drift from the app.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { computeEconomyRangeHistory, economyRangeLabel, guessFullFill } from "@octane/core";
import { commutePulsar, pulsarFillUps } from "../src/content/commute-pulsar.ts";
import {
  liveReadout,
  logFillUps,
  playFillUps,
  pumpNumberErrors,
  sealFillUp,
  tankFullGuess,
  type PumpNumbers,
} from "../src/demo/demo-model.ts";

const steps = playFillUps(commutePulsar, pulsarFillUps);

describe("the Economy Range at each step", () => {
  test("goes from nothing, through a wide range still learning, to a figure with its spread", () => {
    assert.deepEqual(
      steps.map(({ range }) => [range.text, range.stage]),
      [
        ["No Economy Range yet", "none"],
        ["30–50 km/L", "wide"],
        ["31–47 km/L", "wide"],
        ["34–46 km/L", "wide"],
        ["42 km/L ± 3", "narrow"],
      ],
    );
  });

  test("the band sits inside the one before it at every fill, and is under two thirds as wide by the fourth", () => {
    const bands = steps.map(({ range }) => range.band);
    assert.equal(bands[0], null, "one Fill-Up has no Interval, so there is no band to draw");
    const [first, ...later] = bands.slice(1).map((band) => band!);
    let last = first!;
    for (const band of later) {
      assert.ok(band.low >= last.low && band.high <= last.high, `${band.low}–${band.high} is inside ${last.low}–${last.high}`);
      last = band;
    }
    const width = (n: number) => bands[n]!.high - bands[n]!.low;
    assert.ok(width(3) < (width(1) * 2) / 3, "the caption says it has shrunk by more than a third");
  });

  test("is what the core engine returns for the same history", () => {
    const history = computeEconomyRangeHistory(commutePulsar, steps.map((step) => step.fillUp));
    assert.equal(history.length, steps.length);
    history.forEach(({ estimate }, i) => {
      const { range } = steps[i]!;
      const label = economyRangeLabel(estimate, null);
      assert.deepEqual([range.value, range.spread, range.note], [label.value, label.spread, label.note]);
      const { economyRange } = estimate;
      assert.deepEqual(range.band, economyRange && { low: economyRange.low, high: economyRange.high });
    });
  });
});

/** The Pulsar's last scripted Fill-Up: what the next one is measured from. */
const last = steps.at(-1)!.fillUp;

describe("the Full Fill guess", () => {
  test("takes a round amount as partial and an odd one as full", () => {
    assert.equal(tankFullGuess({ fuel: "8.54", cost: "900" }), "partial", "round rupees");
    assert.equal(tankFullGuess({ fuel: "8", cost: "843.28" }), "partial", "round litres");
    assert.equal(tankFullGuess({ fuel: "8.5", cost: "895.99" }), "partial", "half litres");
    assert.equal(tankFullGuess({ fuel: "8.2", cost: "864.36" }), "full", "the pump stopped on its own");
  });

  test("waits for both amounts, so it never flashes full while typing", () => {
    assert.equal(tankFullGuess({ fuel: "", cost: "864.36" }), "partial");
    assert.equal(tankFullGuess({ fuel: "8.2", cost: "" }), "partial");
    assert.equal(tankFullGuess({ fuel: "8.2", cost: "86x" }), "partial");
  });

  test("is the core engine's guess for every scripted Fill-Up, and only the last one is full", () => {
    assert.deepEqual(steps.map((step) => step.fullFillGuess), ["partial", "partial", "partial", "partial", "full"]);
    assert.deepEqual(steps.map((step) => step.fullFillGuess), steps.map((step) => guessFullFill(step.fillUp)));
  });
});

describe("the Live Readout", () => {
  const typed = { fuel: "8.2", cost: "864.36", odometer: "13729", benchmarkPrice: 105.95 };

  test("shows the Pump Unit Price, the distance since the last Fill-Up and the Local Benchmark Price", () => {
    assert.deepEqual(liveReadout(commutePulsar, last, typed), {
      pumpUnitPrice: { value: "₹105.41", unit: "/L" },
      interval: { value: "+341 km", note: null },
      benchmark: { price: "₹105.95/L", delta: "0.5% below", tone: "savings" },
    });
  });

  test("says when the pump charged more than the benchmark, or the same", () => {
    const against = (benchmarkPrice: number) => liveReadout(commutePulsar, last, { ...typed, benchmarkPrice }).benchmark;
    assert.deepEqual(against(100), { price: "₹100.00/L", delta: "5.4% above", tone: "premium" });
    assert.deepEqual(against(105.41), { price: "₹105.41/L", delta: "At benchmark", tone: "par" });
  });

  test("fills in as the numbers are typed", () => {
    const blank = { fuel: "", cost: "", odometer: "" };
    assert.deepEqual(liveReadout(commutePulsar, last, blank), {
      pumpUnitPrice: { value: "--", unit: "/L" },
      interval: { value: "--", note: "Last odometer 13,388 km" },
      benchmark: null,
    });
    const halfway = liveReadout(commutePulsar, last, { fuel: "8,2", cost: "864,36", odometer: "137" });
    assert.equal(halfway.pumpUnitPrice.value, "₹105.41", "a comma works as the decimal point");
    assert.deepEqual(halfway.interval, { value: "--", note: "Last odometer 13,388 km" });
    const grouped = liveReadout(commutePulsar, last, { ...blank, odometer: "13,729" });
    assert.equal(grouped.interval.value, "+341 km", "in an odometer reading, a comma groups the thousands");
    assert.deepEqual(liveReadout(commutePulsar, last, { ...blank, benchmarkPrice: 105.41 }).benchmark, {
      price: "₹105.41/L",
      delta: null,
      tone: "neutral",
    });
  });

  test("goes with every scripted Fill-Up, measured from the one before", () => {
    assert.deepEqual(
      steps.map(({ readout }) => [readout.interval.value, readout.interval.note, readout.pumpUnitPrice.value]),
      [
        ["--", "Baseline Fill-Up", "₹105.37"],
        ["+416 km", null, "₹105.39"],
        ["+407 km", null, "₹113.02"],
        ["+392 km", null, "₹105.44"],
        ["+340 km", null, "₹104.92"],
      ],
    );
  });
});

/** The visitor's turn: one more Fill-Up on top of the scripted five. */
const sealNext = (typed: PumpNumbers) =>
  sealFillUp(commutePulsar, steps.map((step) => step.fillUp), {
    ...typed,
    fuelVariant: "petrol_normal",
    loggedAt: "2026-12-08T08:00:00+05:30",
    benchmarkPrice: 105.41,
  });

describe("the Peak-End verdict", () => {
  test("ends the story: the range narrowed to a figure, the tank is known to be full, and money was saved", () => {
    assert.deepEqual(steps.at(-1)!.verdict, {
      headline: "Narrowed to 42 km/L ± 3",
      caption: "Was 34–46 km/L before this Fill-Up. The tank is now known to be full.",
      conflict: null,
      benchmark: { tone: "savings", headline: "₹4.20 saved", caption: "0.5% below the Local Benchmark Price" },
    });
  });

  test("says plainly that one Fill-Up is only a baseline, and announces the first range at the second", () => {
    const [first, second] = steps.map((step) => step.verdict);
    assert.equal(first!.headline, "No Economy Range yet");
    assert.equal(first!.caption, "Baseline set. The Economy Range starts learning from your next Fill-Up.");
    assert.equal(second!.headline, "First Economy Range: 30–50 km/L");
    assert.equal(second!.caption, "It narrows as Full Fills and Gauge Readings add up.");
  });

  test("keeps learning, without a figure, while nothing says how full the tank was", () => {
    const noTankCapacity = { ...commutePulsar, tankCapacity: undefined };
    const { range, verdict } = playFillUps(noTankCapacity, pulsarFillUps.slice(0, 2))[1]!;
    assert.equal(range.value, "--");
    assert.equal(verdict.headline, "No Economy Range yet");
    assert.equal(verdict.caption, "Still learning from your Fill-Ups.");
  });

  test("moves with the visitor's own Fill-Up: an odd amount narrows the range, a round one widens it", () => {
    const odd = sealNext({ fuel: "8.2", cost: "864.36", odometer: "13729" })!;
    assert.equal(odd.verdict.headline, "Narrowed to 42 km/L ± 2");
    assert.equal(odd.verdict.caption, "Was 42 km/L ± 3 before this Fill-Up. The tank is now known to be full.");
    assert.equal(odd.verdict.benchmark!.headline, "Right on the money");
    const round = sealNext({ fuel: "8.54", cost: "900", odometer: "13729" })!;
    assert.equal(round.verdict.headline, "Widened to 40 km/L ± 3");
    assert.equal(round.verdict.caption, "Was 42 km/L ± 3 before this Fill-Up.");
  });

  test("calls a dearer pump a premium", () => {
    assert.deepEqual(sealNext({ fuel: "8.2", cost: "881.5", odometer: "13729" })!.verdict.benchmark, {
      tone: "premium",
      headline: "₹17.14 premium",
      caption: "2.0% above the Local Benchmark Price",
    });
  });

  test("flags a Conflict instead of hiding it, names the likely causes, and claims no full tank", () => {
    const tooFar = sealNext({ fuel: "8.2", cost: "864.36", odometer: "14100" })!.verdict;
    assert.equal(
      tooFar.conflict,
      "This Fill-Up conflicts with the ones before it: a Fill-Up before this looks unlogged, or the odometer looks too high.",
    );
    assert.equal(tooFar.caption, "Was 42 km/L ± 3 before this Fill-Up.");
    const tooNear = sealNext({ fuel: "8.2", cost: "864.36", odometer: "13400" })!.verdict;
    assert.equal(
      tooNear.conflict,
      "This Fill-Up conflicts with the ones before it: the odometer looks too low, or the Fill-Up before this doesn't look like a full tank.",
    );
  });

  test("says a range was lost, and what it was, when a slipped decimal leaves none that fits", () => {
    const { range, verdict } = sealNext({ fuel: "82", cost: "864.36", odometer: "13729" })!;
    assert.equal(range.value, "--");
    assert.equal(verdict.headline, "No Economy Range for now");
    assert.equal(verdict.caption, "Was 42 km/L ± 3 before this Fill-Up.");
    assert.match(verdict.conflict!, /^This Fill-Up conflicts with the ones before it/);
  });

  test("never says a Fill-Up in Conflict fits, even when it leaves the range alone", () => {
    const typo = sealNext({ fuel: "8.2", cost: "864.36", odometer: "137290" })!.verdict;
    assert.equal(typo.headline, "No change: still 42 km/L ± 3");
    assert.match(typo.conflict!, /the odometer looks too high/);
    assert.equal(typo.caption, null);
  });

  test("reports exactly the Conflicts the core engine finds", () => {
    for (const odometer of ["13400", "13560", "13729", "14100", "137290"]) {
      const { fillUp, verdict } = sealNext({ fuel: "8.2", cost: "864.36", odometer })!;
      const history = [...steps.map((step) => step.fillUp), fillUp];
      const { conflicts } = computeEconomyRangeHistory(commutePulsar, history).at(-1)!.estimate;
      assert.equal(verdict.conflict !== null, conflicts.some((c) => c.fillUpId === fillUp.id), odometer);
    }
  });
});

describe("sealing", () => {
  test("goes onto the scripted Fill-Ups, which are there without working out what each one taught", () => {
    assert.deepEqual(logFillUps(commutePulsar, pulsarFillUps), steps.map((step) => step.fillUp));
  });

  test("needs all three numbers, and an odometer past the last one, as the app's form does", () => {
    assert.equal(sealNext({ fuel: "", cost: "864.36", odometer: "13729" }), null);
    assert.equal(sealNext({ fuel: "8.2", cost: "0", odometer: "13729" }), null);
    assert.equal(sealNext({ fuel: "8.2", cost: "864.36", odometer: "13388" }), null);
  });

  test("the rider's own Tank full answer beats the guess", () => {
    const entry = { ...pulsarFillUps[4]!, odometer: "13729", loggedAt: "2026-12-08T08:00:00+05:30" };
    const history = steps.map((step) => step.fillUp);
    const answered = sealFillUp(commutePulsar, history, { ...entry, fullFill: "partial" })!;
    assert.equal(answered.fullFillGuess, "full");
    assert.equal(answered.fillUp.fullFill, "partial");
  });
});

describe("why a Fill-Up can't be sealed", () => {
  const right = { fuel: "8.2", cost: "864.36", odometer: "13729" };
  const atSeal = { submitted: true };

  test("says it field by field, in the app's words", () => {
    assert.deepEqual(pumpNumberErrors(last, { fuel: "", cost: "864.36 INR", odometer: "13388" }, atSeal), {
      fuel: "Required",
      cost: "Numbers only",
      odometer: "Must be above the last odometer",
    });
    assert.deepEqual(pumpNumberErrors(last, { fuel: "0", cost: "-5", odometer: "-13729" }, atSeal), {
      fuel: "Fuel must be more than 0",
      cost: "Cost must be more than 0",
      odometer: "Odometer must be more than 0",
    });
    assert.deepEqual(pumpNumberErrors(last, { fuel: "8,2", cost: " 864.36 ", odometer: ".5" }, atSeal), {
      odometer: "Must be above the last odometer",
    });
  });

  test("reads an odometer the way the page writes one, with commas between the thousands", () => {
    for (const odometer of ["13,729", " 13,729 ", "1,13,729", "113,729", "13,729.5"]) {
      assert.deepEqual(pumpNumberErrors(last, { ...right, odometer }, atSeal), {}, odometer);
    }
    assert.equal(sealNext({ ...right, odometer: "13,729" })?.fillUp.odometer, 13729);
    assert.equal(sealNext({ ...right, odometer: "1,13,729" })?.fillUp.odometer, 113729);
    // The wrong side of the last reading, or not a number at all, is still refused.
    assert.equal(pumpNumberErrors(last, { ...right, odometer: "13,388" }, atSeal).odometer, "Must be above the last odometer");
    for (const odometer of ["13,7,29", "13,,729", "1372,9,000"]) {
      assert.equal(pumpNumberErrors(last, { ...right, odometer }, atSeal).odometer, "Numbers only", odometer);
    }
  });

  test("holds back only an empty number until the visitor tries to seal", () => {
    assert.deepEqual(
      pumpNumberErrors(last, { fuel: " ", cost: "864.36 INR", odometer: "13388" }, { submitted: false }),
      { cost: "Numbers only", odometer: "Must be above the last odometer" },
    );
  });

  test("finds nothing wrong exactly when the Fill-Up can be sealed", () => {
    for (const typed of [
      right,
      { ...right, odometer: "13389" },
      { ...right, odometer: "13388" },
      { ...right, odometer: "13,389" },
      { ...right, odometer: "13,388" },
      { ...right, fuel: "8." },
      { ...right, fuel: "." },
      { ...right, cost: "1e3" },
      { ...right, cost: "" },
    ]) {
      const sealed = sealNext(typed) !== null;
      assert.equal(Object.keys(pumpNumberErrors(last, typed, atSeal)).length === 0, sealed, JSON.stringify(typed));
    }
  });

  test("has no last odometer to hold a Vehicle's first Fill-Up to", () => {
    assert.deepEqual(pumpNumberErrors(null, { ...right, odometer: "12" }, atSeal), {});
  });
});
