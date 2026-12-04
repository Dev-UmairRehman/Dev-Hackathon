# AutoApply AI — Universal Personal Application Agent

**One Profile. Every Opportunity. Zero Repetitive Form Filling.**

AutoApply AI turns your uploaded documents (resumes, experience letters, certificates, transcripts, and photos) into an evidence-grounded identity profile, discovers and scores live opportunities, tailors CVs and application answers, and assists with dynamic form filling through a Chrome Extension while requiring human review before submission.

---

## Architecture

1. **AutoApply AI Web App & AI Agents (`web/`)**
   - **Profile & Document Hub (`/profile`, `src/lib/agents/profileAgent.ts`)**: Upload PDFs, DOCX resumes, photos, certificates, transcripts, or pasted text alongside English/Urdu voice intake; extracts structured profile fields via `@google/genai` and attaches document citations (`citations[]`).
   - **Opportunity Discovery & Analyzer (`/opportunities`, `src/lib/agents/discoveryAgent.ts`, `src/lib/agents/eligibilityAgent.ts`)**: Fetches live remote roles from Remotive and Arbeitnow, analyzes pasted descriptions, public URLs, or screenshots, flags missing required uploads in your Profile, and scores eligibility against your verified profile.
   - **Approval Queue & Tailored CV Studio (`/applications`)**: Generates tailored CVs and cover letters, tracks prepared answers, and uses Safe Copilot mode on restricted platforms like LinkedIn.
   - **Persistence (`src/lib/db.ts`)**: Uses Supabase PostgreSQL (`web/supabase/schema.sql`) or falls back to local `node:sqlite`.

2. **AutoApply AI Chrome Extension (`extension/`)**
   - **Manifest V3 Side Panel (`sidepanel.html`, `sidepanel.js`)** + **DOM Inspector & Autofill (`content.js`)**: Maps form inputs and attaches uploaded Profile files (`DataTransfer`) on live pages, pauses on CAPTCHAs or restricted checks, and logs submitted applications back to your dashboard.

---

## Quick Start (Local Development)

### 1. Configure & Run Web App
```bash
cd web
cp .env.example .env.local
# Set GEMINI_API_KEY and optional SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY
npm install
npm run dev
```
Open `http://localhost:3000` (start in **Profile** at `http://localhost:3000/profile` to upload your resume, documents, or details).

### 2. Load the Chrome Extension
1. Open Chrome and navigate to `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and select the `extension/` folder
4. Open any job/scholarship page, click **AutoApply AI Copilot**, and verify Backend URL (`http://localhost:3000`).

---

## Team Branches
- `main` — stable integration branch
- `dev-umair-rehman`
- `dev-sim`
- `dev-umar`
- `dev-hozi-khan`
