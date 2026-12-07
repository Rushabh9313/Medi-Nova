# MediNova

MediNova connects outpatient booking, reception check-in, consultation, prescriptions and billing through a single visit record. A patient can see when to arrive, a receptionist can see which doctors are working, and a manager can reconcile fees with payments.

[Editable college report](MediNova_College_Project_Report.docx) · [Project presentation](MediNova.pptx) · [Sample financial PDF](output/pdf/MediNova-Financial-Sample.pdf) · [Role-by-role walkthrough](MediNova_Project_Guide.md)

## Features by role

| Role | Main workflows |
| --- | --- |
| Patient | Register, get symptom-based department guidance, choose a doctor, preview the queue, book, confirm or cancel a visit, and view notifications, prescriptions, lab orders and follow-up advice. |
| Doctor | Review the schedule and consultation queue, record a prescription with medicines and diagnostic orders, and preview or apply leave. |
| Reception / sub-admin | Work with doctors on overlapping shifts, issue walk-in and emergency tokens, check patients in, log follow-up calls, record payments and export daily operations. |
| Super admin | Review daily and monthly financial reports, inspect bills and activity logs, view doctors by department, create reception accounts, and retire staff. |

Completing a consultation issues a bill at the doctor's fee. Reception records the amount received, payment method and recording user. Reports group charges by invoice date and collections by payment date in India time. Cash, Card, UPI and Insurance have consistent colours in the dashboard and PDF. The application records payments received by the clinic.

## Architecture and tech stack

| Component | Technologies | Responsibility |
| --- | --- | --- |
| [Frontend](client) | React 19, TypeScript, TanStack Start and Router, Vite, Tailwind CSS, Radix UI, Recharts, jsPDF and AutoTable | Role-specific screens, responsive forms, charts and PDF downloads |
| [API](server) | Node.js, Express 4, Mongoose 8, JWT, bcryptjs, express-validator and node-cron | Authentication, permissions, queue updates, leave, prescriptions, billing, audit and reminders |
| [Prediction service](ml-service) | Python, FastAPI, Pydantic and Uvicorn | Rule-based symptom routing and a bundled logistic-regression no-show model |
| Database | MongoDB Community or Atlas | Accounts, clinic activity, patient visits and financial records |
| Optional messaging | Twilio or MSG91 | Booking confirmations, pre-visit reminders and doctor-leave cancellations |

The browser calls Express. Express reads and writes MongoDB and calls FastAPI for predictions. The Node service has fallback rules when Python is unavailable. The no-show score helps reception prioritise follow-up calls. Clinical queue priority is managed independently.

## Install on a new computer

The commands below use PowerShell in VS Code. Install **Git**, **Node.js 22.13 or later on the 22.x line with npm**, and **Python 3.12**. Start MongoDB locally or prepare an Atlas connection string, database user and network access. VS Code extensions are optional.

### 1. Clone and install the libraries

```powershell
git clone https://github.com/shivam-shukla11/mediNova.git
cd mediNova
npm --prefix server ci
npm --prefix client ci
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r .\ml-service\requirements.txt
```

The npm commands install dependencies from each package lock. The Python requirements install the service dependencies. The attendance model is included. On macOS or Linux, use `python3.12 -m venv .venv` and `.venv/bin/python` for the corresponding Python commands.

### 2. Configure the API

On a fresh clone, copy the template and generate a signing secret.

```powershell
Copy-Item server/.env.example server/.env
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Edit the private `server/.env` before starting the application.

| Setting | Local value |
| --- | --- |
| `MONGO_URI` | The template uses `mongodb://127.0.0.1:27017/medinova`. For Atlas, use your own connection string with a database name. |
| `JWT_SECRET` | Paste the generated string. |
| `ADMIN_EMAIL`, `ADMIN_ID`, `ADMIN_PASSWORD` | Choose your super-admin email, staff ID and private password before the first admin sign-in on a fresh database. |
| `PORT`, `CLIENT_URL` | Use `5000` and `http://localhost:8080` with the commands below. |
| `ML_SERVICE_URL` | Use `http://127.0.0.1:8000`. |
| `SMS_PROVIDER` | Use `none` for local in-app notifications. |

The browser defaults to `http://localhost:5000` for the API. To point it elsewhere, set `VITE_API_URL` in a private `client/.env` and restart the frontend. Database and SMS credentials belong in the server environment.

### 3. Start all three services

Open three terminals **at the repository root**. Run one command in each and keep them open.

| Terminal | Command | Check |
| --- | --- | --- |
| Python service | `.\.venv\Scripts\python.exe -m uvicorn main:app --app-dir ml-service --host 127.0.0.1 --port 8000` | [Service status](http://127.0.0.1:8000/) or [interactive API docs](http://127.0.0.1:8000/docs) |
| API server | `npm --prefix server run dev` | [API status](http://localhost:5000/) returns a MediNova status message after MongoDB connects. |
| Frontend | `npm --prefix client run dev -- --port 8080` | [Open MediNova](http://localhost:8080/) |

The API seeds missing departments and demo clinicians at startup. Accounts and appointments belong to the database selected by your URI.

## Demonstrate one visit

1. Sign in as the **super admin** with your configured email, password and staff ID. Open **Staff accounts**, create a receptionist whose shift overlaps the demo doctor, and save the generated login privately. The receptionist replaces the temporary password at first sign-in.
2. Register a **doctor** with a department, fee and shift, and register a fictional **patient**. For simultaneous roles, use separate browser profiles. Tabs in the same profile share a sign-in.
3. As the patient, book an available doctor and inspect the token and estimated arrival window. As reception, select that date and doctor and check in the patient.
4. As the assigned doctor, enter a demonstration diagnosis and issue the prescription. As the patient, open the prescription and lab orders in medical history.
5. As reception, open **Billing**, find the consultation by patient or doctor and record payment. As super admin, open **Financial reports**, select the payment period and export the PDF. Use a second future visit to demonstrate the effect of doctor leave.

## Optional SMS and shared demo

**SMS.** The [environment template](server/.env.example) lists the available settings. For Twilio, choose `SMS_PROVIDER=twilio`, supply the account SID and eligible sender, and configure account-token or API-key authentication. The Console trial route supports `TWILIO_TRIAL_RECIPIENT=auto` with verified recipients and predefined text. For inbound replies, register the same HTTPS webhook URL in Twilio and `TWILIO_REPLY_WEBHOOK_URL`, and configure the account auth token for signature checks. For MSG91, choose `SMS_PROVIDER=msg91` and supply the auth key and approved reminder, booking and cancellation template IDs. Restart Express after changes. The app records provider acceptance separately from handset delivery.

**Demo from another laptop.** The isolated host creates a new synthetic database and random patient, doctor and super-admin credentials each time it starts. Its MongoDB user needs permission to create that database. With the setup above complete, run these commands from the repository root.

```powershell
npm --prefix client run build:demo
node server/demo-host.cjs
```

Open the [local isolated demo](http://127.0.0.1:8125/). The host prints the path to its private role file. Create a receptionist from the super-admin account to demonstrate payment recording. External SMS is disabled in this mode. To share the demo, run `ngrok http http://127.0.0.1:8125 --inspect=false` with an authenticated ngrok agent in another terminal. Share its HTTPS forwarding URL and keep the host laptop awake.

### Share an existing installation with an invitation

Use this option when the demonstration needs accounts and visits already in the configured MongoDB database. Actions use that database and its configured SMS provider. Keep the API on port 5000 and the prediction service running as described above. Build and start the same-origin frontend from the repository root in PowerShell.

```powershell
npm --prefix client run build:demo
$env:NITRO_HOST = '127.0.0.1'
$env:NITRO_PORT = '8128'
node client/.output-demo/server/index.mjs
```

In a second terminal at the repository root, run `node server/share-gateway.cjs`. In a third, run `ngrok http http://127.0.0.1:8131 --inspect=false`. Append the private `/open/…` path printed by the gateway to ngrok's HTTPS address and share the complete link with invited participants. The bare address also accepts the invitation link or code. Each participant then signs in to MediNova with their own account. Restarting the gateway generates a new invitation and expires previous share sessions.

## Tests and production build

```powershell
Push-Location server
node --test tests/sms.test.js tests/phase1.integration.js
Pop-Location
Push-Location client
npx tsc --noEmit
npm run build
Pop-Location
```

The integration suite creates and cleans up a uniquely named test database. Use a MongoDB account with permission to create and drop it. SMS tests use controlled provider responses. The sample financial PDF uses illustrative data.

## Troubleshooting

| Symptom | First check |
| --- | --- |
| API cannot start | Check MongoDB is running or Atlas permits your connection. Confirm the database name and credentials in `server/.env`. |
| UI opens but requests fail | Test the API status URL. Match the browser's origin to `CLIENT_URL` and restart Express after edits. |
| Doctor missing from reception's list | Check the doctor's active status, shift overlap and leave for the selected date. |
| Report shows zero collections | Check the payment date, selected period and the signed-in user's scope. |
| SMS is missing | Check the in-app notice, provider configuration, recipient eligibility and provider message status. |
