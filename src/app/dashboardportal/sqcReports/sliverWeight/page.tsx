"use client";

import * as React from "react";
import {
  Box,
  Collapse,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";
import { Minus as MinusIcon, Plus as PlusIcon } from "lucide-react";
import { apiRoutesPortalMasters } from "@/utils/api";
import SqcReportShell from "../_shared/SqcReportShell";
import SqcEntryReportTabs from "../_shared/SqcEntryReportTabs";
import BreakerCardSqcPage from "@/app/dashboardportal/juteSQC/breakerCard/page";
import InterCardSqcPage from "@/app/dashboardportal/juteSQC/interCard/page";
import DrawheadSqcPage from "@/app/dashboardportal/juteSQC/drawhead/page";
import FinisherDrawingSqcPage from "@/app/dashboardportal/juteSQC/finDraw/page";
import SpreaderSqcPage from "@/app/dashboardportal/juteSQC/spreader/page";
import MorrahWeightQCPage from "@/app/dashboardportal/juteSQC/r-08-01/page";
import ReportTable, { type ReportColumn } from "../_shared/ReportTable";
import EditReadingPanel from "./_components/EditReadingPanel";
import type { SliverBlock, SliverReading } from "./types";
import { fmt, groupBy } from "../_shared/reportStats";
import { useSqcReportData, useSqcReportFilters } from "../_shared/useSqcReport";

type MorrahSheet = {
  morrah_wt_id: number;
  trolley_no: string | null;
  inspector_name: string | null;
  department: string | null;
  jute_quality: string | null;
  avg_mr_pct: number | null;
  weights: number[];
  calc_avg_weight: number | null;
  calc_max_weight: number | null;
  calc_min_weight: number | null;
  calc_cv_pct: number | null;
  count_lt: number | null;
  count_ok: number | null;
  count_hy: number | null;
};
type SliverReport = { blocks: SliverBlock[]; morrah: MorrahSheet[] };

/** Register layout: S/No | Wt in gm | converted Wt | MR % | Regain. */
function sliverColumns(b: SliverBlock): ReportColumn<SliverReading>[] {
  return [
    { label: "Sl No", render: (r) => r.sl_no },
    ...(b.gm_label ? [{ label: b.gm_label, render: (r: SliverReading) => fmt(r.gm, 0) }] : []),
    { label: b.wt_label ?? "Wt (lbs/100 yds)", render: (r) => fmt(r.wt) },
    { label: "MR %", render: (r) => fmt(r.mr_pct, 1) },
    { label: "Regain Wt (lbs)", render: (r) => fmt(r.regain_wt) },
  ];
}

/** One machine's readings as entered (register layout) — the drill-down body. */
function SliverReadings({ b }: { b: SliverBlock }) {
  return (
    <Box sx={{ py: 1 }}>
      <ReportTable columns={sliverColumns(b)} rows={b.readings} />
      <Typography variant="caption" color="text.secondary">
        Std MR {fmt(b.std_mr_pct, 0)} %
      </Typography>
    </Box>
  );
}

const machineLabel = (b: SliverBlock) =>
  `${b.section ? `${b.section} ` : ""}M/C ${b.mech_code ?? b.machine_name ?? "-"}`;

/**
 * One stage as a drill-down table: each machine shows its Avg line first; the + button
 * opens the individual readings exactly as they were entered.
 */
function SliverStageTable({
  blocks,
  coId,
  branchId,
  onSaved,
}: {
  blocks: SliverBlock[];
  coId: string;
  branchId: number;
  onSaved: () => void;
}) {
  const [open, setOpen] = React.useState<Set<number>>(() => new Set());
  const allOpen = open.size === blocks.length && blocks.length > 0;
  const toggle = (i: number) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  const toggleAll = () => setOpen(allOpen ? new Set() : new Set(blocks.map((_, i) => i)));

  const hasGm = blocks.some((b) => b.gm_label);
  const gmLabel = blocks.find((b) => b.gm_label)?.gm_label ?? "Wt (gm)";
  const wtLabel = blocks[0]?.wt_label ?? "Wt (lbs/100 yds)";
  const colCount = hasGm ? 9 : 8;

  return (
    <Box sx={{ overflowX: "auto", maxWidth: "100%" }}>
      <Table
        size="small"
        sx={{
          "& td, & th": {
            border: 1,
            borderColor: "divider",
            py: 0.5,
            px: 1,
            whiteSpace: "nowrap",
            textAlign: "center",
          },
        }}
      >
        <TableHead>
          <TableRow sx={{ "& th": { fontWeight: 700, bgcolor: "action.hover" } }}>
            <TableCell sx={{ width: 44 }}>
              <Tooltip title={allOpen ? "Collapse all" : "Expand all"}>
                <IconButton size="small" onClick={toggleAll} aria-label={allOpen ? "Collapse all" : "Expand all"}>
                  {allOpen ? <MinusIcon size={16} /> : <PlusIcon size={16} />}
                </IconButton>
              </Tooltip>
            </TableCell>
            <TableCell>Machine</TableCell>
            <TableCell>Quality</TableCell>
            <TableCell>Spell</TableCell>
            {hasGm && <TableCell>Avg {gmLabel}</TableCell>}
            <TableCell>Avg {wtLabel}</TableCell>
            <TableCell>Avg MR %</TableCell>
            <TableCell>Avg Regain (lbs)</TableCell>
            <TableCell>CV %</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {blocks.map((b, i) => {
            const isOpen = open.has(i);
            return (
              <React.Fragment key={i}>
                <TableRow hover sx={{ cursor: "pointer" }} onClick={() => toggle(i)}>
                  <TableCell>
                    <IconButton
                      size="small"
                      aria-label={isOpen ? "Hide readings" : "Show / edit readings"}
                      aria-expanded={isOpen}
                    >
                      {isOpen ? <MinusIcon size={16} /> : <PlusIcon size={16} />}
                    </IconButton>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>{machineLabel(b)}</TableCell>
                  <TableCell>{b.quality ?? "—"}</TableCell>
                  <TableCell>{b.spell_code ?? "—"}</TableCell>
                  {hasGm && <TableCell>{fmt(b.avg_gm)}</TableCell>}
                  <TableCell>{fmt(b.avg_wt)}</TableCell>
                  <TableCell>{fmt(b.avg_mr_pct, 2)} %</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>{fmt(b.avg_regain_wt)}</TableCell>
                  <TableCell>{fmt(b.cv_pct)}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell colSpan={colCount} sx={{ p: "0 !important", border: isOpen ? undefined : "0 !important" }}>
                    <Collapse in={isOpen} timeout="auto" unmountOnExit>
                      <Box sx={{ px: 2, "& td, & th": { textAlign: "center" } }}>
                        {b.test && b.id != null ? (
                          <EditReadingPanel block={b} coId={coId} branchId={branchId} onSaved={onSaved} />
                        ) : (
                          <SliverReadings b={b} />
                        )}
                      </Box>
                    </Collapse>
                  </TableCell>
                </TableRow>
              </React.Fragment>
            );
          })}
        </TableBody>
      </Table>
    </Box>
  );
}

/**
 * PDF body in the handwritten register layout: per stage, every machine block with its
 * heading ("M/C 1 — Qua 22 lbs (A)"), all readings and the Ave line.
 */
function SliverRegisterPdf({ blocks, morrah }: { blocks: SliverBlock[]; morrah: MorrahSheet[] }) {
  return (
    <>
      {groupBy(blocks, (b) => b.stage).map(([stage, rows]) => (
        <Box key={stage}>
          <Typography variant="subtitle1" fontWeight={700} sx={{ textDecoration: "underline", mb: 1 }}>
            {stage}
          </Typography>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {rows.map((b, i) => (
              <Box key={i} className="pdf-keep">
                <Typography variant="body2" fontWeight={700}>
                  {machineLabel(b)}
                  {b.quality ? ` — Qua ${b.quality}` : ""}
                  {b.spell_code ? ` (${b.spell_code})` : ""}
                </Typography>
                <ReportTable
                  columns={sliverColumns(b)}
                  rows={b.readings}
                  footer={[
                    "Ave",
                    ...(b.gm_label ? [fmt(b.avg_gm)] : []),
                    fmt(b.avg_wt),
                    `${fmt(b.avg_mr_pct, 2)} %`,
                    `${fmt(b.avg_regain_wt)} lbs`,
                  ]}
                />
                <Typography variant="caption">
                  Std MR {fmt(b.std_mr_pct, 0)} % · CV {fmt(b.cv_pct)} %
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>
      ))}
      {morrah.length > 0 && (
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
          {morrah.map((m) => (
            <Box key={m.morrah_wt_id} className="pdf-keep">
              <MorrahBlock m={m} />
            </Box>
          ))}
        </Box>
      )}
    </>
  );
}

function MorrahBlock({ m }: { m: MorrahSheet }) {
  // Two side-by-side columns of weights, as on the register.
  const half = Math.ceil(m.weights.length / 2);
  const pairs = Array.from({ length: half }, (_, i) => ({
    a: m.weights[i],
    b: m.weights[i + half],
  }));
  return (
    <Box>
      <Typography fontWeight={700} variant="body2">
        Morrah Weight (gm){m.jute_quality ? ` — ${m.jute_quality}` : ""}
        {m.trolley_no ? ` · Trolley ${m.trolley_no}` : ""}
        {m.department ? ` · ${m.department}` : ""}
      </Typography>
      <ReportTable
        columns={[
          {
            label: "Wt (gm)",
            render: (p: { a?: number; b?: number }) => p.a ?? "",
          },
          {
            label: "Wt (gm)",
            render: (p: { a?: number; b?: number }) => p.b ?? "",
          },
        ]}
        rows={pairs}
      />
      <Typography variant="body2" className="mt-1">
        Avg {fmt(m.calc_avg_weight, 0)} gm · Max {fmt(m.calc_max_weight, 0)} ·
        Min {fmt(m.calc_min_weight, 0)} · CV {fmt(m.calc_cv_pct)} % · LT/OK/HY{" "}
        {m.count_lt ?? 0}/{m.count_ok ?? 0}/{m.count_hy ?? 0}
      </Typography>
    </Box>
  );
}

function SliverWeightReport() {
  const filters = useSqcReportFilters();
  const [version, setVersion] = React.useState(0);
  const { data, loading, error } = useSqcReportData<SliverReport>(
    apiRoutesPortalMasters.SQC_REPORT_SLIVER_WEIGHT,
    filters.coId,
    filters.branchId,
    filters.entryDate,
    version,
  );
  // After an inline save only `version` changes: keep the table mounted (open rows and
  // the "updated" message stay) instead of swapping in the shell's loading spinner.
  const filterKey = `${filters.coId}|${filters.branchId}|${filters.entryDate}`;
  const loadedKey = React.useRef<string | null>(null);
  if (!loading && data) loadedKey.current = filterKey;
  const showSpinner = loading && loadedKey.current !== filterKey;
  const blocks = data?.blocks ?? [];
  const morrah = data?.morrah ?? [];

  return (
    <SqcReportShell
      title="Sliver Weight Report"
      reportKey="sliver_weight"
      filters={filters}
      loading={showSpinner}
      error={error}
      pdfContent={<SliverRegisterPdf blocks={blocks} morrah={morrah} />}
      isEmpty={!blocks.length && !morrah.length}
    >
      {groupBy(blocks, (b) => b.stage).map(([stage, rows]) => (
        <Box key={stage}>
          <Typography
            variant="subtitle1"
            fontWeight={700}
            className="mb-2 underline"
          >
            {stage}
          </Typography>
          {filters.coId && filters.branchId != null ? (
            <SliverStageTable
              blocks={rows}
              coId={String(filters.coId)}
              branchId={filters.branchId}
              onSaved={() => setVersion((v) => v + 1)}
            />
          ) : null}
        </Box>
      ))}
      {morrah.length > 0 && (
        <Box className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {morrah.map((m) => (
            <MorrahBlock key={m.morrah_wt_id} m={m} />
          ))}
        </Box>
      )}
    </SqcReportShell>
  );
}

export default function SliverWeightReportPage() {
  return (
    <SqcEntryReportTabs
      entries={[
        { label: "Breaker Card", render: () => <BreakerCardSqcPage /> },
        {
          label: "Inter Card / Tow Breaker / Hopper",
          render: () => <InterCardSqcPage />,
        },
        {
          label: "Drawhead / Finisher Card",
          render: () => <DrawheadSqcPage />,
        },
        { label: "Finisher Drawing", render: () => <FinisherDrawingSqcPage /> },
        {
          label: "Spreader (Sliver + Roll)",
          render: () => <SpreaderSqcPage />,
        },
        { label: "Morrah Weight", render: () => <MorrahWeightQCPage /> },
      ]}
      report={<SliverWeightReport />}
    />
  );
}
