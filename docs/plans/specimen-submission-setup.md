# Specimen submission intake: service setup (Gate 5)

**Status:** Done on 2026-12-07, including step 9 (auto-merge and the branch rule), which followed the publisher workflow the same day. Companion to the [specimen submission plan](specimen-submission-system.md), Gate 5 (section 13).

**What this is:** a record of the accounts, stores, keys and settings that hosted intake uses, and how to replace each key. It began as a step-by-step guide for the owner. On 2026-12-07 the owner authorized the agent to do the setup itself and lifted the rule that the agent never sees a key. The agent then did everything except the steps it may not do: typing a secret into a form and signing up for Google. The owner pasted three secrets into Vercel, stored one GitHub secret from its file, and created the project mailbox.

Nothing here opens intake. It stays closed until the owner asks for the private beta. Every service is on a free plan with no payment method, and Vercel Hobby pauses a store at its limit instead of charging.

## What exists

| What | Name | Details |
| --- | --- | --- |
| Private Blob store, production | `skull-collection-intake` | `store_oKZnIwOL8JCdBW2f`, Frankfurt (`fra1`), connected to Production only |
| Private Blob store, preview | `skull-collection-intake-preview` | `store_p9jP1Xipd4gTyNgl`, Frankfurt (`fra1`), connected to Preview and Development |
| Private review repository | `Rasmus-allesoee/skull-collection-intake` | Production deployments dispatch to it. It holds the publisher key |
| Private test repository | `Rasmus-allesoee/skull-collection-intake-test` | Preview deployments and local hosted-mode tests dispatch to it. It never publishes |
| GitHub App, dispatch | Skull Collection intake dispatch (`skull-collection-intake-dispatch`) | App ID 6100762. **Contents: read and write.** Installed on the two intake repositories only. No webhook |
| GitHub App, publisher | Skull Collection publisher (`skull-collection-publisher`) | App ID 6100770. **Contents** and **Pull requests: read and write.** Installed on `skull_website` only. No webhook |
| Turnstile widget | Skull Collection submissions | Managed mode, no pre-clearance, hostname `skullwebsite-xi.vercel.app` |
| Project mailbox | `skull.submissions@gmail.com` | 2-Step Verification on. An app password named "Skull Collection website" |

Frankfurt is the closest Blob region to the owner and most likely contributors. The website's functions run there too (`vercel.json`), so each store call stays in one region. No Blob read-write token exists: deployments sign in with short-lived OIDC credentials, and the processing workflows reach the store only through the website with GitHub's OIDC tokens (plan section 3.4).

Development shares the preview store and the test repository, so local tests that use `vercel env pull` never touch production intake.

## Vercel environment variables (`skull_website`)

A change takes effect at the next deployment. No deployed code reads these variables yet, so nothing needed redeploying. The first deployment that contains the intake code picks them up.

| Name | Production | Preview and Development | Kind |
| --- | --- | --- | --- |
| `BLOB_STORE_ID`, `BLOB_WEBHOOK_PUBLIC_KEY` | Production store | Preview store | Added by the store connections |
| `INTAKE_REPOSITORY` | `Rasmus-allesoee/skull-collection-intake` | `Rasmus-allesoee/skull-collection-intake-test` | Encrypted |
| `INTAKE_DISPATCH_APP_ID` | 6100762 | 6100762 | Encrypted |
| `INTAKE_DISPATCH_APP_KEY` | The dispatch app's private key | Same key (Preview only; Vercel does not allow Secret variables in Development) | Secret |
| `CURATOR_EMAIL` | The owner's own address (plan section 8.5) | — | Encrypted |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | The widget's site key | — (Cloudflare's published test keys) | Plain, public |
| `TURNSTILE_SECRET_KEY` | The widget's secret key | — (test keys) | Secret |
| `SMTP_USER` | `skull.submissions@gmail.com` | — (preview shows the code on the page) | Encrypted |
| `SMTP_PASSWORD` | The app password | — | Secret |
| `SUBMISSIONS_OPEN` | Not set, so intake is closed | `open` on Preview for the branch `agent/specimen-submission-system` only, set on 2026-12-07 for testing. Previews sit behind Vercel Authentication | Plain |

Google shows an app password in groups of four letters. The stored value may keep those spaces, so the mail code (built with the route handlers) removes all whitespace from `SMTP_PASSWORD` before signing in.

## Vercel Deployment Protection: Trusted Sources

Preview deployments sit behind Vercel Authentication. So that the test repository's workflows can reach the branch's preview, one **External Service** rule was added on 2026-12-07 in **Settings → Deployment Protection → Trusted Sources** (the API refused the same rule, so it was added in the dashboard):

- provider GitHub Actions (`https://token.actions.githubusercontent.com`), audience `https://github.com/Rasmus-allesoee` (GitHub's default);
- repository `Rasmus-allesoee/skull-collection-intake-test`, branch `main`;
- environments: **Preview** only. Production needs no rule, because its domain is public.

A workflow sends its OIDC token in `x-vercel-trusted-oidc-idp-token`; no secret is stored anywhere. The website still checks the same token itself, so the rule only lets the request reach the site.

## Vercel Firewall: rate limit

Hobby allows one WAF rate-limit rule. Added on 2026-12-07 in **Firewall → Rules** (the API refused the change) and published: **Submission intake: 30 requests a minute per IP**. It counts requests per IP in a fixed 60-second window to the ten contributor-facing endpoints (`/api/submissions/` `code`, `verify`, `start`, `upload`, `upload-local`, `finish`, `status`, `withdraw`, `revision`, `intake`) and answers 429 above 30. A whole submission needs about 15 requests. The workflow API and `/api/submissions/published` are left out: GitHub's runners share addresses, and those calls are token-checked. Hobby includes 1,000,000 counted requests a month.

## GitHub settings (`skull-collection-intake`)

| Kind | Name | Value |
| --- | --- | --- |
| Actions variable | `PUBLISHER_APP_ID` | 6100770 |
| Actions secret | `PUBLISHER_APP_KEY` | The publisher app's private key |

The test repository gets no publisher key.

## Review workflows in the intake repositories

The workflows are canonical in `scripts/submissions/intake-repository/` and installed with `pnpm submissions:sync-intake --target test|production`, which also allows Actions to open pull requests and sets these repository variables:

| Variable | Production | Test |
| --- | --- | --- |
| `INTAKE_ENVIRONMENT` | `production` | `test` (never publishes, no scheduled runs) |
| `INTAKE_SITE_URL` | `https://skullwebsite-xi.vercel.app` | The branch's preview while Gate 5 is tested |
| `WEBSITE_REF` | `main` | `agent/specimen-submission-system` while Gate 5 is tested |

The test repository received the workflows on 2026-12-07. The production repository gets them when the branch is merged, because production has no workflow API before that and its daily maintenance would fail.

## Changes from the first version of this guide

- **No signing keys in Vercel (former step 6).** The website generates its own key for signing status links and email tokens. It makes 32 random bytes on first use and keeps them in its own private store under a key ID (`tokens.ts` already accepts several IDs). The owner has nothing to generate or paste. Production and Preview get different keys automatically, because they use different stores. The key sits beside the personal data it protects, so it adds no new place to leak from. This is built with the route handlers.
- **Store connections choose their environments.** Vercel's create dialog connects a new store to Production and Preview with one variable prefix. That would have pointed both environments at one store. So each store was created unconnected, then connected with explicit environments.
- **Development uses the preview store and the test repository**, so `vercel env pull` never reaches real submissions.
- **Step 9 followed the publisher workflow** on 2026-12-07. Nothing was needed from the owner.

## Step 9: auto-merge and the main branch rule (`skull_website`)

Approved specimens arrive as pull requests that merge themselves once CI passes (plan section 8.3). Done by the agent with `gh` on 2026-12-07 (ruleset ID 28965113):

- **Allow auto-merge** in the repository settings.
- **A branch ruleset named `main`**, active on the default branch:
  - it requires a pull request with 0 approvals;
  - it requires the status check `Quality, build, and browser smoke`;
  - it blocks force pushes;
  - Repository admin is on the bypass list, so the owner can still merge as today.

## Replacing a key

Replace a key whenever it may have leaked. After changing a Vercel variable, redeploy for the change to take effect.

| Key | How |
| --- | --- |
| Dispatch app key | In GitHub: **Settings → Developer settings → GitHub Apps → Skull Collection intake dispatch → Private keys**, generate a new key. Replace `INTAKE_DISPATCH_APP_KEY` in Vercel for Production and Preview, redeploy, then delete the old key on GitHub |
| Publisher app key | Generate a new key the same way on Skull Collection publisher. Run `gh secret set PUBLISHER_APP_KEY --repo Rasmus-allesoee/skull-collection-intake < <file>.pem`, then delete the old key on GitHub and the file |
| Turnstile secret | In Cloudflare: **Turnstile → Skull Collection submissions → Rotate secret key**. Replace `TURNSTILE_SECRET_KEY` and redeploy |
| Mail password | At `https://myaccount.google.com/apppasswords` (signed in as the project mailbox), create a new app password, replace `SMTP_PASSWORD`, redeploy, then remove the old one |
| Signing key | The website adds a new key ID beside the old one, so existing status links keep working until they expire. The command comes with the route handlers |

Paste keys straight into Vercel or GitHub, and delete downloaded `.pem` files once they are stored. The setup's two key files went to the macOS Trash on 2026-12-07.
