"use client";

import * as React from "react";
import { Alert, Autocomplete, Box, Button, MenuItem, Snackbar, TextField } from "@mui/material";
import { Save as SaveIcon } from "lucide-react";
import { fetchWithCookie } from "@/utils/apiClient2";
import { apiRoutesPortalMasters } from "@/utils/api";
import type { CardSliverRow, CardSliverSetup } from "../types";
import RegisterReadingsTable from "../../_shared/RegisterReadingsTable";
import {
	UNIT_GM5_LBS100,
	computeRegister,
	emptyRegisterReadings,
} from "../../_shared/sliverRegister";

type Props = {
	coId: string;
	branchId: number;
	entryDate: string;
	setup: CardSliverSetup;
	onSaved: () => void;
	/** Saved row picked in the day grid — prefills the form and Save updates it. */
	editRow?: CardSliverRow | null;
	/** Leave edit mode (after an update or on Cancel). */
	onCancelEdit?: () => void;
};

/** Stored lbs/100 yds back to the register grams for the edit boxes. */
const toGramText = (wt: number) => String(Math.round((wt / UNIT_GM5_LBS100.factor) * 10) / 10);

const UNIT = UNIT_GM5_LBS100;

const machineLabel = (m: { machine_name: string; mech_code?: string | null }) =>
	m.mech_code && m.mech_code !== m.machine_name ? `${m.machine_name} (${m.mech_code})` : m.machine_name;

export default function EntryForm({ coId, branchId, entryDate, setup, onSaved, editRow, onCancelEdit }: Props) {
	const [section, setSection] = React.useState<string>("");
	const [mcId, setMcId] = React.useState<number | "">("");
	const [spellId, setSpellId] = React.useState<number | "">("");
	const [quality, setQuality] = React.useState("");
	const [grams, setGrams] = React.useState<string[]>(() => emptyRegisterReadings(UNIT.sampleSize));
	const [mrs, setMrs] = React.useState<string[]>(() => emptyRegisterReadings(UNIT.sampleSize));
	const [saving, setSaving] = React.useState(false);
	const [error, setError] = React.useState<string | null>(null);
	const [snack, setSnack] = React.useState<string | null>(null);

	// Edit mode: load the picked row's section / machine / spell / quality / readings.
	React.useEffect(() => {
		if (!editRow) return;
		setSection(editRow.section ?? "");
		setMcId(editRow.mc_id ?? "");
		setSpellId(editRow.spell_id ?? "");
		setQuality(editRow.quality || editRow.jute_quality || "");
		const n = UNIT.sampleSize;
		setGrams(Array.from({ length: n }, (_, i) => (editRow.weights?.[i] != null ? toGramText(Number(editRow.weights[i])) : "")));
		setMrs(Array.from({ length: n }, (_, i) => (editRow.mr_pcts?.[i] != null ? String(editRow.mr_pcts[i]) : "")));
		setError(null);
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

	// Live register preview — server recomputes on save and is authoritative.
	const { lines, summary: preview } = React.useMemo(
		() => computeRegister(grams, mrs, UNIT),
		[grams, mrs]
	);

	const formInvalid = !section || !mcId || !spellId || quality.trim() === "" || preview == null;

	const handleSave = async () => {
		if (formInvalid) {
			setError("Select section, machine, spell and quality, and enter all 4 weights (gm) + 4 MR% readings.");
			return;
		}
		setSaving(true);
		setError(null);
		if (editRow) {
			// Update the picked reading-set in place (server recomputes the stats).
			const { error: err } = await fetchWithCookie<{ data: { message: string } }>(
				apiRoutesPortalMasters.SQC_REPORT_SLIVER_UPDATE,
				"PUT",
				{
					test: "card",
					id: editRow.card_sliver_wt_id,
					co_id: Number(coId),
					section,
					mc_id: Number(mcId),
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
			setSnack(`Reading #${editRow.card_sliver_wt_id} updated`);
			clearReadings();
			onCancelEdit?.();
			onSaved();
			return;
		}
		const body = {
			co_id: Number(coId),
			branch_id: branchId,
			entry_date: entryDate,
			// One row per save; weights are stored in lbs/100 yds (the register's working unit).
			rows: [
				{
					section,
					mc_id: Number(mcId),
					spell_id: Number(spellId),
					quality: quality.trim(),
					weights: lines.map((l) => l.wt as number),
					mr_pcts: lines.map((l) => l.mr as number),
				},
			],
		};
		const { error: err } = await fetchWithCookie<{ data: { count: number } }>(
			apiRoutesPortalMasters.CARD_SLIVER_WT_CREATE,
			"POST",
			body
		);
		setSaving(false);
		if (err) {
			setError(err);
			return;
		}
		setSnack("Card sliver reading saved");
		// Keep section/machine/spell/quality so the inspector can punch many sets quickly.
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
					Editing reading #{editRow.card_sliver_wt_id} — change the boxes below and click Update Reading.
				</Alert>
			) : null}
			<Box
				sx={{
					display: "grid",
					gap: 2,
					gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" },
				}}
			>
				<TextField
					select
					label="Section"
					size="small"
					value={section}
					onChange={(e) => setSection(e.target.value)}
				>
					{setup.sections.map((s) => (
						<MenuItem key={s} value={s}>
							{s}
						</MenuItem>
					))}
				</TextField>
				<Autocomplete
					options={setup.machines}
					getOptionLabel={machineLabel}
					value={setup.machines.find((m) => m.machine_id === mcId) ?? null}
					onChange={(_, val) => setMcId(val ? val.machine_id : "")}
					size="small"
					noOptionsText="No machines found for this branch"
					renderInput={(params) => <TextField {...params} label="Machine (MC No.)" />}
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
					placeholder="e.g. 22 lbs, Mesta"
					value={quality}
					onChange={(e) => setQuality(e.target.value)}
					size="small"
					inputProps={{ maxLength: 100 }}
				/>
			</Box>

			<RegisterReadingsTable
				unit={UNIT}
				grams={grams}
				mrs={mrs}
				onGramChange={setGram}
				onMrChange={setMr}
			/>

			{error ? (
				<Alert severity="error" onClose={() => setError(null)}>
					{error}
				</Alert>
			) : null}

			<Box sx={{ display: "flex", justifyContent: { xs: "stretch", md: "flex-end" } }}>
				<Button
					variant="contained"
					startIcon={<SaveIcon size={18} />}
					onClick={handleSave}
					disabled={formInvalid || saving}
					sx={{ minHeight: 44, width: { xs: "100%", md: "auto" } }}
				>
					{saving ? "Saving…" : editRow ? "Update Reading" : "Save Reading"}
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
