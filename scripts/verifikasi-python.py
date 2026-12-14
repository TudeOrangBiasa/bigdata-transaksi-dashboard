#!/usr/bin/env python3
"""Verifikasi silang independen atas sumber JSON yang sama dengan MongoDB.

Script ini membaca berkas JSON array secara streaming memakai
json.JSONDecoder.raw_decode per objek. Seluruh array tidak pernah
dimuat ke memori sekaligus, jadi aman untuk berkas 205 MB dengan
1.000.000 dokumen. Hasilnya dicetak sebagai JSON ke stdout.

Pakai:
  python3 scripts/verifikasi-python.py <path-berkas.json>
"""

import json
import sys

CHUNK = 262144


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
        # Lewati pembuka array dan whitespace awal.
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


def main():
    if len(sys.argv) < 2:
        print("Pakai: python3 verifikasi-python.py <path-berkas.json>", file=sys.stderr)
        sys.exit(2)
    path = sys.argv[1]

    count = 0
    total = 0.0
    per_category = {}
    per_customer = {}
    per_month = {}

    for doc in iter_objects(path):
        amount = float(doc["amount"])
        count += 1
        total += amount

        cat = per_category.setdefault(doc["category"], {"count": 0, "total": 0.0})
        cat["count"] += 1
        cat["total"] += amount

        cust = per_customer.setdefault(
            doc["customer_id"],
            {"customer_name": doc["customer_name"], "count": 0, "total": 0.0},
        )
        cust["count"] += 1
        cust["total"] += amount

        month = str(doc["date"])[:7]
        mon = per_month.setdefault(month, {"count": 0, "total": 0.0})
        mon["count"] += 1
        mon["total"] += amount

    top_id = max(per_customer, key=lambda cid: per_customer[cid]["total"])
    top = per_customer[top_id]
    peak_month = max(per_month, key=lambda m: per_month[m]["total"])

    result = {
        "file": path,
        "count": count,
        "totalRevenue": round(total, 2),
        "perCategory": {
            name: {
                "count": v["count"],
                "totalRevenue": round(v["total"], 2),
            }
            for name, v in sorted(per_category.items())
        },
        "uniqueCustomers": len(per_customer),
        "topCustomer": {
            "customerId": top_id,
            "customerName": top["customer_name"],
            "transactionCount": top["count"],
            "totalSpent": round(top["total"], 2),
        },
        "peakMonth": {
            "period": peak_month,
            "transactionCount": per_month[peak_month]["count"],
            "totalRevenue": round(per_month[peak_month]["total"], 2),
        },
    }
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
