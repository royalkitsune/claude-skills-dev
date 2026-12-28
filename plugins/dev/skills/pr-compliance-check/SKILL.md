---
name: "pr-compliance-check"
description: "Run a pre-PR compliance check on any repo: secrets, formatting, personal standards, build/tests, dependencies, risky code, hygiene. Use before creating or updating a pull request."
---

# PR compliance check

Run this before every PR is created or updated, in any repo and any language. Also run it when the user asks for a "compliance check", "pre-PR check" or "sanity check".

## Failure policy

- **Secrets: blocking until the user decides.** Report every finding, whether or not it looks live, real, or test-only. Do not judge or filter findings yourself. For each one, the user decides: remove it, rotate it, or keep it (with their reason). No PR until every finding has a decision. If a finding is already committed (it appears in branch history, not just the working tree), say that deleting it in a later commit does not remove it from history, so rotating it is the safe choice. Never print the full secret; show file, line, rule and the first 4 characters.
- **Formatting: auto-fix.** Run the language formatter on changed files only, then show what it changed. Do not commit the fixes without saying so.
- **Everything else: report.** List findings by severity and let the user decide. Do not block.
- Never weaken a check, skip a hook, or use `--no-verify` to get a PR through.

## Step 1: scope

1. Find the base branch (`gh pr view --json baseRefName`, else the repo default branch, else `main`/`master`).
2. Changed files = `git diff --name-only <base>...HEAD` plus uncommitted and untracked files (`git status --porcelain`).
3. Check changed files and changed lines. Do not report pre-existing problems in untouched code, except secrets anywhere in the branch's new commits.
4. Detect languages from the changed files and project files (`*.csproj`/`*.sln`, `package.json`, `pyproject.toml`/`requirements.txt`, `go.mod`, `Cargo.toml`, etc.).

## Step 2: load standards

Apply in this order; later overrides earlier:

1. Industry defaults for the detected language (below).
2. Repo config already present: `.editorconfig`, linter/formatter configs (`.eslintrc*`, `.prettierrc*`, `ruff.toml`, `Directory.Build.props`, analyzers), `CONTRIBUTING.md`, `CLAUDE.md`.
3. Global personal standards: `~/.claude/pr-standards.md`.
4. Repo personal standards: `.claude/pr-standards.md` in the repo root. A rule here overrides the global file.

If neither standards file exists, say so once in the report and offer to create the global one. Each rule in a standards file is checked and reported pass/fail by name.

## Step 3: checks

Run independent commands together. Prefer real tools over guessing; if a tool is missing, fall back as noted and say which fallback was used.

### 1. Secrets (blocking, gitleaks)
Use [gitleaks](https://github.com/gitleaks/gitleaks) for this check; do not hand-roll secret detection when it is available.

1. **Check it is installed:** `gitleaks version`.
2. **If missing, ask before installing.** Never install software without the user's yes. Offer the command for their system: macOS `brew install gitleaks`, Windows `winget install gitleaks`, Linux a release binary from the gitleaks releases page, or any OS with Docker `docker run --rm -v "$PWD:/repo" zricethezav/gitleaks:latest git /repo`. If the user declines, use the fallback below.
3. **Scan, with secrets redacted in all output:**
   - Branch commits: `gitleaks git --redact --log-opts="<base>..HEAD" -f json -r <tmp>/gitleaks-commits.json .`
   - Uncommitted changes: `git diff HEAD | gitleaks stdin --redact -f json -r <tmp>/gitleaks-diff.json`
   - Untracked files: run `gitleaks dir --redact -f json -r <tmp>/gitleaks-untracked-<n>.json <file>` once for each untracked file, with a new `<n>` each time so that no report overwrites another.
   Exit code 0 means no findings; 1 means findings (or an error, so read the report). Delete the report files when done.
4. **Report every finding** with file, line, rule ID, commit (if any) and the first 4 characters. Do not drop findings because they look like test values or placeholders; the user decides.
5. **Also flag** committed `.env`, `appsettings.*.json`, `secrets.json`, `local.settings.json`, `.pfx`/`.pem`/`.key` files even if gitleaks found nothing in them, and let the user decide.

**Fallback (only if gitleaks is unavailable or declined):** regex-scan changed lines and new commits for `password=`/`pwd=` and connection-string passwords, `AKIA`, `ghp_`/`github_pat_`, `xox`, `sk_live_`, `sk-`, `-----BEGIN ... PRIVATE KEY-----`, and JWTs. Say in the report that the fallback was used and is much less thorough than gitleaks.

### 2. Formatting (auto-fix)
- C#/.NET: `dotnet format --include <changed files>`, then `dotnet format --verify-no-changes` to confirm.
- JS/TS: `npx prettier --write`, then `npx eslint` on changed files.
- Python: `ruff format` and `ruff check` (else `black`).
- Go: `gofmt -w`, `go vet`. Rust: `cargo fmt`, `cargo clippy`.
- Others: the language's standard formatter if present; otherwise check against `.editorconfig` and report only.
- Linter errors are reported, not auto-fixed, unless the fix is purely stylistic.

### 3. Personal standards
Check every rule from the loaded standards files against the changed code.

### 4. Build and tests
Run the repo's build and test commands (`dotnet build` + `dotnet test`, `npm run build` + `npm test`, `pytest`, `go test ./...`, or what `CONTRIBUTING.md`/CI config uses). Report failures with the first relevant error.

### 5. Debug leftovers
In changed lines: `console.log`/`debugger`, `Debug.WriteLine`/`Console.WriteLine` used for debugging, `print(` debugging, new `TODO`/`FIXME`/`HACK`, large commented-out code blocks, merge conflict markers (`<<<<<<<`, `>>>>>>>`), `.only(`/`fit(`/`[Ignore]` added to tests.

### 6. Vulnerable dependencies
If dependency files changed (or always, if cheap): `dotnet list package --vulnerable --include-transitive`, `npm audit --omit=dev`, `pip-audit`, `govulncheck`, `cargo audit`. Report high and critical first.

### 7. Risky code patterns
In changed lines: SQL built by string concatenation or interpolation instead of parameters; disabled TLS/certificate validation (`ServerCertificateCustomValidationCallback = ... true`, `verify=False`, `rejectUnauthorized: false`); hardcoded URLs, IPs or `localhost` outside config; `eval`/dynamic code execution; overly broad CORS (`AllowAnyOrigin` with credentials); swallowed exceptions (empty `catch`); weak hashing for passwords (MD5/SHA1).

### 8. Junk or sensitive files
New files that should be ignored: `bin/`, `obj/`, `node_modules/`, `dist/`, `.vs/`, `.idea/`, `*.user`, `.DS_Store`, logs, databases (`*.db`, `*.sqlite`), files over 5 MB. Suggest the `.gitignore` line for each.

### 9. Commit and branch hygiene
- Not on the default branch; if so, stop and suggest a branch before the PR.
- Branch name is descriptive (follow any pattern in the standards files).
- Commit messages are meaningful (flag "wip", "fix", "asdf", empty bodies on large changes); follow Conventional Commits only if the repo or standards use it.
- No unresolved merge from base needed (`git merge-base` check); mention if the branch is far behind base.

### 10. Personal data
In changed code, logs, test fixtures and seed data: real-looking emails, phone numbers, addresses, names tied to other personal details, SSN-like patterns. Obvious fakes (`test@example.com`, `555-` numbers) are fine. Also flag logging statements that write whole user objects or request bodies.

### 11. PR description
If a PR exists, read its body; otherwise prepare one. It needs: a summary of what and why, how it was tested, linked issue if any, and notes on breaking changes or migrations. Draft any missing parts for the user to approve; do not post without approval.

## Step 4: report

Keep it short and scannable:

```
PR compliance: <repo> <branch> -> <base>
Result: BLOCKED (secrets awaiting your decision) | READY | READY WITH WARNINGS

Blocking
- [secret] path:line  aws-access-token AKIA...  (in commit abc123: remove / rotate / keep?)

Auto-fixed
- Formatting: 4 files reformatted (dotnet format)

Warnings
- [tests] 2 failing: ...
- [risky] path:line SQL string interpolation
- [standards] "Async methods end in Async": path:line

Passed: build, dependencies, junk files, personal data, ...
Skipped: <check> (tool not installed; fallback used / not applicable)
```

Then ask whether to fix the warnings, proceed to create the PR, or both. Creating or pushing the PR still needs the user's go-ahead.

## Standards file format

`~/.claude/pr-standards.md` and `.claude/pr-standards.md` are plain markdown lists, one rule per line, optionally grouped by language heading, e.g.

```
## General
- Branch names: feature/<short-desc> or fix/<short-desc>
## C#
- Async methods end in Async
- No `var` for non-obvious types
```