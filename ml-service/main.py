import re
import json
from pathlib import Path
from train_noshow import features, probability

MODEL = json.loads(Path(__file__).with_name('noshow_model.json').read_text(encoding='utf-8'))
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="MediNova AI Triage & Analytics Microservice", version="2.0.0")


class TriagePayload(BaseModel):
    symptoms: str


class NoShowRiskPayload(BaseModel):
    patient_id: str
    lead_time_days: int = 2
    day_of_week: int = 1
    past_no_show_count: int = 0


# Clinical Knowledge Base & Classification Rules
EMERGENCY_TRIGGERS = [
    "chest pain", "heart attack", "can't breathe", "cannot breathe",
    "difficulty breathing", "shortness of breath at rest", "unconscious",
    "fainted", "fainting", "coughing blood", "heavy bleeding", "severe bleeding",
    "stroke", "face drooping", "paralysis", "seizure", "suicidal", "severe burn"
]

DEPARTMENT_RULES = {
    "Cardiology": {
        "keywords": [
            "chest pain", "chest tightness", "palpitation", "heart flutter",
            "irregular heartbeat", "high blood pressure", "hypertension",
            "angina", "shortness of breath on walking", "swollen ankles"
        ],
        "default_urgency": "High",
        "description": "Cardiovascular and heart health evaluation"
    },
    "Neurology": {
        "keywords": [
            "headache", "migraine", "dizziness", "vertigo", "seizure",
            "tremor", "numbness", "tingling", "loss of balance",
            "confusion", "memory loss", "paralysis", "facial weakness"
        ],
        "default_urgency": "High",
        "description": "Brain, nerve, and spinal system diagnostics"
    },
    "Orthopedics": {
        "keywords": [
            "joint pain", "knee pain", "back pain", "backache", "bone",
            "fracture", "sprain", "swollen knee", "arthritis", "shoulder pain",
            "stiffness", "ligament", "hip pain", "ankle pain", "wrist pain"
        ],
        "default_urgency": "Medium",
        "description": "Bones, joints, muscles, and mobility care"
    },
    "Dermatology": {
        "keywords": [
            "skin rash", "itching", "eczema", "psoriasis", "acne",
            "hives", "skin allergy", "hair loss", "discoloration",
            "skin infection", "blister", "mole", "dandruff"
        ],
        "default_urgency": "Low",
        "description": "Skin, hair, scalp, and dermatological conditions"
    },
    "ENT": {
        "keywords": [
            "ear pain", "ear infection", "hearing loss", "throat pain",
            "sore throat", "tonsillitis", "sinusitis", "nasal congestion",
            "runny nose", "ear discharge", "ringing in ear", "tinnitus", "hoarseness"
        ],
        "default_urgency": "Low",
        "description": "Ear, nose, throat, and sinus care"
    },
    "Gastroenterology": {
        "keywords": [
            "stomach pain", "stomach ache", "abdominal pain", "acid reflux",
            "heartburn", "indigestion", "nausea", "vomiting", "diarrhea",
            "constipation", "gas", "bloating", "jaundice", "cramps"
        ],
        "default_urgency": "Medium",
        "description": "Digestive system, stomach, liver, and bowel care"
    },
    "Ophthalmology": {
        "keywords": [
            "blurred vision", "eye pain", "red eye", "redness in eye",
            "watery eyes", "dry eyes", "vision loss", "double vision", "stye"
        ],
        "default_urgency": "Medium",
        "description": "Eye health and visual acuity care"
    },
    "Pediatrics": {
        "keywords": [
            "child fever", "baby fever", "infant", "toddler", "pediatric",
            "child growth", "vaccination", "baby cough"
        ],
        "default_urgency": "Medium",
        "description": "Infant, child, and adolescent healthcare"
    },
    "General Medicine": {
        "keywords": [
            "fever", "cold", "cough", "flu", "weakness", "fatigue",
            "body ache", "malaise", "chills", "loss of appetite",
            "checkup", "general illness"
        ],
        "default_urgency": "Low",
        "description": "General OPD consultations and overall health assessment"
    }
}


def classify_symptoms(text: str):
    clean_text = text.lower()
    matched_keywords = []

    # 1. Check for critical life-threatening conditions
    for trigger in EMERGENCY_TRIGGERS:
        if re.search(r"\b" + re.escape(trigger) + r"\b", clean_text):
            matched_keywords.append(trigger)

    if matched_keywords:
        return {
            "department": "Emergency",
            "urgency": "Emergency",
            "priority": "Emergency",
            "recommendation": (
                "Critical or acute symptom detected ("
                + ", ".join(matched_keywords)
                + "). Immediate emergency medical care is required. "
                "Please proceed to the Hospital Emergency Ward immediately."
            ),
            "matched_keywords": matched_keywords,
        }

    # 2. Score candidate departments based on clinical keyword hits
    scores = {}
    dept_matches = {}

    for dept, meta in DEPARTMENT_RULES.items():
        score = 0
        hits = []
        for kw in meta["keywords"]:
            if re.search(r"\b" + re.escape(kw) + r"\b", clean_text):
                score += 1
                hits.append(kw)
        if score > 0:
            scores[dept] = score
            dept_matches[dept] = hits

    # 3. Determine best match or fallback to General Medicine
    if scores:
        best_dept = max(scores, key=scores.get)
        urgency = DEPARTMENT_RULES[best_dept]["default_urgency"]
        hits = dept_matches[best_dept]
    else:
        best_dept = "General Medicine"
        urgency = "Low"
        hits = []

    # Elevate urgency if patient mentions severe intensity or high duration
    if any(w in clean_text for w in ["severe", "unbearable", "high fever", "intense", "extreme"]):
        if urgency == "Low":
            urgency = "Medium"
        elif urgency == "Medium":
            urgency = "High"

    advisory = (
        f"Based on your symptoms, consultation with the {best_dept} department is advised. "
        f"Assessment priority: {urgency}. "
        "You may confirm this recommendation or select an alternate department."
    )

    return {
        "department": best_dept,
        "urgency": urgency,
        "priority": urgency,
        "recommendation": advisory,
        "matched_keywords": hits,
    }


@app.get("/")
def health_check():
    return {
        "status": "ok",
        "service": "medinova-ml-service",
        "version": "2.0.0",
        "capabilities": ["triage", "noshow-risk"],
    }


@app.post("/predict-triage")
def predict_triage(payload: TriagePayload):
    result = classify_symptoms(payload.symptoms)
    return {
        "success": True,
        "data": result,
    }


@app.post("/predict-noshow-risk")
def predict_noshow_risk(payload: NoShowRiskPayload):
    risk_score = round(probability(MODEL["weights"], features(
        payload.lead_time_days, payload.day_of_week, payload.past_no_show_count
    )), 3)

    return {
        "patient_id": payload.patient_id,
        "risk_score": risk_score,
        "risk_tier": "High" if risk_score > 0.6 else "Medium" if risk_score > 0.3 else "Low",
        "message": "PRCS risk score computed. Restricted to administrative follow-up queue.",
    }
