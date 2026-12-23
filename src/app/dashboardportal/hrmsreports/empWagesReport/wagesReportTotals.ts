export interface ReportRow {
  emp_code: string;
  emp_name: string;
  status?: string;
  department: string;
  values: Record<string, number>;
  /** Column keys in which the employee has working hours (also when no rate is set). */
  worked: string[];
  total: number;
}

export interface ClosingRows {
  /** Employees with working hours per column; `total` counts each employee once. */
  persons: ReportRow;
  /** Sum of the amounts per column. */
  amount: ReportRow;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The two closing rows of the wages report, for the given employees. */
export function buildClosingRows(rows: ReportRow[], keys: string[]): ClosingRows {
  const count: Record<string, number> = Object.fromEntries(keys.map((k) => [k, 0]));
  const sum: Record<string, number> = { ...count };
  for (const r of rows) {
    for (const k of r.worked) if (k in count) count[k] += 1;
    for (const k of keys) sum[k] += r.values[k] ?? 0;
  }
  for (const k of keys) sum[k] = round2(sum[k]);
  const base = { emp_code: "", department: "", worked: [] };
  return {
    persons: {
      ...base,
      emp_name: "No of Persons Worked",
      values: count,
      total: rows.filter((r) => r.worked.length > 0).length,
    },
    amount: {
      ...base,
      emp_name: "Total Amount",
      values: sum,
      total: round2(rows.reduce((t, r) => t + r.total, 0)),
    },
  };
}
