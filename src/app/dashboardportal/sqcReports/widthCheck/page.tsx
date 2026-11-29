"use client";

import * as React from "react";
import { apiRoutesPortalMasters } from "@/utils/api";
import type { WidthPicksBlock } from "@/app/dashboardportal/juteSQC/widthPicks/types";
import WidthRegisterSheet from "@/app/dashboardportal/juteSQC/widthPicks/_components/WidthRegisterSheet";
import SqcReportShell from "../_shared/SqcReportShell";
import SqcEntryReportTabs from "../_shared/SqcEntryReportTabs";
import WidthPicksSqcPage from "@/app/dashboardportal/juteSQC/widthPicks/page";
import { useSqcReportData, useSqcReportFilters } from "../_shared/useSqcReport";

function WidthCheckReport() {
  const filters = useSqcReportFilters();
  const { data, loading, error } = useSqcReportData<{
    blocks: WidthPicksBlock[];
  }>(
    apiRoutesPortalMasters.WIDTH_PICKS_BY_DATE,
    filters.coId,
    filters.branchId,
    filters.entryDate,
  );
  const blocks = data?.blocks ?? [];

  return (
    <SqcReportShell
      title="Width Check Report"
      reportKey="width_check"
      filters={filters}
      loading={loading}
      error={error}
      isEmpty={!blocks.length}
    >
      {blocks.map((b) => (
        <WidthRegisterSheet key={b.width_picks_id} block={b} />
      ))}
    </SqcReportShell>
  );
}

export default function WidthCheckReportPage() {
  return (
    <SqcEntryReportTabs
      entries={[
        { label: "Loom Width Check", render: () => <WidthPicksSqcPage /> },
      ]}
      report={<WidthCheckReport />}
    />
  );
}
