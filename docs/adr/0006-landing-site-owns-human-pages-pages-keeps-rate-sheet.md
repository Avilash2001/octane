# ADR 0006: The landing site at octane.avilash.org owns the pages people read, and GitHub Pages keeps only the Rate Sheet

- **Status:** Accepted
- **Date:** 2026-12-19

Octane gets a landing site, built with Astro in `apps/web`, hosted on Vercel at `octane.avilash.org`. Research and sources: `docs/research/landing-page-design.md`. The site becomes the home of every page a person reads:

- the privacy policy, at `/privacy`
- Account Deletion, at `/delete-account`
- the email-confirmed page, at `/email-confirmed`

The privacy policy becomes one Markdown source in `apps/web`. Before this, it existed twice, as `docs/index.html` and `docs/privacy-policy.md`.

The old GitHub Pages addresses stay up as small forwarding pages. GitHub Pages cannot send real redirects, so each one sends the visitor on to the new address and names it as the canonical one. These registrations move to the new addresses:

- the Play Console Privacy Policy URL
- the data-deletion URL in Play's Data Safety form
- the Supabase Site URL
- the "Privacy policy" link in the GitHub issue templates

The **Rate Sheet** does not move. Every shipped build has `https://avilash2001.github.io/octane/rate-sheet-v1.json` built in, and OTA updates only reach builds from 0.3.0 on. So that address must keep serving the sheet for as long as older builds are in use (ADR 0003).

## Considered Options

- **Keep the human pages on GitHub Pages and link to them from the site.** Nothing would need re-registering. Rejected because it leaves two looks and two domains for one brand. The legal pages would keep their own off-brand styling. The policy would also stay duplicated in two files that must be edited together.
- **Move the Rate Sheet to the new domain too.** Rejected because builds already in use would lose their price updates. The Rate Sheet is a contract with the app, not a page.

## Consequences

- Two hosts serve Octane on purpose. A future reader should not "tidy" the Rate Sheet onto Vercel.
- The forwarding pages under `docs/` must stay as long as anything outside the repo might still hold the old addresses: Play Console history, old emails, or a Supabase setting that was missed.
- The privacy policy still has to name the GitHub Pages host, because the app's price download goes there. The test that checks this moves to the new policy source.
