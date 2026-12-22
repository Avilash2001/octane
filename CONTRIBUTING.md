# Contributing to Octane

Octane is open source under the [MIT licence](LICENSE), and pull requests are welcome.

It is a fuel log for Android. You log a Fill-Up in three numbers, and Octane works out what each Vehicle really returns and what you really spend. Your Vehicles and Fill-Ups stay on your phone unless you choose to sync.

This guide covers:
- getting the code running
- the tests
- the conventions the code follows
- how issues and labels work

If something here is wrong or unclear, that is worth an issue too.

## Where to start

- **Good first issues.** Small, self-contained tasks carry the [`good first issue`](https://github.com/Avilash2001/octane/labels/good%20first%20issue) label. Each one says what to change, where, and how you know it is done.
- **Say you're on it.** Comment on the issue before you start, so two people don't do the same work.
- **Bigger ideas start as an issue.** Open a feature idea and describe the problem first. A pull request is not a feature request: one with no agreed issue behind it may be closed.
- **Found a bug?** Use the bug report form. Both forms are under [Issues and labels](#issues-and-labels).

## What you need

- **Git**, and **Node.js 22.18 or later**; Node 24 LTS is the safe choice. The tests run TypeScript files directly with `node --test`, which needs Node's built-in type stripping.
- **pnpm 10.** The repo pins `pnpm@10.23.0` in `package.json`, and `corepack enable` gets you that version. Node 25 and later no longer include Corepack, so there run `npm install -g corepack` first.
- **To run the app on Android:** Android Studio with an emulator, or an Android phone (8.0 or later) with USB debugging on. Follow Expo's [environment setup](https://docs.expo.dev/get-started/set-up-your-environment/) for Android, a development build, built locally.

You don't need a Supabase project, an Expo account or any keys. Octane runs entirely on the phone without them.

## Get the code

Fork the repo on GitHub, then:

```bash
git clone https://github.com/<your-username>/octane.git
cd octane
pnpm install
```

pnpm may warn `Ignored build scripts: @parcel/watcher`. You can ignore it.

## How the repo is laid out

| Path | What it is |
| --- | --- |
| `apps/mobile` | The Octane app: Expo, React Native and Expo Router. Screens are in `src/app`, UI pieces in `src/components`, screen logic in `src/view-models`, Scan's photo reading in `src/scan`, and device access in `src/services`. |
| `apps/web` | The landing site at [octane.avilash.org](https://octane.avilash.org): an Astro site with static output, hosted on Vercel. |
| `packages/core` | Pure TypeScript with no React Native and no I/O: the domain types, the fuel estimation engine (Economy Range, Fuel Left, Conflicts, Drift), unit conversions and the Rate Sheet. |
| `packages/sync` | Optional cloud sync: the Supabase client, the sync engine, the SQL schema and migrations, and the Account Deletion function. |
| `docs/` | Decision records (`docs/adr/`), research, the release and Play Store docs, and the files GitHub Pages serves, including the Rate Sheet. |
| `GLOSSARY.md` | The names of things. Read it first. |

## Run the tests

```bash
pnpm test        # every package
pnpm typecheck   # TypeScript, every package
pnpm lint        # ESLint
```

Run all three before you open a pull request. They pass on `main`, and GitHub runs them again on every pull request, on Node 24. If this is your first pull request here, those checks wait until the maintainer approves the run.

To test one package, filter it: `pnpm --filter @octane/core test`. The packages are `@octane/core`, `@octane/sync`, `@octane/mobile` and `@octane/web`. To test one file, run it from the repo root: `node --test packages/core/src/__tests__/units.test.ts`.

There are three kinds of test:

- **Pure logic** (`*.test.ts`) runs under `node --test`. That covers the core engine, sync, and the app's view-models and Scan readers. These need no emulator and run in seconds.
- **Screens and device adapters** (`apps/mobile/src/__tests__/*.test.tsx`) run under Jest with React Native Testing Library. A screen test renders a screen and checks what a person would see and tap. An adapter test drives storage, location or updates against a fake device.
- **The landing site's tests** build the site and check the pages it generates: every page is there, every outside link is allowed, and nothing tracks visitors. They run under `node --test` as part of `pnpm test`.

If the app's tests end with `No tests found`, Jest skipped the screen tests. That happens when your clone sits inside a folder whose name starts with a dot, such as `.claude/worktrees/`. Clone somewhere else.

## Run the app

The app uses native modules, such as the camera for Scan and Play in-app updates, so Expo Go can't run it. Instead, build a development build once, then work against Metro with fast refresh.

**On Android**, with an emulator running or a phone plugged in:

```bash
pnpm --filter @octane/mobile exec expo run:android
```

The first build takes a while. It installs a debug build of Octane and starts Metro. After that, `pnpm mobile` starts Metro on its own, and the installed build connects to it.

`expo run:android` generates the native project in `apps/mobile/android/` from `app.json` and the config plugins in `apps/mobile/plugins/`. It is build output, so never commit it. No `.gitignore` covers it, so add the line `apps/mobile/android/` to `.git/info/exclude` in your clone. Don't add it to `apps/mobile/.gitignore` (see [Commits and pull requests](#commits-and-pull-requests)). To change a native setting, change `app.json` or a config plugin instead.

**In a browser**, for quick work on layout and copy:

```bash
pnpm --filter @octane/mobile web
```

On the web, Scan's photo slots are hidden and data stays in the browser's local storage. Check anything native, and anything you want shipped, on Android.

**Sync is optional.** Without `apps/mobile/.env`, the app runs fully local and sync stays off. To work on sync:
1. Create your own Supabase project.
2. In its SQL Editor, run `packages/sync/supabase/schema.sql`, then each file in `packages/sync/supabase/migrations/` in order.
3. Copy `apps/mobile/.env.example` to `apps/mobile/.env` and fill in its two values.
4. To work on Account Deletion, also deploy the `delete-account` function to your project. Its README in `packages/sync/supabase/functions/delete-account/` gives the command; use your own project ref.

**Native changes need a release-build check.** Say so in your pull request if it:
- adds or upgrades a native dependency
- changes `app.json`
- changes a config plugin

Debug builds and tests never run Android's code shrinker, which has broken a feature in a release build before. The maintainer checks those changes in a release build before they ship.

## Run the landing site

The site is an Astro app in `apps/web`, part of the same pnpm workspace:

```bash
pnpm --filter @octane/web dev     # serves it at http://localhost:4321
pnpm --filter @octane/web build   # writes the static site to apps/web/dist
```

The site's design authority is `apps/web/DESIGN.md`, and `apps/web/PRODUCT.md` sets its voice. It keeps the same promises as the app (see [Conventions](#conventions)). Its one outside request is the Rate Sheet download.

## Conventions

These come from `AGENTS.md`, `docs/agents/`, `GLOSSARY.md`, `docs/adr/` and the way the code is already written.

### Use the glossary's words

`GLOSSARY.md` defines Octane's terms, such as Vehicle, Fill-Up, Full Fill, Economy Range, Fuel Left, Conflict, Benchmark City, Rate Sheet, Sync Profile, Erase Data and Scan. Use them in code, tests, copy, issues and commit messages, capitalised as they are there.

Some entries carry an _Avoid_ list of words not to use, for example:
- "mileage" for Fuel Economy
- "account" on its own for Sync Profile
- "reset" or "wipe" for Erase Data

If you need a term that isn't there, raise it on the issue rather than inventing one. Copy uses Indian and British spelling: litre, colour, licence.

### Respect the recorded decisions

`docs/adr/` records the decisions that shape the code. Read the ones that touch your area:

- **0001:** local-first storage on the phone, with optional Supabase sync.
- **0002:** the Erase Point, so erased data never comes back from another phone.
- **0003:** Local Benchmark Prices come from Octane's own Rate Sheet, which a daily workflow builds from PPAC and GitHub Pages serves. Other sources are official channels checked by hand, and nothing is ever scraped.
- **0004:** Fuel Economy is solved over a Vehicle's whole history, never read off one Interval.
- **0005:** Scan reads photos on the phone and keeps none.
- **0006:** the landing site owns the pages people read, and GitHub Pages keeps the Rate Sheet.

If your change goes against one, say so in the pull request and why. Don't quietly work around it.

### Keep the product's promises

These hold everywhere, in the app and on the site:

- **Local first.** Everything works offline with no sign-up. A person's Vehicles and Fill-Ups stay on the phone unless they turn on sync. Word privacy claims that precisely: "stays on your phone unless you choose to sync", not "never leaves your phone".
- **Approximate location only.** The app never asks for precise location; `app.json` blocks it.
- **Scan keeps no photos.** They are read on the phone and deleted, never uploaded.
- **Honest numbers.**
  - Show an Economy Range, never a made-up exact figure.
  - Label every price by source: Published, Derived or Manual Rate.
  - Flag Conflicts; never hide them.
  - Never rewrite what the person entered.
- **No tracking.** No analytics, no ads, no third-party trackers, and no cookies on the site.
- **No payment or tip links in the app**, under Google Play's Payments policy. Buy Me a Coffee belongs outside the app, on the site or in the README.
- **Nothing extra.** Logging a Fill-Up stays at three numbers. A new feature has to earn its place.

### Put code where it belongs

- **Maths and domain rules** go in `packages/core` as pure functions. The app and the site call it; neither does fuel maths of its own.
- **A screen's logic** goes in a pure view-model in `apps/mobile/src/view-models`, tested under `node --test`. The screen component stays thin.
- **Device and network access** sits behind a port in `apps/mobile/src/services`, such as `location-port.ts`, `rate-sheet-port.ts` or `scan-port.tsx`, so tests can swap in a fake.
- **A web-only version** of a module is a `*.web.ts` file next to it.
- **Colours, type and spacing** come from `apps/mobile/src/theme`. Don't hard-code new ones.

### Write tests that check behaviour

- Test what a person or another part of the system would see: what a screen shows, what a function returns. Don't test internals, class names or timings.
- Fix a bug by first writing a test that fails because of it.
- New pure logic gets a `*.test.ts` under `node --test`. New screen behaviour gets a `*.test.tsx` under Jest.
- Pin dates and prices in tests so they don't change with the calendar; `rate-sheet-fixture.ts` is an example.

### TypeScript

- Strict mode is on, with `noUncheckedIndexedAccess`.
- Node runs the `.ts` files directly, so files that `node --test` loads must use TypeScript that can simply be erased:
  - no `enum`; use a union of string literals instead
  - no `namespace`
  - no constructor parameter properties
- Those files import each other by relative path with the `.ts` extension (`./units.ts`), and import the packages by name (`@octane/core`). The `@/` path alias works only in files Metro and Jest load.

### Commits and pull requests

- **Branch from `main`.** Keep one issue per pull request, and keep it small.
- **Commit messages** follow the history: a type, an optional scope, what changed in plain words, then the issue number. For example, `feat: Dashboard Layout, learned per Vehicle on this phone (#58)` or `fix(scan): …`. The types are `feat`, `fix`, `docs`, `test`, `refactor`, `build` and `chore`.
- **The pull request description** says:
  - what changed and why
  - which issue it closes (`Closes #123`)
  - how you checked it: tests, plus screenshots from Android for anything visible
  - whether it touches anything native
- **Dependencies.** Add them with pnpm to the package that needs them, and commit `pnpm-lock.yaml`. For the app, `pnpm --filter @octane/mobile exec expo install <package>` picks the version that matches the Expo SDK. `expo-in-app-updates` carries a patch in `patches/`, so don't upgrade it without redoing the patch.
- **Files that must stay byte for byte.** Don't let your editor change the line endings of `patches/*.patch` or `apps/mobile/.gitignore`. A change to that `.gitignore` changes the app's runtime version, which stops over-the-air updates reaching store builds.
- **The Rate Sheet.** `docs/rate-sheet-v1.json` and `packages/core/src/rate-sheet-v1.json` must stay identical, and a test checks it. A workflow updates both every day from PPAC. If a price looks wrong, open an issue that says where you checked it: an oil company's app or SMS service for petrol and diesel, or the city gas company for CNG. Don't change prices in an unrelated pull request.
- **Licence.** By contributing, you agree that your contribution is licensed under the MIT licence.

## Issues and labels

Issues come in through three forms:
- [bug report](https://github.com/Avilash2001/octane/issues/new?template=bug_report.yml)
- [feature idea](https://github.com/Avilash2001/octane/issues/new?template=feature_request.yml)
- [tester feedback](https://github.com/Avilash2001/octane/issues/new?template=tester_feedback.yml), for people in the Google Play closed test

Blank issues are off. Issues are public, so keep personal details out of them.

### How an issue moves

1. Every new issue starts with **`needs-triage`**.
2. The maintainer reads it and gives it one of these:
   - **`needs-info`**: waiting on the person who opened it.
   - **`ready-for-agent`**: fully specified. The maintainer often builds these with coding agents, so ask on the issue before you pick one up.
   - **`ready-for-human`**: needs a person rather than an agent. Many are tasks only the owner can do, such as Play Console settings or photos, and those say so.
   - **`wontfix`**: won't be done, with the reason in a comment.
3. **Big features begin as a spec.** That is an issue titled "Spec: …" with the problem, user stories, decisions, testing and what's out of scope. It is split into tickets, which are GitHub sub-issues of the spec. A ticket that depends on another lists it under "Blocked by", and it is ready to start once every blocker is closed.
4. **An issue is closed** once its work is merged into `main` and checked.

### Other labels

- **`good first issue`:** small and self-contained, with pointers to the files involved. The list is linked under [Where to start](#where-to-start).
- **`bug`, `enhancement`, `documentation`, `accessibility`:** the kind of work.
- **`price-feed-broken` and `prices-moved`:** opened by the daily Rate Sheet workflow. The maintainer handles them.

## Questions and private reports

Ask on the issue you're working on.

If you find a security or privacy problem, don't post the details publicly. Open an issue that says only that you have found one, and the maintainer will arrange a private way to send it.
