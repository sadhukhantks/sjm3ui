"use client";

import * as React from "react";

/**
 * True while a report is being rendered into its PDF sheet. Register tables read it to add
 * the blank hand-written "Remarks" column (filled in after printing, then the signed copy
 * is uploaded back) — the on-screen report stays unchanged.
 */
const PdfModeContext = React.createContext(false);

export function PdfModeProvider({ children }: { children: React.ReactNode }) {
	return <PdfModeContext.Provider value>{children}</PdfModeContext.Provider>;
}

export function usePdfMode(): boolean {
	return React.useContext(PdfModeContext);
}

/** Width of the blank Remarks column in the PDF (room for a short handwritten note). */
export const PDF_REMARKS_MIN_WIDTH = 110;
