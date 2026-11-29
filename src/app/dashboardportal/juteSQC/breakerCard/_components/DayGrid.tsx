"use client";

import * as React from "react";
import {
	Box,
	IconButton,
	Paper,
	Snackbar,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	Tooltip,
	Typography,
} from "@mui/material";
import { Pencil as EditIcon, Trash2 as DeleteIcon } from "lucide-react";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { fetchWithCookie } from "@/utils/apiClient2";
import { apiRoutesPortalMasters } from "@/utils/api";
import { fmt, fmtCv, machineLabel, rowQuality, type BreakerCardRow, type GrandAverage } from "../types";

type Props = {
	rows: BreakerCardRow[];
	grandAverages: GrandAverage[];
	loading: boolean;
	onDeleted: () => void;
	/** Row clicked (or pencil) — load it into the entry form for editing. */
	onEdit: (row: BreakerCardRow) => void;
	/** Row currently being edited (highlighted). */
	editingId?: number | null;
};

export default function DayGrid({ rows, grandAverages, loading, onDeleted, onEdit, editingId }: Props) {
	const [snack, setSnack] = React.useState<string | null>(null);

	const handleDelete = React.useCallback(
		async (id: number) => {
			if (!confirm(`Delete breaker card reading #${id}?`)) return;
			const { error } = await fetchWithCookie(
				`${apiRoutesPortalMasters.BREAKER_CARD_SWT_DELETE}/${id}`,
				"DELETE"
			);
			if (error) {
				setSnack(error);
				return;
			}
			setSnack(`Deleted reading #${id}`);
			onDeleted();
		},
		[onDeleted]
	);

	const columns = React.useMemo<GridColDef<BreakerCardRow>[]>(
		() => [
			{
				field: "actions",
				headerName: "",
				width: 96,
				sortable: false,
				filterable: false,
				renderCell: (params) => (
					<Box sx={{ display: "flex" }}>
						<Tooltip title="Edit reading">
							<IconButton
								size="small"
								onClick={(e) => {
									e.stopPropagation();
									onEdit(params.row);
								}}
								sx={{ minWidth: 40, minHeight: 40 }}
							>
								<EditIcon size={16} />
							</IconButton>
						</Tooltip>
						<Tooltip title="Delete reading">
							<IconButton
								size="small"
								color="error"
								onClick={(e) => {
									e.stopPropagation();
									handleDelete(params.row.breaker_card_swt_id);
								}}
								sx={{ minWidth: 40, minHeight: 40 }}
							>
								<DeleteIcon size={16} />
							</IconButton>
						</Tooltip>
					</Box>
				),
			},
			{
				field: "spell_code",
				headerName: "Spell",
				width: 90,
				valueGetter: (_value, row) =>
					row.spell_code ?? (row.spell_id != null ? `#${row.spell_id}` : "—"),
			},			{
				field: "quality",
				headerName: "Quality",
				width: 150,
				valueGetter: (_value, row) => rowQuality(row),
			},

			{
				field: "machine_name",
				headerName: "Machine",
				width: 160,
				valueGetter: (_value, row) =>
					row.machine_name || row.mech_code
						? machineLabel(row)
						: row.mc_id != null
							? `MC #${row.mc_id}`
							: "—",
			},
			{ field: "card_side", headerName: "Side", width: 90 },
			{
				field: "weights",
				headerName: "Wt (lbs/100 yds)",
				width: 200,
				sortable: false,
				valueGetter: (_value, row) => (row.weights ?? []).map((w) => fmt(w, 2)).join(" | "),
			},
			{
				field: "mr_pcts",
				headerName: "MR %",
				width: 200,
				sortable: false,
				valueGetter: (_value, row) => (row.mr_pcts ?? []).map((m) => fmt(m, 1)).join(" | "),
			},
			{
				field: "calc_wt",
				headerName: "Avg Wt (lbs)",
				width: 100,
				valueGetter: (_value, row) => fmt(row.calc_wt, 3),
			},
			{
				field: "calc_mr_pct",
				headerName: "Avg MR%",
				width: 100,
				valueGetter: (_value, row) => fmt(row.calc_mr_pct, 2),
			},
			{
				field: "calc_corr_wt",
				headerName: "Regain (lbs)",
				width: 100,
				valueGetter: (_value, row) => fmt(row.calc_corr_wt, 3),
			},
			{
				field: "calc_sdev",
				headerName: "Std Dev",
				width: 100,
				valueGetter: (_value, row) => fmt(row.calc_sdev, 4),
			},
			{
				field: "calc_cv_pct",
				headerName: "CV %",
				width: 100,
				valueGetter: (_value, row) => fmtCv(row.calc_cv_pct),
			},
		],
		[handleDelete, onEdit]
	);

	return (
		<Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
			{/* Day's readings */}
			<Box sx={{ width: "100%", overflowX: "auto" }}>
				<DataGrid
					autoHeight
					rows={rows}
					getRowId={(row) => row.breaker_card_swt_id}
					columns={columns}
					loading={loading}
					onRowClick={(params) => onEdit(params.row)}
					getRowClassName={(params) => (params.row.breaker_card_swt_id === editingId ? "row-editing" : "")}
					disableRowSelectionOnClick
					density="compact"
					pageSizeOptions={[10, 25, 50]}
					initialState={{ pagination: { paginationModel: { pageSize: 25, page: 0 } } }}
					sx={{
						minWidth: 1200,
						"& .MuiDataGrid-row": { cursor: "pointer" },
						"& .row-editing": { bgcolor: "action.selected" },
					}}
				/>
			</Box>

			{/* Day grand averages (pooled corrected cuts, recomputed server-side at read) */}
			<Paper variant="outlined" sx={{ p: 2 }}>
				<Typography variant="subtitle2" sx={{ mb: 1, color: "text.secondary" }}>
					Grand Average
				</Typography>
				{grandAverages.length === 0 ? (
					<Typography variant="body2" color="text.secondary">
						No readings yet for this date.
					</Typography>
				) : (
					<TableContainer>
						<Table size="small">
							<TableHead>
								<TableRow>
									<TableCell>GROUP</TableCell>
									<TableCell align="right">ROWS</TableCell>
									<TableCell align="right">WT (LBS)</TableCell>
									<TableCell align="right">MR %</TableCell>
									<TableCell align="right">REGAIN (LBS)</TableCell>
									<TableCell align="right">CV %</TableCell>
								</TableRow>
							</TableHead>
							<TableBody>
								{grandAverages.map((g) => (
									<TableRow key={g.batch_plan_id}>
										<TableCell>
											{g.batch_plan_name ?? "All machines"}
										</TableCell>
										<TableCell align="right">{g.row_count}</TableCell>
										<TableCell align="right">{fmt(g.grand_obs, 3)}</TableCell>
										<TableCell align="right">{fmt(g.grand_mr_pct, 2)}</TableCell>
										<TableCell align="right">{fmt(g.grand_corr_wt, 3)}</TableCell>
										<TableCell
											align="right"
											sx={
												g.cv_within_band === 0
													? { color: "error.main", fontWeight: 700 }
													: undefined
											}
										>
											{fmtCv(g.grand_cv_pct)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</TableContainer>
				)}
			</Paper>

			<Snackbar
				open={!!snack}
				autoHideDuration={3000}
				onClose={() => setSnack(null)}
				message={snack ?? ""}
			/>
		</Box>
	);
}
