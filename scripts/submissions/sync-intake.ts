import { execFileSync } from "node:child_process";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { fromRepositoryRoot } from "../lib/paths";

/**
 * `pnpm submissions:sync-intake --target test|production [--site-url URL]
 * [--website-ref REF] [--dry-run]` installs the canonical review workflows
 * (scripts/submissions/intake-repository) into a private review repository
 * and sets its Actions settings and variables (plan section 3.2; setup
 * record). It replaces the repository's `.github/` and README and leaves
 * the review history in `submissions/` alone. Needs `gh` signed in with the
 * `repo` and `workflow` scopes.
 */

const targets = {
  test: {
    repository: "Rasmus-allesoee/skull-collection-intake-test",
    variables: {
      INTAKE_ENVIRONMENT: "test",
      // The branch's preview while Gate 5 is tested; main's afterwards.
      INTAKE_SITE_URL:
        "https://skullwebsite-git-agent-specimen-submissi-5933eb-rasmus-allesoee.vercel.app",
      WEBSITE_REF: "agent/specimen-submission-system",
    },
  },
  production: {
    repository: "Rasmus-allesoee/skull-collection-intake",
    variables: {
      INTAKE_ENVIRONMENT: "production",
      INTAKE_SITE_URL: "https://skullwebsite-xi.vercel.app",
      WEBSITE_REF: "main",
      // The free account of the photo host (ADR 0021); not a secret.
      CLOUDFLARE_ACCOUNT_ID: "95f0794a8314de3651b58e60ad642ea0",
    },
  },
} as const;

const argumentsList = process.argv.slice(2);
const option = (name: string) => {
  const index = argumentsList.indexOf(name);
  return index < 0 ? undefined : argumentsList[index + 1];
};
const targetName = option("--target");
if (targetName !== "test" && targetName !== "production") {
  console.error(
    "Usage: pnpm submissions:sync-intake --target test|production [--site-url URL] [--website-ref REF] [--dry-run]",
  );
  process.exit(1);
}
const dryRun = argumentsList.includes("--dry-run");
const target = targets[targetName];
const variables: Record<string, string> = {
  ...target.variables,
  ...(option("--site-url") && { INTAKE_SITE_URL: option("--site-url")! }),
  ...(option("--website-ref") && { WEBSITE_REF: option("--website-ref")! }),
};

const run = (command: string, args: string[], cwd?: string) =>
  execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });

const source = fromRepositoryRoot(
  "scripts",
  "submissions",
  "intake-repository",
);
const work = await mkdtemp(path.join(tmpdir(), "intake-sync-"));
try {
  run("gh", [
    "repo",
    "clone",
    target.repository,
    work,
    "--",
    "--depth",
    "1",
    "--quiet",
  ]);
  await rm(path.join(work, ".github"), { recursive: true, force: true });
  await cp(path.join(source, ".github"), path.join(work, ".github"), {
    recursive: true,
  });
  await cp(path.join(source, "README.md"), path.join(work, "README.md"));
  run("git", ["add", "--all", ".github", "README.md"], work);
  const changes = run("git", ["diff", "--cached", "--stat"], work).trim();
  if (!changes) {
    console.log(`${target.repository}: the workflows are already current.`);
  } else if (dryRun) {
    console.log(`${target.repository} would change:\n${changes}`);
  } else {
    run(
      "git",
      [
        "commit",
        "--quiet",
        "-m",
        "ci: sync the review workflows from the website",
        "-m",
        "What changed:\n- Installs the canonical workflows, setup actions and README from skull_website (scripts/submissions/intake-repository).\n\nWhy:\n- The review workflows are maintained in the public repository and synced here.",
      ],
      work,
    );
    run("git", ["push", "--quiet", "origin", "HEAD"], work);
    console.log(`${target.repository}: pushed\n${changes}`);
  }

  if (dryRun) {
    console.log(`Would set ${Object.keys(variables).join(", ")}.`);
  } else {
    // Workflows open the review pull requests with their own token.
    run("gh", [
      "api",
      "--silent",
      "-X",
      "PUT",
      `repos/${target.repository}/actions/permissions/workflow`,
      "-f",
      "default_workflow_permissions=read",
      "-F",
      "can_approve_pull_request_reviews=true",
    ]);
    for (const [name, value] of Object.entries(variables)) {
      run("gh", [
        "variable",
        "set",
        name,
        "--repo",
        target.repository,
        "--body",
        value,
      ]);
    }
    console.log(
      `${target.repository}: Actions may open pull requests; set ${Object.keys(variables).join(", ")}.`,
    );
  }
} finally {
  await rm(work, { recursive: true, force: true });
}
