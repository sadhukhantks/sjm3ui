import { describe, expect, it } from "vitest";
import { buildClosingRows, type ReportRow } from "./wagesReportTotals";

const row = (values: Record<string, number>, worked: string[]): ReportRow => ({
  emp_code: "1",
  emp_name: "A",
  department: "D",
  values,
  worked,
  total: Object.values(values).reduce((a, b) => a + b, 0),
});

describe("buildClosingRows", () => {
  it("counts workers without a rate and each employee once in the total", () => {
    const { persons, amount } = buildClosingRows(
      [
        row({ d1: 100.1, d2: 200.2 }, ["d1", "d2"]),
        row({ d1: 0, d2: 0 }, ["d1"]), // worked, no rate
        row({ d1: 0, d2: 0 }, []), // absent
      ],
      ["d1", "d2"],
    );
    expect(persons.values).toEqual({ d1: 2, d2: 1 });
    expect(persons.total).toBe(2);
    expect(amount.values).toEqual({ d1: 100.1, d2: 200.2 });
    expect(amount.total).toBe(300.3);
  });
});
