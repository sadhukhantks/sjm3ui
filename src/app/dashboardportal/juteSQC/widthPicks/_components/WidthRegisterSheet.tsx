"use client";

import * as React from "react";
import { Box, Typography } from "@mui/material";
import { loomLabel, type WidthPicksBlock, type WidthPicksReadingRow } from "../types";
import { usePdfMode } from "@/app/dashboardportal/sqcReports/_shared/pdfMode";

interface WidthRegisterSheetProps {
	block: WidthPicksBlock;
	/** Side-by-side register columns (3 on the paper sheet). */
	columns?: number;
	/** Optional slot rendered at the right of the title line (e.g. a delete button). */
	action?: React.ReactNode;
}

function fmtW(v: number | null): string {
	if (v == null) return "";
	return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

/** True when the first reading is narrower than the standard (circled on the register). */
export function isCircled(r: WidthPicksReadingRow, std: number | null): boolean {
	return r.width_cm != null && std != null && r.width_cm < std;
}

/** Ring height; cells are a little taller so the ring never touches the borders. */
const RING_PX = 20;
const CELL_LINE_PX = 24;

/** Width cell as written on the register: circled reading + re-check, or "—" when stopped. */
function WidthCell({ r, std }: { r: WidthPicksReadingRow; std: number | null }) {
	if (r.width_cm == null) return <span>—</span>;
	if (!isCircled(r, std)) return <span>{fmtW(r.width_cm)}</span>;
	// Fixed px box + matching line-height (no flex, no unitless line-height): html2canvas
	// mis-places text in flex/relative-line-height boxes, which pushed the ring off the digits
	// in the PDF.
	return (
		<>
			<Box
				component="span"
				sx={{
					display: "inline-block",
					boxSizing: "border-box",
					height: `${RING_PX}px`,
					minWidth: `${RING_PX + 8}px`,
					px: "4px",
					lineHeight: `${RING_PX - 3}px`,
					border: "1.5px solid",
					borderColor: "error.main",
					borderRadius: `${RING_PX / 2}px`,
					color: "error.main",
					fontWeight: 700,
					textAlign: "center",
					verticalAlign: "middle",
				}}
			>
				{fmtW(r.width_cm)}
			</Box>
			{r.recheck_width_cm != null ? (
				<Box component="span" sx={{ ml: "6px", verticalAlign: "middle" }}>
					{fmtW(r.recheck_width_cm)}
				</Box>
			) : null}
		</>
	);
}

/**
 * R-08-21 Loom Width Check in the paper-register layout: quality (std cm), type, three
 * side-by-side "Loom | Width" columns, tally and remarks/sign-off. Pure presentational.
 */
const MIN_ROWS_PER_COLUMN = 15;
/** Fixed register column width so a few looms don't stretch across the page. */
const COLUMN_MAX_PX = 240;

export default function WidthRegisterSheet({ block, columns = 3, action }: WidthRegisterSheetProps) {
	const std = block.std_width_cm;
	const rows = block.rows;
	// Fill column 1 before starting column 2 (like the paper register); short sheets stay in one column.
	const perCol = Math.max(MIN_ROWS_PER_COLUMN, Math.ceil(rows.length / columns));
	const chunks = Array.from({ length: columns }, (_, i) => rows.slice(i * perCol, (i + 1) * perCol)).filter(
		(c) => c.length
	);
	const running = rows.filter((r) => r.width_cm != null);
	const below = running.filter((r) => isCircled(r, std));
	const hasPicks = rows.some((r) => r.picks_dm != null);
	// PDF sheet: blank Remarks column per loom for hand-written notes.
	const pdf = usePdfMode();

	const cellSx = {
		border: 1,
		borderColor: "divider",
		px: 1,
		py: "3px",
		height: `${CELL_LINE_PX + 6}px`,
		lineHeight: `${CELL_LINE_PX}px`,
		verticalAlign: "middle",
		textAlign: "center" as const,
		fontSize: 13,
		whiteSpace: "nowrap" as const,
	};

	return (
		<Box className="pdf-keep" sx={{ breakInside: "avoid" }}>
			<Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 2 }}>
				<Box>
					<Typography sx={{ fontWeight: 700 }}>
						Loom Width Check Report{" "}
						<Typography component="span" variant="body2" color="text.secondary">
							· Sheet #{block.width_picks_id}
						</Typography>
					</Typography>
					<Typography variant="body2" sx={{ fontWeight: 600 }}>
						{block.item_name ?? block.item_code ?? "Cloth"}
						{std != null ? ` (${fmtW(std)} cm)` : ""}
						{block.cloth_type ? `   Type - ${block.cloth_type}` : ""}
					</Typography>
				</Box>
				{action}
			</Box>

			<Box
				sx={{
					mt: 1,
					display: "grid",
					gap: 1.5,
					gridTemplateColumns: { xs: "1fr", sm: `repeat(${columns}, minmax(0, ${COLUMN_MAX_PX}px))` },
					justifyContent: "start",
					alignItems: "start",
				}}
			>
				{chunks.map((c, ci) => (
					<Box component="table" key={ci} sx={{ borderCollapse: "collapse", width: "100%" }}>
						<thead>
							<tr>
								<Box component="th" sx={{ ...cellSx, fontWeight: 700, bgcolor: "action.hover" }}>
									Loom
								</Box>
								<Box component="th" sx={{ ...cellSx, fontWeight: 700, bgcolor: "action.hover" }}>
									Width
								</Box>
								{hasPicks ? (
									<Box component="th" sx={{ ...cellSx, fontWeight: 700, bgcolor: "action.hover" }}>
										Picks
									</Box>
								) : null}
								{pdf ? (
									<Box component="th" sx={{ ...cellSx, fontWeight: 700, bgcolor: "action.hover", minWidth: 60 }}>
										Remarks
									</Box>
								) : null}
							</tr>
						</thead>
						<tbody>
							{c.map((r, i) => (
								<tr key={`${loomLabel(r)}-${i}`}>
									<Box component="td" sx={cellSx}>
										{loomLabel(r)}
									</Box>
									<Box component="td" sx={cellSx}>
										<WidthCell r={r} std={std} />
									</Box>
									{hasPicks ? (
										<Box component="td" sx={cellSx}>
											{r.picks_dm ?? ""}
										</Box>
									) : null}
									{pdf ? <Box component="td" sx={cellSx} /> : null}
								</tr>
							))}
						</tbody>
					</Box>
				))}
			</Box>

			<Box sx={{ mt: 1, display: "flex", flexWrap: "wrap", columnGap: 3, rowGap: 0.5, fontSize: 13 }}>
				<span>Looms checked: {rows.length}</span>
				<span>Running: {running.length}</span>
				<span>Stopped: {rows.length - running.length}</span>
				<Box component="span" sx={{ color: below.length ? "error.main" : undefined }}>
					Below std: {below.length}
				</Box>
				<span>
					Avg width: {block.width_summary.avg_width != null ? block.width_summary.avg_width.toFixed(2) : "—"} cm
				</span>
			</Box>

			{block.remarks ? (
				<Typography variant="body2" sx={{ mt: 1, whiteSpace: "pre-line" }}>
					<strong>Remarks:</strong> {block.remarks}
				</Typography>
			) : null}
			{block.inspector_name ? (
				<Typography variant="body2" sx={{ mt: 0.5, textAlign: "right" }}>
					Checked by: {block.inspector_name}
				</Typography>
			) : null}
		</Box>
	);
}
