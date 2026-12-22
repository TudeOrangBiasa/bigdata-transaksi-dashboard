// Inferensi model sentimen ML (TF-IDF + Logistic Regression) yang dilatih
// oleh ml/train_sentiment.py. Model ini hanya menghasilkan insight yang
// perlu dicek pemilik toko; label leksikon di database tidak ditimpa.
//
// Artefak model dibaca sekali dari ml/sentiment-model.json. Jika berkas
// tidak ada, fungsi mengembalikan null sehingga fitur lain tetap jalan.

import fs from "node:fs";

const MODEL_PATH = new URL("../ml/sentiment-model.json", import.meta.url);
const METRICS_PATH = new URL("../ml/metrics.json", import.meta.url);

let cachedModel = null;
let loadAttempted = false;
let cachedMetrics = null;

function loadModel() {
  if (loadAttempted) return cachedModel;
  loadAttempted = true;
  try {
    const raw = JSON.parse(fs.readFileSync(MODEL_PATH, "utf8"));
    if (!raw || !raw.vocab || !Array.isArray(raw.idf) || !Array.isArray(raw.coef)) {
      cachedModel = null;
      return null;
    }
    const indexToToken = new Map();
    for (const [term, idx] of Object.entries(raw.vocab)) indexToToken.set(idx, term);
    cachedModel = {
      ...raw,
      vocab: raw.vocab,
      indexToToken,
    };
  } catch {
    cachedModel = null;
  }
  return cachedModel;
}

export function mlAvailable() {
  return loadModel() !== null;
}

export function getMlMetrics() {
  if (cachedMetrics) return cachedMetrics;
  try {
    cachedMetrics = JSON.parse(fs.readFileSync(METRICS_PATH, "utf8"));
  } catch {
    cachedMetrics = null;
  }
  return cachedMetrics;
}

export function getMlInfo() {
  const model = loadModel();
  if (!model) return { available: false };
  return {
    available: true,
    version: model.version,
    createdAt: model.createdAt,
    labels: model.labels,
    metrics: getMlMetrics(),
  };
}

// Tokenisasi meniru TfidfVectorizer(lowercase=True, token_pattern=r"(?u)\b\w\w+\b").
function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .match(/[\p{L}\p{N}_]{2,}/gu) || [];
}

function buildTerms(tokens) {
  const terms = [];
  for (let i = 0; i < tokens.length; i++) {
    terms.push(tokens[i]);
    if (i + 1 < tokens.length) terms.push(tokens[i] + " " + tokens[i + 1]);
  }
  return terms;
}

export function predictSentiment(text) {
  const model = loadModel();
  if (!model) return null;
  const tokens = tokenize(text);
  if (tokens.length === 0) return null;

  const counts = new Map();
  for (const term of buildTerms(tokens)) {
    const idx = model.vocab[term];
    if (idx === undefined) continue;
    counts.set(idx, (counts.get(idx) || 0) + 1);
  }
  if (counts.size === 0) return null;

  let normSq = 0;
  const weights = [];
  for (const [idx, count] of counts) {
    const tf = 1 + Math.log(count);
    const value = tf * model.idf[idx];
    weights.push([idx, value]);
    normSq += value * value;
  }
  const norm = Math.sqrt(normSq) || 1;

  let decision = model.intercept;
  const contributions = [];
  for (const [idx, value] of weights) {
    const normalized = value / norm;
    const contribution = model.coef[idx] * normalized;
    decision += contribution;
    contributions.push({ idx, contribution });
  }

  const probability = 1 / (1 + Math.exp(-decision));
  const label = probability >= 0.5 ? "positif" : "negatif";
  const confidence = probability >= 0.5 ? probability : 1 - probability;
  // Alasan singkat: token yang paling mendorong label prediksi.
  const direction = label === "positif" ? 1 : -1;
  const top = contributions
    .filter((c) => c.contribution * direction > 0)
    .sort((a, b) => b.contribution * direction - a.contribution * direction)
    .slice(0, 3);
  const reasons = top.map((c) => ({
    term: model.indexToToken.get(c.idx) || String(c.idx),
    contribution: Math.round(c.contribution * 1000) / 1000,
  }));

  return {
    label,
    confidence: Math.round(confidence * 1000) / 1000,
    modelVersion: model.version,
    reasons,
  };
}
