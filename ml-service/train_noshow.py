"""Fit an attendance model from the public Kaggle Medical Appointment No Shows archive."""
import argparse
import csv
import io
import json
import math
import random
import zipfile
from collections import Counter
from datetime import date
from pathlib import Path

def features(lead, weekday, missed):
    return [1, math.log1p(min(max(lead, 0), 365)), min(max(missed, 0), 5)] + [
        int(weekday == day) for day in range(1, 7)
    ]

def probability(weights, values):
    return 1 / (1 + math.exp(-sum(w * v for w, v in zip(weights, values))))

def fit(archive):
    with zipfile.ZipFile(archive) as zipped:
        with zipped.open("KaggleV2-May-2016.csv") as stream:
            rows = list(csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig")))
    rows.sort(key=lambda row: row["AppointmentDay"])
    history, pending = Counter(), Counter()
    observations = []
    previous_day = None
    for row in rows:
        visit = date.fromisoformat(row["AppointmentDay"][:10])
        if visit != previous_day:
            history.update(pending)
            pending.clear()
            previous_day = visit
        lead = (visit - date.fromisoformat(row["ScheduledDay"][:10])).days
        if lead < 0:
            continue
        patient = row["PatientId"]
        missed = int(row["No-show"] == "Yes")
        observations.append((visit.isoformat(), features(lead, (visit.weekday()+1)%7, history[patient]), missed))
        pending[patient] += missed
    split = observations[int(len(observations)*0.8)][0]
    training = [row for row in observations if row[0] < split]
    holdout = [row for row in observations if row[0] >= split]
    weights = [0.0]*9
    rng = random.Random(42)
    for epoch in range(12):
        rng.shuffle(training)
        rate = 0.015 / (1 + epoch)
        for _, values, target in training:
            error = target - probability(weights, values)
            for i, v in enumerate(values):
                weights[i] += rate * error * v
    base = sum(row[2] for row in training)/len(training)
    brier = sum((probability(weights, v)-target)**2 for _, v, target in holdout)/len(holdout)
    baseline = sum((base-target)**2 for _, _, target in holdout)/len(holdout)
    return {"source": "joniarroba/noshowappointments", "weights": weights, "training_rows": len(training),
            "holdout_rows": len(holdout), "holdout_start": split, "brier": brier, "baseline_brier": baseline}

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("archive")
    args = parser.parse_args()
    result = fit(args.archive)
    Path(__file__).with_name("noshow_model.json").write_text(json.dumps(result, indent=2)+"\n", encoding="utf-8")
    print(json.dumps({k:v for k,v in result.items() if k != "weights"}))
