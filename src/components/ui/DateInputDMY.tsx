"use client";

import * as React from "react";
import { IconButton, InputAdornment, TextField, type TextFieldProps } from "@mui/material";
import { CalendarDays } from "lucide-react";

/** "2026-11-29" → "29-11-2026" ("" when not a full ISO date). */
export function isoToDmy(iso: string): string {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
	return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

/** "29-11-2026" (also "29/11/2026", "29.11.2026") → "2026-11-29"; null when not a real date. */
export function dmyToIso(dmy: string): string | null {
	const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(dmy.trim());
	if (!m) return null;
	const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
	const dt = new Date(Date.UTC(y, mo - 1, d));
	if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
	return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export interface DateInputDMYProps
	extends Omit<TextFieldProps, "value" | "onChange" | "type" | "defaultValue"> {
	/** ISO date (yyyy-mm-dd) — the same value a native date input would hold. */
	value: string;
	/** Called with the ISO date (yyyy-mm-dd) once a complete, valid date is entered or picked. */
	onChange: (iso: string) => void;
}

/**
 * Date field that always shows and accepts dd-mm-yyyy, whatever the browser locale
 * (a native `type="date"` input follows the OS locale, e.g. mm/dd/yyyy). Value in and out
 * stays ISO yyyy-mm-dd so callers and API params are unchanged. The calendar button opens
 * the browser's native picker.
 */
export default function DateInputDMY({ value, onChange, error, helperText, ...rest }: DateInputDMYProps) {
	const [text, setText] = React.useState(() => isoToDmy(value));
	const pickerRef = React.useRef<HTMLInputElement>(null);

	// Follow external changes (e.g. parent resets the date) without clobbering typing.
	React.useEffect(() => {
		setText((prev) => (dmyToIso(prev) === value ? prev : isoToDmy(value)));
	}, [value]);

	const invalid = text.trim() !== "" && dmyToIso(text) == null;

	const handleText = (raw: string) => {
		setText(raw);
		const iso = dmyToIso(raw);
		if (iso && iso !== value) onChange(iso);
	};

	const openPicker = () => {
		const el = pickerRef.current;
		if (!el) return;
		if (typeof el.showPicker === "function") el.showPicker();
		else el.click();
	};

	return (
		// Relative wrapper so the native calendar pops up under this field.
		<span
			style={{
				position: "relative",
				display: rest.fullWidth ? "flex" : "inline-flex",
				width: rest.fullWidth ? "100%" : undefined,
			}}
		>
			<TextField
				{...rest}
				value={text}
				onChange={(e) => handleText(e.target.value)}
				placeholder="dd-mm-yyyy"
				error={error || invalid}
				helperText={invalid ? "Use dd-mm-yyyy" : helperText}
				InputProps={{
					endAdornment: (
						<InputAdornment position="end">
							<IconButton size="small" edge="end" aria-label="Open calendar" onClick={openPicker}>
								<CalendarDays size={18} />
							</IconButton>
						</InputAdornment>
					),
				}}
				inputProps={{ inputMode: "numeric", maxLength: 10, "aria-label": rest.label ? undefined : "Date (dd-mm-yyyy)" }}
			/>
			{/* Hidden native input — only used for its calendar popup. */}
			<input
				ref={pickerRef}
				type="date"
				value={value}
				onChange={(e) => e.target.value && onChange(e.target.value)}
				tabIndex={-1}
				aria-hidden
				style={{ position: "absolute", left: 0, bottom: 0, opacity: 0, width: 0, height: 0, pointerEvents: "none" }}
			/>
		</span>
	);
}
