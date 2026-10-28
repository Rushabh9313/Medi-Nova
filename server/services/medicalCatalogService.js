/**
 * Medical Catalog Service
 * Provides clinical dictionary and autocomplete search for:
 * 1. Medicines (generic & brand names, forms, standard strengths, frequencies)
 * 2. Diagnostic Lab Tests & Radiological Investigations
 *
 * Designed to seamlessly interface with open public pharmacopeia datasets
 * (e.g., openFDA, RxNorm, WHO Essential Medicines) in future phases.
 */

const MEDICINES_CATALOG = [
  // Analgesics & Anti-inflammatories
  { name: 'Paracetamol', form: 'Tablet', strength: '500mg', category: 'Analgesic', defaultFreq: '1-0-1', defaultDuration: '3 days', instructions: 'After meals' },
  { name: 'Paracetamol (Dolo 650)', form: 'Tablet', strength: '650mg', category: 'Analgesic / Antipyretic', defaultFreq: '1-0-1', defaultDuration: '3 days', instructions: 'After meals for fever/pain' },
  { name: 'Ibuprofen', form: 'Tablet', strength: '400mg', category: 'NSAID', defaultFreq: '1-0-1', defaultDuration: '3 days', instructions: 'After meals with water' },
  { name: 'Diclofenac Sodium', form: 'Tablet', strength: '50mg', category: 'NSAID', defaultFreq: '1-0-1', defaultDuration: '3 days', instructions: 'Take with food' },
  { name: 'Aceclofenac + Paracetamol', form: 'Tablet', strength: '100mg/325mg', category: 'NSAID Combo', defaultFreq: '1-0-1', defaultDuration: '5 days', instructions: 'After food' },
  { name: 'Tramadol', form: 'Capsule', strength: '50mg', category: 'Opioid Analgesic', defaultFreq: '0-0-1', defaultDuration: '3 days', instructions: 'Take at night if severe pain' },

  // Antibiotics & Antimicrobials
  { name: 'Amoxicillin', form: 'Capsule', strength: '500mg', category: 'Antibiotic', defaultFreq: '1-1-1', defaultDuration: '5 days', instructions: 'Complete full 5-day course' },
  { name: 'Amoxicillin + Clavulanic Acid (Augmentin)', form: 'Tablet', strength: '625mg', category: 'Antibiotic', defaultFreq: '1-0-1', defaultDuration: '5 days', instructions: 'Take at start of a meal' },
  { name: 'Azithromycin', form: 'Tablet', strength: '500mg', category: 'Macrolide Antibiotic', defaultFreq: '1-0-0', defaultDuration: '3 days', instructions: 'Take 1 hour before or 2 hours after food' },
  { name: 'Ciprofloxacin', form: 'Tablet', strength: '500mg', category: 'Fluoroquinolone', defaultFreq: '1-0-1', defaultDuration: '5 days', instructions: 'Drink plenty of fluids' },
  { name: 'Cefixime', form: 'Tablet', strength: '200mg', category: 'Cephalosporin Antibiotic', defaultFreq: '1-0-1', defaultDuration: '5 days', instructions: 'Take after food' },
  { name: 'Metronidazole', form: 'Tablet', strength: '400mg', category: 'Antiprotozoal / Antibacterial', defaultFreq: '1-0-1', defaultDuration: '5 days', instructions: 'Avoid alcohol during treatment' },
  { name: 'Doxycycline', form: 'Capsule', strength: '100mg', category: 'Tetracycline Antibiotic', defaultFreq: '1-0-1', defaultDuration: '7 days', instructions: 'Take with full glass of water, stay upright' },

  // Gastrointestinal & Antacids
  { name: 'Pantoprazole', form: 'Tablet', strength: '40mg', category: 'Proton Pump Inhibitor', defaultFreq: '1-0-0', defaultDuration: '14 days', instructions: 'Take on empty stomach 30 mins before breakfast' },
  { name: 'Omeprazole', form: 'Capsule', strength: '20mg', category: 'Proton Pump Inhibitor', defaultFreq: '1-0-0', defaultDuration: '14 days', instructions: 'Take on empty stomach 30 mins before food' },
  { name: 'Rabeprazole + Domperidone', form: 'Capsule', strength: '20mg/30mg', category: 'Antacid + Prokinetic', defaultFreq: '1-0-0', defaultDuration: '7 days', instructions: 'Empty stomach in morning' },
  { name: 'Ranitidine', form: 'Tablet', strength: '150mg', category: 'H2 Blocker', defaultFreq: '1-0-1', defaultDuration: '7 days', instructions: 'Before meals' },
  { name: 'Ondansetron', form: 'Tablet', strength: '4mg', category: 'Antiemetic', defaultFreq: '1-0-1', defaultDuration: '3 days', instructions: 'Take for nausea or vomiting' },
  { name: 'Oral Rehydration Salts (ORS)', form: 'Sachet', strength: '21.8g', category: 'Electrolyte Replenisher', defaultFreq: 'As needed', defaultDuration: '2 days', instructions: 'Dissolve 1 sachet in 1 liter clean water' },

  // Antihistamines & Respiratory
  { name: 'Cetirizine', form: 'Tablet', strength: '10mg', category: 'Antihistamine', defaultFreq: '0-0-1', defaultDuration: '5 days', instructions: 'Take at night; may cause mild drowsiness' },
  { name: 'Levocetirizine', form: 'Tablet', strength: '5mg', category: 'Antihistamine', defaultFreq: '0-0-1', defaultDuration: '5 days', instructions: 'Take at bedtime' },
  { name: 'Montelukast + Levocetirizine', form: 'Tablet', strength: '10mg/5mg', category: 'Antiallergic', defaultFreq: '0-0-1', defaultDuration: '10 days', instructions: 'Take once daily at bedtime' },
  { name: 'Dextromethorphan + Chlorpheniramine', form: 'Syrup', strength: '100ml', category: 'Cough Suppressant', defaultFreq: '10ml TDS', defaultDuration: '5 days', instructions: 'Take after food' },
  { name: 'Salbutamol Inhaler', form: 'Inhaler', strength: '100mcg', category: 'Bronchodilator', defaultFreq: '2 puffs PRN', defaultDuration: 'As needed', instructions: 'Use when feeling breathless or wheezing' },
  { name: 'Budesonide Inhaler', form: 'Inhaler', strength: '200mcg', category: 'Corticosteroid Inhaler', defaultFreq: '1 puff BD', defaultDuration: '30 days', instructions: 'Rinse mouth with water after inhaling' },

  // Cardiovascular & Hypertension
  { name: 'Amlodipine', form: 'Tablet', strength: '5mg', category: 'Calcium Channel Blocker', defaultFreq: '1-0-0', defaultDuration: '30 days', instructions: 'Take in the morning with or without food' },
  { name: 'Telmisartan', form: 'Tablet', strength: '40mg', category: 'ARB (Antihypertensive)', defaultFreq: '1-0-0', defaultDuration: '30 days', instructions: 'Take once daily at consistent time' },
  { name: 'Losartan Potassium', form: 'Tablet', strength: '50mg', category: 'ARB', defaultFreq: '1-0-0', defaultDuration: '30 days', instructions: 'Take once daily' },
  { name: 'Atenolol', form: 'Tablet', strength: '50mg', category: 'Beta Blocker', defaultFreq: '1-0-0', defaultDuration: '30 days', instructions: 'Take in morning' },
  { name: 'Atorvastatin', form: 'Tablet', strength: '10mg', category: 'Lipid-lowering Statin', defaultFreq: '0-0-1', defaultDuration: '30 days', instructions: 'Take at night' },
  { name: 'Rosuvastatin', form: 'Tablet', strength: '10mg', category: 'Lipid-lowering Statin', defaultFreq: '0-0-1', defaultDuration: '30 days', instructions: 'Take at night' },
  { name: 'Aspirin (Ecosprin)', form: 'Tablet', strength: '75mg', category: 'Antiplatelet', defaultFreq: '1-0-0', defaultDuration: '30 days', instructions: 'Take after principal meal' },
  { name: 'Clopidogrel', form: 'Tablet', strength: '75mg', category: 'Antiplatelet', defaultFreq: '1-0-0', defaultDuration: '30 days', instructions: 'Take once daily' },

  // Endocrine & Diabetes
  { name: 'Metformin Hydrochloride', form: 'Tablet', strength: '500mg', category: 'Biguanide (Antidiabetic)', defaultFreq: '1-0-1', defaultDuration: '30 days', instructions: 'Take with or immediately after meals' },
  { name: 'Glimepiride', form: 'Tablet', strength: '1mg', category: 'Sulfonylurea', defaultFreq: '1-0-0', defaultDuration: '30 days', instructions: 'Take immediately before breakfast' },
  { name: 'Vildagliptin', form: 'Tablet', strength: '50mg', category: 'DPP-4 Inhibitor', defaultFreq: '1-0-1', defaultDuration: '30 days', instructions: 'Take with or without food' },
  { name: 'Levothyroxine', form: 'Tablet', strength: '50mcg', category: 'Thyroid Hormone', defaultFreq: '1-0-0', defaultDuration: '30 days', instructions: 'Take strictly on empty stomach with water 45 mins before tea/breakfast' },

  // Vitamins & Supplements
  { name: 'Vitamin D3 (Cholecalciferol)', form: 'Capsule', strength: '60000 IU', category: 'Vitamin', defaultFreq: 'Once weekly', defaultDuration: '8 weeks', instructions: 'Take with milk after a meal' },
  { name: 'Vitamin B-Complex + B12 (Neurobion)', form: 'Tablet', strength: 'Standard', category: 'Vitamin Supplement', defaultFreq: '1-0-0', defaultDuration: '30 days', instructions: 'Take after lunch' },
  { name: 'Calcium Carbonate + Vitamin D3', form: 'Tablet', strength: '500mg/250IU', category: 'Mineral Supplement', defaultFreq: '0-0-1', defaultDuration: '30 days', instructions: 'Take after dinner' },
  { name: 'Ferrous Ascorbate + Folic Acid', form: 'Tablet', strength: '100mg/1.5mg', category: 'Iron Supplement', defaultFreq: '1-0-0', defaultDuration: '30 days', instructions: 'Do not take with tea or coffee' },

  // Dermatology Topical
  { name: 'Clotrimazole Cream', form: 'Ointment', strength: '1%', category: 'Antifungal', defaultFreq: 'Apply BD', defaultDuration: '14 days', instructions: 'Apply thin layer to clean, dry affected area' },
  { name: 'Betamethasone Dipropionate Cream', form: 'Cream', strength: '0.05%', category: 'Topical Corticosteroid', defaultFreq: 'Apply BD', defaultDuration: '7 days', instructions: 'Apply sparingly to affected skin' },
  { name: 'Mupirocin Ointment', form: 'Ointment', strength: '2%', category: 'Topical Antibacterial', defaultFreq: 'Apply TDS', defaultDuration: '5 days', instructions: 'Apply to superficial skin lesion' },
];

const LAB_TESTS_CATALOG = [
  // Hematology & Blood Routine
  { name: 'Complete Blood Count (CBC) with ESR', category: 'Hematology', description: 'Measures WBC, RBC, Hemoglobin, Platelets, and ESR for infection or anemia' },
  { name: 'Hemoglobin (Hb)', category: 'Hematology', description: 'Evaluates red blood cell count and anemia' },
  { name: 'Blood Group & Rh Typing', category: 'Hematology', description: 'Determines ABO blood group and Rh factor' },
  { name: 'Prothrombin Time (PT / INR)', category: 'Coagulation', description: 'Evaluates blood clotting time for anticoagulation therapy' },

  // Biochemistry & Organ Function
  { name: 'Liver Function Test (LFT)', category: 'Biochemistry', description: 'Bilirubin, SGOT, SGPT, Alkaline Phosphatase, Protein, Albumin' },
  { name: 'Kidney Function Test (KFT / RFT)', category: 'Biochemistry', description: 'Serum Creatinine, Blood Urea, BUN, Uric Acid' },
  { name: 'Lipid Profile (Cholesterol, HDL, LDL, Triglycerides)', category: 'Biochemistry', description: 'Comprehensive cardiovascular lipid health assessment' },
  { name: 'Serum Electrolytes (Na+, K+, Cl-)', category: 'Biochemistry', description: 'Sodium, Potassium, and Chloride levels' },
  { name: 'Serum Uric Acid', category: 'Biochemistry', description: 'Screening for gout and hyperuricemia' },
  { name: 'Serum Calcium', category: 'Biochemistry', description: 'Bone and parathyroid health evaluation' },

  // Diabetes & Endocrine
  { name: 'Fasting Blood Sugar (FBS)', category: 'Endocrine', description: 'Measures fasting plasma glucose (8-10 hrs fasting required)' },
  { name: 'Post-Prandial Blood Sugar (PPBS)', category: 'Endocrine', description: 'Measures blood glucose 2 hours after a meal' },
  { name: 'HbA1c (Glycated Hemoglobin)', category: 'Endocrine', description: 'Average blood sugar control over the past 3 months' },
  { name: 'Thyroid Profile (T3, T4, TSH)', category: 'Endocrine', description: 'Evaluates thyroid gland function' },
  { name: 'Vitamin D3 (25-Hydroxy)', category: 'Endocrine', description: 'Evaluates vitamin D deficiency and bone mineral density' },
  { name: 'Vitamin B12 (Cyanocobalamin)', category: 'Endocrine', description: 'Evaluates B12 levels for neuropathy and anemia' },

  // Urine & Stool
  { name: 'Urine Routine & Microscopic Examination', category: 'Clinical Pathology', description: 'Detects UTI, protein, sugar, pus cells, and crystals' },
  { name: 'Urine Culture & Sensitivity', category: 'Microbiology', description: 'Identifies bacterial urinary infection and antibiotic sensitivity' },
  { name: 'Stool Routine & Occult Blood', category: 'Clinical Pathology', description: 'Screens for gastrointestinal bleeding and parasitic infections' },

  // Cardiology Investigations
  { name: '12-Lead Electrocardiogram (ECG)', category: 'Cardiology', description: 'Records electrical heart activity to detect arrhythmia or ischemia' },
  { name: '2D Echocardiography with Color Doppler', category: 'Cardiology', description: 'Ultrasound imaging of heart chambers, valves, and ejection fraction' },
  { name: 'Treadmill Stress Test (TMT)', category: 'Cardiology', description: 'Evaluates heart function under exercise stress' },
  { name: 'Troponin-I (Quantitative)', category: 'Cardiology', description: 'Rapid cardiac marker test for acute myocardial infarction' },

  // Radiology & Imaging
  { name: 'Chest X-Ray (PA View)', category: 'Radiology', description: 'Evaluates lungs, airways, heart silhouette, and chest wall' },
  { name: 'X-Ray Knee Joint (AP & Lateral Views)', category: 'Radiology', description: 'Evaluates knee joint space, arthritis, or bony injury' },
  { name: 'X-Ray Lumbo-Sacral (LS) Spine (AP & Lat)', category: 'Radiology', description: 'Evaluates lower spine, disc space, and vertebrae alignment' },
  { name: 'Ultrasound (USG) Whole Abdomen & Pelvis', category: 'Radiology', description: 'Scans liver, gallbladder, kidneys, spleen, and bladder' },
  { name: 'MRI Brain (Plain / Contrast)', category: 'Radiology', description: 'Detailed neuroimaging for headaches, seizures, or stroke' },
  { name: 'MRI Lumbar Spine', category: 'Radiology', description: 'High-resolution imaging for disc herniation and nerve compression' },
  { name: 'CT Scan Brain (NCCT)', category: 'Radiology', description: 'Rapid computed tomography for trauma, stroke, or hemorrhage' },
];

class MedicalCatalogService {
  searchMedicines(query = '', limit = 10) {
    const clean = query.trim().toLowerCase();
    if (!clean) {
      return MEDICINES_CATALOG.slice(0, limit);
    }
    const matches = MEDICINES_CATALOG.filter(
      (m) =>
        m.name.toLowerCase().includes(clean) ||
        m.category.toLowerCase().includes(clean) ||
        m.form.toLowerCase().includes(clean)
    );
    return matches.slice(0, limit);
  }

  searchLabTests(query = '', limit = 10) {
    const clean = query.trim().toLowerCase();
    if (!clean) {
      return LAB_TESTS_CATALOG.slice(0, limit);
    }
    const matches = LAB_TESTS_CATALOG.filter(
      (t) =>
        t.name.toLowerCase().includes(clean) ||
        t.category.toLowerCase().includes(clean) ||
        t.description.toLowerCase().includes(clean)
    );
    return matches.slice(0, limit);
  }

  getAllMedicines() {
    return MEDICINES_CATALOG;
  }

  getAllLabTests() {
    return LAB_TESTS_CATALOG;
  }
}

module.exports = new MedicalCatalogService();
