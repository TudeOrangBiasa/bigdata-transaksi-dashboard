#!/usr/bin/env python3
"""Verifikasi silang independen atas sumber JSON Tokopedia yang sama.

Script ini membaca berkas JSON array produk secara streaming memakai
json.JSONDecoder.raw_decode per objek produk. Seluruh array tidak
pernah dimuat ke memori sekaligus, jadi aman untuk berkas 663 MB
dengan 5.553 produk dan 1,3 juta review. Hasilnya dicetak sebagai
JSON ke stdout untuk dibandingkan dengan jawaban API dashboard.

Pakai:
  python3 scripts/verifikasi-python.py data/tokopedia_products_with_review.json
"""

import json
import sys
from collections import Counter
from datetime import datetime, timedelta, timezone

WIB = timezone(timedelta(hours=7))

CHUNK = 1048576


def iter_objects(path):
    decoder = json.JSONDecoder()
    buf = ""
    pos = 0
    eof = False
    with open(path, encoding="utf-8") as handle:
        def refill():
            nonlocal buf, pos, eof
            if pos > 65536:
                buf = buf[pos:]
                pos = 0
            chunk = handle.read(CHUNK)
            if chunk:
                buf += chunk
            else:
                eof = True

        refill()
        while pos < len(buf) and buf[pos] in " \t\r\n[":
            pos += 1
        while True:
            while pos < len(buf) and buf[pos] in " \t\r\n,":
                pos += 1
            if pos >= len(buf):
                if eof:
                    return
                refill()
                continue
            if buf[pos] == "]":
                return
            while True:
                try:
                    obj, end = decoder.raw_decode(buf, pos)
                    break
                except json.JSONDecodeError:
                    if eof:
                        raise
                    refill()
            pos = end
            yield obj


def parse_bad_reasons(text):
    cleaned = str(text or "")
    if cleaned.lower().startswith("kendala:"):
        cleaned = cleaned[len("kendala:"):]
    return [part.strip() for part in cleaned.split(",") if part.strip()]


def main():
    if len(sys.argv) < 2:
        print("Pakai: python3 verifikasi-python.py <path-berkas.json>", file=sys.stderr)
        sys.exit(2)
    path = sys.argv[1]

    products = 0
    total_reviews = 0
    with_text = 0
    rating_sum = 0
    low_rating = 0
    rating_dist = Counter()
    reviewed_products = set()
    catalog_product_ids = set()
    seen_review_ids = set()
    duplicate_reviews_skipped = 0
    per_category = {}
    bad_reasons = Counter()
    per_month = Counter()
    per_product = {}

    for doc in iter_objects(path):
        products += 1
        catalog_product_ids.add(doc.get("product_id"))
        category = str(doc.get("category") or "").split("|")[0].strip() or "lainnya"
        reviews = doc.get("reviews") or []
        cat = per_category.setdefault(
            category, {"reviews": 0, "ratingSum": 0, "lowRating": 0}
        )
        for rev in reviews:
            review_id = rev.get("review_id")
            if review_id is not None:
                review_id = str(review_id)
                if review_id in seen_review_ids:
                    duplicate_reviews_skipped += 1
                    continue
                seen_review_ids.add(review_id)
            total_reviews += 1
            reviewed_products.add(doc.get("product_id"))
            entry = per_product.setdefault(
                doc.get("product_id"), {"name": doc.get("name"), "reviews": 0}
            )
            entry["reviews"] += 1
            rating = rev.get("review_rating")
            try:
                rating_n = int(rating)
            except (TypeError, ValueError):
                continue
            rating_sum += rating_n
            rating_dist[str(rating_n)] += 1
            cat["reviews"] += 1
            cat["ratingSum"] += rating_n
            if str(rev.get("message") or "").strip():
                with_text += 1
            if rating_n <= 2:
                low_rating += 1
                cat["lowRating"] += 1
                for reason in parse_bad_reasons(rev.get("bad_rating_reason")):
                    bad_reasons[reason] += 1
            epoch = rev.get("review_time")
            try:
                moment = datetime.fromtimestamp(int(epoch), tz=WIB)
                per_month[moment.strftime("%Y-%m")] += 1
            except (TypeError, ValueError, OSError, OverflowError):
                pass

    peak_month = max(per_month, key=lambda m: per_month[m]) if per_month else None
    if per_product:
        top_id, top_entry = max(per_product.items(), key=lambda kv: kv[1]["reviews"])
        top_product = {
            "productId": top_id,
            "name": top_entry["name"],
            "reviews": top_entry["reviews"],
        }
    else:
        top_product = {"productId": None, "name": None, "reviews": 0}
    result = {
        "file": path,
        "sourceProductObjects": products,
        "products": len(catalog_product_ids),
        "totalReviews": total_reviews,
        "duplicateReviewsSkipped": duplicate_reviews_skipped,
        "reviewsWithText": with_text,
        "distinctProductsReviewed": len(reviewed_products),
        "avgRating": round(rating_sum / total_reviews, 2) if total_reviews else 0,
        "lowRatingReviews": low_rating,
        "ratingDist": dict(sorted(rating_dist.items())),
        "perCategory": {
            name: {
                "reviews": v["reviews"],
                "avgRating": round(v["ratingSum"] / v["reviews"], 2) if v["reviews"] else 0,
                "lowRating": v["lowRating"],
            }
            for name, v in sorted(per_category.items(), key=lambda kv: -kv[1]["reviews"])
        },
        "badReasonsTop": bad_reasons.most_common(10),
        "topProduct": top_product,
        "peakMonth": {
            "period": peak_month,
            "reviews": per_month[peak_month] if peak_month else 0,
        },
    }
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
