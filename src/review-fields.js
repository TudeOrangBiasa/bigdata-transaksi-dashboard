// Skema field turunan review yang dipakai bersama oleh CRUD dan import CSV.

import { analyzeSentiment } from "./sentiment.js";

export function parseBadReasons(value) {
  let parts = [];
  if (Array.isArray(value)) parts = value;
  else if (typeof value === "string") parts = value.split(",");
  const cleaned = parts
    .map((s) => String(s || "").replace(/^Kendala:\s*/i, "").trim())
    .filter(Boolean);
  return [...new Set(cleaned)];
}

export function parseReviewDate(value) {
  if (value === null || value === undefined || value === "") return { ok: true, value: null };
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? { ok: false } : { ok: true, value };
  }
  if (typeof value === "number" || /^\d+$/.test(String(value).trim())) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return { ok: false };
    const date = n > 1e12 ? new Date(n) : new Date(n * 1000);
    return Number.isNaN(date.getTime()) ? { ok: false } : { ok: true, value: date };
  }
  const text = String(value).trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text)
    ? new Date(`${text}T00:00:00.000Z`)
    : new Date(text);
  return Number.isNaN(date.getTime()) ? { ok: false } : { ok: true, value: date };
}

export function parseBoolean(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  const t = String(value ?? "").trim().toLowerCase();
  return ["1", "true", "ya", "yes", "y"].includes(t);
}

export function buildReviewFields({ rating, message, badReasons = [], hasSellerResponse = false, reviewLike = 0 }) {
  const text = String(message ?? "").trim();
  const sentiment = analyzeSentiment(text);
  return {
    message: text || null,
    hasText: text.length > 0,
    rating,
    hasSellerResponse: Boolean(hasSellerResponse),
    badReasons: rating <= 2 ? parseBadReasons(badReasons) : [],
    sentimentScore: sentiment.score,
    sentimentLabel: sentiment.label,
    posHits: sentiment.posHits,
    negHits: sentiment.negHits,
    reviewLike: Number.isFinite(Number(reviewLike)) && Number(reviewLike) > 0 ? Math.floor(Number(reviewLike)) : 0,
  };
}

export function buildReviewDocument({ product, input, fields }) {
  return {
    reviewId: String(input.reviewId),
    productId: product.productId,
    productName: product.name,
    category: product.category,
    subcategory: product.subcategory ?? null,
    shopId: product.shopId ?? null,
    variantName: input.variantName ?? null,
    reviewDate: input.reviewDate ?? null,
    priceIdr: product.priceIdr ?? null,
    ...fields,
  };
}
