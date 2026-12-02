"use client";

import * as React from "react";
import {
	Alert,
	Autocomplete,
	Box,
	Button,
	Divider,
	Snackbar,
	TextField,
	Typography,
} from "@mui/material";
import { Plus as AddIcon, Save as SaveIcon } from "lucide-react";
import { z } from "zod";
import { fetchWithCookie } from "@/utils/apiClient2";
import { apiRoutesPortalMasters } from "@/utils/api";
import type { LoomOption, WidthPicksBlock, WidthPicksSetup } from "../types";

type Props = {
	coId: string;
	branchId: number;
	entryDate: string;
	setup: WidthPicksSetup;
	onSaved: () => void;
	/** Saved sheet being edited; null = new sheet. */
	editing: WidthPicksBlock | null;
	onCancelEdit: () => void;
	/** The sheet was opened by picking the date, not by clicking Edit. */
	autoOpened: boolean;
	/** True while the form holds unsaved loom readings (read by the page before replacing them). */
	dirtyRef: React.MutableRefObject<boolean>;
	/** Sheets already saved for this date (one per cloth quality). */
	existingSheets: WidthPicksBlock[];
	/** Open a saved sheet for editing (used when its quality is picked again). */
	onEditExisting: (block: WidthPicksBlock) => void;
};

/**
 * One register line: loom no, first width reading and (when the first reading is circled,
 * i.e. below standard) the re-check width. Width "-" = loom stopped. On a `locked` line
 * (loom no from the machine master or a saved sheet, not editable) a blank width = not
 * checked, and the line is not saved.
 */
type RowState = { loomNo: string; width: string; recheck: string; locked: boolean };
type RowField = "loomNo" | "width" | "recheck";

/** The paper register holds ~40 lines × 3 columns. */
const INITIAL_ROWS = 120;
const ADD_ROWS = 15;
const REGISTER_COLUMNS = 3;

// Default standard width (cm) for this mill's cloth; editable per group.
const DEFAULT_STD_WIDTH_CM = "57";

const emptyRow = (): RowState => ({ loomNo: "", width: "", recheck: "", locked: false });
const blankRows = (n: number) => Array.from({ length: n }, emptyRow);

const numText = (v: number | null) => (v == null ? "" : String(v));

/** Register loom number of a machine ("1", "S4-1"). */
const loomNoOf = (l: LoomOption) => (l.mech_shr_code || l.machine_name || l.mech_code || "").trim();
const loomKey = (s: string) => s.trim().toUpperCase();
/** What is typed in Width for a stopped loom. */
const STOPPED = "-";
const isStoppedWidth = (s: string) => /^[-–—]$/.test(s.trim());
/** Loom that nobody entered a reading for. */
const isUnchecked = (r: RowState) => r.locked && r.width.trim() === "" && r.recheck.trim() === "";

/**
 * Register lines: every machine-master loom in order, with the saved reading (if any) beside
 * it, then saved looms that are not in the master. Blank lines only when there is no master.
 */
function buildRows(looms: LoomOption[], block: WidthPicksBlock | null): RowState[] {
	const saved = (block?.rows ?? []).map((r) => ({
		loomId: r.loom_id,
		row: {
			loomNo: r.loom_no ?? r.mech_code ?? r.loom_name ?? "",
			width: r.width_cm == null ? STOPPED : numText(r.width_cm),
			recheck: numText(r.recheck_width_cm),
			locked: true,
		},
	}));
	const used = new Set<number>();
	const masterRows = looms.map((l): RowState => {
		const no = loomNoOf(l);
		const at = saved.findIndex(
			(s, i) =>
				!used.has(i) &&
				(s.loomId != null ? s.loomId === l.machine_id : loomKey(s.row.loomNo) === loomKey(no))
		);
		if (at < 0) return { ...emptyRow(), loomNo: no, locked: true };
		used.add(at);
		return saved[at].row;
	});
	const filled = [...masterRows, ...saved.filter((_, i) => !used.has(i)).map((s) => s.row)];
	if (looms.length > 0) return filled;
	return [...filled, ...blankRows(Math.max(INITIAL_ROWS - filled.length, ADD_ROWS))];
}

function num(s: string): number | null {
	if (s.trim() === "") return null;
	const n = Number(s);
	return Number.isFinite(n) ? n : null;
}

const positive = z.number().positive();

/** Payload sent to create_width_picks (validated before POST). */
const payloadSchema = z.object({
	co_id: z.number().int().positive(),
	branch_id: z.number().int().positive(),
	entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid entry date"),
	item_id: z.number().int().positive(),
	std_width_cm: positive,
	std_picks: z.null(),
	cloth_type: z.string().max(20).nullable(),
	inspector_name: z.string().max(120).nullable(),
	remarks: z.string().max(500).nullable(),
	rows: z
		.array(
			z.object({
				loom_id: z.number().int().nullable(),
				loom_no: z.string().min(1).max(20),
				width_cm: positive.nullable(),
				recheck_width_cm: positive.nullable(),
				picks_dm: z.null(),
			})
		)
		.min(1),
});
type WidthPicksPayload = z.infer<typeof payloadSchema>;

interface RegisterRowProps {
	index: number;
	row: RowState;
	stdWidth: number | null;
	onChange: (i: number, field: RowField, value: string) => void;
	onEnter: (i: number, field: RowField) => void;
	registerInput: (key: string, el: HTMLInputElement | null) => void;
}

/** One register line. Memoised so typing in one row doesn't re-render all 120. */
const RegisterRow = React.memo(function RegisterRow({
	index,
	row,
	stdWidth,
	onChange,
	onEnter,
	registerInput,
}: RegisterRowProps) {
	const w = num(row.width);
	// The register circles a reading narrower than the standard width.
	const circled = w != null && stdWidth != null && w < stdWidth;
	const stopped = !row.locked && row.loomNo.trim() !== "" && row.width.trim() === "";
	const keyDown = (field: RowField) => (e: React.KeyboardEvent) => {
		if (e.key === "Enter") {
			e.preventDefault();
			onEnter(index, field);
		}
	};
	const cell = { "& .MuiInputBase-input": { py: 0.75, px: 1, textAlign: "center" } };

	return (
		<Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 0.5 }}>
			<TextField
				size="small"
				value={row.loomNo}
				placeholder="Loom"
				onChange={(e) => onChange(index, "loomNo", e.target.value)}
				onKeyDown={keyDown("loomNo")}
				inputRef={(el: HTMLInputElement | null) => registerInput(`${index}-loomNo`, el)}
				inputProps={{
					"aria-label": `Row ${index + 1} loom no`,
					maxLength: 20,
					readOnly: row.locked,
					tabIndex: row.locked ? -1 : undefined,
				}}
				sx={row.locked ? { ...cell, "& .MuiInputBase-root": { bgcolor: "action.hover" } } : cell}
			/>
			<TextField
				size="small"
				value={row.width}
				placeholder={stopped ? "—" : "Width"}
				error={circled}
				onChange={(e) => onChange(index, "width", e.target.value)}
				onKeyDown={keyDown("width")}
				inputRef={(el: HTMLInputElement | null) => registerInput(`${index}-width`, el)}
				inputProps={{ "aria-label": `Row ${index + 1} width`, inputMode: "text" }}
				sx={{
					...cell,
					...(circled && { "& .MuiInputBase-input": { ...cell["& .MuiInputBase-input"], color: "error.main", fontWeight: 700 } }),
				}}
			/>
			<TextField
				size="small"
				value={row.recheck}
				placeholder={circled ? "Re-check" : ""}
				disabled={!circled && row.recheck === ""}
				onChange={(e) => onChange(index, "recheck", e.target.value)}
				onKeyDown={keyDown("recheck")}
				inputRef={(el: HTMLInputElement | null) => registerInput(`${index}-recheck`, el)}
				inputProps={{ "aria-label": `Row ${index + 1} re-check width`, inputMode: "decimal" }}
				sx={cell}
			/>
		</Box>
	);
});

export default function WidthPicksForm({
	coId,
	branchId,
	entryDate,
	setup,
	onSaved,
	editing,
	onCancelEdit,
	autoOpened,
	dirtyRef,
	existingSheets,
	onEditExisting,
}: Props) {
	const [itemId, setItemId] = React.useState<number | "">("");
	const [clothType, setClothType] = React.useState("");
	const [stdWidth, setStdWidth] = React.useState(DEFAULT_STD_WIDTH_CM);
	const [inspector, setInspector] = React.useState("");
	const [remarks, setRemarks] = React.useState("");
	const [rows, setRows] = React.useState<RowState[]>(() => buildRows(setup.looms, null));
	const [saving, setSaving] = React.useState(false);
	const [error, setError] = React.useState<string | null>(null);
	const [snack, setSnack] = React.useState<string | null>(null);

	const stdWidthN = num(stdWidth);

	const resetSheet = React.useCallback(() => {
		setRows(buildRows(setup.looms, null));
		setRemarks("");
		setError(null);
		dirtyRef.current = false;
	}, [setup.looms, dirtyRef]);

	// New date: start from the master looms. Must stay above the load effect below, so a
	// saved sheet for that date wins.
	React.useEffect(() => {
		resetSheet();
	}, [entryDate, resetSheet]);

	// Load a saved sheet into the form (date picked, or Edit clicked).
	const wasEditingRef = React.useRef(false);
	React.useEffect(() => {
		if (!editing) {
			// The open sheet was closed (e.g. deleted): don't leave its readings behind.
			if (wasEditingRef.current) resetSheet();
			wasEditingRef.current = false;
			return;
		}
		wasEditingRef.current = true;
		setItemId(editing.item_id ?? "");
		setClothType(editing.cloth_type ?? "");
		setStdWidth(numText(editing.std_width_cm) || DEFAULT_STD_WIDTH_CM);
		setInspector(editing.inspector_name ?? "");
		setRemarks(editing.remarks ?? "");
		setRows(buildRows(setup.looms, editing));
		setError(null);
		dirtyRef.current = false;
	}, [editing, setup.looms, resetSheet, dirtyRef]);

	const cancelEdit = () => {
		if (dirtyRef.current && !confirm("Discard the unsaved loom readings?")) return;
		resetSheet();
		onCancelEdit();
	};

	// Keyboard flow: Loom → Width → (Re-check if circled) → next row's Loom.
	const inputs = React.useRef(new Map<string, HTMLInputElement>());
	const registerInput = React.useCallback((key: string, el: HTMLInputElement | null) => {
		if (el) inputs.current.set(key, el);
		else inputs.current.delete(key);
	}, []);
	const rowsRef = React.useRef(rows);
	rowsRef.current = rows;
	const stdRef = React.useRef(stdWidthN);
	stdRef.current = stdWidthN;

	const onChange = React.useCallback((i: number, field: RowField, value: string) => {
		dirtyRef.current = true;
		setRows((prev) => {
			const next = prev.slice();
			const r = { ...next[i], [field]: value };
			// Clearing / fixing the first reading drops a stale re-check.
			if (field === "width") {
				const w = num(value);
				const std = stdRef.current;
				if (!(w != null && std != null && w < std)) r.recheck = "";
			}
			next[i] = r;
			return next;
		});
	}, [dirtyRef]);

	const onEnter = React.useCallback((i: number, field: RowField) => {
		const r = rowsRef.current[i];
		const w = num(r.width);
		const std = stdRef.current;
		// The loom no is usually pre-filled: go straight to the next width.
		const nextFilled = (rowsRef.current[i + 1]?.loomNo ?? "").trim() !== "";
		let target = `${i + 1}-${nextFilled ? "width" : "loomNo"}`;
		if (field === "loomNo") target = `${i}-width`;
		else if (field === "width" && w != null && std != null && w < std) target = `${i}-recheck`;
		inputs.current.get(target)?.focus();
	}, []);

	const addRows = () => setRows((prev) => [...prev, ...blankRows(ADD_ROWS)]);

	// Live tally, as written at the foot of the register.
	const tally = React.useMemo(() => {
		const used = rows.filter((r) => r.loomNo.trim() !== "" && !isUnchecked(r));
		const running = used.filter((r) => num(r.width) != null);
		const finals = running.map((r) => num(r.recheck) ?? (num(r.width) as number));
		const below = stdWidthN == null ? 0 : running.filter((r) => (num(r.width) as number) < stdWidthN).length;
		const avg = finals.length ? finals.reduce((a, b) => a + b, 0) / finals.length : null;
		return { looms: used.length, running: running.length, stopped: used.length - running.length, below, avg };
	}, [rows, stdWidthN]);

	const loomIdByCode = React.useMemo(() => {
		const m = new Map<string, number>();
		for (const l of setup.looms) {
			// Short code (the register loom no) is set last so it wins any clash.
			for (const code of [l.mech_code, l.machine_name]) {
				if (code && !m.has(loomKey(code))) m.set(loomKey(code), l.machine_id);
			}
		}
		for (const l of setup.looms) {
			const no = loomNoOf(l);
			if (no) m.set(loomKey(no), l.machine_id);
		}
		return m;
	}, [setup.looms]);

	const handleSave = async () => {
		setError(null);
		if (itemId === "") return setError("Select a cloth quality.");
		if (stdWidthN == null || stdWidthN <= 0) return setError("Std Width (cm) must be greater than 0.");

		const touched = rows
			.map((r, i) => ({ r, i }))
			.filter(({ r }) => !isUnchecked(r))
			.filter(({ r }) => r.loomNo.trim() !== "" || r.width.trim() !== "" || r.recheck.trim() !== "");
		if (touched.length === 0) return setError("Enter at least one loom.");

		const seen = new Set<string>();
		for (const { r, i } of touched) {
			const loom = r.loomNo.trim();
			if (!loom) return setError(`Row ${i + 1}: enter the loom no.`);
			if (seen.has(loom.toUpperCase())) return setError(`Loom ${loom} is entered twice.`);
			seen.add(loom.toUpperCase());
			if (r.width.trim() !== "" && !isStoppedWidth(r.width) && (num(r.width) ?? 0) <= 0)
				return setError(`Loom ${loom}: width must be a number greater than 0, or - if stopped.`);
			if (r.recheck.trim() !== "" && (num(r.recheck) ?? 0) <= 0)
				return setError(`Loom ${loom}: re-check width must be a number greater than 0.`);
		}
		if (!touched.some(({ r }) => num(r.width) != null)) return setError("Enter at least one loom width.");

		const body: WidthPicksPayload = {
			co_id: Number(coId),
			branch_id: branchId,
			entry_date: entryDate,
			item_id: Number(itemId),
			std_width_cm: stdWidthN,
			std_picks: null,
			cloth_type: clothType.trim() || null,
			inspector_name: inspector.trim() || null,
			remarks: remarks.trim() || null,
			rows: touched.map(({ r }) => {
				const loom = r.loomNo.trim();
				return {
					loom_id: loomIdByCode.get(loom.toUpperCase()) ?? null,
					loom_no: loom,
					width_cm: num(r.width),
					recheck_width_cm: num(r.recheck),
					picks_dm: null,
				};
			}),
		};
		const parsed = payloadSchema.safeParse(body);
		if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Invalid entry.");

		setSaving(true);
		const { error: err } = editing
			? await fetchWithCookie<{ message: string }>(apiRoutesPortalMasters.WIDTH_PICKS_UPDATE, "POST", {
					...parsed.data,
					width_picks_id: editing.width_picks_id,
				})
			: await fetchWithCookie<{ message: string }>(
					apiRoutesPortalMasters.WIDTH_PICKS_CREATE,
					"POST",
					parsed.data
				);
		setSaving(false);
		if (err) return setError(err);
		setSnack(editing ? `Sheet #${editing.width_picks_id} updated` : "Width check saved");
		// Keep quality / type / std / checked-by so the next sheet is quick to punch.
		resetSheet();
		if (editing) onCancelEdit();
		onSaved();
	};

	const perCol = Math.ceil(rows.length / REGISTER_COLUMNS);
	const colHeader = (
		<Box
			sx={{
				display: "grid",
				gridTemplateColumns: "1fr 1fr 1fr",
				gap: 0.5,
				textAlign: "center",
				fontWeight: 700,
				fontSize: 13,
			}}
		>
			<span>Loom No</span>
			<span>Width</span>
			<span>Re-check</span>
		</Box>
	);

	return (
		<Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
			<Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
				Loom Width Check Report
			</Typography>
			{editing ? (
				<Alert
					severity="warning"
					action={
						<Button color="inherit" size="small" onClick={cancelEdit}>
							{autoOpened ? "New sheet" : "Cancel edit"}
						</Button>
					}
				>
					Editing sheet #{editing.width_picks_id}. Saving replaces all of its loom readings.
				</Alert>
			) : null}
			<Box
				sx={{
					display: "grid",
					gap: 2,
					gridTemplateColumns: {
						xs: "1fr",
						sm: "repeat(2, minmax(0, 1fr))",
						md: "2fr 1fr 1fr 2fr",
					},
				}}
			>
				<Autocomplete
					options={setup.cloth_qualities}
					getOptionLabel={(q) => q.item_name ?? q.item_code ?? `#${q.item_id}`}
					value={setup.cloth_qualities.find((q) => q.item_id === itemId) ?? null}
					onChange={(_, newVal) => {
						const id = newVal ? newVal.item_id : "";
						// One sheet per quality per day: re-picking a saved quality opens that sheet.
						const saved = existingSheets.find(
							(b) => b.item_id === id && b.width_picks_id !== editing?.width_picks_id
						);
						if (saved) {
							if (dirtyRef.current && !confirm("Discard the unsaved loom readings?")) return;
							setSnack(`Sheet #${saved.width_picks_id} already exists for this quality today, opened for editing`);
							onEditExisting(saved);
							return;
						}
						// On a sheet opened by date, another quality means a new sheet, not a change to
						// the saved one. (After clicking Edit it corrects the saved sheet's quality.)
						if (editing && autoOpened && id !== "" && id !== editing.item_id) {
							if (dirtyRef.current && !confirm("Discard the unsaved loom readings and start a new sheet?")) return;
							resetSheet();
							onCancelEdit();
						}
						setItemId(id);
					}}
					size="small"
					noOptionsText="No jute cloth items (item type 5) found for this company"
					renderInput={(params) => <TextField {...params} label="Cloth Quality" />}
					isOptionEqualToValue={(opt, val) => opt.item_id === val.item_id}
				/>
				<TextField
					label="Type"
					value={clothType}
					onChange={(e) => setClothType(e.target.value)}
					size="small"
					placeholder="e.g. B"
					inputProps={{ maxLength: 20 }}
				/>
				<TextField
					label="Std Width (cm)"
					value={stdWidth}
					onChange={(e) => setStdWidth(e.target.value)}
					size="small"
					inputProps={{ inputMode: "decimal" }}
					helperText="Widths below this are circled"
				/>
				<TextField
					label="Checked by"
					value={inspector}
					onChange={(e) => setInspector(e.target.value)}
					size="small"
					inputProps={{ maxLength: 120 }}
				/>
			</Box>

			<Divider />

			<Typography variant="body2" color="text.secondary">
				Loom numbers come from the machine master. Type the width and press Enter to move on.
				Type - for a stopped loom. Looms left blank are not saved. A width below standard is
				circled in red; enter the re-check reading beside it.
			</Typography>

			{/* Register: 3 side-by-side columns on desktop, one list on phones. */}
			<Box
				sx={{
					display: "grid",
					columnGap: 3,
					rowGap: 0.5,
					gridTemplateColumns: { xs: "1fr", md: `repeat(${REGISTER_COLUMNS}, minmax(0, 1fr))` },
					gridTemplateRows: { md: `auto repeat(${perCol}, auto)` },
					gridAutoFlow: { xs: "row", md: "column" },
				}}
			>
				{rows.map((r, i) => (
					<React.Fragment key={i}>
						{i % perCol === 0 ? (
							<Box sx={{ display: { xs: i === 0 ? "block" : "none", md: "block" } }}>{colHeader}</Box>
						) : null}
						<RegisterRow
							index={i}
							row={r}
							stdWidth={stdWidthN}
							onChange={onChange}
							onEnter={onEnter}
							registerInput={registerInput}
						/>
					</React.Fragment>
				))}
			</Box>
			{setup.looms.length === 0 ? (
				<Box>
					<Button startIcon={<AddIcon size={16} />} onClick={addRows} size="small">
						Add {ADD_ROWS} lines
					</Button>
				</Box>
			) : null}

			<Box sx={{ display: "flex", gap: 3, flexWrap: "wrap", fontSize: 14 }}>
				<span>Looms: {tally.looms}</span>
				<span>Running: {tally.running}</span>
				<span>Stopped: {tally.stopped}</span>
				<Box component="span" sx={{ color: tally.below ? "error.main" : undefined }}>
					Below std: {tally.below}
				</Box>
				<span>Avg width: {tally.avg != null ? tally.avg.toFixed(2) : "—"} cm</span>
			</Box>

			<TextField
				label="Remarks"
				value={remarks}
				onChange={(e) => setRemarks(e.target.value)}
				size="small"
				multiline
				minRows={2}
				placeholder="e.g. Minimum 58 cm should be kept in weaving stage."
				inputProps={{ maxLength: 500 }}
			/>

			{error ? (
				<Alert severity="error" onClose={() => setError(null)}>
					{error}
				</Alert>
			) : null}

			<Box
				sx={{
					position: { xs: "sticky", md: "static" },
					bottom: 0,
					bgcolor: "background.paper",
					py: 1,
					display: "flex",
					justifyContent: { xs: "stretch", md: "flex-end" },
				}}
			>
				<Button
					variant="contained"
					startIcon={<SaveIcon size={18} />}
					onClick={handleSave}
					disabled={saving}
					sx={{ minHeight: 44, width: { xs: "100%", md: "auto" } }}
				>
					{saving ? "Saving…" : editing ? "Update" : "Save"}
				</Button>
			</Box>

			<Snackbar
				open={!!snack}
				autoHideDuration={3000}
				onClose={() => setSnack(null)}
				message={snack ?? ""}
			/>
		</Box>
	);
}
