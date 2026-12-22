/**
 * Brings the page's prices up to date in the visitor's browser: downloads the
 * published Rate Sheet and writes its prices over the ones the page was built
 * with. If it cannot be had, the built ones stay, with their own date.
 */
import { BUNDLED_RATE_SHEET, checkRateSheet, chooseRateSheet, type RateSheet } from "@octane/core";
import { RATE_KIND_LABELS, priceBoard, type PriceBoard } from "./price-board.ts";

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

/**
 * Writes a board wherever the page shows its prices: the table of every city
 * (PricesSection.astro) and the feature explorer's slice (PricesVignette.astro).
 */
function show(page: ParentNode, board: PriceBoard): void {
  for (const checked of page.querySelectorAll("[data-prices-checked]")) {
    checked.textContent = board.checked.text;
    checked.setAttribute("data-prices-checked", board.checked.tone);
  }

  for (const { id, price, kind } of board.rows.flatMap((row) => row.prices)) {
    // A city newer than this build is not on the page yet: the commit that adds it rebuilds the site.
    for (const quote of page.querySelectorAll(`[data-price="${id}"]`)) {
      const value = quote.querySelector("[data-price-value]");
      const label = quote.querySelector("[data-rate-kind]");
      if (!value || !label) continue;
      value.textContent = price;
      label.textContent = RATE_KIND_LABELS[kind];
      label.setAttribute("data-rate-kind", kind);
    }
  }
}

export async function refreshPrices(page: ParentNode): Promise<void> {
  // The built prices may have gone out of date since the build, and the download may never answer.
  show(page, priceBoard(BUNDLED_RATE_SHEET, new Date()));
  try {
    const published = await downloadRateSheet();
    show(page, priceBoard(chooseRateSheet(published, BUNDLED_RATE_SHEET), new Date()));
  } catch (error) {
    console.warn("The published Rate Sheet could not be used, so the prices are the ones this page was built with.", error);
  }
}
