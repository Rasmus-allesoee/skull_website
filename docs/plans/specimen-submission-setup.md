# Specimen submission intake: owner setup (Gate 5)

**Status:** Ready for the owner, 2026-12-06. Companion to the [specimen submission plan](specimen-submission-system.md), Gate 5 (section 13).

**Purpose:** create the accounts and keys that hosted intake needs. Only the owner does these steps; the agent never sees a key or password (plan sections 1 and 13). Nothing here opens intake: it stays closed until the owner asks for the private beta.

**Time:** about an hour. No step needs a payment method.

## Ground rules

- Paste every key and password straight into Vercel or GitHub, never into the chat, an issue or a file in the repository.
- Generate keys in your own Terminal app, not in the Terminal panel beside the agent's chat, so the agent cannot see them.
- Where Vercel offers **Sensitive** for a variable, tick it.
- When you finish, tell the agent which step numbers are done. If a screen differs from this guide, say what you see; the agent will adjust the guide.
- The production site is `https://skullwebsite-xi.vercel.app`. GitHub repositories live under your account `Rasmus-allesoee`.

## What you will create

| Step | What | Where | Keys it produces | Where they go |
| --- | --- | --- | --- | --- |
| 1 | Two private Blob stores | Vercel | None (the site signs in with short-lived credentials automatically) | — |
| 2 | Two private repositories | GitHub | — | — |
| 3 | Two GitHub Apps | GitHub | An app ID and a private key each | Vercel (dispatch app), intake repository (publisher app) |
| 4 | A Turnstile widget | Cloudflare | A site key and a secret key | Vercel |
| 5 | A project mailbox | Gmail | An app password | Vercel |
| 6 | Two signing keys | Your Terminal | Two random keys | Vercel |
| 7 | Environment variables | Vercel | — | — |
| 8 | A repository secret | GitHub | — | — |
| 9 | Auto-merge and a branch rule | GitHub (`skull_website`) | — | — |

## 1. Private Blob stores (Vercel)

Uploaded photos and private contact details wait here until review. A separate store keeps preview tests away from real submissions.

1. Open the Vercel dashboard, choose the `skull_website` project, then the **Storage** tab.
2. **Create Database** (or **Create**) → **Blob**. Name: `skull-collection-intake`. Access: **Private**. Create it.
3. When Vercel asks which environments to connect, choose **Production** only. If it connects all of them, open the store's **Projects** settings and remove Preview and Development.
4. Repeat for a second store named `skull-collection-intake-preview`, connected to **Preview** only.

Connecting adds `BLOB_STORE_ID` to each environment by itself. Do not create or copy a Blob read-write token; nothing needs one.

## 2. Private repositories (GitHub)

Review pull requests and processing run here, away from the public repository (plan section 8.2).

1. Create a new repository named `skull-collection-intake`, visibility **Private**, with a README.
2. Create a second one named `skull-collection-intake-test`, also **Private** with a README. Preview deployments use it, so tests never reach real reviews.

## 3. GitHub Apps

Two small apps, each allowed only what it needs: if one key leaked, it could not reach the other side.

### 3a. Dispatch app (the website starts processing)

1. Open `https://github.com/settings/apps/new`.
2. **GitHub App name:** `Skull Collection intake dispatch` (add your username if the name is taken).
3. **Homepage URL:** `https://skullwebsite-xi.vercel.app`.
4. **Webhook:** untick **Active**.
5. **Repository permissions:** **Contents: Read and write**. Leave everything else at No access (Metadata becomes Read-only by itself).
6. **Where can this GitHub App be installed?** Only on this account. **Create GitHub App.**
7. On the app's page, note the **App ID** (a number).
8. Under **Private keys**, click **Generate a private key**. Your browser downloads a `.pem` file.
9. In the left menu, open **Install App** → **Install** → **Only select repositories** → choose `skull-collection-intake` and `skull-collection-intake-test` → **Install**.

### 3b. Publisher app (approved specimens become pull requests)

1. Open `https://github.com/settings/apps/new` again.
2. **GitHub App name:** `Skull Collection publisher`.
3. **Homepage URL:** `https://skullwebsite-xi.vercel.app`. **Webhook:** untick **Active**.
4. **Repository permissions:** **Contents: Read and write** and **Pull requests: Read and write**.
5. Only on this account. Create it, note its **App ID**, and generate a private key.
6. **Install App** → **Only select repositories** → choose `skull_website` only.

Keep both `.pem` files until steps 7 and 8 are done, then delete them. GitHub can generate a new key at any time.

## 4. Turnstile widget (Cloudflare)

Bot protection on "Send code" and Submit (plan section 10.1).

1. In the Cloudflare dashboard you already use for the 3D models, open **Turnstile** → **Add widget**.
2. **Widget name:** `Skull Collection submissions`.
3. **Hostname:** `skullwebsite-xi.vercel.app`.
4. **Widget mode:** Managed. Pre-clearance: No. **Create**.
5. Keep the page open: it shows the **Site Key** and the **Secret Key** for step 7.

Preview deployments and local tests use Cloudflare's published test keys, so they need nothing from you.

## 5. Project mailbox (Gmail)

Sends the six-digit codes, status links and "Published" emails (plan P3 and Q7). Contributors see this address as the sender, so use a project address, not your personal one.

1. Create a new Google account for the project, for example `skullcollection.submissions@gmail.com` (any free address works).
2. In that account, open `https://myaccount.google.com/security` and turn on **2-Step Verification**.
3. Open `https://myaccount.google.com/apppasswords`, create an app password named `Skull Collection website`, and keep the 16-character password for step 7.

If Google offers no app passwords for the account, stop here and tell the agent; it will propose another sender.

## 6. Signing keys (your Terminal)

The website signs status links and verified-email tokens with these. Production and Preview get different keys.

1. In your own Terminal app, run:

   ```bash
   openssl rand -base64 32
   ```

2. Copy the output into step 7 as the Production key. Run the command again for the Preview key.

## 7. Environment variables (Vercel)

In the `skull_website` project: **Settings** → **Environment Variables**. Add each row for the environments shown. A change takes effect at the next deployment; nothing needs deploying now.

| Name | Production | Preview | Value |
| --- | --- | --- | --- |
| `SUBMISSION_SIGNING_KEY` | Yes | Yes, a different key | Step 6. Sensitive |
| `CURATOR_EMAIL` | Yes | No | Your own email address, so your submissions count as the collection's (plan section 8.5) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Yes | No | Step 4, Site Key |
| `TURNSTILE_SECRET_KEY` | Yes | No | Step 4, Secret Key. Sensitive |
| `SMTP_USER` | Yes | No | Step 5, the project mailbox's full address |
| `SMTP_PASSWORD` | Yes | No | Step 5, the app password. Sensitive |
| `INTAKE_DISPATCH_APP_ID` | Yes | Yes | Step 3a, App ID |
| `INTAKE_DISPATCH_APP_KEY` | Yes | Yes | Step 3a, the whole `.pem` file's text, from `-----BEGIN` to the last `-----`. Sensitive |
| `INTAKE_REPOSITORY` | `Rasmus-allesoee/skull-collection-intake` | `Rasmus-allesoee/skull-collection-intake-test` | As shown |

Preview deployments send no email: they show the code on the page so you can test without a mailbox.

## 8. Repository secret (GitHub)

In `skull-collection-intake` (not the test repository): **Settings** → **Secrets and variables** → **Actions**.

| Kind | Name | Value |
| --- | --- | --- |
| Variable | `PUBLISHER_APP_ID` | Step 3b, App ID |
| Secret | `PUBLISHER_APP_KEY` | Step 3b, the whole `.pem` file's text |

The test repository never publishes, so it gets no publisher key. The processing workflows need no Blob key: they prove who they are to the website with GitHub's own short-lived tokens.

## 9. Auto-merge and the main branch rule (`skull_website`)

Approved specimens arrive as pull requests that merge themselves once CI passes (plan section 8.3). This step can wait until the agent asks for it.

1. **Settings** → **General** → **Pull Requests**: tick **Allow auto-merge**.
2. **Settings** → **Rules** → **Rulesets** → **New ruleset** → **New branch ruleset**.
   - **Name:** `main`. **Enforcement status:** Active.
   - **Bypass list:** add **Repository admin**, so you can still merge as you do today.
   - **Target branches:** **Include default branch**.
   - Tick **Require a pull request before merging** (required approvals: 0), **Require status checks to pass** with the check `Quality, build, and browser smoke`, and **Block force pushes**.
   - **Create**.

## Afterwards

Tell the agent which steps are done. It then builds the route handlers and workflows against these names. The private beta opens only when you ask, first for your own submissions (plan section 13, Gate 5 acceptance).
