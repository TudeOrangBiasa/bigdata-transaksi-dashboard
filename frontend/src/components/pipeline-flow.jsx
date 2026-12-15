import { useCallback, useMemo, useState } from "react";
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  BarChart3,
  Cpu,
  Database,
  FileJson,
  Filter,
  RotateCcw,
  Server,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { fmtFull } from "@/lib/format";

const TONE_CLASSES = {
  sky: "bg-sky-50 text-sky-700 border-sky-200",
  teal: "bg-teal-50 text-teal-700 border-teal-200",
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
  amber: "bg-amber-50 text-amber-700 border-amber-200",
  indigo: "bg-indigo-50 text-indigo-700 border-indigo-200",
  rose: "bg-rose-50 text-rose-700 border-rose-200",
};

const ICON_MAP = {
  file: FileJson,
  stream: Cpu,
  dedup: Filter,
  sentiment: Sparkles,
  db: Database,
  api: Server,
  ui: BarChart3,
};

function PipelineNode({ data, selected }) {
  const Icon = ICON_MAP[data.icon] || Cpu;
  const toneClass = TONE_CLASSES[data.tone] || TONE_CLASSES.teal;

  return (
    <div
      className={
        "w-56 rounded-lg border bg-card p-3 text-left shadow-xs transition-all duration-150 " +
        (selected ? "border-primary ring-2 ring-primary/20" : "border-border hover:border-primary/50")
      }
    >
      {data.hasTarget !== false && (
        <Handle type="target" position={Position.Left} className="!h-2.5 !w-2.5 !border-2 !border-card !bg-primary" />
      )}
      <div className="flex items-start gap-2.5">
        <span className={"flex h-8 w-8 shrink-0 items-center justify-center rounded-md border " + toneClass}>
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-foreground">{data.title}</p>
          <p className="truncate text-[11px] text-muted-foreground">{data.subtitle}</p>
        </div>
      </div>
      {data.metric && (
        <div className="mt-2.5 flex items-center justify-between border-t border-border pt-2">
          <span className="text-[11px] text-muted-foreground">{data.metricLabel}</span>
          <Badge variant="secondary" className="px-1.5 py-0 text-[11px] font-semibold tabular-nums">
            {data.metric}
          </Badge>
        </div>
      )}
      {data.hasSource !== false && (
        <Handle type="source" position={Position.Right} className="!h-2.5 !w-2.5 !border-2 !border-card !bg-primary" />
      )}
    </div>
  );
}

const NODE_TYPES = { pipeline: PipelineNode };

export function PipelineFlow({ health, summary }) {
  const productsCount = health?.products ? fmtFull.format(health.products) : "5.410";
  const reviewsCount = health?.reviews ? fmtFull.format(health.reviews) : "1.228.798";
  const classifiedCount = summary?.sentimentClassified
    ? fmtFull.format(summary.sentimentClassified)
    : "830.639";

  const initialNodes = useMemo(
    () => [
      {
        id: "source",
        type: "pipeline",
        position: { x: 20, y: 120 },
        data: {
          icon: "file",
          tone: "sky",
          title: "Dataset JSON Mentah",
          subtitle: "Kaggle Tokopedia 2025",
          metricLabel: "Ukuran",
          metric: "663 MB",
          hasTarget: false,
          detail: "Berkas tokopedia_products_with_review.json berisi 5.553 objek produk dan 1.346.623 entri review bersarang.",
          tech: "data/tokopedia_products_with_review.json",
        },
      },
      {
        id: "importer",
        type: "pipeline",
        position: { x: 290, y: 40 },
        data: {
          icon: "stream",
          tone: "teal",
          title: "Streaming Importer",
          subtitle: "Node.js + stream-json",
          metricLabel: "Mode",
          metric: "Batch 2.000",
          detail: "Membaca JSON per objek secara streaming tanpa memuat seluruh 663 MB ke RAM, menormalkan harga, kategori, dan waktu epoch.",
          tech: "src/import.js",
        },
      },
      {
        id: "dedup",
        type: "pipeline",
        position: { x: 290, y: 200 },
        data: {
          icon: "dedup",
          tone: "teal",
          title: "Deduplikasi & Leksikon",
          subtitle: "Filter ID & Sentimen",
          metricLabel: "Terklasifikasi",
          metric: classifiedCount,
          detail: "Membuang 117.825 review duplikat berdasarkan reviewId, lalu memberi skor dan label sentimen Bahasa Indonesia beserta penanganan negasi.",
          tech: "src/sentiment.js",
        },
      },
      {
        id: "mongodb",
        type: "pipeline",
        position: { x: 560, y: 120 },
        data: {
          icon: "db",
          tone: "amber",
          title: "MongoDB (tokopedia_review)",
          subtitle: "4 Koleksi + 6 Index",
          metricLabel: "Review unik",
          metric: reviewsCount,
          detail: `Menyimpan ${productsCount} produk (products), ${reviewsCount} ulasan (reviews), preset filter (saved_filters), dan catatan keputusan (annotations).`,
          tech: "sites-mongo-1 · ReplicaSet rs0",
        },
      },
      {
        id: "api",
        type: "pipeline",
        position: { x: 830, y: 120 },
        data: {
          icon: "api",
          tone: "indigo",
          title: "Express Aggregation API",
          subtitle: "Server-side Pipeline",
          metricLabel: "Endpoint",
          metric: "14 rute",
          detail: "Menghitung ringkasan, tren bulanan, penyebab keluhan, detail produk, ekspor CSV, serta CRUD preset dan anotasi langsung di MongoDB.",
          tech: "src/server.js · Port 4020",
        },
      },
      {
        id: "dashboard",
        type: "pipeline",
        position: { x: 1100, y: 120 },
        data: {
          icon: "ui",
          tone: "rose",
          title: "Dashboard React + Vite",
          subtitle: "shadcn/ui & Recharts",
          metricLabel: "Status",
          metric: "Live",
          hasSource: false,
          detail: "Menampilkan grafik dual-axis, diagram donat keluhan, tabel produk dengan modal review mentah, dan panel tindak lanjut owner.",
          tech: "frontend/src/App.jsx",
        },
      },
    ],
    [productsCount, reviewsCount, classifiedCount],
  );

  const initialEdges = useMemo(
    () => [
      { id: "e-src-imp", source: "source", target: "importer", animated: true, style: { stroke: "#0f766e", strokeWidth: 2 } },
      { id: "e-imp-dedup", source: "importer", target: "dedup", animated: true, style: { stroke: "#0f766e", strokeWidth: 2 } },
      { id: "e-dedup-db", source: "dedup", target: "mongodb", animated: true, style: { stroke: "#d97706", strokeWidth: 2 } },
      { id: "e-db-api", source: "mongodb", target: "api", animated: true, style: { stroke: "#4f46e5", strokeWidth: 2 } },
      { id: "e-api-ui", source: "api", target: "dashboard", animated: true, style: { stroke: "#be123c", strokeWidth: 2 } },
    ],
    [],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, , onEdgesChange] = useEdgesState(initialEdges);
  const [selectedNodeId, setSelectedNodeId] = useState("mongodb");

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || nodes[0],
    [nodes, selectedNodeId],
  );

  const handleReset = useCallback(() => {
    setNodes(initialNodes);
  }, [initialNodes, setNodes]);

  return (
    <div className="space-y-4">
      <Card className="rounded-lg shadow-none">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Alur Sistem &amp; Pipeline Big Data (React Flow)</CardTitle>
              <CardDescription>
                Geser node untuk eksplorasi, zoom/pan kanvas, atau klik salah satu node untuk melihat detail teknisnya
              </CardDescription>
            </div>
            <Button type="button" variant="outline" onClick={handleReset} className="h-9 gap-1.5 px-3 text-xs">
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Tata Letak
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="h-[420px] w-full overflow-hidden rounded-lg border border-border bg-muted/20">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={NODE_TYPES}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onNodeClick={(_evt, node) => setSelectedNodeId(node.id)}
              fitView
              fitViewOptions={{ padding: 0.2 }}
              proOptions={{ hideAttribution: true }}
            >
              <Background gap={16} size={1} color="#cbd5e1" />
              <Controls showInteractive={false} />
              <MiniMap
                nodeStrokeWidth={2}
                zoomable
                pannable
                className="!rounded-md !border !border-border !bg-card"
              />
            </ReactFlow>
          </div>
        </CardContent>
      </Card>

      {selectedNode && (
        <Card className="rounded-lg shadow-none">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold">
                Detail Node: {selectedNode.data.title}
              </CardTitle>
              <Badge variant="outline" className="font-mono text-xs">
                {selectedNode.data.tech}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {selectedNode.data.detail}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
