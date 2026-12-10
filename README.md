# OncoMatrix — cancer research workspace

**Run locally:** see [LOCAL.md](LOCAL.md). Windows: double-click `start-local.bat`. macOS/Linux: `./start-local.sh`. The Science Chat uses Gemini (`GEMINI_API_KEY`) or a free local Ollama model, and falls back to rules with neither.

## Lovable-compatible frontend
The Vite/React app builds with `bun install --frozen-lockfile` and `bun run build`; output is `dist/`. Development: `bun run dev`. This frontend requires no API keys, database, paid AI calls, or server processes. Existing source-linked evidence, visualizations, regulatory timeline, filters and review panel remain available. Live scans are initiated by the user and query ClinicalTrials.gov plus Europe PMC for PubMed-indexed articles. Network errors are explicit. Matching an article to a trial identifier does not validate clinical outcomes.

The review action is a deterministic research checklist, not an AI or human expert review. Curated records and rankings are not independently audited or clinical recommendations. No personal health data should be entered.

## Existing server
`bun run dev:server` starts the original Express integration locally. Its AI features require server-side configuration and are not used by the Lovable frontend. Do not publish the original server without authentication, rate limiting and a separate review of clinical evidence claims. Never put API keys in VITE_ variables.

## Verification
`bun run test`, `bun run lint`, `bun run build`. GitHub Actions runs these checks on pushes and PRs. Browser connectivity to external public data sources must be verified separately on the actual hosting origin.

## Publishing
All application code is in GitHub. If this repository is already linked to a Lovable project, allow GitHub synchronization and publish from the project editor. If not, a repository connection or supported import is required before publishing; no Lovable agent build is required for these changes.

## Autonomous research hive
The GitHub Actions research workflow runs every six hours, on manual dispatch, and when the engine changes on main. It acquires public metadata from ClinicalTrials.gov, Europe PMC, Crossref and OpenAlex, rotates four topics and prioritizes low-coverage topics, deduplicates persistent records, records source failures, and recomputes 48 evidence-inclusion scenarios, 56 disciplinary checks and 48 falsifiable methodological questions. No model calls, Lovable credits or paid data APIs are required. Reviews are independent rule modules, not independently trained AI agents or human specialists. Cross-domain hypotheses are templates evaluated against ledger availability, not discovered biomedical breakthroughs. The generated public JSON contains public bibliographic metadata only; it does not store abstracts or personal information. The workflow is bounded, and GitHub scheduling/push permissions and third-party API availability can delay updates. A Lovable deployment must sync and rebuild to serve the latest bundled ledger. Run locally with bun run research. Original publications and clinical evidence require qualified review.

## Live lab
`public/lab/index.html` is a self-contained live tumor microenvironment lab (no build step, no keys), embedded at the top of the app in the `#live-lab` section. Three slides (HER2+ breast, KRAS-driven colorectal, hypoxic glioblastoma) run carcinoma, leukocytes and erythrocytes with depth-of-field microscopy, fluorescence channels, pipette and drag-drop reagents, calibration, AR tracking, growth projection, a 3D molecular view, time-lapse recording, a searchable persistent log, a batch command console and four rule-based AI agents.

The workspace talks to the lab through `src/lab/labBridge.ts` (same-origin `postMessage`). "Run regimen on live bench" in Cell Experiments maps each selected agent to its closest lab mechanism class (platinum/PARP-like DNA damage, topoisomerase poison, microtubule agent, anti-HER2/EGFR antibody, checkpoint/immune activation, antimetabolite), screens it in silico on all three slides and pipettes it onto the matching live slide. Agents without an analog are listed, not guessed. Results stream back into the Live Lab results table. The lab is a teaching simulation; its parameters are modeled and do not validate any regimen.

## Theme
`src/index.css` defines the graphite + fluorophore palette shared with the lab. Light-designed components render dark through an inverted Tailwind palette; containers designed dark carry the `dk` class and use the straight scale.

## Autonomous science collective
`src/science` runs nine concurrent teams (frontier, combination synergy, evolutionary dynamics, immuno-oncology, pharmacology and safety, pan-cancer translation, model validation, red team, evidence liaison). Each hypothesis is generated from an observation, preregistered (protocol hash, seed, endpoint, minimal important difference), tested as a paired virtual-patient trial on the tumor engine, and corrected for multiplicity (Benjamini–Hochberg). Positive results face a red-team battery: replication, ±20% parameter sensitivity, specificity against matched add-ons, a safety guard, model credibility and evidence grade. Survivors produce manuscripts (Markdown, LaTeX, printable HTML) and can promote a new champion regimen for their cancer.

The validation team checks the engine against published phase II/III trials. While its agreement is low, results that pass every other check are issued as model-limited preprints, not findings. In the browser the teams run across Web Workers; `bun run science` runs the same engine headless, and the scheduled workflow (every six hours) commits `public/research/science.json` and `public/research/papers/`. Everything is simulation output for research review, not medical advice.

## Regimen workbench and Science Chat
The workbench (`#experiment-sim`) runs every number from the tumor engine. It mounts the patient and tumor bench, trajectory chart, synergy and dosing panel, pathway network, formula tournament, quantitative pharmacology, regulatory cases and the database browser. The database browser calls ClinicalTrials.gov, NCBI E-utilities, MyGene.info and Open Targets directly from the browser. Regimens can be sent to the live lab, preregistered in the collective against the champion or untreated control, recorded, replayed and exported to CSV.

The Science Chat (`#science-chat`) answers from the live registry, frontier, validation and engine data. It turns requests such as "compare olaparib vs untreated in ovarian on survival" into preregistered trials and posts verdicts when they land. It accepts uploads (registry JSON to merge, idea JSON/CSV, or text with one request per line) and exports the registry, papers and transcript. It is rule-based, not a language model.

Removed in this pass: the templated "specialist debate" and "polymath" generator, invented constructs with built-in efficacy, hardcoded AI-scientist notes, sine-wave telemetry and the duplicate React lab. The Live Lab and the collective do this work for real.
