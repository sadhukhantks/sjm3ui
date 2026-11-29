"use client";

import * as React from "react";
import {
	Paper,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	TextField,
	Typography,
} from "@mui/material";
import {
	REGISTER_STD_MR_PCT,
	computeRegister,
	type RegisterUnit,
} from "./sliverRegister";

export interface RegisterReadingsTableProps {
	/** Unit / sample-size config (see sliverRegister.ts). */
	unit: RegisterUnit;
	/** Typed gram weights, one per reading (length = unit.sampleSize). */
	grams: string[];
	/** Typed MR% readings, parallel to `grams`. */
	mrs: string[];
	onGramChange: (index: number, value: string) => void;
	onMrChange: (index: number, value: string) => void;
	stdMrPct?: number;
}

/**
 * The sliver-weight register as an entry table:
 * S/No | Wt in gm (input) | converted Wt | MR % (input) | Regain, with an Avg row and CV.
 * Shared by every sliver SQC entry page except Morrah. Preview only — the server recomputes.
 */
export default function RegisterReadingsTable({
	unit,
	grams,
	mrs,
	onGramChange,
	onMrChange,
	stdMrPct = REGISTER_STD_MR_PCT,
}: RegisterReadingsTableProps) {
	const { lines, summary } = React.useMemo(
		() => computeRegister(grams, mrs, unit, stdMrPct),
		[grams, mrs, unit, stdMrPct]
	);

	return (
		<>
			<TableContainer component={Paper} variant="outlined" sx={{ maxWidth: 900 }}>
				<Table size="small">
					<TableHead>
						<TableRow>
							<TableCell sx={{ width: 60 }}>S/No</TableCell>
							<TableCell>{unit.gmLabel}</TableCell>
							<TableCell align="right">{unit.wtLabel}</TableCell>
							<TableCell>MR %</TableCell>
							<TableCell align="right">Regain ({unit.wtUnit})</TableCell>
						</TableRow>
					</TableHead>
					<TableBody>
						{lines.map((l, i) => (
							<TableRow key={i}>
								<TableCell>{i + 1}</TableCell>
								<TableCell>
									<TextField
										type="number"
										value={grams[i]}
										onChange={(e) => onGramChange(i, e.target.value)}
										size="small"
										fullWidth
										inputProps={{ step: "any", min: 0, "aria-label": `Weight ${i + 1} gm` }}
									/>
								</TableCell>
								<TableCell align="right">{l.wt != null ? l.wt.toFixed(2) : "—"}</TableCell>
								<TableCell>
									<TextField
										type="number"
										value={mrs[i]}
										onChange={(e) => onMrChange(i, e.target.value)}
										size="small"
										fullWidth
										inputProps={{ step: "any", min: 0, "aria-label": `MR% ${i + 1}` }}
									/>
								</TableCell>
								<TableCell align="right">{l.regain != null ? l.regain.toFixed(2) : "—"}</TableCell>
							</TableRow>
						))}
						<TableRow sx={{ "& td": { fontWeight: 700 } }}>
							<TableCell>Avg</TableCell>
							<TableCell>{summary ? summary.avgGm.toFixed(2) : "—"}</TableCell>
							<TableCell align="right">{summary ? summary.avgWt.toFixed(2) : "—"}</TableCell>
							<TableCell>{summary ? `${summary.avgMr.toFixed(2)}%` : "—"}</TableCell>
							<TableCell align="right">
								{summary ? `${summary.avgRegain.toFixed(2)} ${unit.wtUnit}` : "—"}
							</TableCell>
						</TableRow>
					</TableBody>
				</Table>
			</TableContainer>
			<Typography variant="caption" color="text.secondary">
				{unit.wtLabel} = gm × {unit.factor} · Regain = wt × (100 + {stdMrPct}) / (100 + MR%)
				{summary ? ` · CV ${summary.cvPct.toFixed(2)}%` : ""} · preview only, the server recomputes on save.
			</Typography>
		</>
	);
}
