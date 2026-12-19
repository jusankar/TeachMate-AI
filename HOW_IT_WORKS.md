# How TeachMate AI Works

**TeachMate AI** (*Teach confidently. Explain clearly. Build together.*) is a private, extended-monitor AI workspace built for technical trainers, lecturers, and mentors.

It acts as an experienced co-trainer sitting beside you on a secondary monitor while your primary laptop runs your video meeting (Zoom, Google Meet, Microsoft Teams), IDE, and terminal. TeachMate AI never controls your laptop, terminal, IDE, or meeting software—you remain in complete control of every live action.

---

## 1. System Architecture

| Layer | Technology | Responsibility |
| :--- | :--- | :--- |
| **Frontend SPA** | React 19, TypeScript, Tailwind CSS v4, Lucide Icons | 16-screen workspace, 75/25 extended-monitor Live Mode, draggable Floating HUD, SVG diagram renderer, mic PCM capture |
| **Backend Server** | Node.js, Express (`server.ts`), WebSockets (`ws`) | Serves Vite SPA in dev / `dist/` in prod, proxies all Gemini AI calls securely, bridges live audio WebSockets |
| **AI Engine** | `@google/genai` (`gemini-4-hydrogen` via Interactions API & `gemini-3.5-transcribe-live` via Live API) | Structured JSON curriculum, conversational notes, lab coach steps, multimodal error recovery, real-time speech transcription |
| **Auth & Database** | Firebase Authentication (Google Sign-In) & Cloud Firestore | Owner-isolated, autosaved persistence across all course, session, practical lab, and project memory entities |

All AI API keys stay strictly on the server (`GEMINI_API_KEY`). The browser never directly calls Gemini or stores secrets.

---

## 2. Flexible Course & Data Hierarchy

TeachMate AI is subject-agnostic and supports any duration (from a single workshop to multi-week bootcamps) and custom meeting counts:

```text
Program (Optional)
 └── Course
      ├── Modules (Optional grouping)
      ├── Meetings (Multi-topic sessions with custom durations)
      │    └── Topics
      │         ├── Teaching Sections (A–H)
      │         └── Practical Activity (13-point spec + step-by-step workflow)
      ├── Session States (Live progress, timers, active step, errors)
      ├── Project Context Memory (Cross-meeting shared project state)
      ├── Reference Documents & Syllabus
      ├── Copilot Logs (Questions, code assists, transcripts)
      ├── Assessments & Course Scoring Policy
      └── Session Summaries
```

### Strict Data Separation & Content Stability
1. **Course Structure & Approved Teaching Content** (`courses`, `meetings`, `topics`) are stored independently from **Live Session State** (`sessionStates`) and **Project Context** (`projectContext`).
2. Starting **Live Teaching Mode** or resuming a session **never overwrites or automatically regenerates** your reviewed teaching material.
3. Content is only regenerated when you explicitly click **Generate Notes** or **Regenerate** in Curriculum Builder or Meeting Preparation Mode.

---

## 3. End-to-End Teaching Lifecycle

### Phase 1 — Before the Course (Planning & Material Generation)
1. **Course Creation (`Create Course`)**: Enter subject, student education/technical background, duration, custom meeting count, optional module count, learning objectives, tools/languages, preferred teaching approach, additional instructions, and paste or upload `.txt`/`.md` syllabus or reference docs.
2. **AI Curriculum Generation (`Curriculum Builder`)**: `POST /api/ai/generate-curriculum` produces a complexity-weighted module and meeting plan (avoiding artificial equal time splits across topics). You can add, remove, reorder topics, adjust topic durations, or add extra meetings before generating notes.
3. **Teaching Content Generation**: `POST /api/ai/generate-topic-content` generates comprehensive material structured into sections **A through H**:
   - **A.** Trainer Introduction
   - **B.** Topic Introduction (*what, why, problem solved, usage, prerequisites*)
   - **C.** Detailed Theory (*analogies, terminology, misconceptions, trade-offs*)
   - **D.** Conversational Speaking Notes (*natural spoken script ready to read aloud, not textbook prose alone*)
   - **E.** Practical Examples (*code, expected output, step-by-step walkthrough, common mistakes*)
   - **F.** Visual Explanations (*interactive SVG layered architecture/flow/sequence diagrams*)
   - **G.** Student Interaction (*questions to ask, knowledge checks, discussion prompts*)
   - **H.** Summary & Transition to Next Topic

---

### Phase 2 — Before Each Meeting (Meeting Preparation Mode)
Open any meeting in **Meeting Preparation Mode** to:
- Read the complete meeting flow end-to-end (including conversational scripts, code blocks, SVG diagrams, and practical exercises).
- Edit any section inline and save changes directly to the approved topic record.
- Regenerate an individual topic's material without touching other topics.
- Adjust topic durations, record private trainer cues, and mark the meeting **Ready for Teaching**.

---

### Phase 3 — During the Meeting (Live Teaching Workspace)
Launch **Live Teaching Mode** (defaults to dark theme for comfortable extended-monitor reading, or click **Extended Window** to open `/?view=live&courseId=...&meetingId=...` in a dedicated browser window on your second screen).

- **Left Column (75% — Teaching Surface)**:
  - Displays current course, meeting opening/recap brief, topic selector, elapsed/remaining session timer, progress counter, adjustable font sizes (`SM / MD / LG / XL`), Focus Mode, and Expand/Compact view.
  - **Session Controls**: Start, Pause, Resume, Manual Save, 15-second automatic background autosave, and **End & Summarize**.
  - **Dynamic Time Management**: Add impromptu topics or run schedule checks via `POST /api/ai/recalculate-timeline`. AI recommends duration adjustments or moving non-essential topics to the next meeting—changes apply only when you explicitly click **Approve**.

- **Right Column (25% — Live AI Copilot)**:
  - **Ask AI**: Context-aware answers grounded in the active course, meeting, topic, project memory, reference docs, and recent student questions.
  - **Live Audio Listening (Explicit Permission)**:
    1. Click **Start Listening** to grant browser microphone permission (visible listening badge, **Pause**, **Resume**, and **Stop** controls; no hidden recording or raw audio storage).
    2. Browser captures 16 kHz mono PCM audio and streams it over WebSocket (`/ws/live-transcribe`) to Gemini Live API (`gemini-3.5-transcribe-live`).
    3. Finalized transcript lines are analyzed by `POST /api/ai/analyze-transcript` to classify student questions, clarification requests, technical discussions, or confusion signals and surface suggested replies to the Copilot.
  - **Student Q&A**: One-click modifiers (*Explain simply*, *Explain in depth*, *Another example*, *Show code*, *Show diagram*).
  - **Coding Assistant**: Language-aware code generation, explanation, debugging, refactoring, SQL, tests, and architecture tips.
  - **Technical Reference**: Official-source documentation lookup citing referenced sources.

- **Movable Floating HUD**: Toggleable draggable overlay inside the workspace showing active meeting, current topic, live clock, mic listening status, current practical step, latest student question, and quick Ask AI.

---

### Phase 4 — Practical Lab Coach & Error Recovery

#### Practical Lab Coach (`Practical Lab Coach`)
- Prepares a 13-point practical specification (objective, prerequisites, tools, environment setup, step-by-step instructions, commands, code, file paths, expected output, verification, common errors, troubleshooting, final result).
- Displays **one primary step at a time** during live demos with trainer instruction, commands/code, speaking explanation, expected result, verification check, and next-step preview.
- Includes all 8 controls (**Previous Step**, **Mark Completed**, **Next Step**, **Ask AI**, **Show More Explanation**, **Show Alternative Approach**, **Report an Error**, **Skip Step**) and allows non-rigid manual jumping between steps.
- **State Continuity**: Completed steps, skipped steps, current step index, and past error resolutions persist in `sessionStates`, allowing exact resumption after browser refresh, pause, or multi-meeting continuation.

#### Intelligent Troubleshooting (`Practical Troubleshooting`)
- Submit error messages, terminal output, code snippets, logs, and/or **drag-and-drop/upload screenshots** (analyzed multimodally via `POST /api/ai/troubleshoot`).
- Returns an 8-point structured recovery plan (error identification, likely root cause, plain-language explanation, recommended correction, corrected command/code, why it works, verification steps, next step) plus safety warnings for destructive commands.
- Tracks attempt history in the active session so AI avoids repeating previously failed fixes and lets the trainer explicitly verify whether a fix **Worked** or **Still Failing**.

---

### Phase 5 — After the Meeting (Continuity, Memory & Assessments)
- **End & Summarize**: `POST /api/ai/generate-summary` compiles topics covered, completed practical work, student questions asked, errors encountered, pending activities, suggested homework, and next-meeting prep notes into `summaries`.
- **Project Context Memory**: Tracks ongoing multi-meeting project objectives, architecture decisions, tech stack, completed vs. pending features, key code snippets, known issues, and testing/deployment status so future meetings resume seamlessly.
- **Assessments**: Configure custom scoring weights per course (MCQ, coding, practical, participation, passing threshold) and generate MCQs, coding assignments (with input/output examples, constraints, test cases, edge cases, rubric, and trainer solution notes), code review checklists, practical assignments, or rubrics.

---

## 4. Application Screens (All 16 Views)

1. **Dashboard**: Resumable active session banner, course KPIs, quick launch actions, and optional sample course loader.
2. **Program Management**: Optional parent programs grouping related courses.
3. **Course Library**: Browse, switch, or delete courses.
4. **Create Course**: 14-field intake form + `.txt`/`.md` syllabus upload and AI curriculum generator.
5. **Curriculum Builder**: Multi-topic meeting editor, duration allocation, topic reordering, and per-topic/per-meeting material generation.
6. **Course Preview**: Full structured syllabus & meeting overview.
7. **Meeting Preparation**: Complete pre-session review, inline section editing, selective topic regeneration, and readiness toggle.
8. **Live Teaching Workspace**: 75/25 extended-monitor delivery view with timer, Dynamic Time Manager, Live AI Copilot, Audio Transcription, and Floating HUD.
9. **Practical Lab Coach**: One-step-at-a-time live practical lab assistant with state persistence.
10. **Practical Troubleshooting**: Multimodal log/code/screenshot debugger with safety alerts and fix verification history.
11. **Project Context**: Cross-meeting shared project memory and Reference Documents manager.
12. **Meeting History**: Timeline of completed sessions and recorded metrics.
13. **Session Summary**: Post-meeting reports, homework, and next-session handoff notes.
14. **Assessments**: Course-specific assessment policies and AI assessment generator.
15. **Trainer Profile**: Trainer bio, headline, technical experience, and preferred teaching tone used to personalize Section A & speaking notes.
16. **Settings**: Global theme, live-mode dark default, typography scale, and configurable transcript retention policy.
