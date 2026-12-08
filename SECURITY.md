# Security Policy

## Reporting a vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Report them privately through [GitHub Security Advisories](https://github.com/ablorde4d/mergetape/security/advisories/new). Include a clear description, reproduction steps (or affected file/line) and potential impact.

## Security model

- **Local execution:** mergetape runs locally, writes only inside its `--out` folder (plus a temporary directory cleaned up after MP4 encoding), and uploads nothing.
- **Read-only GitHub queries:** When a GitHub token is present (and `--no-github` is not passed), the token is sent only to `https://api.github.com/graphql` for read-only metadata queries. Code, commit messages, session logs and prompts are never sent. See [How it works](docs/how-it-works.md#network-calls).
- **Privacy chokepoint:** Every output (HTML deck, PNG cards, MP4 video and terminal summary) is built from a filtered copy of stats enforced by an explicit allowlist ([`src/share.ts`](src/share.ts)).
- **Subprocess safety:** External tools (`git`, `gh`, `agentsview`, `ffmpeg`) are invoked with argument arrays (never a shell). `git` invocations disable repo-configured `core.fsmonitor`, pagers, external diff drivers and textconv filters.

## Official releases

Official releases are tagged `vX.Y.Z` on `ablorde4d/mergetape` with GitHub tag protection preventing release tags from being moved or deleted. Prefer running a pinned release tag (`npx github:ablorde4d/mergetape#v0.1.0`) rather than floating `main`. When npm publishing is enabled, releases publish via GitHub Actions OIDC Trusted Publishing with provenance.
