# claude-skills-dev

Developer workflow skills for [Claude Code](https://code.claude.com). Installs as the `dev` plugin, so skills show up as `dev:<skill>`.

## Skills

| Skill | What it does |
|---|---|
| `dev:pr-compliance-check` | Pre-PR check for any repo and language: secrets (hard stop), auto-formatting, your own standards file, build and tests, vulnerable dependencies, risky code patterns, junk files, commit hygiene, personal data, and the PR description. |

## Install

In Claude Code:

```
/plugin marketplace add royalkitsune/claude-skills-dev
/plugin install dev@claude-skills-dev
```

Or from a terminal:

```bash
claude plugin marketplace add royalkitsune/claude-skills-dev
claude plugin install dev@claude-skills-dev
```

To pin a release (recommended: releases are immutable, so a pinned version can never change under you):

```
/plugin marketplace add royalkitsune/claude-skills-dev#v1.0.0
```

Then run a skill by name, for example `/dev:pr-compliance-check`, or just describe the task and Claude will pick it up.

To use a skill in Claude.ai instead of Claude Code, upload the skill's folder from `plugins/dev/skills/` as a custom skill.

## Setup notes

Optional: put your own rules in `~/.claude/pr-standards.md` (global) or `.claude/pr-standards.md` (per repo), one rule per line. The skill checks each rule by name. It uses `gh`, `git`, and whatever formatters, linters and audit tools your project already has (for example `gitleaks`, `dotnet format`, `prettier`, `ruff`, `npm audit`), and says when it falls back because a tool is missing.

## Layout

```
.claude-plugin/marketplace.json   marketplace with one plugin
plugins/dev/.claude-plugin/plugin.json
plugins/dev/skills/<skill>/SKILL.md
```

## Related

Each skill group is its own repo so you install only what you want: [dev](https://github.com/royalkitsune/claude-skills-dev), [replit](https://github.com/royalkitsune/claude-skills-replit), [personal](https://github.com/royalkitsune/claude-skills-personal), [jobhunt](https://github.com/royalkitsune/claude-skills-jobhunt).

## Security

See [SECURITY.md](SECURITY.md). Report security problems privately through **Security > Report a vulnerability**, not in a public issue.

## License

[MIT](LICENSE)
