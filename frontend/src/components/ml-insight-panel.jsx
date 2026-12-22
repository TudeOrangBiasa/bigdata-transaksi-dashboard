import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { apiFetchJson, fieldErrorText } from "@/lib/api";

export function MlInsightPanel() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetchJson("/api/ml/insights?limit=5");
      setData(res);
    } catch (err) {
      setError(fieldErrorText(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function decide(item, decision, correctedLabel) {
    setBusyId(item.reviewId);
    try {
      const body = { decision };
      if (correctedLabel) body.correctedLabel = correctedLabel;
      await apiFetchJson("/api/ml/insights/" + encodeURIComponent(item.reviewId) + "/decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      toast.success("Keputusan disimpan untuk dicek ulang nanti.");
      await load();
    } catch (err) {
      toast.error(fieldErrorText(err));
    } finally {
      setBusyId("");
    }
  }

  if (loading && !data) {
    return (
      <Card className="rounded-lg shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Insight ML untuk Dicek Owner</CardTitle>
          <CardDescription>Memuat saran model...</CardDescription>
        </CardHeader>
        <CardContent><Skeleton className="h-24 w-full" /></CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="rounded-lg shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Insight ML untuk Dicek Owner</CardTitle>
          <CardDescription>{error}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!data?.available) {
    return (
      <Card className="rounded-lg shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Insight ML untuk Dicek Owner</CardTitle>
          <CardDescription>Model ML belum tersedia di server.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const metrics = data.model?.metrics?.model;
  const items = data.items || [];

  return (
    <Card className="rounded-lg shadow-none">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">Insight ML untuk Dicek Owner</CardTitle>
            <CardDescription>
              Saran untuk ulasan yang tidak tertangkap leksikon. Bukan keputusan final; owner memilih setuju, koreksi, atau abaikan.
            </CardDescription>
          </div>
          <Badge variant="outline" className="font-normal whitespace-normal text-left">
            {data.model?.version}
            {metrics ? ` · macro F1 ${metrics.macroF1}` : ""}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Tidak ada saran ML yang menunggu dicek.</p>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => {
              const opposite = item.mlLabel === "positif" ? "negatif" : "positif";
              const disabled = busyId === item.reviewId;
              return (
                <li key={item.reviewId} data-review-id={item.reviewId} className="rounded-lg border border-border p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="outline">★ {item.rating}</Badge>
                    <span className="truncate">{item.productName || "Produk " + item.productId}</span>
                    <span>· leksikon: {item.lexiconLabel}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm">{item.message}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="outline" className={item.mlLabel === "positif" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-rose-200 bg-rose-50 text-rose-700"}>
                      ML: {item.mlLabel} {Math.round((item.mlConfidence || 0) * 100)}%
                    </Badge>
                    {Array.isArray(item.mlReasons) && item.mlReasons.map((r) => (
                      <span key={r.term} className="rounded bg-muted px-1.5 py-0.5 text-muted-foreground">
                        {r.term}
                      </span>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button type="button" size="sm" disabled={disabled} onClick={() => decide(item, "disetujui")}>
                      Setujui
                    </Button>
                    <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => decide(item, "dikoreksi", opposite)}>
                      Koreksi ke {opposite}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={() => decide(item, "diabaikan")}>
                      Abaikan
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
