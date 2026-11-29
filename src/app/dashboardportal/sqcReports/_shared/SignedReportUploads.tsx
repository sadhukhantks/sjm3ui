"use client";

import * as React from "react";
import axios from "axios";
import {
	Alert,
	Box,
	Button,
	Chip,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	IconButton,
	Paper,
	TextField,
	Tooltip,
	Typography,
} from "@mui/material";
import { Eye, FileSignature, Trash2, Upload } from "lucide-react";
import { z } from "zod";
import { fetchWithCookie } from "@/utils/apiClient2";
import { apiRoutesPortalMasters } from "@/utils/api";

/** Report keys accepted by the backend (sqc_reports.SQC_REPORT_TYPES). */
export type SqcReportKey = "sliver_weight" | "jute_bag_test" | "width_check" | "yarn_test";

type UploadRow = {
	report_upload_id: number;
	file_name: string;
	content_type: string;
	file_size: number;
	remarks: string | null;
	updated_date_time: string | null;
};

const ACCEPT = "application/pdf,image/jpeg,image/png";
const MAX_BYTES = 10 * 1024 * 1024;

const uploadSchema = z.object({
	file: z
		.instanceof(File, { message: "Choose the signed PDF or photo" })
		.refine((f) => ["application/pdf", "image/jpeg", "image/png"].includes(f.type), "Only PDF, JPG or PNG")
		.refine((f) => f.size > 0 && f.size <= MAX_BYTES, "File must be under 10 MB"),
	remarks: z.string().max(2000, "Remarks are too long"),
});

const fmtSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);

const fmtWhen = (v: string | null) => {
	if (!v) return "";
	const [d, t] = v.split(" ");
	return `${d.split("-").reverse().join("-")} ${t?.slice(0, 5) ?? ""}`;
};

export interface SignedReportUploadsProps {
	reportKey: SqcReportKey;
	coId: string;
	branchId: number;
	/** ISO yyyy-mm-dd — uploads are kept per report date. */
	reportDate: string;
}

/**
 * Signed copies of a report: after the PDF is printed, signed and remarks are written,
 * the scan / photo is uploaded here with typed remarks. Lists, opens and removes copies
 * for the selected date + branch.
 */
export default function SignedReportUploads({ reportKey, coId, branchId, reportDate }: SignedReportUploadsProps) {
	const [rows, setRows] = React.useState<UploadRow[]>([]);
	const [version, setVersion] = React.useState(0);
	const [open, setOpen] = React.useState(false);
	const [file, setFile] = React.useState<File | null>(null);
	const [remarks, setRemarks] = React.useState("");
	const [busy, setBusy] = React.useState(false);
	const [error, setError] = React.useState<string | null>(null);

	React.useEffect(() => {
		if (!reportDate) return;
		let cancelled = false;
		const qs = new URLSearchParams({
			co_id: coId,
			branch_id: String(branchId),
			report_type: reportKey,
			report_date: reportDate,
		});
		void fetchWithCookie<{ data: UploadRow[] }>(`${apiRoutesPortalMasters.SQC_REPORT_UPLOADS}?${qs}`, "GET").then(
			({ data }) => {
				if (!cancelled) setRows(data?.data ?? []);
			}
		);
		return () => {
			cancelled = true;
		};
	}, [reportKey, coId, branchId, reportDate, version]);

	const close = () => {
		setOpen(false);
		setFile(null);
		setRemarks("");
		setError(null);
	};

	const handleUpload = async () => {
		const parsed = uploadSchema.safeParse({ file, remarks });
		if (!parsed.success) {
			setError(parsed.error.issues[0]?.message ?? "Invalid input");
			return;
		}
		const fd = new FormData();
		fd.append("file", parsed.data.file);
		fd.append("co_id", coId);
		fd.append("branch_id", String(branchId));
		fd.append("report_type", reportKey);
		fd.append("report_date", reportDate);
		fd.append("remarks", parsed.data.remarks.trim());
		setBusy(true);
		setError(null);
		try {
			await axios.post(apiRoutesPortalMasters.SQC_REPORT_UPLOAD, fd, { withCredentials: true });
			close();
			setVersion((v) => v + 1);
		} catch (err: unknown) {
			const detail = axios.isAxiosError(err) ? (err.response?.data as { detail?: unknown } | undefined)?.detail : null;
			setError(typeof detail === "string" ? detail : "Upload failed. Please try again.");
		} finally {
			setBusy(false);
		}
	};

	const handleDelete = async (id: number) => {
		if (!window.confirm("Remove this signed copy?")) return;
		const { error: err } = await fetchWithCookie(`${apiRoutesPortalMasters.SQC_REPORT_UPLOAD}/${id}?co_id=${coId}`, "DELETE");
		if (err) {
			setError(err);
			return;
		}
		setVersion((v) => v + 1);
	};

	const viewUrl = (id: number) => `${apiRoutesPortalMasters.SQC_REPORT_UPLOAD_FILE}/${id}?co_id=${coId}`;

	return (
		<Paper variant="outlined" className="p-2 sm:p-3 print:hidden">
			<Box className="flex flex-wrap items-center gap-2">
				<FileSignature size={18} />
				<Typography variant="subtitle2" className="mr-auto">
					Signed copy {rows.length ? <Chip size="small" color="success" label={`${rows.length} uploaded`} /> : null}
				</Typography>
				<Button size="small" variant="outlined" startIcon={<Upload size={16} />} onClick={() => setOpen(true)}>
					Upload signed report
				</Button>
			</Box>

			{rows.length === 0 ? (
				<Typography variant="body2" color="text.secondary" className="mt-1">
					Download the PDF, print, sign and write remarks, then upload the scan or photo here.
				</Typography>
			) : (
				<Box className="mt-2 flex flex-col gap-1">
					{rows.map((r) => (
						<Box key={r.report_upload_id} className="flex flex-wrap items-center gap-2">
							<Tooltip title="Open">
								<IconButton
									size="small"
									component="a"
									href={viewUrl(r.report_upload_id)}
									target="_blank"
									rel="noopener noreferrer"
								>
									<Eye size={16} />
								</IconButton>
							</Tooltip>
							<Typography variant="body2" sx={{ fontWeight: 600 }}>
								{r.file_name}
							</Typography>
							<Typography variant="caption" color="text.secondary">
								{fmtSize(r.file_size)} · {fmtWhen(r.updated_date_time)}
							</Typography>
							{r.remarks ? (
								<Typography variant="body2" sx={{ flexBasis: "100%", pl: 5, whiteSpace: "pre-line" }}>
									Remarks: {r.remarks}
								</Typography>
							) : null}
							<Tooltip title="Remove">
								<IconButton
									size="small"
									color="error"
									className="ml-auto"
									onClick={() => handleDelete(r.report_upload_id)}
								>
									<Trash2 size={16} />
								</IconButton>
							</Tooltip>
						</Box>
					))}
				</Box>
			)}
			{error && !open ? (
				<Alert severity="error" className="mt-2" onClose={() => setError(null)}>
					{error}
				</Alert>
			) : null}

			<Dialog open={open} onClose={busy ? undefined : close} maxWidth="sm" fullWidth>
				<DialogTitle>Upload signed report — {reportDate.split("-").reverse().join("-")}</DialogTitle>
				<DialogContent dividers className="flex flex-col gap-2">
					<Button variant="outlined" component="label" startIcon={<Upload size={16} />}>
						{file ? "Change file" : "Choose PDF / photo"}
						<input
							hidden
							type="file"
							accept={ACCEPT}
							onChange={(e) => setFile(e.target.files?.[0] ?? null)}
						/>
					</Button>
					{file ? (
						<Typography variant="body2">
							{file.name} · {fmtSize(file.size)}
						</Typography>
					) : null}
					<TextField
						label="Remarks"
						placeholder="Remarks written on the signed copy / action taken"
						multiline
						minRows={3}
						value={remarks}
						onChange={(e) => setRemarks(e.target.value)}
						inputProps={{ maxLength: 2000 }}
					/>
					{error ? <Alert severity="error">{error}</Alert> : null}
				</DialogContent>
				<DialogActions>
					<Button onClick={close} disabled={busy}>
						Cancel
					</Button>
					<Button variant="contained" onClick={handleUpload} disabled={!file || busy}>
						{busy ? "Uploading…" : "Upload"}
					</Button>
				</DialogActions>
			</Dialog>
		</Paper>
	);
}
