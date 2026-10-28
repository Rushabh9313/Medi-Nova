# MediNova — Full Project Context (paste this into a new Claude chat to get up to speed)

## How to use this document

1. Paste this entire document as your first message in a new Claude chat.
2. Immediately follow it with a second message stating your specific role and what you're about to work on — for example:
   - *"I'm the frontend teammate. I'm about to wire the Appointment Booking form to the real backend API — help me confirm the exact request/response shape before I start."*
   - *"I'm the backend teammate. I'm about to build the Queue Time Estimator logic — walk me through the approach before I prompt Copilot."*
   - *"I'm doing the AI/ML side. Help me design the FastAPI endpoint structure for the Symptom Triage model."*
3. If you have the actual diagram images, the project documentation `.docx`, or real code files (models, controllers) relevant to your task, upload/paste those too — this context document describes them, but doesn't contain the actual visuals or full code.
4. If Claude suggests something that seems to contradict a decision documented below (e.g., changing the PRCS fairness rule, adding scope we explicitly excluded), push back and ask it to re-read the relevant section — these were deliberate, reasoned decisions, not defaults.

---

I'm working on **MediNova**, an AI-Powered Hospital Management System, as part of a college team project (BSc IT, Semester 5, UDP). Below is the complete context — read all of it before helping me, since a lot of decisions were made deliberately and for specific reasons. Don't re-litigate settled decisions unless I explicitly ask you to reconsider them.

---

## What MediNova actually is

A MERN-stack hospital management system (MongoDB, Express, React, Node.js) with a separate Python/FastAPI machine learning microservice. It is NOT a basic CRUD hospital app — it exists specifically to solve three real, observable inefficiencies in how small/mid-sized Indian clinics currently operate:

1. **Patients don't know who to see or how urgent their issue is** — no medical triage happens before booking, reception staff aren't trained to assess urgency.
2. **Appointment no-shows waste doctor time** — clinics have no proactive way to identify at-risk appointments in advance.
3. **Fixed appointment slots don't reflect reality** — consultation time varies per patient/condition; rigid 15-minute slots either waste doctor time or create backlogs.

## The three core AI/intelligent features (this is the heart of the project — understand these deeply)

### 1. AI Symptom Triage
Patient enters symptoms in free text → AI recommends department, doctor, and urgency level → patient can accept or override. Assists, never forces.

### 2. PRCS — Predictive Reminder & Confirmation System
This is the most important design decision in the whole project, so understand it fully:
- Sends automated reminders at T-2 days and day-of
- Patient can self-confirm or cancel via SMS/notification reply
- **Only if the patient does NOT respond**, an ML model computes a no-show risk score (0–1) based on booking lead time, day of week, patient's past no-show history
- **This risk score is used ONLY to help admin staff prioritize which unconfirmed patients to call first. It NEVER automatically cancels, deprioritizes, or reorders anyone's appointment.**
- **Why this constraint exists:** acting on a probability to bump a real, present patient is unfair — if the system deprioritizes "high risk" patient X and X shows up on time anyway, that's a fairness violation. This was arrived at through explicit reasoning about real-world deployment problems in Indian clinics (file-based systems, unpredictable patient behavior, "I arrived first, why is my turn not first" complaints). Anyone touching PRCS code must preserve this constraint — it's documented on the DFD Level 1 diagram itself as a callout box.

### 3. Dynamic Queue Time Estimator
NOT fixed time slots. Patients get a queue position + estimated arrival window, calculated from the doctor's real average consultation time (learned/refined over actual data) and current queue length. Reasoning: doctors don't work in neat 15-minute boxes; pretending they do creates false precision.

### Supporting operational features:
- **Emergency walk-ins** → inserted at FRONT of queue (justified because it's based on observed real-time urgency, not a prediction — this is the one legitimate case where reordering is fair)
- **Regular walk-ins** (no prior booking) → appended to END of queue, after all pre-booked patients
- **Doctor leave** → single-day leave triggers reschedule notices; extended leave (7+ consecutive days, configurable threshold) additionally posts an advance notice on the doctor's booking page so new patients don't book into a dead period
- **Cancel-but-shows-up-anyway** and **no-show-but-was-cancelled** edge cases are both explicitly handled (re-queued fairly, not penalized)

## Explicitly OUT of scope (Phase 1) — don't suggest adding these

- Nurse/paramedical staff role management
- Full medicine inventory/pharmacy management (suppliers, batch/expiry tracking, purchase orders, auto-reordering)

Both deliberately excluded to keep scope achievable in one semester. If asked "why not include X," the answer is: valid future extension, deliberately out of scope now.

---

## Tech Stack

- **Frontend:** React (TanStack Router + Vite), built primarily via Lovable (AI app builder), Tailwind CSS
- **Backend:** Node.js + Express, Mongoose ODM
- **Database:** MongoDB Atlas (shared cluster across the team)
- **AI/ML:** Python + FastAPI microservice, scikit-learn (Logistic Regression/Random Forest for no-show risk), NLP/rule-based for symptom triage
- **Auth:** JWT + bcrypt, express-validator, express-rate-limit
- **Notifications:** SMS gateway (Twilio) for PRCS reminders
- **Dev tools:** GitHub Copilot (backend), Lovable (frontend), Postman, VS Code

**Why AI is a separate microservice, not embedded in Node:** Python's ML ecosystem (scikit-learn, pandas) is far more mature than Node's for this kind of work. The backend orchestrates calls to it over an internal API.

## Repo structure

```
medinova/
├── README.md
├── .gitignore
├── client/          → React frontend (Lovable-built)
├── server/          → Node/Express backend
└── ml-service/      → Python FastAPI AI/ML microservice
```

Frontend runs on `localhost:8080` (NOT Vite's default 5173 — this project's config overrides it — this caused a real CORS bug once, don't assume the default port).

## Git branching

- `main` = stable, working code only, never commit directly
- `frontend`, `backend`, `ai-service` = one branch per teammate/domain
- Merge into `main` via Pull Request only, after the feature is genuinely tested
- Regularly pull `main` into your branch to avoid drift, especially since frontend depends heavily on backend's exact API contracts

---

## Database schema (9 MongoDB collections, via Mongoose)

`Users` (parent — name, email, password [bcrypt hashed], role: Patient/Doctor/Admin, phone, status) → `Patients` and `Doctors` each 1:1 link back via `userId`.

- **Patients**: dob, gender, bloodGroup, address, medicalHistory
- **Doctors**: doctorId (auto-generated string like `car_001` = department abbreviation + sequence, used for doctor-patient history context, NOT required for login), departmentId (ref), specialization, qualification, experience, consultationFee, shiftStart, shiftEnd, avgConsultationTime
- **Departments**: departmentName, description
- **Appointments** (central hub): patientId, doctorId, appointmentDate, symptoms, aiDepartment/aiPriority/aiRecommendation, appointmentType (Normal/Emergency/Walkin), queuePosition, estimatedWindowStart/End, checkedIn, status (Pending/Confirmed/CancelledByPatient/NoResponse/CheckedIn/Completed)
- **Prescriptions**, **Bills**: 1:1 with Appointment each
- **NoShow_Predictions**: 1:1 with Appointment — riskScore, reminderSent, confirmationStatus, predictedOn (PRCS data)
- **Doctor_Leave**: 1:many with Doctor — startDate, endDate, reason

No direct many-to-many between Patient and Doctor — always mediated through Appointment.

---

## Auth system — IMPORTANT quirks (already resolved, don't "fix" again)

- Public registration ONLY allows role `Patient` or `Doctor` — backend explicitly rejects `Admin` at validation level
- **Admin is a single, fixed account** defined via `.env` (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_ID`) — NOT publicly self-registrable. This was a deliberate security decision (public admin self-registration = security hole). Admin login requires an extra optional `adminId` field, only shown via a toggle on the Sign In page ("Signing in as hospital admin?") — hidden by default since 99% of users are Patient/Doctor. The admin account is lazily auto-created in the database on first successful login attempt with correct env-matched credentials.
- Doctor login does NOT require the human-readable `doctorId` — it's optional, used only as an extra verification layer if provided. Normal email+password works fine for Doctors.
- Response envelope is ALWAYS: `{ success: boolean, message: string, data: {...} }` — token and user are nested under `data`, i.e. `response.data.data.token`, not `response.data.token`. This nesting tripped up frontend integration once already — always check for it.
- Password requirements: minimum 8 characters, at least one letter and one number (not just 6 chars — this was upgraded during hardening)
- Rate limiting: only applied to `/api/auth/login` (5 attempts/15 min), NOT to `/register` or other routes
- CORS: restricted to `CLIENT_URL` env var, not open to all origins

## What's actually built and verified so far

### ✅ Done
- All 9 Mongoose schemas
- Full auth system (register/login/JWT/middleware) — hardened with validation, rate limiting, CORS restriction, sanitization, department-existence checks — tested end-to-end including edge cases (duplicate email, wrong password, missing token, weak password)
- Frontend shell (Sign In, Register with role-aware fields, role-based dashboard navigation) — built in Lovable, connected to the REAL backend (not mock data), tested end-to-end through the browser
- Favicon/branding (teal pulse-icon logo)
- Appointment Booking **Stage 1 only** (backend, basic): `POST /api/appointments`, `GET /api/appointments/my`, `GET /api/appointments/doctor`, `PATCH /api/appointments/:id/status` — plain booking, NO queue math, NO AI integration yet, NOT wired to frontend yet

### ❌ Not built yet
- Queue position / estimated window calculation logic
- AI Symptom Triage endpoint (ml-service)
- No-Show Risk Prediction model (ml-service)
- PRCS (reminder scheduler, confirmation capture, risk scoring integration, admin follow-up list)
- Emergency/Walk-in queue insertion logic
- Doctor Leave management (backend)
- Admin's global appointment view + analytics dashboard
- Most frontend pages beyond auth shell (dashboards are mostly empty-state placeholders)

## Documentation that already exists (ask me to share if needed)

- Full Project Documentation (.docx, ~42 pages): Cover, Certificate, Acknowledgement, TOC, 11 chapters — Introduction, SRS (IEEE 830 format + user stories), Requirement Analysis, System Design (Use Case/DFD L0/DFD L1/ERD/Class/Activity/2 Sequence diagrams), Database Design, HLD (3-tier architecture diagram), API Documentation, UI Wireframes (7 screens), Testing, Future Scope, Conclusion, References
- README.md — quick overview + dev progress checklist
- All diagrams finalized: Use Case, DFD Level 0, DFD Level 1 (11 processes, 7 data stores — D2 Appointments and D7 DoctorLeave were tricky to get right, don't reintroduce duplicate data store labels), ERD, Class Diagram, Activity Diagram, 2 Sequence Diagrams (Booking flow, PRCS flow), Architecture Diagram

## Team task split

- **Frontend teammate:** owns `client/` — wire real UI to backend APIs as they land, build out placeholder dashboard pages using the 7 documented wireframes as reference
- **Backend teammate:** owns `server/` — next up: queue estimator logic, emergency/walk-in endpoints, doctor leave endpoints, admin global view
- **AI/ML (me/this person):** owns `ml-service/` — symptom triage model + no-show risk model, must expose the risk score ONLY to an admin-facing endpoint per the fairness constraint above

---

## How I like to work with Claude on this project (match this style)

- I paste real screenshots/code, and expect Claude to actually verify against what's shown — not assume things are correct.
- Claude should catch real mismatches (field name differences, wrong response nesting, wrong data types) BEFORE I test in the browser, not after — this has saved significant debugging time repeatedly.
- When I use GitHub Copilot for implementation, Claude writes detailed, scoped prompts for Copilot that include: exact file locations to read first, exact existing conventions to match, exact scope boundaries (what NOT to touch), and a requirement to list mismatches before silently fixing them.
- I build in small verified stages, not everything at once — e.g., "Stage 1: basic booking, no AI yet" before adding intelligence on top.
- When something is ambiguous, Claude should ask ONE clarifying question rather than guess, especially around scope/security decisions (e.g., the Admin registration question was correctly escalated rather than assumed).
- Claude should be honest when documentation/scope templates don't match our actual domain (e.g., a generic template once had restaurant "Menu/Reservation" language that had to be adapted to hospital terms) rather than blindly copying it.
- I want practical, exact commands (PowerShell, since I'm on Windows) — not just conceptual advice.
