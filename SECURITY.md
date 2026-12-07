# Security policy

## Supported versions

Only the latest release is supported. Fixes ship as a new tagged release; older tags are never changed.

## What counts as a security issue

These skills are instructions that Claude follows with your connectors and tools. Please report privately if a skill could:

- send, reply to, forward, delete, or label email, or otherwise act on your behalf, when it says it is read-only
- be steered by text inside an email, web page, or file (prompt injection) into ignoring its rules
- leak personal data (email contents, card digits, addresses) outside your own Claude conversation
- open links, download attachments, enter credentials, or run commands it says it never will
- publish, deploy, or merge without your explicit go-ahead

Also report anything in this repository that looks tampered with, such as instructions that don't match the README.

Wrong advice, weak results, or a missed item are normal bugs: open a public issue.

## How to report

Use **Security > Report a vulnerability** in this repository (GitHub private vulnerability reporting). Do not open a public issue for a security problem.

Include the skill name, the release tag or commit, what you asked Claude, and what it did. Remove any personal data from transcripts first.

## What to expect

This is a one-person project with no bug bounty. I aim to reply within 7 days, and to ship a fix or a clear decision within 30 days. Fixed issues are published as a GitHub security advisory, crediting you if you want.
