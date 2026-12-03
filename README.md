# ApplyOS — Universal Personal Application Agent

**One Profile. Every Opportunity. Zero Repetitive Form Filling.**

Built for **DevFest Pakistan 2026 Buildathon (Theme: Agents of Change)**.

ApplyOS transforms a candidate's scattered resumes, transcripts, experience letters, and Google Drive files into an evidence-grounded AI identity, evaluates eligibility across jobs/scholarships/fellowships, dynamically maps & fills unfamiliar application forms via a Chrome Extension Copilot, and enforces **Human-in-the-Loop approval** before submission.

---

## Architecture

1. **ApplyOS Web App & Multi-Agent Backend (`web/`)**
   - **Profile & Evidence Agent (`src/lib/agents/profileAgent.ts`)**: Multimodal Gemini (`@google/genai`) extracts structured identity data from Google Drive docs, uploaded PDFs/images, and bilingual English/Urdu voice intake — attaching verbatim document citations (`citations[]`) and flagging missing info instead of fabricating answers.
   - **Opportunity Discovery Agent (`src/lib/agents/discoveryAgent.ts`)**: Curates and ranks opportunities based on daily missions (remote tech roles, HEC/Erasmus scholarships, fellowships).
   - **Eligibility Intelligence & Preparation Agent (`src/lib/agents/eligibilityAgent.ts`)**: Parses public URLs, pasted descriptions, or uploaded screenshots (VLM), verifies each requirement against Vault citations, and prepares editable cover letters & answers for human review.
   - **Dynamic Form Intelligence Agent (`src/lib/agents/formCopilotAgent.ts`)**: Powers the Chrome Extension by mapping live DOM form fields (`input`, `select`, `textarea`, `checkbox`, `file`) to Verified Profile + Smart Application Memory, while respecting domain policies (e.g., Safe Copy-Ready Copilot mode for LinkedIn, human pause for CAPTCHAs).
   - **Persistence (`src/lib/db.ts`)**: Dual-engine database layer supporting **Supabase PostgreSQL** (when `DATABASE_URL` is configured, schema in `web/supabase/schema.sql`) with zero-config `node:sqlite` fallback (`web/data/applyos.db`), pre-seeded with a Pakistani CS graduate demo vault (`Umair Rehman`) + 1-click reset.
   - **Interactive Demo Portals (`/demo-portals`)**: Three structurally distinct forms (`tech-job`, `erasmus-scholarship`, and `grant-fellowship` with a simulated CAPTCHA gate) for reliable live demos.

2. **ApplyOS Chrome Extension (`extension/`)**
   - **Manifest V3 Side Panel (`sidepanel.html` / `sidepanel.js`)** + **DOM Inspector & React-Safe Autofill (`content.js`)**.
   - Inspects visible inputs without hardcoded selectors, fills React/SPA controlled forms using native property setters, verifies values back in the DOM, pauses on CAPTCHAs/file uploads, and logs approved submissions back to the ApplyOS Dashboard & Smart Memory.

---

## Quick Start (Local Development)

### 1. Configure & Run Web App
```bash
cd web
cp .env.example .env.local
# Add your GEMINI_API_KEY from Google AI Studio / Google Cloud in .env.local
# (Optional) Add GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET for live Google Drive OAuth
npm install
npm run dev
```
Open `http://localhost:3000`.

### 2. Load the Chrome Extension
1. Open Chrome and navigate to `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and select the `extension/` folder
4. Visit `http://localhost:3000/demo-portals` (or any live job/scholarship form) and click the **ApplyOS Copilot** icon in Chrome.

---

## Deploying to Google Cloud Run (Uses Google Cloud Credits)

```bash
cd web
gcloud run deploy applyos \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars "GEMINI_API_KEY=YOUR_KEY"
```
After deployment, paste your Cloud Run `https://...run.app` URL into the **ApplyOS Backend URL** box inside the Chrome Extension Side Panel.

---

## Team Git Branch Workflow

All developers collaborate using their dedicated feature branches and merge verified updates into `main`:
- `main` — stable production & integration branch (pull from here)
- `dev-umair-rehman`
- `dev-sim`
- `dev-umar`
- `dev-hozi-khan`

```bash
git checkout dev-your-name
git pull origin main
# make changes, test, and push
git push origin dev-your-name
```
