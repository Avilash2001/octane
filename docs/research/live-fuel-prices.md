# Research: live Indian fuel prices for the Local Benchmark Price

- **Status:** Research only. This is input for a design interview and spec, not a decision. No app code was changed.
- **Date:** 14 Dec 2026 (sources checked 14 Dec 2026, early morning IST)
- **Question:** Where can Octane get Indian retail petrol, diesel and CNG prices automatically, at least once every 24 hours, so the **Local Benchmark Price** (`GLOSSARY.md`) stops going stale the way `INDIAN_CITY_FUEL_RATES` did in issue #20?

## Summary

1. **No official source covers Octane's 14 Benchmark Cities.** The only official feed a server can read is PPAC's daily metro table. It is a PDF, it covers petrol and diesel in Delhi, Mumbai, Chennai and Kolkata only, and its reuse terms allow free reproduction with attribution (one PPAC page also asks for permission by email). IOCL, HPCL and BPCL publish per-pump prices through SMS and apps, not through anything a server can fetch. IOCL is behind a bot challenge, HPCL's map portal does not answer on HTTPS, and BPCL's retail page has no price table in its HTML.
2. **No official source covers CNG.** About 300 city gas companies set CNG prices themselves, and no single feed lists them.
3. **Commercial APIs claim full city coverage with CNG, but none names its upstream source.** Their terms are unfriendly to a free mobile app: one bans API keys in mobile apps, one bans redistribution, and one lets you use the data only while your subscription is paid.
4. **The trackers (goodreturns, cardekho, mypetrolprice) are easy to scrape technically, but their terms don't allow it.** All three limit content to personal, non-commercial use. CarDekho bans scraping in so many words. Building on them is a real legal risk.
5. **Prices rarely change.** Since April 2022, petrol and diesel move only on government or oil-company decisions: Delhi petrol changed on about 7 days in 4½ years. CNG changes more often (at least 5 revisions in Delhi in 2026) and differs by city. A daily check is more than enough. The real risk is a missed revision, not a slow refresh.
6. **Recommendation:** a scheduled Supabase Edge Function reads PPAC every day. It writes the 4 metros directly and updates the other 10 cities by applying Delhi's revision to their last known price. It publishes the result to a public-read `fuel_benchmark_prices` table. The app fetches that table with plain `fetch`, which needs no Sync Profile and can ship OTA. It caches the result in SQLite and falls back to the bundled `INDIAN_CITY_FUEL_RATES` table. CNG stays a manually maintained table, with an alert when a revision is detected. A paid API is the alternative if exact per-city prices matter more than cost and terms risk.

The decisions the user must make are listed at the end.

---

## 1. Official sources

### 1.1 PPAC (Petroleum Planning & Analysis Cell, Ministry of Petroleum)

**What it is.** PPAC lists the [RSP of Petrol and Diesel in Metro Cities since 16.6.2017](https://ppac.gov.in/retail-selling-price-rsp-of-petrol-diesel-and-domestic-lpg/rsp-of-petrol-and-diesel-in-metro-cities-since-16-6-2017). That page links one PDF, for example [`1796882559_PP_9_a_DailyPriceMSHSD_Metro_10.12.2026.pdf`](https://ppac.gov.in/uploads/page-images/1796882559_PP_9_a_DailyPriceMSHSD_Metro_10.12.2026.pdf). The [PPAC home page](https://ppac.gov.in/) also links two daily PDFs, "RSP of Petrol/Diesel in Delhi as per IOCL outlet". On 14 Dec they were dated 11 Dec 2026 and showed ₹102.12/L petrol and ₹95.20/L diesel.

**Coverage.** Petrol and diesel in Delhi, Mumbai, Chennai and Kolkata only. It has no CNG and no other cities. Of Octane's 14 Benchmark Cities, it covers 4.

**Format.** I downloaded the 10 Dec 2026 PDF. It is a 35-page, 3.3 MB PDF holding the **whole daily history** from July 2017 to the posting date, newest first. Its header reads "Table Posted: 10-Dec-26", and petrol and diesel sit side by side in one table. `pdftotext -layout` extracts it cleanly enough to parse, with two hazards:

- **The file name changes every day.** It is prefixed with a Unix timestamp of the upload (`1796882559` = 10 Dec 2026 06:02 UTC, about 11:32 IST). A job cannot guess the URL. It has to load the listing page and find the link, so any page redesign breaks the job.
- **The layout is irregular in places.** In the April–June 2026 stretch, the petrol and diesel date columns disagree, and rows split across lines. A naive parser puts the May 2026 hikes on 30 May–4 Jun. They actually happened on 15–25 May ([Business Today, 15 May](https://www.businesstoday.in/india/story/petrol-diesel-prices-hiked-across-india-fuel-prices-rise-rs-3-per-litre-check-new-prices-531598-2026-05-15); [Scroll, 25 May](https://scroll.in/latest/1093063/scroll_in)). Page breaks also produce rows where a Mumbai value lands in the Delhi column. A parser should read **only the top row**, the one for the posting date, and sanity-check it: four positive values within a plausible band and a small change from yesterday.

**Rhythm.** Working days, posted late morning IST. When I checked early on Monday 14 Dec, the metro table had been posted Thursday 10 Dec and the Delhi PDFs carried Friday 11 Dec. Over a weekend the data can therefore be 2–3 days old.

**Can a server job read it?** Yes. A plain HTTPS GET returned 200 in about 1 s, with no bot challenge. `ppac.gov.in/robots.txt` returns the site's 404 page, so robots.txt sets no rules. The job only needs one page load and one PDF download a day.

**Terms.** The two PPAC policy pages differ slightly:

- The [Website Policies → Copyright Policy](https://ppac.gov.in/website-policies) allows reproduction free of charge **after asking permission by email**. The material must be accurate and must not be misleading, and the source must be acknowledged.
- The [Terms & Conditions](https://ppac.gov.in/terms-conditions) say the same without the email step.
- The [Disclaimer](https://ppac.gov.in/disclaimer) accepts no liability for the figures.

The safe reading is to email PPAC once, then show "Source: PPAC" next to any price that came from it.

### 1.2 IOCL (Indian Oil)

- **Web.** [iocl.com/petrol-diesel-price](https://iocl.com/petrol-diesel-price) answers a non-browser client with HTTP 307 and then a Sucuri CloudProxy JavaScript challenge page. A server job cannot read it without getting around the bot protection, and Octane should not do that. Per IOCL's page and press coverage, the published route is SMS: `RSP <dealer code>` to 92249 92249. IOCL describes those prices as indicative, and they vary by outlet ([Business Today, how to check rates](https://www.businesstoday.in/india/story/petrol-and-diesel-prices-changed-heres-how-you-can-check-fuel-rates-in-your-city-531666-2026-05-15)).
- **IndianOil ONE app** ([App Store](https://apps.apple.com/in/app/id1444511410)). A consumer app for finding outlets, checking prices and loyalty. I found no documented public API. Reading the app's private API would mean reverse-engineering it, and I don't recommend it.

### 1.3 HPCL (Hindustan Petroleum)

- **District map portal.** `hproroute.hpcl.co.in/StateDistrictMap_4/index.jsp` resolves (125.21.154.30), and plain HTTP answers `302 → https://…`. HTTPS then timed out after 60 s on two attempts from here, matching the earlier timeout. Even if it came back, it is an interactive JSP map with no documented data endpoint.
- **Other channels.** SMS `HPPRICE <dealer code>` to 9222201122, per [Business Today](https://www.businesstoday.in/fuel-price/petrol-price-in-delhi-today) (secondary source). HPCL also hosts price build-up PDFs, for example [this one](https://hpcladmin.hindustanpetroleum.com/img/UploadedFiles/PriceBuildup/Files/English/42780775f69f48289a2529d1ac819abc.pdf).
- **Terms.** HPCL's are the most permissive of the three oil companies: reproduction is free, in any format, without specific permission, if accurate and attributed; framing is not allowed ([Terms of Use](https://www.hindustanpetroleum.com/pages/Terms-of-Use)). This doesn't help much, because HPCL publishes no machine-readable city table.

### 1.4 BPCL (Bharat Petroleum)

The retail page [bharatpetroleum.in/…/petro-prices](https://www.bharatpetroleum.in/our-businesses/fuels-and-services/petro-prices.aspx) returned 200 to a browser user agent and 301 to a `python-requests` user agent. A separate fetcher got 403 on the home page. The HTML has no price table. It links Delhi price build-up PDFs (`/pdf/MS_Delhi_Price_Web_Upload.pdf`, `/pdf/HSD_Delhi_Price_Web_Upload.pdf`), and those redirected instead of serving the file. In short, BPCL filters by user agent and has no city data to read. I could not read BPCL's terms.

### 1.5 data.gov.in and other government portals

- **data.gov.in** has only historical, periodic series: Delhi RSP from 2005 to 2023 ([resource](https://www.data.gov.in/resource/year-wise-details-retail-sales-price-rsp-petrol-and-diesel-delhi-01-04-2005-01-08-2023); the search snippet says the API "does not exist", with a "Request API" button), [Delhi averages 2016-17 to 2021-22](https://www.data.gov.in/resource/year-wise-average-prices-petrol-and-diesel-delhi-2016-17-2021-22), and a [crude basket vs RSP series](https://data.gov.in/resource/year-wise-details-monthly-average-price-indian-basket-crude-oil-and-retail-selling-prices). None of these is a daily feed. The resource page and the GODL licence page returned 403 to one fetcher and redirected to `page_not_found` for curl, so I could not verify their licence text first-hand.
- **dataful.in** lists a "Daily Retail Selling Price of Petrol and Diesel in Metro Cities" dataset sourced from PPAC ([search](https://dataful.in/datasets/?q=diesel)). It is a repackaging of the same 4 metros. I didn't verify its terms or price.
- **NITI Aayog ICED** has a [pricing page](https://iced.niti.gov.in/energy/fuel-sources/oil/pricing) listing "Daily Retail Selling Price". The host refused the connection, so I couldn't verify it.

### 1.6 CNG

CNG prices are set by **city gas distribution (CGD) companies**, not by the oil companies. PNGRB has authorised CGD networks in [307 geographical areas](https://pngrb.gov.in/pdf/e-publication/20251008_PNGRB_eBook.pdf). Each company (IGL in Delhi-NCR, MGL in Mumbai, Gujarat Gas, Adani Total Gas, Torrent and others) announces its own revisions, by press release or on its website. PNGRB publishes occasional revision notices as PDFs, for example the [12 Feb 2026 unified-tariff revision list](https://www.pngrb.gov.in/pdf/20260212-UTR.pdf). Neither is a daily feed. The few company sites I probed ([iglonline.net](https://www.iglonline.net/), [mahanagargas.com](https://www.mahanagargas.com/)) answered 200. Reading them would mean one scraper per company, and none of them publishes terms that allow it.

### 1.7 Can a server read the official sources?

| Source | Coverage | Machine-readable? | Bot-friendly? | Reuse terms |
|---|---|---|---|---|
| PPAC metro PDF | Petrol and diesel, 4 metros | PDF; daily URL must be found on the listing page | Yes, 200, no challenge | Free with attribution; one page asks for an email request |
| IOCL web/SMS/app | Per pump, all India | No (SMS, app) | No (JS challenge) | Not read |
| HPCL portal/SMS | Per district/pump | No (JSP map, SMS) | HTTPS timeout | Free with attribution, no framing |
| BPCL web | Delhi build-up only | No | Blocks by user agent | Not read |
| data.gov.in | Delhi, historical | CSV, no API | Partly blocked | GODL (not verified) |
| CGD companies (CNG) | One area each | HTML/press | Mostly yes | Not addressed |

---

## 2. Commercial and third-party APIs

All of these were read on 14 Dec 2026. Pricing pages change, so check them before deciding.

| Provider | Coverage claimed | Fuels | Price | Names its data source? | Terms that matter |
|---|---|---|---|---|---|
| [API Express – Fuel Price](https://apiexpress.in/apis/fuel-price) | "4,000+ cities", all states/UTs; city, state or pin code | Petrol, diesel, CNG | Pay as you go, no free tier ([pricing](https://apiexpress.in/pricing), not read) | Only "official sources" / oil companies | [Terms](https://apiexpress.in/terms.php) §5: production keys must not be embedded in mobile apps. That is fine for a server-side job. Licensed for your own products; reselling the API itself needs an agreement. Silent on caching. |
| [Surepass – Fuel Prices API](https://surepass.io/fuel-prices-api/) | "by city", no count | Petrol, diesel, CNG | Contact sales | No ("from the database") | [Terms](https://surepass.io/terms-of-service/): for personal or business use, **not for resale or distribution**. Showing prices to app users is arguably distribution. |
| [Zyla – Fuel Prices in India (324)](https://zylalabs.com/api-marketplace/data/fuel+prices+in+india+api/324) | By city and by state (~29 cities in Karnataka) | Petrol, diesel, CNG, autogas | $24.99/mo for 40 requests … $999.99/mo; 7-day trial | "official fuel pricing authorities", not named | [Zyla terms](https://zylalabs.com/terms): commercial use only **while a paid subscription is active**; the data must not be used after you cancel. Sample data looked static. |
| Zyla – [Fuel India (5879)](https://zylalabs.com/api-marketplace/market+data+&+trading/fuel+india+api/5879) / [Fuel Data India (5782)](https://zylalabs.com/api-marketplace/data/fuel+data+india+api/5782) | "cities across India" | Petrol, diesel, CNG, LPG | $24.99/mo for 100 requests and up | Not named | Same Zyla terms. Same sample data as 324, so possibly the same backend. |
| [phalgun/fuelprice-api](https://github.com/phalgun/fuelprice-api) | "major towns" | Petrol, diesel | Free (self-host) | Scrapes an unnamed site | Last commit Nov 2013. Dead. |
| [anshikakaythwas/fuel-prices-india-api](https://github.com/anshikakaythwas/fuel-prices-india-api) | States and districts | Petrol, diesel | Free (self-host) | Scrapes newsrain.in | Last commit Aug 2020, no licence. Dead. |
| RapidAPI, [CollectAPI gasPrice](https://collectapi.com/api/gasPrice/gas-prices-api) | — | — | — | — | The pages rendered client-side only, so I couldn't verify them. CollectAPI's [terms](https://collectapi.com/terms) ban data mining and robots. |

**Takeaways.**

- None of these providers says where its numbers come from. They probably resell scraped tracker or OMC data, so Octane would carry the same terms risk one step removed.
- The only plan that fits Octane's budget (one call a day for about 14 cities) is a pay-as-you-go plan. API Express is the only candidate built for server-side use, and its per-request price still needs checking.
- Zyla's "stop using the data once you unsubscribe" clause conflicts with a local-first cache that keeps the last price forever.

---

## 3. Trackers: goodreturns.in, cardekho.com, mypetrolprice.com

**Technically** all three are easy to scrape. For example, `goodreturns.in/petrol-price.html` serves a server-rendered table of metros and state capitals (New Delhi ₹102.12, Bangalore ₹111.68, and so on) to a plain GET, and none of their `robots.txt` files block their fuel pages for `*`. ([goodreturns](https://www.goodreturns.in/robots.txt), [cardekho](https://www.cardekho.com/robots.txt) and [mypetrolprice](https://www.mypetrolprice.com/robots.txt). mypetrolprice blocks a long list of named crawlers.) CarDekho and mypetrolprice also cover CNG.

**Legally** all three forbid Octane's use:

| Site | Scraping | Reuse | Source named? |
|---|---|---|---|
| goodreturns.in (Greynium) | Not addressed | [Greynium Terms](https://www.greynium.com/terms-of-service.html) §5: no copying, reproducing or republishing without written authorisation; personal, non-commercial use only. (The page names greynium.com, and goodreturns' footer links to it.) | No |
| cardekho.com (Girnar) | **Prohibited** explicitly: [Terms](https://www.cardekho.com/info/terms_and_condition) §7 bans scraping, data mining, bots, crawlers, and ignoring robots.txt | No commercial use; no reproduction | No |
| mypetrolprice.com | Not addressed | [Terms of use](https://www.mypetrolprice.com/termsofuse.aspx) §5.2: personal, non-commercial use only; nothing may be copied, stored or distributed without written consent | No |

**Plainly:** scraping any of these to feed a published app breaches their terms of use. With CarDekho it also breaches an explicit anti-scraping clause. Single retail prices are facts, but a compiled daily city table is what these sites sell (through ads), and their terms reserve it. The exposure is a contract or terms claim, a takedown, or an IP block that silently stops the feed. I'm not a lawyer. If the user wants this route, it needs written permission from the site or legal advice, not a judgement call in code.

---

## 4. How often prices actually change

**Petrol and diesel.** India moved to daily dynamic pricing on 16 Jun 2017 (the start date of the PPAC table). PPAC's own history shows two regimes:

- **2017–2021: near-daily changes.** Parsing the PDF, Delhi petrol changed on roughly 100–270 days a year. The counts are approximate because of the layout hazards in §1.1.
- **April 2022 onwards: effectively frozen.** Delhi petrol changed only when the government or the oil companies decided to. The PPAC table shows these changes (dates ±1 day, because of the PDF layout):
  - **22 May 2022:** excise cut to ₹96.72.
  - **15 Mar 2024:** ₹2 cut to ₹94.72.
  - **About 31 Oct 2024:** +₹0.05 to ₹94.77.
  - **Four hikes in May 2026**, to ₹97.77 → ₹98.64 → ₹99.51 → ₹102.12. The hikes started on 15 May after a four-year freeze ([Business Today](https://www.businesstoday.in/india/story/petrol-diesel-prices-hiked-across-india-fuel-prices-rise-rs-3-per-litre-check-new-prices-531598-2026-05-15); [All India Radio](https://newsonair.gov.in/petrol-diesel-prices-hiked-by-rs-3-per-litre-amid-spike-in-global-energy-prices/)), and the fourth came within two weeks ([Scroll, 25 May](https://scroll.in/latest/1093063/scroll_in)).
  - **Since then:** unchanged at ₹102.12 through 10 Dec 2026.

  That is about 7 change days in 4½ years. City prices also move on their own when a state changes VAT.

**CNG** changes more often and separately in each city. IGL in Delhi:

| When | Change | Delhi price | Source |
|---|---|---|---|
| Start of 2026 | — | ₹77.09/kg | [Pioneer](https://dailypioneer.com/india/delhi-cng-price-hike-igl-rs-3-89-august-29-2026) |
| 15 May | +₹2 | ₹79.09 | [Autocar](https://www.autocarindia.com/industry/petrol-diesel-prices-hiked-by-over-rs-3-cng-price-hiked-by-rs-2-439736) |
| May, after the 23 May hike | further hikes | ₹81.09 | [Business Today, 23 May](https://businesstoday.in/india/story/cng-prices-hiked-again-delhi-rates-rise-to-rs81-09kg-amid-global-energy-pressures-532980-2026-05-23) |
| By late June | further hike(s) | ₹83.09 | [HDFC Sky, 23 Jun](https://hdfcsky.com/news/cng-rates-today-june-23-2026-cng-prices-hold-steady-new-delhi-rs-83-09-mumbai-rs-86-per-kg) |
| 29 Aug | +₹3.89 | ₹86.98 | [Outlook](https://www.outlookindia.com/national/delhi-cng-prices-hiked-by-rs-389-per-kg-as-igl-cites-high-global-lng-costs) |

That is at least five revisions this year, plus area-specific ones such as +₹1 in Noida/Ghaziabad from 16 Nov. The bundled table still says ₹75.09 for Delhi CNG.

**What this means for the refresh rate.**

- A **once-a-day** server check is plenty, and it matches PPAC's posting rhythm. Checking more often adds nothing.
- The app should **re-fetch at most once a day**, on launch or when the benchmark is used, plus on pull-to-refresh. Prices that are a day old are fine, because a typical gap between revisions is weeks or months.
- The real failure mode is the one issue #20 hit: **a revision that nobody notices for months.** So the design matters less for its refresh interval than for having (a) an automated detector and (b) staleness visible in the app ("as of 10 Dec, PPAC").

---

## 5. Recommended architecture

**Constraints.** Prices must work offline (ADR-0001). Reading them must not need a Sync Profile. The change should ship OTA, so it must be JS-only with no new native module (see the fingerprint rule in `docs/RELEASE_HANDOFF.md` §EAS Update). The design must cover 14 cities plus CNG.

### 5.1 Shape

```
        daily pg_cron (≈ 07:30 UTC, after PPAC posts)
                     │  net.http_post
                     ▼
  Edge Function `refresh-fuel-prices` (Deno, service role)
    1. GET PPAC listing page → find today's DailyPriceMSHSD_Metro_*.pdf
    2. download, parse the TOP row only, sanity-check
    3. if Delhi petrol/diesel changed vs last row:
         metros  ← PPAC values (exact)
         other 10 cities ← last value + Delhi Δ  (marked "derived")
    4. upsert public.fuel_benchmark_prices (+ history row), stamp source/as_of
    5. on parse failure or implausible jump → don't write, raise an alert
                     │
                     ▼
  public.fuel_benchmark_prices   (RLS: SELECT to anon; no writes)
                     │  GET /rest/v1/fuel_benchmark_prices?select=*   (anon key, plain fetch)
                     ▼
  App: refresh ≤ 1×/day → store in SQLite meta → resolveLocalFuelPriceQuote()
       precedence: cached server row (if newer than bundle) → bundled INDIAN_CITY_FUEL_RATES
```

- **Scheduling.** Supabase's documented pattern is `pg_cron` plus `pg_net` calling an Edge Function ([Scheduling Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions); [pg_net](https://supabase.com/docs/guides/database/extensions/pg_net)). That guide warns that the key used in the cron call is readable in `net.http_request_queue` while the request is pending. Use a dedicated secret checked by the function, not the service-role key.
- **Public read with no sign-in.** Add an RLS policy `for select to anon` on the prices table only. The app already ships the publishable anon key (`EXPO_PUBLIC_SUPABASE_ANON_KEY`). Plain `fetch` to PostgREST needs no `supabase-js` session and no Sync Profile. Nothing user-specific is involved, so this doesn't touch the sync tables or their RLS.
- **Local-first.** Store the last good payload in SQLite (the existing meta store) with its `as_of` date, and read prices synchronously from it. If there's no network or no Supabase env (web/dev), the app uses the bundled table, as it does today. The bundled table keeps being refreshed at release time, so a fresh install is never more than one release behind.
- **OTA-safe.** It needs only `fetch` and existing storage, so it changes nothing in the native fingerprint.
- **Showing the source.** Each price row carries `source` (`ppac` / `derived-from-ppac` / `manual` / `bundled`) and `as_of`. The UI shows, for example, "Benchmark as of 10 Dec · PPAC". This also covers PPAC's attribution condition. `LocalFuelPriceQuote.source` and `confidence` already exist for this. The unused `live-api` value can become the server-sourced case.

### 5.2 The 10 non-metro cities: "derived from PPAC"

PPAC gives exact prices only for 4 metros. For the other 10 Benchmark Cities, the job carries the last known price forward and adds the Delhi change on revision days. City prices differ mostly by state VAT, and VAT is partly a percentage, so this is approximate. Backtesting it on the 2026 metro data is the honest way to measure the error. I applied Delhi's April→June 2026 change (+₹7.35) to the other three metros and compared with PPAC's actual figures:

| City | Additive (old + Delhi Δ) vs actual | Proportional (old × Delhi ratio) vs actual |
|---|---|---|
| Mumbai | −₹0.32 | +₹0.36 |
| Chennai | +₹0.42 | +₹0.89 |
| Kolkata | −₹0.71 | +₹0.12 |

That is under ₹1/L after the largest revision in four years, against about ₹7–8.5/L of staleness in issue #20. The error builds up across revisions and gets reset whenever someone checks the derived cities against a real source, for example a manual check at release time. A state VAT change in one state won't show up this way, which is another reason the "as of / derived" label matters.

### 5.3 CNG

No source is both automatable and permitted. Options, in order of preference:

1. **Manual table with an alert (recommended to start).** The `cng_per_kg` column is edited by hand in the same table through a small admin SQL script. The daily job flags "possibly stale" when it is older than, say, 30 days, or when PPAC shows a petrol/diesel revision. In 2026, CNG hikes came alongside the petrol hikes.
2. **Per-company scrapers** for the 5–6 gas companies behind the 14 cities (IGL, MGL, BGL, Gujarat Gas, Torrent, Adani Total Gas, and so on). That means more maintenance, and their terms don't address scraping.
3. **A paid API** that includes CNG (see §5.4).

### 5.4 The alternative: a paid API behind the same Edge Function

If exact per-city prices and automated CNG matter more than cost and terms clarity, keep the same table and app side and swap step 1 of the job for one call a day to a server-side API. API Express is the best fit: per-request pricing, and its terms allow server-side keys. The app design doesn't change, which is the reason to put the source behind our own table rather than calling any provider from the phone. Its catch: the upstream source is undisclosed, so accuracy can't be audited, and the terms are silent on caching.

### 5.5 Operational notes

- **Supabase Free plan:** "Free projects are paused after 1 week of inactivity" ([pricing](https://supabase.com/pricing)). If `octane` is on Free and few users sync, a pause would stop both the cron job and the public read. The app's bundled fallback hides this from users, but prices would go stale silently. Check the plan, and whether a daily cron counts as activity.
- **Parser monitoring.** PPAC changes its site, PDF layout and file names without notice. The job must fail closed (no write) and tell someone: a GitHub issue through a token, an email, or at least a `last_success_at` column that a check can read. A silent breakage is exactly the issue #20 failure again.
- **History table.** Keep a `fuel_benchmark_price_history` (date, city, fuel, price, source). It costs almost nothing and gives an audit trail for disputes about "why did the app say ₹X".

---

## 6. Open decisions for the user

1. **Source for petrol and diesel.** One of:
   - (a) PPAC plus "derived" non-metro cities: free and official, exact for 4 cities, about ±₹1 for the rest.
   - (b) A paid API: exact for all cities, but costs money, has an undisclosed source and terms risk.
   - (c) Status quo plus a manual refresh with a reminder.
2. **CNG.** A manual table with a staleness alert, per-company scrapers, or the paid API.
3. **Cost ceiling.** Is ₹0 a hard limit? If not, set a monthly budget for an API and confirm the Supabase plan. The Free plan pauses inactive projects.
4. **Maintenance owner.** Who gets the "parser broke" alert, and through which channel? Who refreshes CNG and the derived cities, and how often (for example, every release)?
5. **Legal posture.**
   - Send PPAC the one-time permission email its Copyright Policy asks for?
   - Rule out tracker scraping explicitly? Recommended: yes.
   - If a paid API is used, accept "use only while subscribed" (Zyla) or "no distribution" (Surepass) terms, or get written confirmation that showing prices to app users is allowed?
6. **Product framing.** Is a benchmark that is "approximate, as of date X, source Y" acceptable, or must it be exact per city? This decides between options (a) and (b).
7. **Scope.** Keep the fixed 14 Benchmark Cities, or grow toward district-level coverage? Only a paid API can give district coverage.
