#!/usr/bin/env python3
"""
Latih model sentimen ringan (TF-IDF + Logistic Regression) dari sampel review.

Label latih memakai bintang sebagai weak label: rating 1-2 negatif, 4-5
positif. Model ini bukan pengganti leksikon; ia hanya menghasilkan insight
yang perlu dicek pemilik toko. Artefak yang dihasilkan:
  - ml/sentiment-model.json  (vocab, idf, koefisien, intercept, metadata)
  - ml/metrics.json          (metrik evaluasi test set + baseline leksikon)

Pakai:
  /tmp/mlvenv/bin/python ml/train_sentiment.py <samples.jsonl>
"""

from __future__ import annotations

import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, f1_score
from sklearn.model_selection import train_test_split

BASE = Path(__file__).resolve().parent
MODEL_PATH = BASE / "sentiment-model.json"
METRICS_PATH = BASE / "metrics.json"
MODEL_VERSION = "tfidf-logreg-v1-2026-12-22"


def baseline_pred(record: dict) -> str:
    """Baseline leksikon: label negatif jika leksikon menandai negatif."""
    return "negatif" if record.get("lexiconLabel") == "negatif" else "positif"


def main() -> int:
    src = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/ml-review-samples.jsonl")
    rows = []
    with src.open(encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            r = json.loads(line)
            text = (r.get("text") or "").strip()
            rating = r.get("rating")
            if not text or rating is None:
                continue
            label = "negatif" if float(rating) <= 2 else "positif" if float(rating) >= 4 else None
            if label is None:
                continue
            rows.append({"text": text, "label": label, "lexiconLabel": r.get("lexiconLabel")})

    if len(rows) < 1000:
        print(f"Sampel terlalu sedikit: {len(rows)}")
        return 1

    texts = [r["text"] for r in rows]
    labels = [r["label"] for r in rows]
    x_train, x_test, y_train, y_test, rec_train, rec_test = train_test_split(
        texts, labels, rows, test_size=0.2, random_state=42, stratify=labels
    )

    vectorizer = TfidfVectorizer(
        lowercase=True,
        token_pattern=r"(?u)\b\w\w+\b",
        ngram_range=(1, 2),
        min_df=2,
        max_features=20000,
        sublinear_tf=True,
        strip_accents=None,
    )
    x_train_vec = vectorizer.fit_transform(x_train)
    x_test_vec = vectorizer.transform(x_test)

    clf = LogisticRegression(C=4.0, max_iter=1000, class_weight="balanced", solver="liblinear")
    clf.fit(x_train_vec, y_train)
    pred = clf.predict(x_test_vec)
    proba = clf.predict_proba(x_test_vec)

    classes = list(clf.classes_)
    positive_index = classes.index("positif")
    accuracy = float(accuracy_score(y_test, pred))
    macro_f1 = float(f1_score(y_test, pred, average="macro"))
    report = classification_report(y_test, pred, output_dict=True, zero_division=0)
    baseline_preds = [baseline_pred(r) for r in rec_test]
    baseline_acc = float(accuracy_score(y_test, baseline_preds))
    baseline_f1 = float(f1_score(y_test, baseline_preds, average="macro"))

    vocab = vectorizer.vocabulary_
    feature_names = vectorizer.get_feature_names_out()
    idf = [round(float(v), 6) for v in vectorizer.idf_]
    coef = [round(float(v), 6) for v in clf.coef_[0]]
    intercept = round(float(clf.intercept_[0]), 6)

    # coef_ adalah koefisien untuk classes_[1]. Pastikan kelas positif adalah
    # kelas ke-1; jika tidak, balik tanda.
    if classes[1] != "positif":
        coef = [-c for c in coef]
        intercept = -intercept

    payload = {
        "version": MODEL_VERSION,
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "labels": ["negatif", "positif"],
        "threshold": 0.5,
        "tokenPattern": r"(?u)\b\w\w+\b",
        "ngramRange": [1, 2],
        "minDf": 2,
        "maxFeatures": 20000,
        "sublinearTf": True,
        "smoothIdf": True,
        "exportedFeatureNames": len(feature_names),
        "vocab": {str(tok): int(idx) for tok, idx in vocab.items()},
        "idf": idf,
        "coef": coef,
        "intercept": intercept,
    }
    MODEL_PATH.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    metrics = {
        "version": MODEL_VERSION,
        "trainedAt": payload["createdAt"],
        "source": str(src),
        "dataset": {
            "total": len(rows),
            "train": len(x_train),
            "test": len(x_test),
            "labelRule": "rating 1-2 negatif, 4-5 positif (weak label)",
        },
        "model": {
            "accuracy": round(accuracy, 4),
            "macroF1": round(macro_f1, 4),
            "perClass": {
                k: {
                    "precision": round(v["precision"], 4),
                    "recall": round(v["recall"], 4),
                    "f1": round(v["f1-score"], 4),
                    "support": int(v["support"]),
                }
                for k, v in report.items()
                if k in ("negatif", "positif")
            },
        },
        "baselineLeksikon": {
            "accuracy": round(baseline_acc, 4),
            "macroF1": round(baseline_f1, 4),
            "note": "leksikon dianggap menebak negatif hanya bila sentimentLabel=negatif, sisanya positif",
        },
        "disclaimer": "Insight ML adalah saran yang perlu dicek pemilik toko, bukan label final.",
    }
    METRICS_PATH.write_text(json.dumps(metrics, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(json.dumps(metrics, ensure_ascii=False, indent=2))
    print(f"Model: {MODEL_PATH} ({MODEL_PATH.stat().st_size:,} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
