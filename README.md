# MediNova — AI-Powered Intelligent Hospital Management & Dynamic Queue System

[![React](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite%20%2B%20Tailwind-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Backend-Node.js%20%2B%20Express-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![FastAPI](https://img.shields.io/badge/ML%20Service-FastAPI%20%2B%20Python-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![MongoDB](https://img.shields.io/badge/Database-MongoDB%20Atlas-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

MediNova is a modern, full-stack hospital management and intelligent clinical workflow platform. Built with a MERN stack core and a dedicated Python FastAPI machine learning microservice, MediNova goes beyond static electronic health record (EHR) systems by addressing the three most critical operational bottlenecks in outpatient departments: **unstructured patient triage**, **appointment no-shows**, and **the false precision of rigid consultation time slots**.

---

## Table of Contents
1. [The Problems We Solve](#the-problems-we-solve)
2. [Core Architecture](#core-architecture)
3. [Key Modules & Features](#key-modules--features)
4. [Tech Stack & Dependencies](#tech-stack--dependencies)
5. [Prerequisites & Installation](#prerequisites--installation)
6. [Environment Variables](#environment-variables)
7. [Running the Application](#running-the-application)
8. [Demo & Testing Accounts](#demo--testing-accounts)
9. [How to Connect & Push to Your GitHub Account](#how-to-connect--push-to-your-github-account)
10. [Design Philosophy](#design-philosophy)

---

## The Problems We Solve

1. **Patients Don't Know Which Doctor to See or How Urgent Their Symptoms Are**
   - *Traditional approach*: Receptionists or patients guess specialties, causing misdirected referrals and delayed emergency care.
   - *MediNova Solution*: **AI Symptom Triage** analyzes plain-text patient complaints in real time, recommends the appropriate clinical department, suggests specialist doctors, and assigns an evidence-based triage urgency level (`Low`, `Medium`, `High`, `Critical`).
2. **Fixed 15-Minute Slot Schedules Create Severe Clinic Delays**
   - *Traditional approach*: Static appointment slots ignore variable consultation lengths, resulting in overcrowded waiting rooms and patient frustration.
   - *MediNova Solution*: **Dynamic Queue Arrival Windows** continuously calculate personalized arrival windows (e.g. `10:15 AM - 10:35 AM`) based on real-time doctor pacing, active queue depth, and historical consultation durations.
3. **No-Shows Waste Valuable Specialist Hours**
   - *Traditional approach*: Clinics react on the morning of visits or overbook aggressively, penalizing patients who do arrive.
   - *MediNova Solution*: **PRCS (Predictive Reminder & Confirmation System)** pairs automated $T-2$ day and Day-Of reminder notifications with a scikit-learn **No-Show Risk Model**. High-risk appointments are surfaced to an administrative outreach roster for human-in-the-loop confirmation.

---

## Core Architecture

```mermaid
graph TD
    subgraph Client ["Client Layer (Vite + React 19)"]
        UI[Patient, Doctor & Admin Portals<br/>Radix UI + Tailwind CSS]
    end

    subgraph Backend ["Backend API (Node.js + Express)"]
        API[Express REST API Gateway<br/>Port 5000]
        Auth[JWT & Bcrypt Authentication]
        QueueEngine[Dynamic Queue & Arrival Calculator]
        ActivitySvc[Cross-Role Real-Time Activity Log]
        PRCS[PRCS Automated Reminder Engine]
    end

    subgraph MLService ["AI/ML Microservice (FastAPI + Python)"]
        FastAPIApp[FastAPI Microservice<br/>Port 8000]
        TriageModel[NLP Clinical Symptom Classifier]
        NoShowModel[Scikit-Learn No-Show Risk Predictor]
    end

    subgraph Database ["Persistence Layer"]
        MongoDB[(MongoDB Atlas Cloud DB)]
    end

    UI -->|HTTP / REST / JSON| API
    API --> Auth
    API --> QueueEngine
    API --> ActivitySvc
    API --> PRCS
    API -->|Mongoose ODM| MongoDB
    API -->|Internal HTTP Proxy| FastAPIApp
    FastAPIApp --> TriageModel
    FastAPIApp --> NoShowModel
```

The AI/ML capabilities are isolated in a dedicated Python microservice rather than embedded inside Node.js, ensuring high performance, clean model separation, and rapid statistical inference with scikit-learn.

---

## Key Modules & Features

### 1. AI Symptom Triage & Intelligent Recommendation
- Patients describe symptoms in natural language (e.g., *"severe chest pressure and sweating"*).
- Microservice classifies symptoms into medical specialties (Cardiology, Neurology, Orthopedics, Dermatology, ENT, Pediatrics, General Medicine).
- Flags clinical red flags (chest pain, shortness of breath, sudden numbness) as `Critical` / `High` urgency.
- Suggests available specialist doctors with live fee and shift transparency.

### 2. Dynamic Queue & Arrival Window Estimator
- Tokens are sequentially generated with custom prefixes (`A-01` booked, `WLK-01` walk-in, `EMG-01` emergency).
- Patients receive an **estimated arrival window** rather than a rigid slot.
- Live wait estimation updates automatically as doctors mark patients "In Consultation" or "Completed".

### 3. Emergency & Walk-in OPD Intake
- **Walk-in arrivals**: Front-desk receptionist issues immediate tokens appended after scheduled bookings.
- **Emergency arrivals**: Priority queue insertion places critical patients at the front of the uncompleted queue without interrupting ongoing consultations.
- **Dynamic Queue Shifting**: Automatically recalculates downstream arrival windows (+15 mins) and displays reassuring clinical banners.

### 4. PRCS (Predictive Reminder & Confirmation System)
- Automated reminder engine scans visits within 48 hours and simulates SMS / In-App reminder delivery.
- **1-Click Patient Confirmation**: Patients confirm attendance directly in their portal.
- **High-Risk Call List**: Unconfirmed appointments are scored for no-show risk (0.0 to 1.0) and populated in the receptionist call console with caller notes and outcome logging.

### 5. Doctor Smart Schedule Calendar
- Custom popover calendar built with Radix UI and Tailwind CSS.
- Automatically marks dates with active bookings in **emerald green** with patient count pills (e.g. `2 pts`), allowing doctors to review monthly schedule density at a glance.

### 6. Doctor Leave Management & Impact Automation
- Doctors or admins schedule single-day or multi-day leaves with instant conflict preview.
- Automatically flags overlapping appointments as `CancelledDueToDoctorLeave` and sends rescheduling alerts to patients.
- **Extended Leave Notice**: Displays advance warning notices for extended leaves ($\ge 7$ days) and guards the booking engine from accepting appointments on leave dates.

### 7. Digital Prescriptions & Diagnostic Lab Reports
- Doctors compose prescriptions with a live catalog of **50+ medications** (form, dosage, frequency, food timing).
- Orders **30+ diagnostic investigations** across Hematology, Biochemistry, Radiology, and Cardiology.
- Patients access their official prescriptions and lab investigation orders from their Medical History tab.

### 8. Real-Time Hospital Activity Log & Audit Trail
- Dedicated administrative stream logging clinical, queue, leave, PRCS, and authentication events.
- Filterable by Actor (`Admin`, `Doctor`, `Patient`, `System`) and Category (`Clinical`, `Queue`, `PRCS`, `Leave`, `Administrative`).

---

## Tech Stack & Dependencies

### Frontend (`/client`)
- **Framework**: React 19, Vite, TypeScript
- **Routing**: TanStack Router (`@tanstack/react-router`)
- **Styling**: Tailwind CSS, CSS Modules
- **UI Primitives**: Radix UI (`@radix-ui/react-dialog`, `@radix-ui/react-select`, `@radix-ui/react-popover`, `@radix-ui/react-label`)
- **Icons**: Lucide React
- **Notifications**: Sonner
- **Calendar & Dates**: `react-day-picker`, `date-fns`

### Backend (`/server`)
- **Runtime**: Node.js (v18+)
- **Web Framework**: Express.js
- **Database**: MongoDB Atlas with Mongoose ODM
- **Authentication**: JSON Web Tokens (`jsonwebtoken`), `bcryptjs`
- **Security & Utilities**: `cors`, `express-rate-limit`, `express-validator`, `dotenv`

### ML Microservice (`/ml-service`)
- **Runtime**: Python 3.10+
- **Framework**: FastAPI, Uvicorn
- **Machine Learning**: scikit-learn, NumPy, Pandas
- **Data Validation**: Pydantic

---

## Prerequisites & Installation

### 1. Prerequisites
- [Node.js](https://nodejs.org/) (v18.0.0 or higher)
- [Python](https://www.python.org/) (v3.10 or higher)
- [Git](https://git-scm.com/)
- A free [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) database cluster (or local MongoDB)

---

### 2. Clone the Repository
```bash
git clone https://github.com/shivam-shukla11/mediNova.git
cd mediNova
```

---

### 3. Install Backend Dependencies
```bash
cd server
npm install
cd ..
```

---

### 4. Install Frontend Dependencies
```bash
cd client
npm install
cd ..
```

---

### 5. Install Python ML Microservice Dependencies
```bash
cd ml-service
python -m venv .venv

# On Windows (PowerShell):
.venv\Scripts\Activate.ps1
# On Linux / macOS:
# source .venv/bin/activate

pip install -r requirements.txt
cd ..
```

*(If `requirements.txt` is not yet created, install directly: `pip install fastapi uvicorn scikit-learn numpy pandas pydantic`)*

---

## Environment Variables

Create a `.env` file inside the `server/` directory:

```env
# server/.env
PORT=5000
MONGO_URI=your_mongodb_connection_string_here
JWT_SECRET=your_jwt_secret_key_here
CLIENT_URL=http://localhost:8080
```

> [!TIP]
> A template file is provided at `server/.env.example`.

---

## Running the Application

To run the full MediNova system locally, open three separate terminal windows:

### Terminal 1: Python ML Microservice
```bash
cd ml-service
python -m uvicorn main:app --port 8000 --reload
```
*API will run at:* `http://127.0.0.1:8000`

### Terminal 2: Node.js Express Backend
```bash
cd server
node index.js
```
*API will run at:* `http://localhost:5000`

### Terminal 3: Vite React Frontend
```bash
cd client
npm run dev -- --port 8080
```
*Web App will open at:* `http://localhost:8080`

---

## Demo & Testing Accounts

MediNova includes pre-configured testing accounts:

| Role | Username / Email | Password | Access Details |
|---|---|---|---|
| **Hospital Administrator** | `admin@medinova.com` *(or ID: `ADM_001`)* | `admin123` | Hospital overview, global appointments, emergency intake desk, staff roster, PRCS call console, activity audit stream |
| **Specialist Doctor** | `raj@mail.com` | `password123` | Dr. Raj Sharma — OPD consultation queue, smart schedule calendar, prescription composer, leave management |
| **Registered Patient** | `aarav.sharma.test@medinova.com` | `password123` | Aarav Sharma — AI symptom triage, appointment booking, arrival windows, digital prescriptions & lab history |

---

## How to Connect & Push to Your GitHub Account

Your local repository is already configured with your remote:
`origin: https://github.com/shivam-shukla11/mediNova.git`

Follow these steps in your terminal to commit and push all code:

### Step 1: Check Current Git Status
```bash
git status
```

### Step 2: Stage All Changes
```bash
git add .
```

### Step 3: Commit All Completed Features
```bash
git commit -m "feat: complete MediNova clinical platform with AI triage, PRCS, digital prescriptions, and UI refinements"
```

### Step 4: Ensure Main Branch
```bash
git branch -M main
```

### Step 5: Push to GitHub
```bash
git push -u origin main
```

> [!NOTE]
> If prompted for authentication by GitHub:
> 1. **Username**: Enter your GitHub username (`shivam-shukla11`).
> 2. **Password**: Use a **GitHub Personal Access Token (Classic or Fine-grained)** with `repo` permissions (GitHub no longer accepts account passwords for command-line git push).
> 
> *To generate a token on GitHub*: Go to **Settings** $\rightarrow$ **Developer Settings** $\rightarrow$ **Personal Access Tokens** $\rightarrow$ **Generate New Token (classic)** $\rightarrow$ check `repo` scope $\rightarrow$ Copy the token.

---

## Design Philosophy

MediNova adheres to a core clinical principle: **Predictive models inform human decision-makers; they never compromise patient fairness.**
- The **No-Show Risk Model** surfaces scores strictly to hospital administrative staff as an outreach prioritization tool.
- It **never** alters patient queue positions, displaces confirmed visits, or triggers algorithmic cancellations.
- **Emergency intakes** prioritize patients based on immediate observed vitals and urgency, dynamically adjusting the schedule with complete transparency for all waiting patients.

---

## License

This project is licensed under the [MIT License](LICENSE).
