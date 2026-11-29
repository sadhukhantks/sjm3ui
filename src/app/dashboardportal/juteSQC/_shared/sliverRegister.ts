// Shared maths for the handwritten sliver-weight register (R-08-xx), used by every sliver
// SQC entry page except Morrah. The inspector writes the raw weight in grams; the register
// converts it to the working unit and regains (moisture-corrects) each cut to STD MR 20%:
//
//   S/No | Wt in gm | Wt in <unit> (= gm × factor) | MR % | Regain = wt × (100 + 20) / (100 + MR)
//   Avg  | mean gm  | mean wt                       | mean MR | mean wt regained at mean MR
//
// Verified against the 26/10/26 register (B/Card 1/2/4, F/Card 1/2/4/5, Spreader, F/Drg).

import { sampleStdDev } from "@/app/dashboardportal/juteProduction/spinning/utils/spinningCalc";

/** STD MR% every sliver test on the register is regained to. Server recomputes on save. */
export const REGISTER_STD_MR_PCT = 20;

export type RegisterUnit = {
	/** Readings per set on the register. */
	sampleSize: number;
	/** Column header for the typed gram weight. */
	gmLabel: string;
	/** Column header for the converted weight. */
	wtLabel: string;
	/** Short unit suffix for the Avg row (e.g. "lbs"). */
	wtUnit: string;
	/** gm × factor = converted weight. */
	factor: number;
};

/** Cards, spreader, drawhead, finisher card: gm per 5 yds → lbs per 100 yds (20 / 454 ≈ 0.044). */
export const UNIT_GM5_LBS100: RegisterUnit = Object.freeze({
	sampleSize: 4,
	gmLabel: "Wt in gm / 5 yds",
	wtLabel: "Wt in lbs / 100 yds",
	wtUnit: "lbs",
	factor: 0.044,
});

/** Finisher drawing: 6 cuts of gm per 30 yds → lbs per spyndle (14400 / 30 / 453.6 ≈ 1.0582). */
export const UNIT_GM30_LBS_SPY: RegisterUnit = Object.freeze({
	sampleSize: 6,
	gmLabel: "Wt in gm / 30 yds",
	wtLabel: "Actual (lbs / spyndle)",
	wtUnit: "lbs",
	factor: 1.0582,
});

export const emptyRegisterReadings = (n: number): string[] => Array.from({ length: n }, () => "");

/** Converted weight, rounded to 2 dp like the register. */
export function gmToWt(gm: number, unit: RegisterUnit): number {
	return Math.round(gm * unit.factor * 100) / 100;
}

/** Weight regained to the standard MR%: wt × (100 + std) / (100 + mr). */
export function regainWt(wt: number, mrPct: number, stdMrPct = REGISTER_STD_MR_PCT): number {
	return (wt * (100 + stdMrPct)) / (100 + mrPct);
}

export type RegisterLine = { gm: number | null; wt: number | null; mr: number | null; regain: number | null };
export type RegisterSummary = { avgGm: number; avgWt: number; avgMr: number; avgRegain: number; cvPct: number };

/** Per-line conversions plus the Avg row (null until every line is complete and valid). */
export function computeRegister(
	grams: string[],
	mrs: string[],
	unit: RegisterUnit,
	stdMrPct = REGISTER_STD_MR_PCT
): { lines: RegisterLine[]; summary: RegisterSummary | null } {
	const lines = grams.map((g, i) => {
		const gm = g.trim() === "" ? null : Number(g);
		const mr = (mrs[i] ?? "").trim() === "" ? null : Number(mrs[i]);
		const wt = gm != null && Number.isFinite(gm) && gm > 0 ? gmToWt(gm, unit) : null;
		const regain =
			wt != null && mr != null && Number.isFinite(mr) && mr >= 0 ? regainWt(wt, mr, stdMrPct) : null;
		return { gm, wt, mr, regain };
	});
	if (lines.length === 0 || lines.some((l) => l.wt == null || l.regain == null)) {
		return { lines, summary: null };
	}
	const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
	const avgWt = mean(lines.map((l) => l.wt as number));
	const avgMr = mean(lines.map((l) => l.mr as number));
	const avgRegain = regainWt(avgWt, avgMr, stdMrPct);
	const sdev = sampleStdDev(lines.map((l) => l.regain as number)) ?? 0;
	return {
		lines,
		summary: {
			avgGm: mean(lines.map((l) => l.gm as number)),
			avgWt,
			avgMr,
			avgRegain,
			cvPct: avgRegain > 0 ? (sdev / avgRegain) * 100 : 0,
		},
	};
}
