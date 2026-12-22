/**
 * Brings the prices section up to date in the visitor's browser: downloads the
 * published Rate Sheet and writes its prices over the ones the page was built
 * with. If it cannot be had, the built ones stay, with their own date.
 */
import { BUNDLED_RATE_SHEET, checkRateSheet, chooseRateSheet, type RateSheet } from "@octane/core";
import { priceBoard, type PriceBoard } from "./price-board.ts";

/** The address the app downloads from too (ADR 0003, ADR 0006). */
const RATE_SHEET_URL = "https://avilash2001.github.io/octane/rate-sheet-v1.json";

/**
 * A bare GET of a public file: no cookies, no referrer, nothing about the
 * visitor. It has no time limit, because the page already shows prices.
 */
async function downloadRateSheet(): Promise<RateSheet> {
  const response = await fetch(RATE_SHEET_URL, { credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const result = checkRateSheet(await response.json());
  if (!result.ok) throw new Error(result.reason);
  return result.sheet;
}

/** Writes a board into the section's markup (PricesSection.astro). */
function show(section: Element, board: PriceBoard): void {
  const checked = section.querySelector("[data-prices-checked]");
  if (checked) {
    checked.textContent = board.checked.text;
    checked.setAttribute("data-prices-checked", board.checked.tone);
  }

  for (const { id, price, label } of board.rows.flatMap((row) => row.prices)) {
    // A city newer than this build has no row yet: the commit that adds it rebuilds the site.
    const cell = section.querySelector(`[data-price="${id}"]`);
    const labelled = cell?.querySelector("[data-rate-label]");
    const value = cell?.querySelector("[data-price-value]");
    if (!labelled || !value) continue;
    value.textContent = price;
    labelled.textContent = label;
    labelled.setAttribute("data-rate-label", label);
  }
}

export async function refreshPrices(section: Element): Promise<void> {
  const published = await downloadRateSheet().catch((error: unknown) => {
    console.warn("The published Rate Sheet could not be used, so the prices are the ones this page was built with.", error);
    return null;
  });
  show(section, priceBoard(chooseRateSheet(published, BUNDLED_RATE_SHEET), new Date()));
}
