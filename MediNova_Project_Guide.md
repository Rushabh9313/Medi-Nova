# MediNova — project guide and hands-on demo

MediNova manages an outpatient visit from the moment a patient chooses a department to the moment reception records payment. The patient, doctor, receptionist and hospital head each see the same visit from a different perspective. An appointment connects the queue position, arrival estimate, consultation, prescription, consultation bill and activity history.

**Try it on this laptop:** [Open MediNova](http://localhost:8080). For the clearest demonstration, follow the visit in the walkthrough below. Use separate browser profiles for different roles, or sign out between steps. Ordinary tabs in one profile share a login.

## What is distinctive about MediNova?

| A problem in an outpatient clinic | What MediNova does | What you can show |
|---|---|---|
| A booking time becomes inaccurate when an emergency arrives or visits take longer than expected. | Each doctor has a date-specific queue. Arrival windows start from the doctor's shift and consultation duration. The system recalculates remaining windows as visits progress and emergency priority changes. | Compare two routine appointments for the same doctor before and after an emergency enters the queue. |
| A receptionist has a list of bookings and little guidance on whom to call. | The Predictive Reminder and Confirmation System (PRCS) combines confirmation status, staged reminders and an estimated no-show risk. The score guides staff follow-up. Queue order follows clinical and attendance events. | Compare the reception follow-up list with the doctor's consultation queue. They answer different questions. |
| A doctor going on leave can leave patients with an obsolete booking. | Leave management previews affected appointments before the absence is recorded. The active leave record feeds doctor availability and the patient notification workflow. | Preview a future leave period containing a demo booking, then inspect the affected visit and notifications. |
| Clinical notes, receipts and daily totals often need to be reconciled by hand. | Completing a consultation generates its bill once. Recording payment supplies the collection amount, method and date. The super admin can trace the total back to the doctor's bill. | Follow a single consultation fee from prescription to unpaid bill, paid receipt and report. |

The project's novelty is this integration at the level of one outpatient visit. The symptom assistant uses keyword and urgency rules to suggest a department. A separate logistic regression model estimates attendance risk from booking lead time, weekday and past no-shows. Clinical decisions and prescriptions remain with the doctor. The project does not establish clinical accuracy or a measured reduction in waiting time.

## Features by role

| Role | What the person can do |
|---|---|
| **Patient** | Register and sign in, describe symptoms, see the suggested specialty and urgency, choose a doctor, review fees and availability, preview the queue and book. In **My Appointments**, inspect the estimated arrival window and confirm or cancel a visit. In **Notifications** and **Medical History**, read updates, view medicines, instructions, follow-up advice and diagnostic orders, and print or save a prescription. |
| **Doctor** | Review the schedule calendar and the consultation queue for a selected day, inspect patient and triage details, escalate an urgent visit, issue a digital prescription or complete a visit. The prescription supports medicines, dosage, frequency, duration, instructions and lab orders. Preview the impact of leave, record an absence and revoke it when plans change. |
| **Sub-admin / receptionist** | Work with active doctors whose schedules overlap the assigned shift. Select a date and switch between doctors, search patients, register a walk-in or emergency, issue a token, check in arrivals and record a missed visit when eligible. Handle follow-up notes and outcomes, manage leave within scope, inspect bills and record payments. View shift-scoped activity and daily operations, and export a single day's billing register. |
| **Super admin** | Review clinic-wide activity, daily operations and financial trends. Inspect bills, export reports and review the active doctor directory with names, details and department counts. Create reception accounts with assigned shifts and temporary passwords, deactivate staff, and retire doctors while preserving prior records. Daily reception work and payment entry belong to sub-admins. |

## Walk through one complete visit

For an isolated presentation, start the demo host described in the README. Its private role file contains the patient, doctor and super-admin sign-ins. Create a reception account from Staff accounts and choose a shift that overlaps the demo doctor.

| Step | Where to go and what to do | What to check |
|---|---|---|
| 1. Prepare reception | As super admin, open **Staff accounts**. Use an existing demo receptionist whose shift overlaps your chosen doctor. To demonstrate onboarding, create a demo staff member, save the assigned ID and temporary password, and sign in under **Signing in as hospital admin / receptionist?** | A new receptionist replaces the temporary password on first login. The password visibility control lets you check what you typed. |
| 2. Book as a patient | Sign in as the demo patient or register a fictional profile. Open **Symptom Triage**, try a fictional symptom such as “knee pain”, and inspect the recommendation. In **Book Appointment**, select General Medicine and the doctor whose login you will use. Pick today if available and book. | Note the patient, doctor, visit date, fee and estimated window. Open **My Appointments** and **Notifications**. The appointment exists even if the SMS provider rejects delivery. |
| 3. Check the patient in | As reception, open **Appointments**, choose the same date and doctor, find the patient and select **Check In**. | The visit changes to checked in. Use the doctor selector to inspect another queue and switch back. If the doctor is missing, check shift overlap and leave for that date. |
| 4. Prescribe as the same doctor | Open **Consultations** for that date. Open the patient's prescription form, enter a fictional diagnosis, add a medicine with instructions and a diagnostic order, and issue the prescription. | Issuing the prescription also completes the consultation and generates its bill. Use the prescription form for this walkthrough so the patient has a document to inspect. |
| 5. Check the patient's record | Return to the patient account and open **Medical History**. Inspect the prescription and the lab tests tab. Select **Print / Save Rx**. | The patient can read the doctor's instructions and ordered investigation. The lab view shows referrals. A completed laboratory result requires a separate lab workflow. |
| 6. Record payment | Return to reception and open **Billing**. Search by patient or doctor, open the unpaid bill, compare the fee with the booking, and record a demo payment using Cash, Card, UPI or Insurance. | The details identify the patient, doctor and consultation. Verify the paid state, download the bill PDF, then choose a single issue date and download the billing register PDF. Recording the method is a bookkeeping action. |
| 7. Reconcile the day | As super admin, open the dashboard, choose the payment date and read the daily report. Select its month in the financial report, then switch to monthly totals for the year. Download a PDF and open it. | Find the collection in the payment-method breakdown and the fee in the doctor breakdown. Check the graph and table in the export. Open **Activity** and compare clinical actions with reception actions and their timestamps. |

**Which date should you filter?** The queue uses the appointment date. The billing list uses the invoice issue date. Collections use the payment date. A consultation billed on Monday and paid on Tuesday contributes to Monday's billed total and Tuesday's collected total. Report days use India time. An empty **Tomorrow** billing list can be correct even when tomorrow has appointments.

## Try the remaining features

- **Emergency, walk-in and queue changes.** On a separate demo visit, use reception's walk-in intake and inspect the token. Compare a routine arrival with an emergency for the same doctor and day. Refresh the queue and patient appointment view to see revised positions or estimates.
- **Cancellations, attendance and follow-up.** Cancel a separate booking as its patient and inspect the queue again. Leave another eligible visit unconfirmed to examine reminders and the follow-up list. Use a past eligible demo visit to test a no-show. The scheduler runs every 15 minutes, and the response window defaults to four hours.
- **Doctor availability.** Use a future demo date in the doctor's leave screen. Preview the appointment impact, record leave, inspect patient notifications and booking availability, then revoke the demo leave. Check the same period in reception's leave screen.
- **Permissions and audit.** Compare the daily reports available to reception with the monthly financial view available to the super admin. Compare doctor and admin activity sections. Use a disposable staff or doctor account to demonstrate deactivation so the accounts used for the walkthrough stay available.
- **Reports and downloads.** The daily operations report covers attendance, invoices and collections by payment method. Financial reporting shows daily totals within a month or monthly totals within a year, amounts billed, collections, amounts still due, average invoice, invoice status and fees by doctor. Billing exports include individual bills and filtered registers. The doctor directory also exports a department breakdown. Use a period containing a completed, paid visit to see a populated chart.
- **SMS.** Booking triggers an immediate confirmation attempt. Eligible unconfirmed visits also enter the pre-visit reminder cycle. On the configured Twilio trial, eligible test recipients receive the provider's fixed demo text for both events. Read the actual visit time in MediNova. A personalized sender and configured inbound webhook support coded confirmation and rescheduling replies. A rescheduling request goes to staff for follow-up. MSG91 is an alternative adapter that needs approved templates.

## Technology and data flow

| Component | Implementation | Responsibility |
|---|---|---|
| Web app, `client/` | React 19, TypeScript, TanStack Start and Router, Vite, Tailwind CSS, Radix UI, jsPDF and AutoTable | Role-based screens, forms, calendar and queue views, charts and downloadable PDF reports |
| Application API, `server/` | Node.js, Express, Mongoose, JWT, bcryptjs, express-validator, node-cron | Authentication and authorization, appointments, queue recalculation, leave, clinical records, billing, audit and scheduled reminders |
| Database | MongoDB | Stores users and role profiles, visits, prescriptions, leave, bills, notifications, follow-up records and activity events |
| Prediction service, `ml-service/` | Python, FastAPI, Pydantic, Uvicorn, a saved logistic regression model and symptom-routing rules | Returns a department and urgency, or an attendance risk estimate. The API has fallback logic if the service is unavailable. |
| Messaging | Twilio or MSG91, selected on the server | Sends external notifications independently of the patient's in-app record. Provider acceptance and handset delivery are separate events. |

The browser calls the Express API. The API enforces role and shift rules, reads and writes MongoDB, calls the prediction service, and contacts the configured SMS provider. Credentials stay on the server. The active frontend is **client/**. The backup client, archive, scratch files and earlier design documents are outside the runtime.

## Run or restart from VS Code

Open the **mediNova** project folder. On the configured laptop, use the three commands below in separate PowerShell terminals, each starting at the project root. Leave them open while testing. If the app is already running, use its link above.

| Terminal | PowerShell command | Check |
|---|---|---|
| Prediction service | `.\.venv\Scripts\python.exe -m uvicorn main:app --app-dir .\ml-service --host 127.0.0.1 --port 8000` | [Prediction service and interactive API docs](http://127.0.0.1:8000/docs) |
| Application API | `npm --prefix server start` | [API status](http://localhost:5000/) and “MongoDB connected” in the terminal |
| Web app | `npm --prefix client run dev -- --host 127.0.0.1 --port 8080 --strictPort` | [MediNova sign-in](http://localhost:8080) |

For a fresh checkout, use Node.js 22.13+ on the 22.x line, npm, Python 3.12 and a reachable MongoDB instance. Run these commands once from the project root.

```powershell
npm --prefix server ci
npm --prefix client ci
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r .\ml-service\requirements.txt
```

For a fresh environment, use [the backend configuration example](server/.env.example) to create a private `server/.env`. Set `MONGO_URI`, `JWT_SECRET`, `PORT=5000`, and `CLIENT_URL=http://localhost:8080`. Use `SMS_PROVIDER=none` for an in-app-only demo. These localhost links open the services on the machine running them.

**Repeat the automated checks.** From the `server` folder, run `node --test tests/phase1.integration.js tests/sms.test.js`. The workflow suite creates and removes an isolated test database. Messaging tests exercise provider behavior with simulated responses. For implementation detail, start with the [web routes](client/src/routes), [backend services](server/services), [prediction endpoints](ml-service/main.py) and [workflow tests](server/tests/phase1.integration.js).
