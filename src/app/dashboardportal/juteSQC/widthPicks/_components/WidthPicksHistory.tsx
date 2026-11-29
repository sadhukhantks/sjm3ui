"use client";

import * as React from "react";
import { Box, IconButton, TextField, Tooltip } from "@mui/material";
import { Pencil as EditIcon, Trash2 as DeleteIcon } from "lucide-react";
import { DataGrid, type GridColDef, type GridPaginationModel } from "@mui/x-data-grid";
import { fetchWithCookie } from "@/utils/apiClient2";
import { apiRoutesPortalMasters } from "@/utils/api";
import type { WidthPicksHistoryRow } from "../types";

type Props = {
	coId: string;
	// Bumped by the page after save/delete so the table refetches.
	version: number;
	onDelete: (id: number) => void;
	/** Open a saved sheet in the entry form (page switches to its date). */
	onEdit: (row: WidthPicksHistoryRow) => void;
};

function fmtDate(d: string | null): string {
	return d ? new Date(d).toLocaleDateString("en-IN") : "—";
}

function fmtNum(value: number | null | undefined, digits = 2): string {
	return value != null ? Number(value).toFixed(digits) : "—";
}

export default function WidthPicksHistory({ coId, version, onDelete, onEdit }: Props) {
	const [rows, setRows] = React.useState<WidthPicksHistoryRow[]>([]);
	const [total, setTotal] = React.useState(0);
	const [loading, setLoading] = React.useState(false);
	const [paginationModel, setPaginationModel] = React.useState<GridPaginationModel>({
		page: 0,
		pageSize: 10,
	});
	const [search, setSearch] = React.useState("");
	const [debounced, setDebounced] = React.useState("");

	React.useEffect(() => {
		const t = setTimeout(() => setDebounced(search), 400);
		return () => clearTimeout(t);
	}, [search]);

	// New search → back to page 0 (identity-stable when already there).
	React.useEffect(() => {
		setPaginationModel((p) => (p.page === 0 ? p : { ...p, page: 0 }));
	}, [debounced]);

	React.useEffect(() => {
		if (!coId) return;
		let cancelled = false;
		setLoading(true);
		const params = new URLSearchParams({
			co_id: coId,
			page: String(paginationModel.page + 1),
			limit: String(paginationModel.pageSize),
		});
		if (debounced) params.append("search", debounced);
		const url = `${apiRoutesPortalMasters.WIDTH_PICKS_TABLE}?${params}`;
		void fetchWithCookie<{ data: WidthPicksHistoryRow[]; total: number }>(url, "GET").then(
			({ data, error }) => {
				if (cancelled) return;
				setRows(error ? [] : data?.data ?? []);
				setTotal(error ? 0 : data?.total ?? 0);
				setLoading(false);
			}
		);
		return () => {
			cancelled = true;
		};
	}, [coId, paginationModel.page, paginationModel.pageSize, debounced, version]);

	const columns = React.useMemo<GridColDef<WidthPicksHistoryRow>[]>(
		() => [
			{
				field: "entry_date",
				headerName: "Date",
				width: 110,
				valueFormatter: (value) => fmtDate(value as string | null),
			},
			{
				field: "item_name",
				headerName: "Cloth Quality",
				flex: 1,
				minWidth: 180,
				valueGetter: (_value, row) => row.item_name ?? row.item_code ?? `Item #${row.item_id}`,
			},
			{
				field: "std_width_cm",
				headerName: "Std Width (cm)",
				width: 130,
				type: "number",
				valueFormatter: (value) => fmtNum(value as number | null),
			},
			{ field: "cloth_type", headerName: "Type", width: 80 },
			{ field: "inspector_name", headerName: "Checked by", flex: 1, minWidth: 130 },
			{ field: "loom_count", headerName: "Looms", width: 80, type: "number" },
			{
				field: "actions",
				headerName: "",
				width: 110,
				sortable: false,
				filterable: false,
				renderCell: (params) => (
					<Box sx={{ display: "flex", gap: 0.5 }}>
					<Tooltip title="Edit sheet">
						<IconButton
							size="small"
							color="primary"
							onClick={() => onEdit(params.row)}
							sx={{ minWidth: 40, minHeight: 40 }}
						>
							<EditIcon size={16} />
						</IconButton>
					</Tooltip>
					<Tooltip title="Delete sheet">
						<IconButton
							size="small"
							color="error"
							onClick={() => onDelete(params.row.width_picks_id)}
							sx={{ minWidth: 40, minHeight: 40 }}
						>
							<DeleteIcon size={16} />
						</IconButton>
					</Tooltip>
					</Box>
				),
			},
		],
		[onDelete, onEdit]
	);

	return (
		<Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
			<TextField
				label="Search (cloth quality / inspector)"
				size="small"
				value={search}
				onChange={(e) => setSearch(e.target.value)}
				sx={{ maxWidth: 360 }}
			/>
			<Box sx={{ width: "100%", overflowX: "auto" }}>
				<DataGrid
					autoHeight
					rows={rows}
					getRowId={(row) => row.width_picks_id}
					columns={columns}
					loading={loading}
					paginationMode="server"
					rowCount={total}
					paginationModel={paginationModel}
					onPaginationModelChange={setPaginationModel}
					pageSizeOptions={[10, 25, 50]}
					disableRowSelectionOnClick
					density="compact"
					sx={{ minWidth: 760 }}
				/>
			</Box>
		</Box>
	);
}
