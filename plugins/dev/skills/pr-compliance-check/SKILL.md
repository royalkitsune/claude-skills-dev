---
name: "pr-compliance-check"
description: "Run a pre-PR compliance check on any repo: secrets, formatting, personal standards, build/tests, dependencies, risky code, hygiene. Use before creating or updating a pull request."
---

# PR compliance check

Run this before a PR is created or updated, in any repo and language, or when the user asks for a "compliance check", "pre-PR check" or "sanity check".

## Failure policy

- **Secrets block the PR until the user decides on each one:** remove it, rotate it, or keep it (with their reason). Report every finding, including ones that look like test values or placeholders; the user judges them, not you. If a finding is already committed, say that deleting it in a later commit leaves it in history, so rotating is the safe choice.
- **Never print any part of a secret.** Show file, line, rule ID and commit only.
- **Formatting is auto-fixed** on changed files only. Show what changed, and do not commit it without saying so.
- **Everything else is reported** by severity and does not block.
- Never weaken a check, skip a hook, or use `--no-verify` to get a PR through.

## Scope

- **Base branch:** the open PR's base if there is one, else the repo default (`git symbolic-ref refs/remotes/origin/HEAD`), else `main` or `master`. Where `gh pr` is refused (some cloud sessions allow only REST), use `gh api "repos/<owner>/<repo>/pulls?head=<owner>:<branch>"`.
- **Changed files:** `git diff --name-only <base>...HEAD` plus uncommitted and untracked files.
- Check changed files and lines only. Leave out existing problems in untouched code, except secrets in any of the branch's new commits.

## Standards

Later overrides earlier: language defaults, then the repo's own config (`.editorconfig`, linter and formatter configs, `CONTRIBUTING.md`, `CLAUDE.md`), then `~/.claude/pr-standards.md`, then `.claude/pr-standards.md` in the repo.

The two `pr-standards.md` files are plain markdown lists, one rule per line, optionally grouped under language headings (for example `- Branch names: feature/<short-desc>`). Report each rule pass or fail by name, and apply rules about commits or PR text to those too. If neither file exists, say so once and offer to create the global one.

## Checks

Prefer the project's real tools. If one is missing, use the closest fallback and name it in the report. Do not install anything without the user's yes.

### 1. Secrets (blocking)

Use [gitleaks](https://github.com/gitleaks/gitleaks). If `gitleaks version` fails, offer the install for their system: `brew install gitleaks`, `winget install gitleaks`, or a binary from its releases page.

Run all three scans, writing reports to a temp folder outside the repo and deleting them afterwards:

```
gitleaks git --redact --log-opts="<base>..HEAD" -f json -r <tmp>/commits.json .
git diff HEAD | gitleaks stdin --redact -f json -r <tmp>/diff.json
gitleaks dir --redact -f json -r <tmp>/untracked-<n>.json <file>     # once per untracked file
```

Exit code 0 means no findings. Code 1 means findings or an error, so read the report. The `stdin` scan reports positions in the diff, so look up the real file and line.

Also flag committed `.env`, `appsettings.*.json`, `secrets.json`, `local.settings.json`, `.pfx`, `.pem` and `.key` files even when gitleaks finds nothing in them.

**Fallback if gitleaks is unavailable or declined:** search changed lines and new commits for `password=`/`pwd=`, connection-string passwords, `AKIA`, `ghp_`/`github_pat_`, `xox`, `sk_live_`, `sk-`, `-----BEGIN ... PRIVATE KEY-----` and JWTs. List file and line only (such as `grep -l` or `grep -n ... | cut -d: -f1,2`), and say this is much less thorough than gitleaks.

### 2. Formatting and lint

Run the project's formatter on changed files (`dotnet format --include`, `prettier --write`, `ruff format` or `black`, `gofmt -w`, `cargo fmt`), then its linter. Report lint errors; fix only purely stylistic ones.

### 3. Build and tests

Run the commands from `CONTRIBUTING.md` or the CI config, else the language's usual ones. Report failures with the first relevant error.

### 4. Dependencies

If dependency files changed, run the ecosystem's audit (`dotnet list package --vulnerable --include-transitive`, `npm audit --omit=dev`, `pip-audit`, `govulncheck`, `cargo audit`). High and critical first.

### 5. Changed lines

- **Risky code:** SQL built from strings, disabled TLS or certificate checks, dynamic code execution, CORS open to any origin with credentials, empty `catch`, MD5 or SHA1 for passwords, URLs, IPs or `localhost` hardcoded outside config.
- **Leftovers:** debug prints, `debugger`, new `TODO`/`FIXME`/`HACK`, large commented-out blocks, merge conflict markers, focused or skipped tests (`.only(`, `fit(`, `[Ignore]`).
- **Personal data:** real-looking emails, phone numbers, addresses or ID numbers in code, logs, fixtures or seed data, and logging of whole user objects or request bodies. Obvious fakes such as `test@example.com` are fine.

### 6. Files, commits and PR text

- **Junk files:** build output, `node_modules/`, IDE folders, `.DS_Store`, logs, databases, files over 5 MB. Suggest the `.gitignore` line.
- **Branch:** if work is on the default branch, stop and suggest a new branch. Mention if it is far behind base or conflicts with it.
- **Commit messages:** flag meaningless ones ("wip", "fix", "asdf"). Expect Conventional Commits only if the repo or standards use them.
- **PR description:** what and why, how it was tested, linked issue, breaking changes or migrations. Draft missing parts for approval; do not post them without it.

## Report

```
PR compliance: <repo> <branch> -> <base>
Result: BLOCKED (secrets awaiting your decision) | READY | READY WITH WARNINGS

Blocking
- [secret] path:line  aws-access-token  (in commit abc123: remove / rotate / keep?)

Auto-fixed
- Formatting: 4 files (dotnet format)

Warnings
- [tests] 2 failing: ...
- [standards] "Async methods end in Async": path:line

Passed: build, dependencies, ...
Skipped: <check> (reason, or fallback used)
```

Then ask whether to fix the warnings, create the PR, or both. Creating or pushing a PR needs the user's go-ahead.
