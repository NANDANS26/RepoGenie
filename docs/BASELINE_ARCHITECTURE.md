# RepoGenie Current Architecture and Dependency Map

**Document Version:** 1.0.0  
**Date:** November 18, 2026  
**Audited Commit:** `c3224ee` on branch `main`

---

## 1. Application Component & Page Map

The frontend routing is declared in `src/App.tsx` with standard React Router DOM:

```
App.tsx
├── Navbar (Global top navigation with step indicators)
├── Routes:
│   ├── / -> LandingPage.tsx
│   ├── /select -> RepoSelectionPage.tsx
│   ├── /format -> FormatControlPage.tsx
│   ├── /ai-tone -> AITonePage.tsx
│   ├── /ai-preview -> AIPreviewPage.tsx
│   ├── /analytics -> AnalyticsPage.tsx
│   ├── /preview -> FinalPreviewPage.tsx
│   └── /export -> ExportPage.tsx
├── Footer (Global footer)
└── ScrollToTop (Route change listener)
```

### Page Descriptions & Dependencies:
1. **`LandingPage.tsx`**: Marketing entrance; highlights features; transitions user to `/select`.
2. **`RepoSelectionPage.tsx`**: Input field for GitHub username; calls `fetchUserRepositories` from `githubApi.ts`; user selects repositories to analyze.
3. **`FormatControlPage.tsx`**: Customization of document layout, fonts, colors, and included report sections (Executive Summary, Architecture, Tech Stack, etc.).
4. **`AITonePage.tsx`**: Configuration of AI tone style (`corporate`, `technical`, `concise`, etc.) and output templates.
5. **`AIPreviewPage.tsx`**: Generates and edits AI summaries, features, SWOT analysis, and architecture overviews. Originally called `geminiApi.ts`.
6. **`AnalyticsPage.tsx`**: Displays commit history, language distribution, contributor statistics, and AI repository insights. Calls `generateRepositoryInsights` from `geminiApi.ts`.
7. **`FinalPreviewPage.tsx`**: Collated view of all configured repositories, sections, charts, and AI content.
8. **`ExportPage.tsx`**: Generates downloadable PDF, DOCX, or PPTX packages using `pdfExport.ts`, `docxExport.ts`, and `pptxExport.ts`.

---

## 2. State Management Architecture (`src/store/useAppStore.ts`)

Zustand store maintains the global session state across the multi-step workflow:
* `selectedRepositories`: Selected `Repository[]`.
* `githubUsername`: Active GitHub handle.
* `documentFormat`: Layout styling, colors, font sizes, section toggles.
* `aiTone`: Tone style, template, custom prompts.
* `aiContent`: Dictionary mapping `repo.id` -> `AIContent` (summary, features, SWOT, metrics, tech stack, custom sections).
* `activeStep`: Wizard progression index.

---

## 3. Service Layer & Deficiencies

### `src/services/githubApi.ts`
* Intended: GitHub REST API integration for repos, commits, contributors, languages, issues.
* Flaws: Exposed token in `import.meta.env`, non-paginated user repos, root-only file tree, `Math.random()` fake metrics for lines of code, complexity, test coverage, and response times.

### `src/services/geminiApi.ts`
* Intended: Gemini 2.0 Flash integration for AI generation.
* Flaws: Browser-side API key exposure, silent mock fallback on any failure, cache keys omitting repo commit SHA.

### `src/services/pdfExport.ts`, `docxExport.ts`, `pptxExport.ts`
* Functional client-side export generation using `jspdf`, `docx`, and `pptxgenjs`.
* Flaws in PDF export: `createChartCanvas` draws placeholder text rather than embedding actual Chart.js canvases.

---

## 4. Backend & Firebase Functions

* `functions/sample-function/index.ts`: Contains unauthenticated endpoints with mock scores (`Math.random() * 40 + 60`). Unconnected to the main client application.
* `firebase.json`: Configuration for hosting and functions deployment.

---

## 5. Security & Secret Exposure Risk Analysis

1. **Client-side Credentials:** Personal Access Tokens entered into `.env` were exposed directly in the browser via `import.meta.env.VITE_GITHUB_TOKEN`.
2. **Missing `.env` in `.gitignore`:** Only `*.local` was ignored in root `.gitignore`.
3. **Loopback & CORS Absence:** Feature branch `feat/ollama-phi3-local` attempted direct browser calls to `http://localhost:11434`, violating standard browser security boundaries.
