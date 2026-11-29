"use client";

import * as React from "react";
import {
	Alert,
	Autocomplete,
	Box,
	Button,
	CircularProgress,
	MenuItem,
	TextField,
} from "@mui/material";
import { fetchWithCookie } from "@/utils/apiClient2";
import { apiRoutesPortalMasters } from "@/utils/api";
import RegisterReadingsTable from "@/app/dashboardportal/juteSQC/_shared/RegisterReadingsTable";
import { computeRegister, type RegisterUnit } from "@/app/dashboardportal/juteSQC/_shared/sliverRegister";
import type { SliverBlock, SliverTest } from "../types";

type SpellOption = { spell_id: number; spell_code: string };
type MachineOption = { machine_id: number; machine_name: string; mech_code?: string | null };
type Setup = { spells: SpellOption[]; machines: MachineOption[] };

/** Setup endpoint per test — gives the machine + spell pickers. */
const SETUP_ROUTE: Record<SliverTest, string> = {
	breaker: apiRoutesPortalMasters.BREAKER_CARD_SWT_SETUP,
	card: apiRoutesPortalMasters.CARD_SLIVER_WT_SETUP,
	draw: apiRoutesPortalMasters.DRAW_SLIVER_WT_SETUP,
	fin_draw: apiRoutesPortalMasters.FIN_DRAW_SLIVER_WT_SETUP,
	spreader: apiRoutesPortalMasters.SPREADER_SLIVER_WT_SETUP,
};

/** Stored weight back to the register grams (wt / factor), trimmed for the input box. */
const toGramText = (wt: number | null, factor: number): string =>
	wt == null || !factor ? "" : String(Math.round((wt / factor) * 10) / 10);

const machineLabel = (m: MachineOption) =>
	m.mech_code && m.mech_code !== m.machine_name ? `${m.machine_name} (${m.mech_code})` : m.machine_name;

export interface EditReadingPanelProps {
	/** Saved reading-set shown for editing (must carry test + id). */
	block: SliverBlock;
	coId: string;
	branchId: number;
	/** Called after a successful save so the report can refetch. */
	onSaved: () => void;
}

/**
 * Inline editor for one saved sliver reading-set, shown when its report row is opened:
 * machine, spell, quality and every gm / MR% reading in an entry box (register layout).
 * Weights are sent in the working unit (gm × factor); the server recomputes the stats.
 */
export default function EditReadingPanel({ block, coId, branchId, onSaved }: EditReadingPanelProps) {
	const [setup, setSetup] = React.useState<Setup | null>(null);
	const [mcId, setMcId] = React.useState<number | null>(null);
	const [spellId, setSpellId] = React.useState<number | "">("");
	const [quality, setQuality] = React.useState("");
	const [grams, setGrams] = React.useState<string[]>([]);
	const [mrs, setMrs] = React.useState<string[]>([]);
	const [saving, setSaving] = React.useState(false);
	const [error, setError] = React.useState<string | null>(null);
	const [saved, setSaved] = React.useState(false);

	const unit = React.useMemo<RegisterUnit | null>(
		() =>
			block?.factor
				? {
						sampleSize: block.readings.length,
						gmLabel: block.gm_label ?? "Wt (gm)",
						wtLabel: block.wt_label ?? "Wt",
						wtUnit: "lbs",
						factor: block.factor,
				  }
				: null,
		[block]
	);

	// Seed the form from the saved values (also used by Reset).
	const reset = React.useCallback(() => {
		setMcId(block.mc_id);
		setSpellId(block.spell_id ?? "");
		setQuality(block.quality ?? "");
		setGrams(block.readings.map((r) => toGramText(r.wt, block.factor ?? 0)));
		setMrs(block.readings.map((r) => (r.mr_pct == null ? "" : String(r.mr_pct))));
		setError(null);
	}, [block]);
	React.useEffect(() => {
		reset();
	}, [reset]);

	// Machine / spell pickers for this test.
	React.useEffect(() => {
		if (!block.test) return;
		let cancelled = false;
		setSetup(null);
		void fetchWithCookie<{ data: Setup }>(
			`${SETUP_ROUTE[block.test]}?co_id=${coId}&branch_id=${branchId}`,
			"GET"
		).then(({ data, error: err }) => {
			if (cancelled) return;
			if (err || !data) setError(err ?? "Failed to load machines");
			else setSetup({ spells: data.data?.spells ?? [], machines: data.data?.machines ?? [] });
		});
		return () => {
			cancelled = true;
		};
	}, [block.test, coId, branchId]);

	const { lines, summary } = React.useMemo(
		() => (unit ? computeRegister(grams, mrs, unit) : { lines: [], summary: null }),
		[grams, mrs, unit]
	);
	const invalid = mcId == null || quality.trim() === "" || summary == null;

	const handleSave = async () => {
		if (!block.test || block.id == null || invalid) {
			setError("Select a machine, enter the quality, and fill every gm and MR% reading.");
			return;
		}
		setSaving(true);
		setError(null);
		setSaved(false);
		const { error: err } = await fetchWithCookie<{ data: { message: string } }>(
			apiRoutesPortalMasters.SQC_REPORT_SLIVER_UPDATE,
			"PUT",
			{
				test: block.test,
				id: block.id,
				co_id: Number(coId),
				mc_id: mcId,
				spell_id: spellId === "" ? null : Number(spellId),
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
		setSaved(true);
		onSaved();
	};

	const setAt = (setter: React.Dispatch<React.SetStateAction<string[]>>) => (i: number, v: string) =>
		setter((prev) => prev.map((x, idx) => (idx === i ? v : x)));

	return (
		<Box sx={{ py: 1.5, display: "flex", flexDirection: "column", gap: 1.5 }}>
				{!setup && !error ? (
					<Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
						<CircularProgress size={28} />
					</Box>
				) : (
					<Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
						<Box
							sx={{
								display: "grid",
								gap: 2,
								gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" },
								maxWidth: 900,
							}}
						>
							<Autocomplete
								options={setup?.machines ?? []}
								getOptionLabel={machineLabel}
								value={setup?.machines.find((m) => m.machine_id === mcId) ?? null}
								onChange={(_, val) => setMcId(val ? val.machine_id : null)}
								size="small"
								renderInput={(params) => <TextField {...params} label="Machine" />}
								isOptionEqualToValue={(opt, val) => opt.machine_id === val.machine_id}
							/>
							<TextField
								select
								label="Spell"
								size="small"
								value={spellId}
								onChange={(e) => setSpellId(e.target.value === "" ? "" : Number(e.target.value))}
							>
								<MenuItem value="">
									<em>None</em>
								</MenuItem>
								{(setup?.spells ?? []).map((s) => (
									<MenuItem key={s.spell_id} value={s.spell_id}>
										{s.spell_code}
									</MenuItem>
								))}
							</TextField>
							<TextField
								label="Quality"
								size="small"
								value={quality}
								onChange={(e) => setQuality(e.target.value)}
								inputProps={{ maxLength: 100 }}
							/>
						</Box>
						{unit ? (
							<RegisterReadingsTable
								unit={unit}
								grams={grams}
								mrs={mrs}
								onGramChange={setAt(setGrams)}
								onMrChange={setAt(setMrs)}
							/>
						) : null}
					</Box>
				)}
				{error ? (
					<Alert severity="error" onClose={() => setError(null)}>
						{error}
					</Alert>
				) : null}
			{saved ? (
				<Alert severity="success" onClose={() => setSaved(false)}>
					Reading updated
				</Alert>
			) : null}
			<Box sx={{ display: "flex", gap: 1, justifyContent: "flex-end", maxWidth: 900 }}>
				<Button onClick={reset} disabled={saving}>
					Reset
				</Button>
				<Button variant="contained" onClick={handleSave} disabled={invalid || saving}>
					{saving ? "Saving…" : "Save Changes"}
				</Button>
			</Box>
		</Box>
	);
}
