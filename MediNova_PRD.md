# MediNova — Product Requirements Document (PRD)

## 1. Problem

Small and mid-sized Indian clinics run on manual or semi-digitized processes. Three specific failures:
- Patients self-route to departments/doctors with no triage, causing mismatched urgency handling.
- No-shows go undetected until the appointment time has passed — no proactive intervention.
- Fixed time slots ignore real consultation-time variability, causing backlogs or wasted doctor time.

## 2. Goal

Build a hospital management platform that digitizes core operations AND adds targeted, fairness-constrained AI to fix the three problems above — without over-scoping into a full hospital ERP.

## 3. Users / Personas

- **Patient** — books visits, wants clarity on urgency and realistic wait expectations.
- **Doctor** — runs a daily queue, needs patient context and simple leave management.
- **Admin/Reception** — manages operations, needs a prioritized way to chase unconfirmed patients, not a flood of raw data.

## 4. Core Features & Requirements

### 4.1 Auth (DONE)
- Patient/Doctor self-registration; Admin is a single env-based account, not publicly registrable.
- JWT sessions, bcrypt hashing, rate-limited login, validated/sanitized input, restricted CORS.

### 4.2 Appointment Booking — Stage 1 (DONE)
- Patient books a doctor + date + symptoms → Appointment created (status Pending).
- Patient views own appointments; Doctor views own queue; Doctor/Admin update status.
- No queue math, no AI yet — plain booking only.

### 4.3 Appointment Booking — Stage 2
- Requirement: booking must compute `queuePosition` and `estimatedWindowStart/End` using the doctor's `avgConsultationTime` and current queue length for that date.
- No fixed time slot is ever shown to the patient — always a range + queue position.

### 4.4 AI Symptom Triage
- Requirement: `POST /predict-triage` (Python service) accepts free-text symptoms, returns `{ department, recommendedDoctorId, urgency }`.
- Node backend wraps this as `POST /api/ai/triage`, called before booking; patient can accept or override.
- V1 implementation: rule/keyword-based mapping. Upgradeable later to a trained classifier without changing the contract.

### 4.5 PRCS — Predictive Reminder & Confirmation System
- Reminders sent T-2 days and day-of via SMS gateway.
- Patient self-confirms/cancels.
- If no response by cutoff: `POST /predict-noshow-risk` (Python) returns a 0–1 score using lead time, day of week, past no-show count.
- **Hard constraint:** risk score is written to `NoShow_Predictions` and exposed ONLY via an Admin follow-up endpoint. It must never modify `Appointment.status` or `queuePosition` automatically. This is a non-negotiable requirement, not a nice-to-have.
- Admin manually calls and records outcome (Confirmed/Cancelled/Unreachable).

### 4.6 Dynamic Queue Time Estimator
- Same engine as 4.3; also handles live shifts when emergencies/walk-ins/no-shows change the queue mid-day.

### 4.7 Emergency & Walk-in Handling
- Emergency → inserted at front of live queue (justified: real-time observed urgency, not prediction).
- Regular walk-in → appended to end of queue, after all booked patients.

### 4.8 Doctor Leave Management
- Single-day leave → cancels/reschedules affected appointments, notifies patients.
- Extended leave (≥7 consecutive days, configurable) → additionally shows an advance notice on the doctor's booking page for prospective patients.

### 4.9 Admin Dashboard
- Aggregated view: today's appointments, revenue snapshot, doctor utilization, PRCS follow-up list.

## 5. Explicitly Out of Scope (Phase 1)

- Nurse/paramedical staff roles.
- Full medicine inventory/pharmacy management (suppliers, batches, auto-reorder).

## 6. Non-Functional Requirements

- Response envelope everywhere: `{ success, message, data }`.
- All protected routes require JWT Bearer token.
- AI/ML runs as an isolated Python microservice, called internally by Node — never called directly by the frontend.
- No automated action may be taken against a patient (cancel, deprioritize, reorder) based purely on a predictive score.

## 7. Success Criteria (for this academic submission)

- All 5 core features (Auth, Booking, Triage, PRCS, Queue Estimator) working end-to-end, demoable live.
- Fairness constraint on PRCS visibly enforced in code and explainable in viva.
- Diagrams, SRS, and documentation consistent with actual implementation at submission time.

## 8. Original build order (historical)

The steps below document the original sequence. The current implementation and local verification commands are in the root README.

1. Auth ✅
2. Booking Stage 1 ✅
3. AI Symptom Triage (Python) → wire into Booking Stage 2 (queue math + triage together)
4. Emergency/Walk-in (extends queue logic)
5. Doctor Leave
6. PRCS (needs Booking + a working reminder scheduler)
7. No-Show Risk model (needs PRCS pipeline to plug into)
8. Admin Dashboard (aggregates everything above)
