# Research: design references for the Octane landing page

- **Status:** Research only. This is input for a design interview, not a decision. No code was changed.
- **Date:** 19 Dec 2026. Every award page, live site, case study and spec below was checked on 19 Dec 2026. Fonts were read from the CSS each site served that day, and screenshots were taken in a desktop browser at about 1024×768.
- **Question:** Which award-winning or widely acclaimed product, app and brand landing pages are the best design references for Octane's landing page (marketing, founder story, problem, vision and pillars, every shipped feature, an open roadmap, and the legal pages), and what exactly makes them work?

## Summary

1. **The closest matches are product launch sites for physical mobility and calm-tech products, not SaaS sites.** The strongest are [Daylight](https://www.awwwards.com/sites/daylight) (Awwwards Site of the Day, 18 Jun 2024), [Radian](https://www.awwwards.com/sites/radian) (Site of the Day, 4 Jul 2026), [Terminal Industries](https://www.awwwards.com/sites/terminal-industries) (Site of the Day, 3 Sep 2025, and [Site of the Month, Sep 2025](https://www.awwwards.com/websites/sites_of_the_month/)), [Lando Norris](https://www.awwwards.com/sites/lando-norris) (Awwwards [Site of the Year 2025](https://www.awwwards.com/websites/sites_of_the_month/)) and [Jeton](https://www.awwwards.com/sites/jeton) (Site of the Day, 27 Jan 2025). Each tells one story with one accent colour and shows a real product.
2. **Octane's type system is already what award winners use.** Nearly every winner pairs a characterful display face with a workhorse sans, and most add a mono for labels and numbers. Daylight uses ABC Arizona Flare with ABC Room, Lando Norris uses Brier with Mona Sans, Radian uses Instrument Sans with IBM Plex Mono, and Terminal uses Suisse Intl with Geist Mono (fonts read from each site's CSS, §2). Octane's Playfair Display, Plus Jakarta Sans and JetBrains Mono trio fits that pattern. **The catch:** Anthropic's own write-up on generic AI design names Playfair Display and JetBrains Mono as the "distinctive" alternatives it steers models toward ([Anthropic, 12 Nov 2025](https://claude.com/blog/improving-frontend-design-through-skills)). The Impeccable project describes a thin serif headline with an italic accent as the new generic default ([README](https://github.com/pbakaus/impeccable)). So the fonts alone will not make the page distinctive. How they are used will.
3. **The winners use motion to explain something, not to decorate.** On Daylight, scrolling turns the tablet's screen from paper-grey to amber, which shows off the backlight. Terminal Industries' truck photo dissolves into a point cloud, so the photo becomes data. On Radian, a headlamp lights up in the dark before the bike appears. Jeton's case study says its one heavy animation exists because it explains the multi-device story faster than text, and it avoids overwhelming autoplay elsewhere ([Awwwards case study](https://www.awwwards.com/case-study-jeton-by-burocratik.html)). Octane has natural candidates: Scan turning a pump photo into a filled-in form, and an Economy Range narrowing as Anchors build up.
4. **Founder stories work best as a short, signed letter placed after the product has earned attention.** Daylight closes with a founder letter explaining why it is a Public Benefit Corporation. HEY puts a first-person letter from its CEO after the feature tour. Radian's origin paragraph is plain and specific. Lando Norris opens with a giant first-person statement (§5.1).
5. **The good roadmaps read like a dated journal or a short now/next list, not a kanban board.** Examples are Obsidian (Active / Planned / Launched, with no dates on future work), Zed (Currently working on / Coming up next, plus a community board with vote counts), Teenage Engineering's `/now` journal, and Linear's dated changelog (§5.2).
6. **Readable legal pages share four habits:** an effective date at the top, a numbered table of contents, a plain-language summary layer above the legal text, and the same pattern repeated in every section. Mozilla, Stripe and Linear show this, and Apple shows privacy as a marketing page separate from the policy (§5.3). Octane's local-first, no-signup privacy story is a feature in its own right and deserves the same treatment.
7. **Anti-patterns to avoid are documented by name** (§4). Writers have named these: Inter or system fonts by default, purple-to-blue gradients, predictable section templates, interchangeable headlines, uniform fade-in motion, cards nested in cards, icon tiles over every heading, the "Linear look" of dark surfaces, gradients and glass ("almost every SaaS website looks the same", [LogRocket](https://blog.logrocket.com/ux-design/linear-design)), and long scrolljacking ([NN/g](https://www.nngroup.com/articles/scrolljacking-101/)). Octane is dark-only, so the Linear-look risk is the one to watch most closely.
8. **Four directions are proposed** (§7): **A. The Ledger** (quiet, editorial, built from the app's ledger rows), **B. Night Drive** (cinematic, an instrument cluster lit by scroll), **C. Live Product** (the real UI as the hero, with a try-it Fill-Up and live Rate Sheet prices), and **D. The Founder's Notebook** (long-form, letter-led, editorial). They differ in pacing, assets and build cost.
9. **One technical note shapes all four.** Scroll-driven CSS animations became Baseline only on 27 Oct 2026, and cross-document View Transitions on 8 Dec 2026 ([webstatus.dev](https://api.webstatus.dev/v1/features/scroll-driven-animations), [webstatus.dev](https://api.webstatus.dev/v1/features/cross-document-view-transitions)). Both are usable now without JavaScript libraries, but they need fallbacks for older phones. `prefers-reduced-motion` has been Baseline since 2020 ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)) and must gate every motion effect.

The decisions the owner must make are listed at the end.

---

## 0. What Octane looks like today (the yardstick for "fits")

This comes from the app's own theme files, read 19 Dec 2026.

- **Palette: "Obsidian & Warm Champagne", dark-only** (`apps/mobile/src/theme/obsidian.ts`, `colors.ts`). The canvas is `#070709`, rising through `#0E0E12` and `#121216` to `#18181E` surfaces. Hairlines are `rgba(255,255,255,0.08/0.16)`. Text is ivory `#F5F1E8`, with muted `#A39E93` and subtle `#6E6A61`. The single accent is champagne `#DFC07C`, with bright `#F3D999`, shadow `#7E6431` and a soft 13% tint. Semantics are emerald `#34D399`, crimson `#F87171` and sky `#7DD3FC`. Text on champagne is ink `#0A0A0C`. The app says outright that it is dark across every OS setting (`colors.ts`).
- **Fuel Variant tones** (`fuel-variant-tones.ts`) are a muted metallic set "so grades stay distinguishable without a rainbow": champagne, copper `#E2A06E`, rose `#EE9CA4`, steel `#8DB8D6`, titanium `#C3CFDC`, lavender `#B3A3DB` and sage `#86C9A6`.
- **Metallic finishes** for Vehicle Passes (`metallic-finishes.ts`) are five dark gradients, each with an accent glow: Obsidian Brass, Brushed Titanium, British Racing, Cobalt Carbon and Crimson Satin.
- **Type** (`obsidian.ts`, `typography.ts`) has three roles:
  - Playfair Display 700 and 600 Italic for `heroMetric` (48/54, tabular numerals) and `editorialHeadline` (36/42).
  - Plus Jakarta Sans 500/600/700 for titles and body (body is 15/22).
  - JetBrains Mono 500/700 for `caption` (11/16) and `micro` (10/14, letter-spacing 1.8, uppercase), plus `metricSmall`.
  - Buttons are Jakarta Bold, uppercase, tracked 0.9.
- **Motion tokens** (`tokens.ts`): 120 ms fast, 130 ms press, 220 ms base, 340 ms slow. Radii run 8–22, with a champagne glow shadow.
- **What a screen looks like** (`docs/store-assets/screenshots/01-overview.png`):
  - A vehicle card with a tracked mono eyebrow ("OBSIDIAN BRASS"), a Jakarta title and a big Playfair numeral ("15.7 km/L").
  - A three-up row of ₹ figures with mono labels.
  - A full-width champagne "LOG FILL-UP" button.
  - A **Fill-Up ledger**: date in a column, a coloured variant bar, litres and grade, ₹ total, and economy in emerald.
  - It reads like a well-made logbook or instrument panel. That is the visual idea the page should grow from.
- **Product facts the page must carry** (`README.md`, `GLOSSARY.md`):
  - Local-first, with no signup wall. Sync Profile is optional.
  - A three-input Fill-Up.
  - India-first Fuel Variants and the Rate Sheet: PPAC-published, derived and manual rates for 14 Benchmark Cities.
  - The Economy Range, Fuel Left, Gauge Curve, Conflicts and Drift estimation engine.
  - Scan (photos are never kept).
  - Erase Data and Account Deletion.
  - Open source under MIT.
- **Current legal hosting:** the privacy policy and deletion page are on GitHub Pages (`docs/index.html`, `docs/delete-account.html`, linked from `docs/privacy-policy.md` as `avilash2001.github.io/octane/delete-account.html`). Their current styling (`#0b0f17` background, amber `#f59e0b`, system fonts) does **not** match the app's tokens.

---

## 1. Method, and what could not be checked

- **Awwwards.** I read each site's own Awwwards page (`awwwards.com/sites/<slug>`) through a fetcher. Plain `curl` gets HTTP 403 from Awwwards. The year-end and monthly winners come from Awwwards' [Sites of the Month list](https://www.awwwards.com/websites/sites_of_the_month/), which labels the Site of the Year entries. The direct `annual-awards-2024/site-of-the-year` and `annual-awards-2025/site-of-the-year` URLs returned 404 to the fetcher, so I could not read the jury citations.
- **Webby Awards.** I read the category pages on `winners.webbyawards.com`: [Best Visual Design – Aesthetic](https://winners.webbyawards.com/winners/websites-and-mobile-sites/features-design/best-visual-design-aesthetic), [Best Visual Design – Function](https://winners.webbyawards.com/winners/websites-and-mobile-sites/features-design/best-visual-design-function?years=0), [Best Home Page](https://winners.webbyawards.com/winners/websites-and-mobile-sites/features-design/best-home-page) and [Financial Services & Banking](https://winners.webbyawards.com/winners/websites-and-mobile-sites/general-desktop-mobile-sites/financial-services-banking). The Automotive category page returned no entries to the fetcher.
- **FWA and CSS Design Awards.** I could not verify any FWA award on thefwa.com: a guessed case URL returned 404 and search found nothing. Two studios list FWA Site of the Day on their own pages: [basement.studio for Daylight](https://basement.studio/showcase/daylight-simplicity-in-motion) and [Beaucoup for Pebble](https://beaucoup.studio/en/projects/pebble/). I report those as the studio's claim only. A CSS Design Awards URL I tried for "Lando Norris" turned out to credit a different author, so I did not use it.
- **Red Dot and D&AD.** Not checked for digital categories. Cowboy's homepage shows a red dot badge in its press row, but that appears to be for the bike, not the website.
- **Live sites change after their award.** Several sites I visited are newer versions than the one that won: Lightship, Cowboy, Pebble, Jeton and Teenage Engineering's seasonal homepage. Each entry says so. Locomotive lists two Lightship case studies, but its site returned HTTP 403, so I could not read them.
- **Blocked views.** On Jeton, a "Local Regulatory Notice" modal asked me to acknowledge terms before continuing, and I did not accept it, so I have no hero screenshot. Nothing showed a consent banner. I chose "Disagree and close", the most privacy-preserving option. Radian showed a consent banner over the page, which I left untouched.
- **Injected text.** Linear's homepage and privacy page each contain a note addressed to AI agents, asking them to connect to an MCP server. I did not act on it. It is noted here only because it is part of what the page serves.
- **The owner.** Per the brief, nothing about the owner personally was searched.

---

## 2. The references

### 2.0 At a glance

| # | Site | Kind | Award (verified on the award body's page unless noted) | Nearest Octane lesson |
|---|---|---|---|---|
| 1 | [Lando Norris](https://landonorris.com/) | Athlete brand, motorsport | Awwwards [Site of the Year 2025](https://www.awwwards.com/websites/sites_of_the_month/); [SOTD 17 Nov 2025 + Dev Award](https://www.awwwards.com/sites/lando-norris) | Serif and sans mixed in one headline; one accent colour |
| 2 | [Terminal Industries](https://terminal-industries.com/) | Logistics product | [SOTD 3 Sep 2025 + Dev Award](https://www.awwwards.com/sites/terminal-industries); [SOTM Sep 2025](https://www.awwwards.com/websites/sites_of_the_month/) | Photo turns into data (Scan); interactive calculator |
| 3 | [Daylight Computer](https://daylightcomputer.com/) | Calm-tech hardware | [SOTD 18 Jun 2024 + Dev Award](https://www.awwwards.com/sites/daylight); [Webby nominee 2025](https://winners.webbyawards.com/winners/websites-and-mobile-sites/features-design/best-visual-design-aesthetic) (Store) | Manifesto line early, founder letter late |
| 4 | [Radian](https://www.rideradian.com/) | Electric motorcycle | [SOTD 4 Jul 2026 + Dev Award](https://www.awwwards.com/sites/radian) | Night-to-light scroll reveal; plain origin story |
| 5 | [Lightship](https://www.lightshiprv.com/) | Electric RV | [SOTD 14 Apr 2023 + Dev Award](https://www.awwwards.com/sites/lightship); [Webby nominee 2024, Best Home Page](https://winners.webbyawards.com/winners/websites-and-mobile-sites/features-design/best-home-page) | Giant type as a stage for photos |
| 6 | [AVATR Vision Xpectra](https://vision.avatr.com/) | Luxury EV concept | [SOTD 12 Nov 2025 + Dev Award](https://www.awwwards.com/sites/avatr-vision-xpectra) | Dark render restraint (and a gate to avoid) |
| 7 | [Jeton](https://www.jeton.com/) | Fintech wallet app | [SOTD 27 Jan 2025 + Dev Award](https://www.awwwards.com/sites/jeton); [Product Honors Jan 2025](https://www.awwwards.com/inspiration_search/winner_category_product/) | Website hero mirrors the app; step-through demo |
| 8 | [Cowboy](https://cowboy.com/) | Connected e-bike | [Webby Winner 2024, Best Visual Design – Function](https://winners.webbyawards.com/winners/websites-and-mobile-sites/features-design/best-visual-design-function?years=0) | Proof points instead of a logo wall |
| 9 | [Up](https://up.com.au/) | Neobank app | [Webby nominee 2026, Financial Services & Banking](https://winners.webbyawards.com/winners/websites-and-mobile-sites/general-desktop-mobile-sites/financial-services-banking) | A voice; a live-data panel |
| 10 | [Apple iMac](https://www.apple.com/imac/) | Hardware product page | [Webby People's Voice 2025, Best Visual Design – Function](https://winners.webbyawards.com/winners/websites-and-mobile-sites/features-design/best-visual-design-function?years=0) | Eyebrow + headline + paragraph + image rhythm; footnotes |
| 11 | [Pebble](https://pebblelife.com/) | Electric RV | [Webby nominee 2024, Best Home Page](https://winners.webbyawards.com/winners/websites-and-mobile-sites/features-design/best-home-page); studio claims Awwwards SOTD ([Beaucoup](https://beaucoup.studio/en/projects/pebble/)) | Feature headlines as tiny scenes |
| 12 | [Linear](https://linear.app/) (+ [Method](https://linear.app/method), [Changelog](https://linear.app/changelog)) | SaaS | Acclaimed, no award verified | Changelog and principles pages; the look to *avoid* copying |
| 13 | [Nothing](https://nothing.tech/) | Consumer hardware | Acclaimed, no award verified | Instrument-like brand type |
| 14 | [Teenage Engineering](https://teenage.engineering/) (+ [/now](https://teenage.engineering/now)) | Hardware | Acclaimed, no award verified | `/now` journal as a living roadmap |
| 15 | [Things](https://culturedcode.com/things/) | Productivity app | Acclaimed, no website award verified (the *app* shows Apple awards on its own page) | Confidence of plainness |
| 16 | [HEY](https://www.hey.com/) | Email app | Acclaimed, no award verified | Founder letter mid-page; vignettes not cards |
| 17 | [Apple Privacy](https://www.apple.com/privacy/) | Privacy as marketing | Acclaimed, no award verified | A privacy page above the policy |
| 18 | [Obsidian roadmap](https://obsidian.md/roadmap/), [Zed roadmap](https://zed.dev/roadmap) | Roadmap pages | Acclaimed, no award verified | Now / next / launched without a board |
| 19 | [Stripe](https://stripe.com/privacy), [Mozilla](https://www.mozilla.org/en-US/privacy/firefox/), [Linear](https://linear.app/privacy) privacy pages | Legal | Acclaimed, no award verified | Summary layer, TOC, effective date |
| — | [Igloo Inc](https://www.awwwards.com/sites/igloo-inc) | Web3 holding company | Awwwards [Site of the Year 2024](https://www.awwwards.com/websites/sites_of_the_month/); [Webby Winner 2026, Aesthetic](https://winners.webbyawards.com/2026/websites-and-mobile-sites/features-design/best-visual-design-aesthetic/361001/igloo-inc) | Context only (not visited): award juries reward immersive 3D, which is not Octane's need |

The awarded sites cluster in two places: launch sites for physical mobility products (Radian, Lightship, Pebble, AVATR, Cowboy, Lando Norris) and calm or utility products (Daylight, Terminal, Jeton). I found no Awwwards or Webby winner that is a plain mobile-utility app landing page. The [Awwwards "mobile app" listing](https://www.awwwards.com/websites/mobile-app/) was mostly nominees and Honorable Mentions. That is why the acclaimed, no-award sites (Things, Linear, HEY) are included for the app-specific parts.

### 2.1 Lando Norris — landonorris.com

- **Award.** Awwwards Site of the Day, 17 Nov 2025, 8.18/10, plus a Developer Award at 7.58 ([Awwwards](https://www.awwwards.com/sites/lando-norris)). Site of the Year 2025 is labelled on [Awwwards' Sites of the Month list](https://www.awwwards.com/websites/sites_of_the_month/). Studio: OFF+BRAND. Tagged WebGL, GSAP, Webflow, 3D, gestures. The palette is listed as `#D2FF00` and `#111112`.
- **Hero.** A portrait of the driver on an off-white field with faint contour lines. A 3D helmet sits over the face, with a "tap to lock" prompt, plus a small "next race" card. On a phone the site asks you to rotate the device ("This is a vertical drive"). The F1 pun extends even to the error state.
- **Flow.**
  1. The hero.
  2. "Message from Lando": a near-full-screen first-person statement on dark olive, with a scrawled lime signature over a portrait.
  3. A scattered editorial photo collage with small captions (place and year) and two pull quotes in a small serif.
  4. On Track and Off Track.
  5. A Helmets "Hall of Fame" archive.
  6. The store, partners and social links.
  7. A footer line, "Always bringing the fight."

  Page content read via fetch and screenshots.
- **Type.** Brier, a display serif, with Mona Sans Variable (from the site's CSS). The signature move is one headline that mixes Brier in lime for the key words ("REDEFINING", "WINS") with heavy grotesque caps in ivory for the rest.
- **Colour.** Near-black olive with a single acid-lime accent, and a light off-white hero.
- **Motion.** WebGL helmet, GSAP, and Rive animations (Rive placeholders are visible in the markup).
- **How the product is shown.** Photography and a 3D helmet. The helmet archive works as a product catalogue: each one has a name and a year.
- **Features without cards.** A collage with captions, and a dated archive grid.
- **Manifesto / founder.** Yes. The "Message from" section is a first-person statement set as display type. There is no roadmap.
- **Footer / legal.** Privacy Policy and Terms, plus a business email.
- **Take for Octane.** Set the statement in Playfair inside a Jakarta line, with only the words that matter in champagne. Use contour or route lines (a road, an odometer trace) as a quiet background texture.

### 2.2 Terminal Industries — terminal-industries.com

- **Award.** Site of the Day, 3 Sep 2025, 7.68/10. Developer Award 7.89, with Animations/Transitions scored 8.80 ([Awwwards](https://www.awwwards.com/sites/terminal-industries)). Site of the Month, Sep 2025 ([list](https://www.awwwards.com/websites/sites_of_the_month/)). Studios: REJOUICE and PROPAGANDE. Tagged Storytelling, Scrolling, Vue.js, Vercel.
- **Hero.** A cinematic dusk photograph of a truck and trailer, with the headline "We have reinvented the future of logistics through the yard." On scroll, the truck dissolves into a glowing point-cloud wireframe on black. The physical object becomes data (screenshots).
- **Flow.**
  1. Hero.
  2. Customer logo grid.
  3. "Fix one yard problem today. Expand on your timetable.", with three numbered paths (01/02/03).
  4. A **yard-cost calculator**: the visitor enters gates, shifts and wages and gets an annual saving estimate.
  5. The "Terminal Yard Operating System" benefits.
  6. Four modules in **physical order**: At the Gate, In the Yard, At the Dock, Across Operations.
  7. A testimonial, a contact form, a tabbed FAQ and a closing CTA.
- **Type.** Suisse Intl with Geist Mono, used heavily: the mono variable appears about 60 times in the CSS.
- **Colour.** A black and dusk-amber opening, then light sections with near-black display type.
- **Motion.** A scroll-driven photo-to-point-cloud transition. The animation sub-score is the site's highest.
- **How the product is shown.** An abstract "digital twin" (the point cloud) plus module images. There is no UI screenshot in the hero.
- **Features without cards.** Modules follow the order a truck moves through the yard, so the page is the journey. The calculator lets visitors try the value themselves.
- **Founder / roadmap.** None.
- **Footer / legal.** Technology and company links, and a "Technical Index" page.
- **Take for Octane.**
  - Scan *is* this transition: a pump-display photo resolving into the three fields.
  - Order features the way a fill-up happens: arrive, read the dashboard, fuel, read the pump, seal, drive, next fill.
  - A small calculator ("what does your car cost per km?") is the Octane version of Terminal's ROI tool.

### 2.3 Daylight Computer — daylightcomputer.com

- **Award.** Site of the Day, 18 Jun 2024, 7.39/10, plus a Developer Award at 7.29 ([Awwwards](https://www.awwwards.com/sites/daylight)). Awwwards highlights its "Tablet Parallax" and "Daylight (Scroll)" elements. The studio is basement.studio, which also lists an FWA Site of the Day ([studio page](https://basement.studio/showcase/daylight-simplicity-in-motion); I could not verify the FWA award myself). The "Daylight Computer Store" was a [Webby nominee in 2025 for Best Visual Design – Aesthetic](https://winners.webbyawards.com/winners/websites-and-mobile-sites/features-design/best-visual-design-aesthetic).
- **Hero.** "The computer, de-invented" over a full-bleed photo of the tablet lying in grass. A small video thumbnail sits at the bottom left, and an in-stock line ("ships in 3–5 business days") sits next to an Order button. As you scroll, the screen in the photo turns from grey paper to warm amber against a dark field, which demonstrates the amber backlight (screenshots).
- **Flow.** Fetched content, 19 Dec 2026:
  1. Hero.
  2. A **one-sentence manifesto** in large serif on light grey: "We refuse to accept a future where our devices are exhausting, addictive, and distracting". The word "distracting" is in red, with a notification badge on it.
  3. Display tech, set as three icon-led points.
  4. Learning and creativity.
  5. Apps.
  6. Outdoor use.
  7. "Dive deeper" links.
  8. Testimonials from posts on X.
  9. Press logos.
  10. **A founder letter**, "Daylight is a Public Benefit Co.", signed by the founder and CEO.
  11. "DC-1 at a glance".
  12. Footer.
- **Type.** ABC Arizona Flare (a serif) with ABC Room and Room Extended (from CSS).
- **Colour.** Warm light greys, with one amber/orange accent (`#FF9D00` per Awwwards) that is literally the product's backlight colour.
- **Motion.** A scroll-tied screen colour change and tablet parallax.
- **How the product is shown.** Real photography outdoors, in the sun.
- **Features.** Partly icon triplets and use-case cards, so it is not card-free. The rhythm is carried by alternating full-bleed photo and statement sections.
- **Manifesto / founder.** Yes to both: the manifesto line comes early and the founder letter late. There is no roadmap, only a "vision" line about an ecosystem.
- **Footer / legal.** Privacy Policy, Terms of Service and a newsletter.
- **Take for Octane.**
  - Put one manifesto sentence directly after the hero.
  - End with a signed letter.
  - Take the accent from the product itself: Daylight's amber is its backlight, and Octane's champagne is its primary button and brass finish.

### 2.4 Radian — rideradian.com

- **Award.** Site of the Day, 4 Jul 2026, 7.23/10, plus a Developer Award at 7.29 ([Awwwards](https://www.awwwards.com/sites/radian)). Studio: UNCOMMON. Tagged GSAP, Barba.js, Webflow. Highlighted elements are an "On scroll sequence with hotspots" and a configurator. Palette `#FDEB07` / `#121714`.
- **Hero.** "A new era of enduro starts here." The page starts almost black. Scrolling lights a single headlamp in the dark, then reveals the yellow bike head-on (screenshots).
- **Flow.**
  1. Hero.
  2. Release video.
  3. A hotspot list of features ("Swap in 30 seconds", "Ride in silence"…).
  4. A battery line ending "Faster than refueling."
  5. A values line ("Some people wait for change. Others create it.").
  6. "Built for enduro", then "Ready for racing".
  7. **"Built by engineers. Driven by riders."**: an origin paragraph saying the bike didn't start from a market opportunity or a category trend, but from people who ride and build things.
  8. "01/50": a numbered first-edition counter.
  9. Price and reservation, with a pre-production disclaimer.
  10. Footer.

  Page text, 19 Dec 2026.
- **Type.** Instrument Sans for headings and body, with IBM Plex Mono for eyebrows (from CSS).
- **Colour.** Near-black, with one saturated yellow taken from the bike's plastics.
- **Motion.** A scroll-scrubbed image sequence (the headlamp) and hotspots. Otherwise quiet.
- **How the product is shown.** Studio renders and a film.
- **Features without cards.** Hotspots on the product itself, with short labels.
- **Manifesto / founder.** An origin story in the first-person plural. No roadmap.
- **Footer / legal.** Terms & conditions, Privacy policy, a **Privacy settings** link (consent can be revisited), the EU co-funding line, and "Website by UNCOMMON".
- **Take for Octane.**
  - A dashboard at night that lights up as you scroll is the obvious Octane version.
  - Write the origin paragraph like Radian's: what it *didn't* start from, then what it did.
  - Use mono eyebrows exactly as the app's `micro` style already does.

### 2.5 Lightship — lightshiprv.com

- **Award.** Site of the Day, 14 Apr 2023, 7.79/10, plus a Developer Award at 8.06. Its accessibility sub-score is 7.80, the highest of the Developer Award breakdowns I read ([Awwwards](https://www.awwwards.com/sites/lightship)). Studios: Locomotive and Malvah. Palette `#FA5C40` / `#29525E`. A [Webby nominee in 2024 for Best Home Page](https://winners.webbyawards.com/winners/websites-and-mobile-sites/features-design/best-home-page). **The live site is a later version.** Locomotive lists a second Lightship case study that I could not open (HTTP 403).
- **Hero (live).** A star-mark preloader, then full-bleed video of a pickup towing the trailer through a forest. The headline is split around the vehicle: "Born for Adventure." on the left, "Built in America." on the right.
- **Flow (live).**
  1. Hero.
  2. A giant edge-to-edge "This is the AE.1", with photographs sliding up over the type.
  3. A mission paragraph that darkens word by word as you scroll. It traces the company from Silicon Valley roots to a Colorado factory floor.
  4. Technology and specs.
  5. Inquiry.
- **Type.** F37 Bolton (from CSS).
- **Colour.** Near-white paper and black type. All the colour comes from photography.
- **Motion.** Preloader, word-by-word text reveal, and photo stacking over type.
- **How the product is shown.** Location photography and video.
- **Origin.** The one-paragraph origin is part of the scroll. No roadmap.
- **Footer / legal.** Not checked.
- **Take for Octane.** Viewport-wide type with real imagery moving over it gives a premium feel with very few assets. A word-by-word reveal suits one paragraph, the mission, not all body text.

### 2.6 AVATR Vision Xpectra — vision.avatr.com

- **Award.** Site of the Day, 12 Nov 2025, 7.26/10, plus a Developer Award at 7.34 ([Awwwards](https://www.awwwards.com/sites/avatr-vision-xpectra)). Studios: Mubien, CSS_killer, Workshop Built. Palette `#242428` / `#EEEDF8`. Tagged Storytelling, Fullscreen, 3D, Sanity.
- **Hero.** A loading screen with a percentage bar and an "Enter the Experience" button. After it, a dark navy render of the concept car's nose with light-strip detail, a thin-weight headline ("It's Time. For the Rise of Emotive Luxury."), "Watch the Film", and "Scroll to Discover".
- **Flow.** Dark hero, then near-empty white full-screen statement panels with centred text. The site is about mood, not feature density.
- **Type.** Could not be read: the HTML came back empty to `curl`. It looks like a light-weight geometric sans.
- **Motion.** Fullscreen scroll sequences built on video (per Awwwards' highlighted elements).
- **Take for Octane.** The dark hero render is a good model of restraint: one object, one light source, thin type. **Avoid** the preloader gate. A utility app's visitors want to see the product immediately.

### 2.7 Jeton — jeton.com

- **Award.** Site of the Day, 27 Jan 2025, 7.55/10, plus a Developer Award at 7.8 ([Awwwards](https://www.awwwards.com/sites/jeton)). Product Honors, Jan 2025 ([listing](https://www.awwwards.com/inspiration_search/winner_category_product/)). Studio: Bürocratik. Highlighted elements: footer animation, homepage scroll, desktop-to-mobile morphing.
- **Case study** ([Awwwards case study](https://www.awwwards.com/case-study-jeton-by-burocratik.html)), the studio's own reasoning:
  - The website hero deliberately mirrors the app, so people who try the app later meet no surprises.
  - A scroll-indexed Rive animation morphs desktop into mobile into a card. It is the one place they accept heavier motion, because it explains the multi-device story faster than text.
  - Motion is otherwise restrained, "without overwhelming autoplay animations".
  - The burnt orange was "non-negotiable", and they nearly removed black from the CSS.
  - The stack is Nuxt, Sanity (19 languages), Vercel, Lenis, GSAP, Rive and Matter.js.
- **Hero (live).** "One app for all needs" with store badges. A regulatory modal blocked the visual (§1). The page title now reads "Jeton Bank", so the live site has probably moved on from the awarded version.
- **Flow (live, from page text).**
  1. Hero.
  2. A tabbed carousel of app snippets (Add / Send / Exchange).
  3. A **phone-style step flow** (Account → Add → Method → Review → Done) with a Restart control.
  4. Card.
  5. A **working currency converter**.
  6. Reviews.
  7. Closing CTA.
  8. Footer.
- **Type.** Sequel Sans (from CSS).
- **Footer / legal.** Cookie, Privacy, Terms, AML, Complaints, and Licences & Regulations, plus a regulatory paragraph. The footer also links **Release Notes**, a light-touch public changelog.
- **Take for Octane.**
  - Make the page's product moments pixel-true to the app: same tokens, same ledger rows.
  - Let visitors step through the three-input Fill-Up as a small interactive demo.
  - Put a changelog link in the footer.

### 2.8 Cowboy — cowboy.com

- **Award.** [Webby Winner 2024, Websites & Mobile Sites – Best Visual Design – Function](https://winners.webbyawards.com/winners/websites-and-mobile-sites/features-design/best-visual-design-function?years=0), entered by Cowboy's internal design and development team. The live site may not be the 2024 entry.
- **Hero (live).** Video of a rider walking the bike past an old Parisian façade, with "Riding reinvented" and the subline "Meet the e-bike that thinks for itself." Under the hero, **three proof points in one line** (design award, ride feel, theft detection) take the place of a logo wall.
- **Flow.**
  1. Hero.
  2. Model carousel on warm off-white, with spec chips.
  3. Press quotes (TechCrunch, red dot, The Verge).
  4. "Why Cowboy" (Origins, Quality, Servicing, Protection).
  5. Stories.
- **Type.** Suisse Intl (from CSS).
- **Colour.** Warm off-white and near-black.
- **How the product is shown.** Lifestyle video and clean product renders. The connected app is described through rider benefits (GPS, alerts, crash detection), not shown as UI.
- **Take for Octane.** A one-line row of verifiable proof points (open source, no signup, works offline, data stays on your phone) is the honest replacement for a "Trusted by" strip.

### 2.9 Up — up.com.au

- **Award.** [Webby nominee 2026, Financial Services & Banking](https://winners.webbyawards.com/winners/websites-and-mobile-sites/general-desktop-mobile-sites/financial-services-banking), entered as "Woolly Mammoth x Up".
- **Hero.** Coral full-bleed with an illustrated mascot and "Life's Better On The Upside" in heavy rounded sans. One centred column and a floating "MENU" pill at the bottom.
- **Flow.**
  1. "Simplify Money": a tilted 3D phone on yellow with Saving and Spending callouts.
  2. "2Up Joint Accounts" on a starfield.
  3. "Better With Mates".
  4. **A live-data panel** whose items are each marked "Live" (recent international spending, countries with transactions in the last hour).
  5. "Travel Easy".
  6. Perks.
  7. Footer with an Acknowledgement of Country and full licence disclosure.
- **Type.** Circular with Apercu Mono (from CSS).
- **Colour.** Loud coral, yellow and black. This is the opposite of Octane's palette, and it is included for its voice and structure, not its look.
- **Take for Octane.**
  - One idea per screen, in a confident voice.
  - A "Live" panel. Octane has public, non-personal live data: the Rate Sheet's petrol, diesel and CNG prices per Benchmark City, each with its source and date. Showing it proves the product works without tracking anyone.

### 2.10 Apple iMac product page — apple.com/imac

- **Award.** [Webby People's Voice Winner 2025, Best Visual Design – Function](https://winners.webbyawards.com/winners/websites-and-mobile-sites/features-design/best-visual-design-function?years=0). Apple's iPad Air (M2) page was a [2025 nominee for Aesthetic](https://winners.webbyawards.com/winners/websites-and-mobile-sites/features-design/best-visual-design-aesthetic).
- **Hero.** "All that. And a brand-new chip.", with start and end frames that suggest a scroll-driven animation.
- **Flow.**
  1. "Get the highlights": a six-item tabbed list, each with an image pair.
  2. "Take a closer look": a colour gallery with AR.
  3. Then a fixed rhythm repeats: **eyebrow** ("Performance", "Display", "Camera and Audio") + **pun headline** ("More power to hue.", "A real pupil-pleaser.") + one paragraph + one image or tab set.
  4. Upgrade selector, values (environment, privacy, accessibility), and "Think different."
- **Type.** SF Pro Display (from CSS).
- **Footer / legal.** Long numbered footnotes for every claim, then Privacy Policy, Terms of Use, Sales and Refunds, Legal.
- **Take for Octane.**
  - The eyebrow / headline / paragraph / visual unit maps straight onto the app's `micro` / `editorialHeadline` / `body` styles.
  - **Footnotes are an honesty device.** Use them for "Economy Range is not a statistical estimate", "Derived Rates are approximate", and "photos are never kept".

### 2.11 Pebble — pebblelife.com

- **Award.** [Webby nominee 2024, Best Home Page](https://winners.webbyawards.com/winners/websites-and-mobile-sites/features-design/best-home-page) (Oui Will, LLC). The development studio lists Awwwards Site of the Day and a Developer Award ([Beaucoup](https://beaucoup.studio/en/projects/pebble/)). Awwwards' `/sites/pebble-flow` returned 404, so I could not confirm that on Awwwards. The live site has moved on to a sales-led version.
- **What still works on the live page.**
  - Feature headlines written as tiny scenes: "Arrive. Tap. You're home.", "Hitching, handled.", "Towing that feels like nothing at all."
  - Use-case rows ("Weekend escapes", "Work anywhere").
  - A financing footnote that states its assumptions.
- **Type.** Aeonik (from CSS).
- **Take for Octane.** Write feature names as the moment they solve, for example *"Snap the dashboard. Snap the pump. Seal."* for Scan. Avoid abstract nouns.

### 2.12 Linear — linear.app (acclaimed, no award verified)

- **Homepage.** On black, a two-tone headline: a white statement plus a grey continuation ("Build on a shared foundation. / Structured context for your software factory."). A customer logo row, a numbered four-step flow (Intake, Plan, Build, Review), and beta cards (homepage fetch and screenshots).
- **Type.** Inter Variable (from CSS).
- **[Method](https://linear.app/method).** Principles as a numbered table of contents (1.1, 2.1–2.4, 3.1–3.6) under Introduction, Direction and Building, each linking to its own short page. A model for presenting Octane's pillars as numbered, linkable principles rather than icon cards.
- **[Changelog](https://linear.app/changelog).** Grouped under full date headers, newest first, with headline entries linking to their own pages. Below them is a long tail of one-line fixes grouped by product area, plus category tabs (Changelog, Product launches, From the team…). Unreleased items are marked inline as "Preview" or "Coming soon".
- **Caution.** This look is now the most copied in software. LogRocket's Daniel Schwarz names it "linear design" (dark mode, bold type, gradients, glassmorphism, muted palettes) and writes that "almost every SaaS website looks the same" ([LogRocket, 7 Jun 2025](https://blog.logrocket.com/ux-design/linear-design)).
- **Take for Octane.** Borrow the changelog and Method structures. Do **not** borrow the dark-gradient-glass surface treatment.

### 2.13 Nothing — nothing.tech (acclaimed, no award verified)

- **What I saw.** On 19 Dec 2026 the homepage was a seasonal sale page behind a consent dialog and a region prompt. I declined non-essential cookies.
- **Type.** A dot-matrix display face (Ndot), a serif-ish display (NType82), Geist and Geist Mono, and Lattera Mono (from CSS). The wordmark and labels read like an LED readout.
- **Colour.** Monochrome greys, with a yellow call-to-action.
- **Take for Octane.** A brand that owns an "instrument" type voice. Octane's tracked JetBrains Mono labels and tabular numerals are already that voice, so use them for every number on the page.

### 2.14 Teenage Engineering — teenage.engineering (acclaimed, no award verified)

- **Homepage (live).** A seasonal advent calendar: 25 door images and an all-caps intro. Footer: terms, returns and a Stockholm address.
- **Type.** Custom "te-20" and "te-40" faces plus TechnoType (from CSS).
- **[/now](https://teenage.engineering/now).** A reverse-chronological journal of dated entries, each with a header image and short intro: interviews, firmware release notes ("OP–XY 1.2.0 update"), sound packs. Titles are in lowercase and the voice is informal. Year archives go back to 2021.
- **Take for Octane.** A `/now` page is a roadmap that feels like a studio diary, not a ticket board.

### 2.15 Things — culturedcode.com/things (acclaimed, no website award verified)

- **Page.** "Things" with an intro video, and a collage of real screenshots across Mac, iPhone, iPad and Watch. A short "Simply Powerful" paragraph links to a separate features page. Per-platform cards with price and download.
- **Awards shown.** The App Store Award 2026 badge and mention of two Apple Design Awards are for the *app*, per the page itself. A newsletter is sent "only a few times a year". Footer: Privacy Policy, Terms, Status Board.
- **Type.** The system UI font stack (`ui-sans-serif, -apple-system…`, from CSS).
- **Take for Octane.** Large, real screenshots and very few words can be enough. The features live on their own page rather than crowding the homepage.

### 2.16 HEY — hey.com (acclaimed, no award verified)

- **Flow.**
  1. A combative hero.
  2. Pull-quote testimonials.
  3. Five **feature vignettes**, each a bold headline, two or three sentences and a screenshot ("Screen emails like you screen your calls", "A Paper Trail for receipts and transactions").
  4. "And there's so much more".
  5. **A first-person founder letter** from 37signals' CEO, opening "Hey everyone—".
  6. Newsletter and footer.
- **Type.** Moniker, Really Sans Large, Shantell Sans (a handwriting face used for annotations) and Martian Mono (from CSS).
- **Take for Octane.** Feature vignettes instead of a card grid. A letter placed after the features, where the reader already knows what the product does. A hand-written annotation face is a way to "mark up" a screenshot, though for Octane a mono annotation is closer to the app.

### 2.17 Apple Privacy — apple.com/privacy (acclaimed, no award verified)

- **Page.** "Privacy. That's Apple." Privacy is presented as product features: a browser comparison table, on-device processing explained in plain words, and per-app expandable entries ("Our apps mind their business. Not yours."). The formal Privacy Policy and Transparency Report are separate links.
- **Take for Octane.** A "Your data stays on your phone" section, or a short page, sits above the legal policy and sells local-first as a feature. The policy stays the binding text.

---

## 3. Patterns across the best of them

### 3.1 Layout rhythm and pacing

- **One idea per viewport, then evidence.** Daylight alternates a full-bleed photo with a single statement. Lightship puts one giant line of type under one photo. Radian gives one feature per hotspot. Up gives one product per screen. None of them opens with a wall of features.
- **A statement within the first two screens.** Daylight's manifesto line comes directly after the hero (§2.3), and Lando Norris's "Message from" is the second section (§2.1). Before any feature list, the reader learns *why*.
- **Features follow a journey, not a grid.** Terminal orders its modules gate → yard → dock (§2.2). Jeton steps Account → Add → Method → Review → Done (§2.7). Apple uses a repeated eyebrow / headline / paragraph / visual unit (§2.10). HEY uses vignettes (§2.16).
- **Two registers of section.** Dark cinematic sections alternate with light, quiet text sections (Terminal, AVATR, Daylight). Octane is dark-only, so the equivalent contrast has to come from scale and density (a full-bleed image section against a text-only section), not from colour inversion. Or the owner allows one ivory "paper" section (decision 6).
- **Interactivity is the product's own core function.** Terminal's cost calculator and Jeton's currency converter let a visitor *do* the thing (§2.2, §2.7).

### 3.2 Typography

- **One display face + one workhorse sans, often + one mono** (all from the sites' CSS, §2):

| Site | Display | Body | Mono |
|---|---|---|---|
| Daylight | ABC Arizona Flare (serif) | ABC Room | — |
| Lando Norris | Brier (serif) | Mona Sans | — |
| Radian | Instrument Sans | Instrument Sans | IBM Plex Mono |
| Terminal | Suisse Intl | Suisse Intl | Geist Mono |
| Up | Circular | Circular | Apercu Mono |
| Nothing | Ndot / NType82 | Geist | Geist Mono, Lattera Mono |
| HEY | Moniker | Really Sans | Martian Mono |
| **Octane app** | **Playfair Display** | **Plus Jakarta Sans** | **JetBrains Mono** |

- **Mixed families inside one headline** are a signature move of the top-scored site (Lando Norris). Octane's app already mixes a Playfair numeral with a mono unit ("15.7 km/L").
- **Many brands use custom or licensed faces** (Teenage Engineering, Nothing, Daylight's ABC faces, Lando's Brier). All three of Octane's faces are free Google Fonts. That is fine, but it means the distinction has to come from scale, tracking and composition (§4).

### 3.3 Colour and restraint

- **Awwwards' own palette data for these winners lists one or two colours:**
  - Lando `#D2FF00` / `#111112` ([Awwwards](https://www.awwwards.com/sites/lando-norris)).
  - Radian `#FDEB07` / `#121714` ([Awwwards](https://www.awwwards.com/sites/radian)).
  - Jeton `#F73B20` ([Awwwards](https://www.awwwards.com/sites/jeton)).
  - Daylight `#FF9D00` ([Awwwards](https://www.awwwards.com/sites/daylight)).
  - AVATR `#242428` / `#EEEDF8` ([Awwwards](https://www.awwwards.com/sites/avatr-vision-xpectra)).
- **The accent comes from the product**: the bike's plastics, the backlight, the helmet. Jeton's team called its orange "non-negotiable" ([case study](https://www.awwwards.com/case-study-jeton-by-burocratik.html)). For Octane that is champagne `#DFC07C` on obsidian `#070709`, with the Fuel Variant tones used only where a grade is being shown.

### 3.4 Copy voice

- **Short and declarative, with a concrete claim**: "The computer, de-invented." "Faster than refueling." "Arrive. Tap. You're home." "Riding reinvented."
- **Honest qualifiers stay on the page.** Examples are Radian's pre-production note, Pebble's financing assumptions and Apple's footnotes. Octane's domain language is already careful: "Fuel Left" never claims to know the level right now, and the Economy Range "is not a statistical estimate" (`GLOSSARY.md`). That carefulness can be a brand trait rather than small print.

### 3.5 What the juries' own numbers show

The Awwwards Developer Award breaks down into sub-scores. **Accessibility is the lowest or joint-lowest sub-score for most of these winners:**

- Radian 6.40 ([Awwwards](https://www.awwwards.com/sites/radian))
- Daylight 6.60 ([Awwwards](https://www.awwwards.com/sites/daylight))
- AVATR 6.60 ([Awwwards](https://www.awwwards.com/sites/avatr-vision-xpectra))
- Terminal 7.00, against 8.80 for animation ([Awwwards](https://www.awwwards.com/sites/terminal-industries))
- Jeton 7.40 ([Awwwards](https://www.awwwards.com/sites/jeton))

Lightship is the exception at 7.80 ([Awwwards](https://www.awwwards.com/sites/lightship)). The lesson: copy the composition, not the motion load. Accessibility is where Octane can beat its references.

---

## 4. AI-slop anti-patterns to avoid (named by writers, with sources)

| Anti-pattern | Who names it | What Octane does instead |
|---|---|---|
| Inter, Roboto, Arial, Open Sans, Lato or system fonts by default | [Anthropic, "Improving frontend design through Skills", 12 Nov 2025](https://claude.com/blog/improving-frontend-design-through-skills); [Canatselis, "Spot the slop", 23 Jul 2026](https://world.hey.com/kostac/spot-the-slop-a-ui-designer-s-guide-to-fixing-ai-defaults-4c448c9c); [Impeccable README](https://github.com/pbakaus/impeccable) | Use the app's own trio, with deliberate scale contrast |
| Purple gradients on white, or purple-to-blue gradients standing in for a colour system | Same three sources | Obsidian + champagne, with colour used semantically (emerald good, crimson Conflict) as the app does |
| Predictable layouts and component patterns ("cookie-cutter") | [Anthropic](https://claude.com/blog/improving-frontend-design-through-skills) | Journey-ordered sections (§3.1) |
| Generic headlines that fit any product ("Scale without limits") | [Canatselis](https://world.hey.com/kostac/spot-the-slop-a-ui-designer-s-guide-to-fixing-ai-defaults-4c448c9c) | Headlines only Octane could say: about the pump, the odometer, the ₹ |
| Uniform everything (same padding, radius, card height), so nothing leads | [Canatselis](https://world.hey.com/kostac/spot-the-slop-a-ui-designer-s-guide-to-fixing-ai-defaults-4c448c9c) | Big/small rhythm: a hero metric next to tiny mono labels |
| Motion that is absent, or identical fade-ins on everything | [Canatselis](https://world.hey.com/kostac/spot-the-slop-a-ui-designer-s-guide-to-fixing-ai-defaults-4c448c9c) | One purposeful motion per chapter (§2.2, §2.3) |
| Cards nested in cards; a rounded icon tile above every heading; grey text on coloured backgrounds | [Impeccable README](https://github.com/pbakaus/impeccable) | No icon tiles. Ledger rows, hairlines, numbers |
| The **new** generic default: cream page, thin serif headline with an italic accent, pill buttons | [Impeccable README](https://github.com/pbakaus/impeccable) | Use Playfair **Bold** for numerals and statements as the app does, not thin italic flourishes. Keep the page dark |
| The "Linear look": dark mode + gradients + glassmorphism + bold type, everywhere | [LogRocket, Daniel Schwarz, 7 Jun 2025](https://blog.logrocket.com/ux-design/linear-design) | Dark, but warm (ivory, not white) and textural (brass, paper, photography), not blue-black glass |
| Long or above-the-fold scrolljacking, horizontal movement from vertical scroll, text that must be read while the scroll rate changes | [NN/g, "Scrolljacking 101", Sara Paul, 6 Aug 2023](https://www.nngroup.com/articles/scrolljacking-101/) | Short pinned moments below the fold, with sticky navigation |
| Preloaders, "Enter the experience" gates, notice modals over the hero | My observation on AVATR, Lightship and Jeton (§2.5–2.7); not a cited guideline | Content and the Play Store link visible on first paint |
| "Trusted by" logo strips, invented stats, unverifiable testimonials | The owner's brief; logo walls observed on Terminal and Linear | Verifiable proof points (§2.8): open source, no signup, offline, live Rate Sheet |
| Emoji bullets | The owner's brief (Raycast uses emoji section markers inside its [changelog](https://www.raycast.com/changelog), which is the most I would allow) | Mono labels and numbering |

**One nuance for Octane in particular.** The Anthropic post lists Playfair Display and JetBrains Mono as the kind of distinctive choices it pushes models toward ([Anthropic](https://claude.com/blog/improving-frontend-design-through-skills)). So these two faces are likely to show up more and more in AI-made pages. That doesn't mean Octane should drop them, since they are the app's identity. It means the page can't lean on "we used a serif" for character. Character has to come from Octane-only content: the ledger, the gauge, ₹ figures, Indian fuel grades, the Rate Sheet's sources and dates. Optionally, the owner could license a web-only display face (decision 5).

---

## 5. Specific examples the owner asked for

### 5.1 Founder and origin-story sections

| Site | Where on the page | Form | What makes it work |
|---|---|---|---|
| [Daylight](https://daylightcomputer.com/) | Near the end, before "at a glance" | Signed letter from the founder: "Daylight is a Public Benefit Co." | Explains a **structural** choice (the company's legal form), not just feelings. It is the emotional close after the product has been shown |
| [HEY](https://www.hey.com/) | After the feature tour | First-person letter from the CEO, opening "Hey everyone—" | Conversational and opinionated. It states the problem (email neglected) and the stance |
| [Radian](https://www.rideradian.com/) | Two-thirds down | One paragraph: "Built by engineers. Driven by riders." | Says what it did **not** start from (a market opportunity or a trend) and what it did |
| [Lando Norris](https://landonorris.com/) | Second section | "Message from Lando": first-person statement as display type, with signature | Big type + signature = personal without a long text |
| [Lightship](https://www.lightshiprv.com/) | Third section | Mission paragraph revealed word by word | One paragraph and one place-to-place story |

For Octane, the shape this suggests is:

1. One "why this had to exist" sentence early, as display type.
2. The problem told in specifics: why fuel logs lie, why "mileage" is ambiguous, why prices go stale.
3. A short signed letter after the features: why local-first, why open source, why India-first.

The owner should write it in their own words. These sites work because the letter is specific and signed.

### 5.2 Roadmaps and "what we're building now" that feel premium

| Example | Structure | Dates? | Why it feels premium |
|---|---|---|---|
| [Obsidian roadmap](https://obsidian.md/roadmap/) | **Active** / **Planned** / **Launched**. Launched is a month-grouped timeline back to Mar 2020, with version numbers linking to the changelog | None on future items; dates only on launched | One column, plain text, no status colours. The long launched history is the proof of delivery |
| [Zed roadmap](https://zed.dev/roadmap) | "Currently Working On" (In Progress / Done labels), "Coming Up Next", then "Build Zed with Us": a community board with vote counts linking to GitHub | None | Short lists up top. The raw board sits *below*, framed as community requests |
| [Teenage Engineering /now](https://teenage.engineering/now) | Dated journal entries with images; release notes inside stories | Yes, past only | Reads as a studio diary, not a backlog |
| [Linear changelog](https://linear.app/changelog) | Date-headed entries, own permalink each, one-line fix tail, "Coming soon" marked inline | Past only | Rhythm of big entries and small fixes shows momentum |
| [Raycast changelog](https://www.raycast.com/changelog) | Version + date + banner image + New / Improvements / Fixes | Past only | Consistent template; per-platform tabs |
| [Jeton footer](https://www.jeton.com/) | "Release Notes" link in the footer | — | Low-key, but present |

For Octane, this suggests three parts:

- **Now**: the issues in flight, as one-line titles and plain-language descriptions.
- **Next**: a short list with no dates.
- **Shipped**: a dated log, with ADR or spec links where useful.

Each item can link to its GitHub issue, since the project is open source. Whether this is written by hand or generated from GitHub issues and milestones is decision 3. Every reference above avoids dates on future work.

### 5.3 Legal and policy pages that stay readable

| Example | Readability devices |
|---|---|
| [Mozilla Firefox Privacy Notice](https://www.mozilla.org/en-US/privacy/firefox/) | Hero line ("You're in control of your data") and four summary items before the notice; ten-anchor TOC; "Take me back to the top"; a "Lost in the details?" link back to the basics; effective date; tables for definitions and sharing; the same pattern per data use (description, then "More details…" links to controls) |
| [Stripe Privacy Policy](https://stripe.com/privacy) | "Last updated" at top; Welcome + **Defined Terms** before the body; numbered sections 1–10 with lettered subsections per user type; bold lead-in labels; "Learn more" links to a separate Privacy Centre to keep the policy shorter; a US notice in a question-led "FACTS" table |
| [Linear Privacy Policy](https://linear.app/privacy) | Effective date at top; numbered TOC of 10 sections; each data category repeats "examples collected → who it's shared with"; offers the policy in an alternative format for people with disabilities |
| [37signals policies hub](https://37signals.com/policies) | One hub linking every policy; a stated aim to keep policies "clear, fair, and readable"; dates refreshed and subscribers notified on significant changes |
| [Apple Privacy](https://www.apple.com/privacy/) | A marketing-grade summary page, separate from the binding policy |

For Octane, this suggests:

- Keep the binding text from `docs/privacy-policy.md`, and give it:
  - an effective date at the top;
  - a numbered table of contents;
  - a three-to-five-line plain summary at the top (no account needed; data on your phone; location optional and never sent; sync optional; how to delete);
  - glossary terms (Sync Profile, Erase Data, Account Deletion) defined once and linked, as Stripe does.
- Set it in Jakarta at body size with a measure of about 65–75 characters, mono section numbers and hairline dividers, on the same obsidian canvas.
- The account-deletion page should lead with the in-app steps, then the email route, matching what `delete-account.html` already says.

---

## 6. Technical notes (secondary)

All support data is from [webstatus.dev](https://webstatus.dev/), read 19 Dec 2026, which tracks Baseline. Baseline status below is as webstatus.dev reported it on 19 Dec 2026.

- **Scroll-driven animations** (CSS `animation-timeline` with `scroll()` and `view()` timelines; [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_scroll-driven_animations)).
  - They tie an animation's progress to scroll position instead of time.
  - Baseline **newly available since 27 Oct 2026**: Chrome/Edge 115, Safari 26, Firefox 159 ([webstatus.dev](https://api.webstatus.dev/v1/features/scroll-driven-animations)).
  - Use `@supports (animation-timeline: view())` and design the unsupported state as a finished static layout. MDN's own example uses an `@supports not` fallback.
  - This replaces GSAP ScrollTrigger for most of what the references do (a screen colour change, a gauge filling, a word-by-word reveal) without shipping a library.
- **Sticky scrollytelling.** `position: sticky` plus a scroll-driven or IntersectionObserver-driven state change. Keep pinned sequences short, below the fold, and free of text that must be read mid-animation. Keep navigation visible. Avoid it on mobile, or simplify it there. All of this follows [NN/g](https://www.nngroup.com/articles/scrolljacking-101/). Smooth-scroll libraries such as Lenis (used by Jeton, per its [case study](https://www.awwwards.com/case-study-jeton-by-burocratik.html)) change the scroll rate, which is exactly what NN/g defines as scrolljacking. Prefer native scroll.
- **View Transitions** ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API)).
  - Same-document transitions (`document.startViewTransition()`) have been Baseline **newly available since 14 Oct 2025** ([webstatus.dev](https://api.webstatus.dev/v1/features/view-transitions)).
  - Cross-document transitions (the `@view-transition` at-rule, for multi-page sites) since **8 Dec 2026**: Chrome 126, Safari 18.2, Firefox 162 ([webstatus.dev](https://api.webstatus.dev/v1/features/cross-document-view-transitions)).
  - For a mostly static Vercel site, cross-document transitions can carry the champagne logo or a ledger row from the landing page into `/roadmap` or `/privacy` with no client router. Unsupported browsers just navigate normally.
- **Variable fonts.** All three app faces are served as variable fonts by the Google Fonts CSS API:
  - Playfair Display, roman and italic, weights 400–900;
  - Plus Jakarta Sans, roman and italic, 200–800;
  - JetBrains Mono, roman and italic, 100–800.

  Each has a latin-ext subset whose `unicode-range` covers U+20AD–20C4, which includes the rupee sign ₹ (U+20B9). All of this was checked against `fonts.googleapis.com/css2` on 19 Dec 2026. Self-host the subsets on Vercel and preload only the hero weights. Use `font-variant-numeric: tabular-nums` for every figure, as the app's `heroMetric` does.
- **WebGL.** Used by Lando Norris and other top winners ([Awwwards tags](https://www.awwwards.com/sites/lando-norris)), and the dominant mode of Site of the Year 2024, Igloo Inc ([Awwwards](https://www.awwwards.com/sites/igloo-inc)). In this set, accessibility sub-scores run lowest exactly where motion scores run highest (§3.5). For Octane, WebGL is only worth it in Direction B, and even there, a scroll-scrubbed image or video sequence (as Radian does) is cheaper.
- **Reduced motion.**
  - `prefers-reduced-motion` has been Baseline widely available since Jan 2020 ([webstatus.dev](https://api.webstatus.dev/v1/features/prefers-reduced-motion)).
  - MDN notes that reduced motion need not mean *no* motion: swap scaling or panning for a fade ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)).
  - WCAG 2.2 SC 2.3.3 (Level AAA) asks that motion triggered by interaction can be disabled. It notes that scrolling-triggered movement can cause dizziness or nausea, and that parallax is often non-essential ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)).
  - Every direction below has a reduced-motion state, and it should be designed as a first-class layout.
- **Motion timing.** Reuse the app's motion tokens (120 / 130 / 220 / 340 ms, `tokens.ts`) for micro-interactions, so the page and the app feel like one product. Long-form scroll sequences are a separate thing and are not timed in ms.

---

## 7. Four directions for Octane

Each direction uses the app's tokens. They differ in pacing, assets, motion and build cost.

### A. The Ledger

**Idea.** The page *is* a beautifully typeset logbook.

- The hero is one enormous Playfair numeral, the reader's question answered ("₹6.69 / km"), with mono labels around it like the app's vehicle card.
- Every section is a ledger entry: a date column, a Fuel Variant bar, a title and a figure.
  - The founder story is the first entry.
  - The problem is a ledger that doesn't add up: a mistyped odometer flagged as a Conflict.
  - The pillars are numbered principles in Linear's Method style.
  - Each shipped feature is a dated, shipped entry.
  - The roadmap continues the ledger with "pending" rows.
- Legal pages share the same ledger typography.

**References.** [Linear Method + Changelog](https://linear.app/method), [Teenage Engineering /now](https://teenage.engineering/now), [Things](https://culturedcode.com/things/), [Daylight](https://daylightcomputer.com/) (for the manifesto line and the signed letter).

**Type and colour.**
- Playfair Display 700 for numerals and one statement per screen, scaled well beyond the app's 48 px (about 96–160 px on desktop), tabular.
- JetBrains Mono `micro` (uppercase, tracking 1.8) for every label and date.
- Jakarta for body.
- Canvas `#070709`, ivory `#F5F1E8`, hairlines `rgba(255,255,255,0.08)`, champagne `#DFC07C` only for the primary action and the "key" figure.
- Fuel Variant tones only as the thin ledger bars, as in the app.

**Motion.**
- Almost none. Figures tick up once, in tabular numerals.
- Rows draw their hairline on entry (scroll-driven `view()`).
- Cross-document View Transitions carry a ledger row into its detail page.
- Under reduced motion: static.

**Risks.**
- It can read as text-heavy, or as just another dark minimal site, which is close to the Linear look (§4). It needs real photography or a full-bleed product moment somewhere to break the rhythm.
- It relies on the owner's writing.

### B. Night Drive

**Idea.** A cinematic scroll through one refuelling at night on an Indian road:

1. A dark screen.
2. A dashboard lights up as you scroll: the gauge needle and bars come on, as Radian's headlamp does.
3. The Gauge Reading is captured.
4. The pump display glows.
5. Scan turns the pump photo into data: digits lift off the photo into the three fields, as Terminal's truck turns into a point cloud.
6. The Fill-Up is sealed.
7. The car drives on, and Fuel Left counts down to Reserve.

The founder story and pillars are interludes between "stops". The roadmap is "the road ahead". The legal pages drop out of the cinema into a calm document layout.

**References.** [Radian](https://www.rideradian.com/), [Terminal Industries](https://terminal-industries.com/), [AVATR](https://vision.avatr.com/) (dark hero restraint), [Lando Norris](https://landonorris.com/) (contour/route texture, mixed-face headlines).

**Type and colour.**
- JetBrains Mono at display sizes for the instrument readouts (odometer, litres, ₹).
- Playfair for one human sentence per stop.
- Obsidian black with champagne as dashboard illumination.
- Emerald for good economy, crimson for Reserve and Conflicts, sky for informational states: exactly the app's semantic colours.
- Metallic finishes (Obsidian Brass, British Racing…) as the car's paint in hero renders.

**Motion.**
- The most motion of the four: scroll-driven CSS for the gauge, plus a scrubbed image or video sequence for the pump. Optional WebGL only for the photo-to-data dissolve.
- Pinned sequences are short and placed after the first screen.
- Reduced motion shows each stop as a still frame with a caption.

**Risks.**
- Needs real assets (night photography or renders of an Indian dashboard and pump), or it falls back to generic.
- Heaviest on mid-range Android phones, which are Octane's actual users.
- The scrolljacking risks NN/g documents.
- The most expensive to build and maintain.

### C. Live Product

**Idea.** The product's real UI is the hero, and the page *works*:

- The visitor logs a demo Fill-Up with the real three inputs and watches the vehicle card and ledger update. A second and third fill show the Economy Range narrowing from a wide span toward "± 3".
- A live strip shows today's Rate Sheet: petrol, diesel and CNG for the visitor's chosen Benchmark City, with source (PPAC published, derived or manual) and date. This is computed on the page, and nothing is sent anywhere.
- Every feature is a small interactive panel: Scan with a sample pump photo, Fuel Left with an odometer slider, Erase Data as an honest explanation.
- The roadmap is rendered from GitHub issues.
- Proof points replace any logo wall.

**References.** [Jeton](https://www.awwwards.com/case-study-jeton-by-burocratik.html) (hero mirrors the app, step-through flow, calculator), [Terminal](https://terminal-industries.com/) (calculator), [Up](https://up.com.au/) ("Live" data panel), [Apple iMac](https://www.apple.com/imac/) ("Get the highlights" tabs and footnotes).

**Type and colour.**
- The app's exact ramp and tokens, scaled for desktop.
- UI panels built with the app's real radii (8–22), glass surface `rgba(22,22,28,0.78)` and champagne glow.
- The page around them stays plain obsidian, so the UI is the only "designed" thing.

**Motion.**
- Micro-interactions on the app's 120–340 ms tokens.
- View Transitions between demo states.
- Almost no scroll-driven motion.
- Reduced motion keeps everything interactive but without transforms.

**Risks.**
- It is the most engineering. The demo must reuse `@octane/core` logic, or it drifts from the app and starts lying about behaviour.
- Fetching the public Rate Sheet makes the page depend on that file's availability. A bundled fallback is needed, as the app has.
- It can feel like a product tour without an emotional story unless the founder letter is strong.

### D. The Founder's Notebook

**Idea.** A long-form editorial essay with the founder's letter as the spine:

1. "Why this had to exist".
2. The problem told through real Indian fuelling specifics: the pump meter showing a round ₹ amount, "mileage" meaning two things, stale city prices.
3. The vision.
4. Four pillars as chapters: Local-first, Honest numbers, India-first, Open source.

Features appear as annotated margin notes beside screenshots (HEY-style vignettes, annotated in mono rather than handwriting). The roadmap is the closing chapter, "What I'm building next", with Obsidian-style Now / Next / Shipped lists. The legal pages are typeset as appendices.

**References.** [HEY](https://www.hey.com/) (founder letter + vignettes), [Daylight](https://daylightcomputer.com/) (manifesto + signed letter), [Lando Norris](https://landonorris.com/) ("Message from" display statement, captioned photo collage), [Lightship](https://www.lightshiprv.com/) (origin paragraph reveal).

**Type and colour.**
- Playfair Display 700 at editorial display sizes for chapter openers.
- Jakarta at a generous reading size for the essay.
- JetBrains Mono for marginalia, dates and figures.
- Optionally one **ivory "paper" section** (`#F5F1E8` ground, ink `#0A0A0C` text, champagne-shadow `#7E6431` for rules) for the letter only. That would break the app's dark-only rule, so it needs the owner's approval (decision 6).

**Motion.**
- Restrained: chapter numbers and marginal notes fade in with `view()` timelines, and the mission paragraph reveals word by word once.
- Cross-document transitions between chapters if they become separate pages.
- Reduced motion: none needed.

**Risks.**
- Lives or dies on the writing.
- Long text on phones.
- An ivory page plus a serif headline drifts toward the "cream page, thin serif, italic accent" default Impeccable calls generic ([README](https://github.com/pbakaus/impeccable)). That makes Bold-weight Playfair and the mono marginalia essential.

---

## 8. Decisions the owner must make

1. **Direction.** Pick A, B, C or D, or a named blend. A natural blend is D's story with C's live Fill-Up demo and A's ledger-style roadmap.
2. **Founder story.** Will you write it yourself, in first person, signed? With a photo or not? Where should it sit: early, as Lando Norris does, or as a closing letter, as Daylight and HEY do?
3. **Roadmap source and promises.**
   - Hand-written, or generated from GitHub issues and milestones?
   - Show dates on future work? None of the references do.
   - Include a "Shipped" log, and how far back?
4. **Imagery.** Commission or shoot real Indian fuelling photography (dashboards, pump displays, roads), use renders, or stay UI-only with the existing store screenshots (`docs/store-assets/screenshots/`)? Direction B is not viable without real assets.
5. **Typefaces on the web.** Keep exactly the app's Playfair / Jakarta / JetBrains trio, which matches the app but is increasingly common in AI output (§4)? Or license a web-only display face and keep the trio for UI moments?
6. **Dark-only or one light section.** The app is dark-only by rule (`colors.ts`). Is an ivory "paper" section allowed for the letter or the legal pages?
7. **Live data and privacy on the page itself.**
   - Show live Rate Sheet prices (Direction C)?
   - Will the landing page use any analytics or cookies? For a local-first brand, "no cookies, so no banner" is itself a proof point.
8. **Motion budget.**
   - Target devices: low-to-mid Android on mobile data is the honest audience.
   - WebGL allowed, yes or no?
   - Confirm that every effect gets a designed reduced-motion state.
9. **Legal hosting and URLs.** Move the privacy policy and account-deletion page from GitHub Pages (`avilash2001.github.io/octane/…`) to the Vercel domain? If so, the Play Console privacy-policy and data-deletion URLs and the in-app links must be updated, and the old URLs redirected.
10. **Domain and name on the page.** What domain, and is the brand "Octane" or "Octane — Fuel & Mileage Tracker" as in the store listing?
11. **Social proof.** None, verifiable proof points only (open source, no signup, offline, ₹0), or Play Store rating and review counts once they exist? No invented testimonials or logo walls either way.
12. **Language.** English only at launch, or also Hindi or other Indian languages? This affects font subsets. On 19 Dec 2026 the Google Fonts CSS API served only Latin, Latin-ext, Vietnamese and Cyrillic (plus Greek for JetBrains Mono) subsets for Playfair Display, Plus Jakarta Sans and JetBrains Mono, with no Devanagari ([Playfair CSS](https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400..900), [Jakarta CSS](https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@200..800), [JetBrains Mono CSS](https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@100..800)). A Hindi page would need a paired Devanagari face.
