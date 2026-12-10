# OncoMatrix — cancer research workspace

## Lovable-compatible frontend
The Vite/React app builds with `bun install --frozen-lockfile` and `bun run build`; output is `dist/`. Development: `bun run dev`. This frontend requires no API keys, database, paid AI calls, or server processes. Existing source-linked evidence, visualizations, regulatory timeline, filters and review panel remain available. Live scans are initiated by the user and query ClinicalTrials.gov plus Europe PMC for PubMed-indexed articles. Network errors are explicit. Matching an article to a trial identifier does not validate clinical outcomes.

The review action is a deterministic research checklist, not an AI or human expert review. Curated records and rankings are not independently audited or clinical recommendations. No personal health data should be entered.

## Research triangulation
The Triangulation panel tests one intervention-condition claim against eight live public sources: ClinicalTrials.gov (randomized trials with posted results), Europe PMC (randomized trial publications, observational studies, systematic reviews, preprints, retractions), openFDA labels, and Open Targets curated clinical stage. A claim's grade counts independent METHOD families with evidence (randomized, observational, regulatory, curated development), because methods with different biases agreeing is stronger than many reports of one method. Systematic reviews pool the same trials and preprints are not peer reviewed, so neither counts as independent support. Retractions and conflicts (for example completed Phase 3 trials with no approval) are flagged. Source failures are shown and never scored as absent evidence. Presence of evidence is not a finding of benefit. Engine: `src/research/triangulation.ts`; tests: `tests/triangulation.test.ts`.

## Existing server
`bun run dev:server` starts the original Express integration locally. Its AI features require server-side configuration (`GEMINI_API_KEY`, and `GEMINI_MODEL` set to a model your key can call) and are not used by the Lovable frontend. The panel-review route accepts an `evidence` list and strips any citation the model invents that is not in that list. Do not publish the original server without authentication, rate limiting and a separate review of clinical evidence claims. Never put API keys in VITE_ variables.

## Verification
`bun run test`, `bun run lint`, `bun run build`. GitHub Actions runs these checks on pushes and PRs. Browser connectivity to external public data sources must be verified separately on the actual hosting origin.

## Publishing
All application code is in GitHub. If this repository is already linked to a Lovable project, allow GitHub synchronization and publish from the project editor. If not, a repository connection or supported import is required before publishing; no Lovable agent build is required for these changes.

## Autonomous research hive
The GitHub Actions research workflow runs every six hours, on manual dispatch, and when the engine changes on main. It acquires public metadata from ClinicalTrials.gov, Europe PMC, Crossref and OpenAlex, rotates four topics and prioritizes low-coverage topics, deduplicates persistent records, records source failures, and recomputes 48 evidence-inclusion scenarios, 56 disciplinary checks and 48 falsifiable methodological questions. No model calls, Lovable credits or paid data APIs are required. Reviews are independent rule modules, not independently trained AI agents or human specialists. Cross-domain hypotheses are templates evaluated against ledger availability, not discovered biomedical breakthroughs. The generated public JSON contains public bibliographic metadata only; it does not store abstracts or personal information. The workflow is bounded, and GitHub scheduling/push permissions and third-party API availability can delay updates. A Lovable deployment must sync and rebuild to serve the latest bundled ledger. Run locally with bun run research. Original publications and clinical evidence require qualified review.
