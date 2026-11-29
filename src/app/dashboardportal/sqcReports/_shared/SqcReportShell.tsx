"use client";

import * as React from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  MenuItem,
  Paper,
  TextField,
  Typography,
  useTheme,
} from "@mui/material";
import { FileDown, Printer } from "lucide-react";
import type { useSqcReportFilters } from "./useSqcReport";
import DateInputDMY from "@/components/ui/DateInputDMY";
import { PdfModeProvider } from "./pdfMode";
import SignedReportUploads, { type SqcReportKey } from "./SignedReportUploads";

interface SqcReportShellProps {
  title: string;
  /** Which report this is — keys the signed-copy uploads. */
  reportKey: SqcReportKey;
  filters: ReturnType<typeof useSqcReportFilters>;
  loading: boolean;
  error: string | null;
  isEmpty: boolean;
  children: React.ReactNode;
  /**
   * Optional PDF-only body (e.g. the full register layout when the screen shows a
   * drill-down). Defaults to `children`.
   */
  pdfContent?: React.ReactNode;
}

/** A4 portrait content width at 96 dpi (210 mm − 2 × 8 mm margins ≈ 733 px). */
const PDF_WIDTH_PX = 733;

/** Filter bar (date + branch + print) and printable sheet frame shared by all SQC reports. */
export default function SqcReportShell({
  title,
  reportKey,
  filters,
  loading,
  error,
  isEmpty,
  children,
  pdfContent,
}: SqcReportShellProps) {
  // PDF: mount an off-screen A4-width sheet, render it with html2pdf, then unmount.
  const theme = useTheme();
  const pdfBg = theme.palette.common.white;
  const pdfRef = React.useRef<HTMLDivElement>(null);
  const [pdfBusy, setPdfBusy] = React.useState(false);
  const [pdfError, setPdfError] = React.useState<string | null>(null);
  const {
    mounted,
    coId,
    branchId,
    setBranchId,
    branchOptions,
    entryDate,
    setEntryDate,
    companyName,
    branchName,
  } = filters;
  const displayDate = entryDate ? entryDate.split("-").reverse().join("-") : "";

  React.useEffect(() => {
    if (!pdfBusy || !pdfRef.current) return;
    let cancelled = false;
    let baselineFix: HTMLStyleElement | null = null;
    (async () => {
      try {
        // Dynamic import keeps html2pdf (and its canvas deps) out of the page bundle.
        const html2pdf = (await import("html2pdf.js")).default;
        if (cancelled || !pdfRef.current) return;
        // `pagebreak` is supported at runtime but missing from html2pdf's typings, so the
        // options go through a variable (no excess-property check) rather than a literal.
        const options = {
          margin: 8,
          filename: `${title} as on ${displayDate}.pdf`,
          image: { type: "jpeg" as const, quality: 0.95 },
          html2canvas: { scale: 2, useCORS: true, backgroundColor: pdfBg },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" as const },
          // Keep each machine / table block on one page where possible.
          pagebreak: { mode: ["css", "legacy"], avoid: ".pdf-keep" },
        };
        // Tailwind preflight sets `img { display: block }`. html2canvas measures the font
        // baseline in the LIVE document with a 1×1 GIF probe <img>; as a block it skews
        // the measurement and every glyph is drawn a few px low (the ring around a
        // below-std width sat above the digits). Restore inline layout for that probe only.
        baselineFix = document.createElement("style");
        baselineFix.textContent = 'img[src^="data:image/gif"] { display: inline-block !important; }';
        document.head.appendChild(baselineFix);
        await html2pdf()
          .set(options)
          .from(pdfRef.current)
          .save();
      } catch {
        if (!cancelled) setPdfError("Failed to generate the PDF. Please try again.");
      } finally {
        baselineFix?.remove();
        if (!cancelled) setPdfBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdfBusy, title, displayDate, pdfBg]);

  if (!mounted) return null;

  const sheetHeader = (
    <Box className="mb-3 text-center">
      <Typography variant="subtitle1" fontWeight={700}>
        {companyName}
        {branchName ? ` — ${branchName}` : ""}
      </Typography>
      <Typography variant="subtitle2">
        {title} as on {displayDate}
      </Typography>
    </Box>
  );

  return (
    <Box className="flex flex-col gap-3 p-2 sm:p-4">
      <Box className="flex flex-wrap items-center gap-3 print:hidden">
        <Typography variant="h6" className="w-full sm:mr-auto sm:w-auto">
          {title}
        </Typography>
        <DateInputDMY
          size="small"
          label="Date"
          value={entryDate}
          onChange={setEntryDate}
        />
        {branchOptions.length > 1 && (
          <TextField
            select
            size="small"
            label="Branch"
            value={branchId ?? ""}
            onChange={(e) => setBranchId(Number(e.target.value))}
            sx={{ minWidth: 180 }}
          >
            {branchOptions.map((b) => (
              <MenuItem key={b.branch_id} value={Number(b.branch_id)}>
                {b.branch_name}
              </MenuItem>
            ))}
          </TextField>
        )}
        <Button
          variant="contained"
          startIcon={pdfBusy ? <CircularProgress size={16} color="inherit" /> : <FileDown size={16} />}
          onClick={() => {
            setPdfError(null);
            setPdfBusy(true);
          }}
          disabled={isEmpty || loading || pdfBusy}
        >
          {pdfBusy ? "Preparing PDF…" : "Download PDF"}
        </Button>
        <Button
          variant="outlined"
          startIcon={<Printer size={16} />}
          onClick={() => window.print()}
          disabled={isEmpty}
        >
          Print
        </Button>
      </Box>

      {branchId == null && (
        <Alert severity="info">Select a branch to view the report.</Alert>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      {coId && branchId != null && entryDate ? (
        <SignedReportUploads
          reportKey={reportKey}
          coId={String(coId)}
          branchId={branchId}
          reportDate={entryDate}
        />
      ) : null}
      {pdfError && (
        <Alert severity="error" onClose={() => setPdfError(null)}>
          {pdfError}
        </Alert>
      )}

      <Paper variant="outlined" className="p-2 sm:p-4 print:border-0 print:p-0">
        {sheetHeader}
        {loading ? (
          <Box className="flex justify-center p-6">
            <CircularProgress size={28} />
          </Box>
        ) : isEmpty ? (
          <Typography color="text.secondary" className="p-6 text-center">
            No entries found for this date.
          </Typography>
        ) : (
          <Box className="flex flex-col gap-6">{children}</Box>
        )}
      </Paper>

      {/* Off-screen A4 sheet rendered into the PDF (mounted only while generating). */}
      {pdfBusy && (
        <Box
          aria-hidden
          sx={{ position: "fixed", left: -10000, top: 0, pointerEvents: "none" }}
        >
          <Box
            ref={pdfRef}
            sx={{
              width: PDF_WIDTH_PX,
              bgcolor: "common.white",
              color: "common.black",
              "& .MuiTableCell-root": { color: "common.black", fontSize: 11 },
            }}
          >
            <PdfModeProvider>
              {sheetHeader}
              <Box className="flex flex-col gap-4">{pdfContent ?? children}</Box>
              {/* Hand-written sign-off: general remarks + signatures, as on the register. */}
              <Box className="pdf-keep" sx={{ mt: 3 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  Remarks:
                </Typography>
                {[0, 1, 2].map((i) => (
                  <Box key={i} sx={{ borderBottom: 1, borderColor: "common.black", height: 24 }} />
                ))}
                <Box sx={{ mt: 5, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4 }}>
                  {["Tested by", "Checked by", "QC In-charge"].map((label) => (
                    <Box key={label} sx={{ borderTop: 1, borderColor: "common.black", pt: 0.5, textAlign: "center" }}>
                      <Typography variant="caption">{label}</Typography>
                    </Box>
                  ))}
                </Box>
              </Box>
            </PdfModeProvider>
          </Box>
        </Box>
      )}
    </Box>
  );
}
