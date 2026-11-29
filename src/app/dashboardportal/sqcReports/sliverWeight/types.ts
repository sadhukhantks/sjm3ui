// Shapes for the Sliver Weight report.
// Server contract: e:\sjm\sjmvowerp3be\src\juteSQC\sqc_reports.py
export type SliverReading = {
  sl_no: number;
  /** Register gm (wt / unit factor); null for stages without a gm column (roll). */
  gm: number | null;
  wt: number | null;
  mr_pct: number | null;
  regain_wt: number | null;
};
/** Tests editable from the report (Spreader Roll is read-only → null). */
export type SliverTest = "breaker" | "card" | "draw" | "fin_draw" | "spreader";

export type SliverBlock = {
  /** Edit handle: which entry table + row id (null for read-only stages). */
  test: SliverTest | null;
  id: number | null;
  mc_id: number | null;
  spell_id: number | null;
  /** gm × factor = stored weight (null when the stage has no gm column). */
  factor: number | null;
  stage: string;
  section: string | null;
  mech_code: string | null;
  machine_name: string | null;
  quality: string | null;
  spell_code: string | null;
  std_mr_pct: number;
  gm_label: string | null;
  wt_label: string | null;
  readings: SliverReading[];
  avg_gm: number | null;
  avg_wt: number | null;
  avg_mr_pct: number | null;
  avg_regain_wt: number | null;
  cv_pct: number | null;
};
