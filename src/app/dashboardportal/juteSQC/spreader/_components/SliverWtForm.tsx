"use client";

import * as React from "react";
import { Alert, Autocomplete, Box, Button, MenuItem, Snackbar, TextField } from "@mui/material";
import { Plus as AddIcon } from "lucide-react";
import { fetchWithCookie } from "@/utils/apiClient2";
import { apiRoutesPortalMasters } from "@/utils/api";
import RegisterReadingsTable from "../../_shared/RegisterReadingsTable";
import {
	UNIT_GM5_LBS100,
	computeRegister,
	emptyRegisterReadings,
} from "../../_shared/sliverRegister";
import {
	SLIVER_DEFAULT_SAMPLE_LENGTH_YDS,
	SLIVER_DEFAULT_WEIGHT_BASIS,
	type SliverWtCreatePayload,
	type SliverWtRow,
	type SpreaderSetup,
} from "../types/spreaderSqcTypes";

type Props = {
	coId: string;
	branchId: number;
	entryDate: string;
	setup: SpreaderSetup;
	onSaved: () => void;
	/** Saved sample picked in the day grid — prefills the form and Save updates it. */
	editRow?: SliverWtRow | null;
	/** Leave edit mode (after an update or on Cancel). */
	onCancelEdit?: () => void;
};

const UNIT = UNIT_GM5_LBS100;

/** Stored lbs/100 yds back to the register grams for the edit boxes. */
const toGramText = (wt: number) => String(Math.round((wt / UNIT.factor) * 10) / 10);

/**
 * R-08-03 entry form in the register layout (same as Breaker Card): Machine, Spell, Quality
 * (free text), then 4 cuts in gm / 5 yds → lbs / 100 yds with MR% each, regained to STD MR 20%.
 * Weights are sent in lbs / 100 yds; the server recomputes and persists the stats.
 */
export default function SliverWtForm({ coId, branchId, entryDate, setup, onSaved, editRow, onCancelEdit }: Props) {
	const [machineId, setMachineId] = React.useState<number | "">("");
	const [spellId, setSpellId] = React.useState<number | "">("");
	const [quality, setQuality] = React.useState("");
	const [grams, setGrams] = React.useState<string[]>(() => emptyRegisterReadings(UNIT.sampleSize));
	const [mrs, setMrs] = React.useState<string[]>(() => emptyRegisterReadings(UNIT.sampleSize));
	const [saving, setSaving] = React.useState(false);
	const [error, setError] = React.useState<string | null>(null);
	const [snack, setSnack] = React.useState<string | null>(null);

	// Edit mode: load the picked sample's machine / spell / quality / readings.
	React.useEffect(() => {
		if (!editRow) return;
		setMachineId(editRow.mc_id ?? "");
		setSpellId(editRow.spell_id ?? "");
		setQuality(editRow.quality || editRow.jute_quality || "");
		const w = editRow.observed_weights ?? [];
		const m = editRow.mr_pcts ?? [];
		setGrams(Array.from({ length: UNIT.sampleSize }, (_, i) => (w[i] != null ? toGramText(Number(w[i])) : "")));
		setMrs(Array.from({ length: UNIT.sampleSize }, (_, i) => (m[i] != null ? String(m[i]) : "")));
		setError(
			w.length > UNIT.sampleSize
				? `This old sample has ${w.length} readings; only the first ${UNIT.sampleSize} are kept on update.`
				: null
		);
	}, [editRow]);

	const clearReadings = () => {
		setGrams(emptyRegisterReadings(UNIT.sampleSize));
		setMrs(emptyRegisterReadings(UNIT.sampleSize));
	};

	const cancelEdit = () => {
		clearReadings();
		setError(null);
		onCancelEdit?.();
	};

	const setGram = (i: number, value: string) =>
		setGrams((prev) => prev.map((w, idx) => (idx === i ? value : w)));
	const setMr = (i: number, value: string) =>
		setMrs((prev) => prev.map((m, idx) => (idx === i ? value : m)));

	const { lines, summary } = React.useMemo(() => computeRegister(grams, mrs, UNIT), [grams, mrs]);

	const formInvalid = !machineId || !spellId || quality.trim() === "" || summary == null;

	const handleSave = async () => {
		if (formInvalid) {
			setError("Select machine and spell, enter the quality, and all 4 weights (gm) + 4 MR% readings.");
			return;
		}
		setSaving(true);
		setError(null);
		if (editRow) {
			// Update the picked sample in place (server recomputes the stats).
			const { error: err } = await fetchWithCookie<{ data: { message: string } }>(
				apiRoutesPortalMasters.SQC_REPORT_SLIVER_UPDATE,
				"PUT",
				{
					test: "spreader",
					id: editRow.spreader_sliver_wt_id,
					co_id: Number(coId),
					mc_id: Number(machineId),
					spell_id: Number(spellId),
					quality: quality.trim(),
					weights: lines.map((l) => l.wt as number),
					mr_pcts: lines.map((l) => l.mr as number),
				}
			);
			setSaving(false);
			if (err) {
				setError(err);
				return;
			}
			setSnack(`Sample #${editRow.spreader_sliver_wt_id} updated`);
			clearReadings();
			onCancelEdit?.();
			onSaved();
			return;
		}
		const body: SliverWtCreatePayload = {
			co_id: Number(coId),
			branch_id: branchId,
			entry_date: entryDate,
			spell_id: Number(spellId),
			category: null,
			mc_id: Number(machineId),
			item_id: null,
			quality: quality.trim(),
			sample_length_yds: SLIVER_DEFAULT_SAMPLE_LENGTH_YDS,
			weight_basis: SLIVER_DEFAULT_WEIGHT_BASIS,
			observed_weights: lines.map((l) => l.wt as number),
			mr_pcts: lines.map((l) => l.mr as number),
		};
		const { error: err } = await fetchWithCookie<{
			data: { message: string; spreader_sliver_wt_id: number };
		}>(apiRoutesPortalMasters.SPREADER_SLIVER_WT_CREATE, "POST", body);
		setSaving(false);
		if (err) {
			setError(err);
			return;
		}
		setSnack("Sliver weight sample saved");
		// Keep machine/spell/quality so the inspector can punch many samples quickly.
		clearReadings();
		onSaved();
	};

	return (
		<Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
			{editRow ? (
				<Alert
					severity="info"
					action={
						<Button color="inherit" size="small" onClick={cancelEdit}>
							Cancel edit
						</Button>
					}
				>
					Editing sample #{editRow.spreader_sliver_wt_id} — change the boxes below and click Update Sample.
				</Alert>
			) : null}
			<Box
				sx={{
					display: "grid",
					gap: 2,
					gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" },
					maxWidth: 1080,
				}}
			>
				<Autocomplete
					options={setup.machines}
					getOptionLabel={(m) =>
						m.mech_code && m.mech_code !== m.machine_name ? `${m.machine_name} (${m.mech_code})` : m.machine_name
					}
					value={setup.machines.find((m) => m.machine_id === machineId) ?? null}
					onChange={(_, val) => setMachineId(val ? val.machine_id : "")}
					size="small"
					noOptionsText="No spreader machines found for this branch"
					renderInput={(params) => <TextField {...params} label="Spreader Machine" />}
					isOptionEqualToValue={(opt, val) => opt.machine_id === val.machine_id}
				/>
				<TextField
					select
					label="Spell"
					size="small"
					value={spellId}
					onChange={(e) => setSpellId(e.target.value === "" ? "" : Number(e.target.value))}
				>
					{setup.spells.map((s) => (
						<MenuItem key={s.spell_id} value={s.spell_id}>
							{s.spell_code}
						</MenuItem>
					))}
				</TextField>
				<TextField
					label="Quality"
					placeholder="e.g. R1 Jute"
					value={quality}
					onChange={(e) => setQuality(e.target.value)}
					size="small"
					inputProps={{ maxLength: 100 }}
				/>
			</Box>

			<RegisterReadingsTable unit={UNIT} grams={grams} mrs={mrs} onGramChange={setGram} onMrChange={setMr} />

			{error ? (
				<Alert severity="error" onClose={() => setError(null)}>
					{error}
				</Alert>
			) : null}

			<Box sx={{ display: "flex", justifyContent: { xs: "stretch", md: "flex-end" } }}>
				<Button
					variant="contained"
					startIcon={<AddIcon size={18} />}
					onClick={handleSave}
					disabled={formInvalid || saving}
					sx={{ minHeight: 44, width: { xs: "100%", md: "auto" } }}
				>
					{saving ? "Saving…" : editRow ? "Update Sample" : "Save Sample"}
				</Button>
			</Box>

			<Snackbar open={!!snack} autoHideDuration={3000} onClose={() => setSnack(null)} message={snack ?? ""} />
		</Box>
	);
}
