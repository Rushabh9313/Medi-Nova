/**
 * AI Triage Service
 * Interfaces with the Python FastAPI microservice (http://localhost:8000/predict-triage).
 * Implements resilient fallback so the hospital app operates seamlessly even if the ML service is offline.
 */

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000';

const EMERGENCY_TRIGGERS = [
  'chest pain',
  'heart attack',
  "can't breathe",
  'cannot breathe',
  'difficulty breathing',
  'shortness of breath at rest',
  'unconscious',
  'fainted',
  'fainting',
  'coughing blood',
  'heavy bleeding',
  'severe bleeding',
  'stroke',
  'face drooping',
  'paralysis',
  'seizure',
  'suicidal',
  'severe burn',
];

const DEPARTMENT_RULES = {
  Cardiology: {
    keywords: [
      'chest pain',
      'chest tightness',
      'palpitation',
      'heart flutter',
      'irregular heartbeat',
      'high blood pressure',
      'hypertension',
      'angina',
      'shortness of breath on walking',
      'swollen ankles',
    ],
    defaultUrgency: 'High',
  },
  Neurology: {
    keywords: [
      'headache',
      'migraine',
      'dizziness',
      'vertigo',
      'seizure',
      'tremor',
      'numbness',
      'tingling',
      'loss of balance',
      'confusion',
      'memory loss',
      'paralysis',
      'facial weakness',
    ],
    defaultUrgency: 'High',
  },
  Orthopedics: {
    keywords: [
      'joint pain',
      'knee pain',
      'back pain',
      'backache',
      'bone',
      'fracture',
      'sprain',
      'swollen knee',
      'arthritis',
      'shoulder pain',
      'stiffness',
      'ligament',
      'hip pain',
      'ankle pain',
      'wrist pain',
    ],
    defaultUrgency: 'Medium',
  },
  Dermatology: {
    keywords: [
      'skin rash',
      'itching',
      'eczema',
      'psoriasis',
      'acne',
      'hives',
      'skin allergy',
      'hair loss',
      'discoloration',
      'skin infection',
      'blister',
      'mole',
      'dandruff',
    ],
    defaultUrgency: 'Low',
  },
  ENT: {
    keywords: [
      'ear pain',
      'ear infection',
      'hearing loss',
      'throat pain',
      'sore throat',
      'tonsillitis',
      'sinusitis',
      'nasal congestion',
      'runny nose',
      'ear discharge',
      'ringing in ear',
      'tinnitus',
      'hoarseness',
    ],
    defaultUrgency: 'Low',
  },
  Gastroenterology: {
    keywords: [
      'stomach pain',
      'stomach ache',
      'abdominal pain',
      'acid reflux',
      'heartburn',
      'indigestion',
      'nausea',
      'vomiting',
      'diarrhea',
      'constipation',
      'gas',
      'bloating',
      'jaundice',
      'cramps',
    ],
    defaultUrgency: 'Medium',
  },
  Ophthalmology: {
    keywords: [
      'blurred vision',
      'eye pain',
      'red eye',
      'redness in eye',
      'watery eyes',
      'dry eyes',
      'vision loss',
      'double vision',
      'stye',
    ],
    defaultUrgency: 'Medium',
  },
  Pediatrics: {
    keywords: [
      'child fever',
      'baby fever',
      'infant',
      'toddler',
      'pediatric',
      'child growth',
      'vaccination',
      'baby cough',
    ],
    defaultUrgency: 'Medium',
  },
  'General Medicine': {
    keywords: [
      'fever',
      'cold',
      'cough',
      'flu',
      'weakness',
      'fatigue',
      'body ache',
      'malaise',
      'chills',
      'loss of appetite',
      'checkup',
      'general illness',
    ],
    defaultUrgency: 'Low',
  },
};

function localTriageClassify(symptomsText) {
  const clean = (symptomsText || '').toLowerCase();
  const matchedEmergency = [];

  for (const trigger of EMERGENCY_TRIGGERS) {
    const regex = new RegExp(`\\b${trigger}\\b`, 'i');
    if (regex.test(clean)) {
      matchedEmergency.push(trigger);
    }
  }

  if (matchedEmergency.length > 0) {
    return {
      department: 'Emergency',
      urgency: 'Emergency',
      priority: 'Emergency',
      recommendation: `Critical symptom detected (${matchedEmergency.join(', ')}). Immediate Emergency Ward attention is required. Please proceed to the emergency department or call ambulance services immediately.`,
      matchedKeywords: matchedEmergency,
      engine: 'Built-in Clinical Safety Fallback',
    };
  }

  const scores = {};
  const matches = {};

  for (const [dept, meta] of Object.entries(DEPARTMENT_RULES)) {
    let score = 0;
    const hits = [];
    for (const kw of meta.keywords) {
      const regex = new RegExp(`\\b${kw}\\b`, 'i');
      if (regex.test(clean)) {
        score += 1;
        hits.push(kw);
      }
    }
    if (score > 0) {
      scores[dept] = score;
      matches[dept] = hits;
    }
  }

  let bestDept = 'General Medicine';
  let urgency = 'Low';
  let hits = [];

  const foundDepts = Object.keys(scores);
  if (foundDepts.length > 0) {
    bestDept = foundDepts.reduce((a, b) => (scores[a] > scores[b] ? a : b));
    urgency = DEPARTMENT_RULES[bestDept].defaultUrgency;
    hits = matches[bestDept];
  }

  if (/severe|unbearable|high fever|intense|extreme/i.test(clean)) {
    if (urgency === 'Low') urgency = 'Medium';
    else if (urgency === 'Medium') urgency = 'High';
  }

  const advisory = `Based on reported symptoms, consultation with the ${bestDept} department is recommended. Assessment priority: ${urgency}. You may accept this recommendation or choose an alternate doctor.`;

  return {
    department: bestDept,
    urgency,
    priority: urgency,
    recommendation: advisory,
    matchedKeywords: hits,
    engine: 'Built-in Clinical Safety Fallback',
  };
}

class AiService {
  async predictTriage(symptoms) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);

      const response = await fetch(`${ML_SERVICE_URL}/predict-triage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symptoms }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        const json = await response.json();
        if (json.data) {
          json.data.engine = 'Python FastAPI Microservice';
          return json.data;
        }
      }
    } catch (err) {
      // Graceful fallback to local clinical classification
    }

    return localTriageClassify(symptoms);
  }

  async predictNoShowRisk({ patientId, leadTimeDays, dayOfWeek, pastNoShowCount }) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);

      const response = await fetch(`${ML_SERVICE_URL}/predict-noshow-risk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patient_id: patientId ? String(patientId) : 'patient_anon',
          lead_time_days: Number(leadTimeDays) || 0,
          day_of_week: Number(dayOfWeek) || 1,
          past_no_show_count: Number(pastNoShowCount) || 0,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        const json = await response.json();
        return {
          riskScore: json.risk_score,
          riskTier: json.risk_tier,
          engine: 'Python FastAPI Microservice',
          message: json.message,
        };
      }
    } catch (err) {
      // Graceful fallback to local rule engine
    }

    // Built-in rule / statistical fallback
    const baseRisk = 0.15;
    const leadTimeFactor = Math.min((Number(leadTimeDays) || 0) * 0.03, 0.35);
    const historyFactor = Math.min((Number(pastNoShowCount) || 0) * 0.2, 0.4);
    const score = Number(Math.min(baseRisk + leadTimeFactor + historyFactor, 0.95).toFixed(2));
    const tier = score > 0.6 ? 'High' : score > 0.3 ? 'Medium' : 'Low';

    return {
      riskScore: score,
      riskTier: tier,
      engine: 'Built-in Statistical Fallback',
      message: 'PRCS risk score computed. Restricted to administrative follow-up queue.',
    };
  }
}

module.exports = new AiService();
