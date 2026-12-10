# Run OncoMatrix on your computer

## 1. One-time setup
1. Install Git and clone the repo:
   `git clone https://github.com/militarygradeinsulation-hue/Cancer-research-.git`
2. Install Bun:
   - Windows (PowerShell): `powershell -c "irm bun.sh/install.ps1 | iex"`
   - macOS / Linux: `curl -fsSL https://bun.sh/install | bash`
3. Pick an AI model for the Science Chat (you can use both):
   - **Gemini:** get a key at https://aistudio.google.com/apikey and put it in `.env` as `GEMINI_API_KEY="..."`.
   - **Free and offline (Ollama):** install from https://ollama.com, then run `ollama pull llama3.1`. Ollama runs in the background on port 11434. The server uses it when there is no Gemini key or Gemini fails.
   - With neither, everything still works and the chat uses the rule-based assistant.

## 2. Start it
- **Windows:** double-click `start-local.bat`.
- **macOS / Linux:** run `./start-local.sh`.

The script installs dependencies, creates `.env` from `.env.example` the first time, starts the server and opens http://localhost:3000.

Manual equivalent: `bun install`, then `bun run local`.

## 3. Check the AI link
Open http://localhost:3000/api/science/health. It shows `{"gemini": true|false, "ollama": true|false}`. The Science Chat header shows "Mode: AI model" once a model answers.

## 4. Useful commands
| Command | What it does |
|---|---|
| `bun run local` | Full app plus API on port 3000 (live reload) |
| `bun run science` | Run the research collective headless for 4 minutes and write `public/research/science.json` and papers |
| `bun run research` | Refresh the evidence ledger from ClinicalTrials.gov, Europe PMC, Crossref and OpenAlex |
| `bun run test` / `bun run lint` / `bun run build` | Checks |

Set `SCIENCE_BUDGET_MS` to run the collective longer, for example `SCIENCE_BUDGET_MS=3600000 bun run science` for one hour.

## Notes
- `.env` is git-ignored. Do not commit keys.
- The in-browser collective uses one worker per CPU core minus one and keeps running while the tab is open.
- Ollama model size matters: `llama3.1` (8B) needs about 8 GB RAM. `qwen2.5:3b` is lighter; set `OLLAMA_MODEL` in `.env`.
