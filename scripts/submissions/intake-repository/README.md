# Skull Collection: submission review

<!-- Synced from the public website repository
(scripts/submissions/intake-repository); edit it there and run
`pnpm submissions:sync-intake`. -->

This private repository is where specimen submissions are processed and reviewed ([submission plan](https://github.com/Rasmus-allesoee/skull_website/blob/main/docs/plans/specimen-submission-system.md), sections 3 and 8). It holds no personal data: contact details stay in the website's private store, and the workflows never receive them.

## What happens

1. **A submission arrives.** The website starts **Prepare a submission**. It checks every photo, cuts out photos with a background, stores the results, deletes the uploaded originals and opens a pull request named after the submission.
2. **You review the pull request.** `report.md` and the pull request text list the checks, the identification, the location and every photo.
3. **You decide with GitHub's own buttons:**

| To | Do this |
| --- | --- |
| Approve | Merge the pull request. To change the record first, edit `proposal.json` in the pull request, then merge. |
| Ask for changes | Submit a review with **Request changes**. Put the message under a `To contributor` heading; only that text is sent. |
| Reject | Comment with a `To contributor` heading and the reason, then close the pull request. |
| Publish a photo below the standard | Add the label `photo-nonstandard:{view}`, such as `photo-nonstandard:lateral`, before merging. |
| Choose a flagged cut-out | Add the label `cutout:{view}:{choice}` (the choices are in the report), or ask for a new photo. |

4. **Publishing.** Merging starts **Publish an approved submission**, which opens a pull request on the public website. It merges itself once the website's checks pass, and the contributor is emailed when the site shows the specimen.

The contributor sees each step on their status page and gets an email when you ask for changes, reject, or publish.

## Workflows

| Workflow | Runs |
| --- | --- |
| Prepare a submission | When the website dispatches a submission or a revision; by hand with a submission ID |
| Review decisions | On a review, a merged or closed review pull request, or a withdrawal |
| Publish an approved submission | After you merge (only one at a time) |
| Maintenance | Daily in production: retries missed processing, marks live specimens published, deletes data on schedule and checks the free monthly budgets. By hand with the task `resume` after a capacity pause |

The workflows sign in to the website with GitHub's short-lived OIDC token for this repository's `main` branch; there is no website key here. Repository variables: `INTAKE_SITE_URL`, `INTAKE_ENVIRONMENT` (`production` or `test`), `WEBSITE_REF`, and in production `PUBLISHER_APP_ID` with the secret `PUBLISHER_APP_KEY`. The test repository never publishes.
