# OncoMatrix — cancer research workspace

## Lovable-compatible frontend
The Vite/React app builds with `bun install --frozen-lockfile` and `bun run build`; output is `dist/`. Development: `bun run dev`. This frontend requires no API keys, database, paid AI calls, or server processes. Existing source-linked evidence, visualizations, regulatory timeline, filters and review panel remain available. Live scans are initiated by the user and query ClinicalTrials.gov plus Europe PMC for PubMed-indexed articles. Network errors are explicit. Matching an article to a trial identifier does not validate clinical outcomes.

The review action is a deterministic research checklist, not an AI or human expert review. Curated records and rankings are not independently audited or clinical recommendations. No personal health data should be entered.

## Existing server
`bun run dev:server` starts the original Express integration locally. Its AI features require server-side configuration and are not used by the Lovable frontend. Do not publish the original server without authentication, rate limiting and a separate review of clinical evidence claims. Never put API keys in VITE_ variables.

## Verification
`bun run test`, `bun run lint`, `bun run build`. GitHub Actions runs these checks on pushes and PRs. Browser connectivity to external public data sources must be verified separately on the actual hosting origin.

## Publishing
All application code is in GitHub. If this repository is already linked to a Lovable project, allow GitHub synchronization and publish from the project editor. If not, a repository connection or supported import is required before publishing; no Lovable agent build is required for these changes.
