"use client";

import * as React from "react";
import {
	Alert,
	Box,
	CircularProgress,
	Divider,
	MenuItem,
	Snackbar,
	TextField,
	Typography,
} from "@mui/material";
import useSelectedCompanyCoId from "@/hooks/use-selected-company-coid";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import { todayISO } from "@/app/dashboardportal/juteProduction/spinning/utils/spinningCalc";
import { fetchWithCookie } from "@/utils/apiClient2";
import { apiRoutesPortalMasters } from "@/utils/api";
import type { WidthPicksBlock, WidthPicksHistoryRow, WidthPicksSetup } from "./types";
import WidthPicksForm from "./_components/WidthPicksForm";
import WidthPicksByDate from "./_components/WidthPicksByDate";
import WidthPicksHistory from "./_components/WidthPicksHistory";

export default function WidthPicksSqcPage() {
	// HYDRATION RULE: this component reads sidebar context and seeds a date,
	// so defer render until mounted to avoid SSR hydration mismatch.
	const [mounted, setMounted] = React.useState(false);
	React.useEffect(() => {
		setMounted(true);
	}, []);

	const { coId } = useSelectedCompanyCoId();
	const { selectedBranches, selectedCompany } = useSidebarContext();

	// Branch resolution: 1 sidebar branch → auto-use it; several → user must pick one.
	const sidebarBranchIds = React.useMemo(() => selectedBranches.map(Number), [selectedBranches]);
	const [pageBranchId, setPageBranchId] = React.useState<number | "">("");
	React.useEffect(() => {
		if (sidebarBranchIds.length === 1) {
			setPageBranchId(sidebarBranchIds[0]);
		} else if (sidebarBranchIds.length === 0) {
			setPageBranchId("");
		} else {
			setPageBranchId((prev) =>
				prev !== "" && sidebarBranchIds.includes(prev as number) ? prev : ""
			);
		}
	}, [sidebarBranchIds]);
	const branchId = pageBranchId === "" ? null : (pageBranchId as number);
	const branchOptions = React.useMemo(
		() => (selectedCompany?.branches ?? []).filter((b) => sidebarBranchIds.includes(Number(b.branch_id))),
		[selectedCompany, sidebarBranchIds]
	);
	const selectedBranchName = branchOptions.find((b) => Number(b.branch_id) === branchId)?.branch_name;

	const [entryDate, setEntryDate] = React.useState<string>(todayISO());
	// Bumped on save/delete: refreshes the by-date view AND the history table.
	const [version, setVersion] = React.useState(0);
	const [snack, setSnack] = React.useState<string | null>(null);

	// Create setup (cloth qualities + looms)
	const [setup, setSetup] = React.useState<WidthPicksSetup | null>(null);
	const [setupLoading, setSetupLoading] = React.useState(false);
	const [setupError, setSetupError] = React.useState<string | null>(null);
	React.useEffect(() => {
		if (!coId || branchId == null) {
			setSetup(null);
			return;
		}
		let cancelled = false;
		setSetupLoading(true);
		const url = `${apiRoutesPortalMasters.WIDTH_PICKS_CREATE_SETUP}?co_id=${coId}&branch_id=${branchId}`;
		void fetchWithCookie<{ data: WidthPicksSetup }>(url, "GET").then(({ data, error }) => {
			if (cancelled) return;
			setSetupError(error);
			setSetup(error ? null : data?.data ?? null);
			setSetupLoading(false);
		});
		return () => {
			cancelled = true;
		};
	}, [coId, branchId]);

	// By-date blocks (server-computed width tolerance + picks stats)
	const [blocks, setBlocks] = React.useState<WidthPicksBlock[]>([]);
	const [blocksLoading, setBlocksLoading] = React.useState(false);
	const [blocksError, setBlocksError] = React.useState<string | null>(null);
	// Date the current `blocks` belong to (guards the History → Edit hand-off).
	const [blocksDate, setBlocksDate] = React.useState<string | null>(null);
	const [blocksBranch, setBlocksBranch] = React.useState<number | null>(null);
	React.useEffect(() => {
		if (!coId || branchId == null || !entryDate) {
			setBlocks([]);
			return;
		}
		let cancelled = false;
		setBlocksLoading(true);
		const url = `${apiRoutesPortalMasters.WIDTH_PICKS_BY_DATE}?co_id=${coId}&entry_date=${entryDate}&branch_id=${branchId}`;
		void fetchWithCookie<{ data: { blocks: WidthPicksBlock[] } }>(url, "GET").then(
			({ data, error }) => {
				if (cancelled) return;
				setBlocksError(error);
				setBlocks(error ? [] : data?.data?.blocks ?? []);
				setBlocksDate(entryDate);
				setBlocksBranch(branchId);
				setBlocksLoading(false);
			}
		);
		return () => {
			cancelled = true;
		};
	}, [coId, branchId, entryDate, version]);

	const refresh = React.useCallback(() => setVersion((v) => v + 1), []);

	// Edit: the saved sheet loaded into the form. From History we first switch to the
	// sheet's date, then pick it out of the by-date blocks once they load.
	const [editing, setEditing] = React.useState<WidthPicksBlock | null>(null);
	const [pendingEdit, setPendingEdit] = React.useState<{ id: number; date: string } | null>(null);
	const formTopRef = React.useRef<HTMLDivElement>(null);

	const [autoOpened, setAutoOpened] = React.useState(false);
	const formDirtyRef = React.useRef(false);

	const startEdit = React.useCallback((block: WidthPicksBlock) => {
		setAutoOpened(false);
		setEditing(block);
		formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
	}, []);
	const cancelEdit = React.useCallback(() => setEditing(null), []);

	const editFromHistory = React.useCallback((row: WidthPicksHistoryRow) => {
		if (!row.entry_date) return;
		const date = row.entry_date.slice(0, 10);
		setEditing(null);
		setEntryDate(date);
		setPendingEdit({ id: row.width_picks_id, date });
	}, []);

	React.useEffect(() => {
		// Wait until the by-date blocks for the sheet's date have actually loaded.
		if (!pendingEdit || blocksLoading || blocksDate !== pendingEdit.date) return;
		const block = blocks.find((b) => b.width_picks_id === pendingEdit.id);
		if (block) startEdit(block);
		else setSnack(`Sheet #${pendingEdit.id} is not in the selected branch for that date`);
		setPendingEdit(null);
	}, [pendingEdit, blocks, blocksLoading, blocksDate, startEdit]);

	// An open sheet belongs to its branch.
	React.useEffect(() => {
		setEditing(null);
	}, [branchId]);

	// Date (or branch) picked: open its saved sheet once. Runs after the pendingEdit effect.
	const autoOpenKeyRef = React.useRef<string | null>(null);
	React.useEffect(() => {
		if (blocksLoading || blocksError || blocksDate !== entryDate || blocksBranch !== branchId) return;
		const key = `${coId}|${branchId}|${entryDate}`;
		if (autoOpenKeyRef.current === key) return;
		autoOpenKeyRef.current = key;
		if (pendingEdit || editing || formDirtyRef.current || blocks.length === 0) return;
		setAutoOpened(true);
		setEditing(blocks[0]);
	}, [coId, branchId, entryDate, blocks, blocksLoading, blocksError, blocksDate, blocksBranch, pendingEdit, editing]);

	const handleDelete = React.useCallback(
		async (id: number) => {
			if (!confirm(`Delete width check sheet #${id}?`)) return;
			const { error } = await fetchWithCookie<{ message: string }>(
				apiRoutesPortalMasters.WIDTH_PICKS_DELETE,
				"POST",
				{ width_picks_id: id, co_id: Number(coId) }
			);
			if (error) {
				setSnack(error);
				return;
			}
			setSnack(`Deleted width check sheet #${id}`);
			setEditing((e) => (e?.width_picks_id === id ? null : e));
			refresh();
		},
		[coId, refresh]
	);

	if (!mounted) return null;

	if (!coId) {
		return (
			<Alert severity="warning" sx={{ m: 2 }}>
				Select a company to continue.
			</Alert>
		);
	}

	if (sidebarBranchIds.length === 0) {
		return (
			<Alert severity="warning" sx={{ m: 2 }}>
				Select at least one branch in the sidebar to continue.
			</Alert>
		);
	}

	return (
		<Box sx={{ p: { xs: 1.5, md: 3 } }}>
			<Typography variant="h5" sx={{ fontWeight: 600 }}>
				Loom Width Check
			</Typography>
			<Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
				R-08-21 — one save = one register sheet (date + cloth quality).
			</Typography>

			{sidebarBranchIds.length > 1 ? (
				<TextField
					select
					size="small"
					label="Branch"
					value={pageBranchId}
					onChange={(e) => setPageBranchId(e.target.value === "" ? "" : Number(e.target.value))}
					sx={{ mb: 2, minWidth: 240 }}
				>
					{branchOptions.map((b) => (
						<MenuItem key={b.branch_id} value={Number(b.branch_id)}>
							{b.branch_name}
						</MenuItem>
					))}
				</TextField>
			) : selectedBranchName ? (
				<Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
					Branch: {selectedBranchName}
				</Typography>
			) : null}

			{branchId == null ? (
				<Alert severity="info">Select a branch to load Width &amp; Picks SQC data.</Alert>
			) : (
				<Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
					<Box
						ref={formTopRef}
						sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", scrollMarginTop: 80 }}
					>
						<Typography variant="subtitle2">Entry date</Typography>
						<TextField
							type="date"
							size="small"
							value={entryDate}
							onChange={(e) => {
								if (formDirtyRef.current && !confirm("Discard the unsaved loom readings and change the date?"))
									return;
								formDirtyRef.current = false;
								// Changing the date drops an edit in progress (it belongs to the old date).
								setEditing(null);
								setEntryDate(e.target.value);
							}}
							InputLabelProps={{ shrink: true }}
						/>
					</Box>

					{setupError ? <Alert severity="error">{setupError}</Alert> : null}
					{setupLoading || !setup ? (
						<Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
							<CircularProgress />
						</Box>
					) : (
						<WidthPicksForm
							coId={coId}
							branchId={branchId}
							entryDate={entryDate}
							setup={setup}
							onSaved={refresh}
							editing={editing}
							onCancelEdit={cancelEdit}
							autoOpened={autoOpened}
							dirtyRef={formDirtyRef}
							existingSheets={blocksDate === entryDate ? blocks : []}
							onEditExisting={startEdit}
						/>
					)}

					<Divider />

					<Typography variant="subtitle2">Entries on {entryDate}</Typography>
					{blocksError ? <Alert severity="error">{blocksError}</Alert> : null}
					<WidthPicksByDate
						blocks={blocks}
						loading={blocksLoading}
						onDelete={handleDelete}
						onEdit={startEdit}
						editingId={editing?.width_picks_id ?? null}
					/>

					<Divider />

					<Typography variant="subtitle2">History</Typography>
					<WidthPicksHistory
						coId={coId}
						version={version}
						onDelete={handleDelete}
						onEdit={editFromHistory}
					/>
				</Box>
			)}

			<Snackbar
				open={!!snack}
				autoHideDuration={3000}
				onClose={() => setSnack(null)}
				message={snack ?? ""}
			/>
		</Box>
	);
}
