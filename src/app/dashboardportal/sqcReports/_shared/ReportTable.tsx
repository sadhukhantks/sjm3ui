"use client";

import * as React from "react";
import {
  Box,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from "@mui/material";
import { PDF_REMARKS_MIN_WIDTH, usePdfMode } from "./pdfMode";

export interface ReportColumn<T> {
  label: string;
  render: (row: T) => React.ReactNode;
  /** Flag a cell as out-of-standard (the register's "circled" values). */
  flag?: (row: T) => boolean;
  align?: "left" | "right" | "center";
}

interface ReportTableProps<T> {
  columns: ReportColumn<T>[];
  rows: T[];
  /** Footer cells, one per column (e.g. the "Avg" line). */
  footer?: React.ReactNode[];
}

/**
 * Compact bordered table in the handwritten-register layout. In the PDF sheet it gains a
 * blank "Remarks" column (unless the table already has one) for hand-written notes.
 */
export default function ReportTable<T>({
  columns: baseColumns,
  rows,
  footer: baseFooter,
}: ReportTableProps<T>) {
  const pdf = usePdfMode();
  const addRemarks = pdf && !baseColumns.some((c) => c.label.toLowerCase() === "remarks");
  const columns: ReportColumn<T>[] = addRemarks
    ? [...baseColumns, { label: "Remarks", render: () => "" }]
    : baseColumns;
  const footer = addRemarks && baseFooter ? [...baseFooter, ""] : baseFooter;
  // Wrapper scrolls sideways on phones instead of squashing the columns.
  return (
    <Box className={pdf ? "pdf-keep" : undefined} sx={{ overflowX: "auto", maxWidth: "100%" }}>
      <Table
        size="small"
        sx={{
          "& td, & th": {
            border: 1,
            borderColor: "divider",
            py: 0.5,
            px: 1,
            // PDF sheet is a fixed A4 width: let headers wrap instead of being cut off.
            whiteSpace: pdf ? "normal" : "nowrap",
          },
        }}
      >
        <TableHead>
          <TableRow>
            {columns.map((c) => (
              <TableCell
                key={c.label}
                align={c.align ?? "center"}
                sx={{
                  fontWeight: 700,
                  bgcolor: "action.hover",
                  ...(addRemarks && c.label === "Remarks" ? { minWidth: PDF_REMARKS_MIN_WIDTH } : {}),
                }}
              >
                {c.label}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r, i) => (
            <TableRow key={i}>
              {columns.map((c) => {
                const flagged = c.flag?.(r) ?? false;
                return (
                  <TableCell
                    key={c.label}
                    align={c.align ?? "center"}
                    sx={
                      flagged
                        ? { color: "error.main", fontWeight: 700 }
                        : undefined
                    }
                  >
                    {c.render(r)}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
          {footer && (
            <TableRow>
              {footer.map((f, i) => (
                <TableCell
                  key={i}
                  align={columns[i]?.align ?? "center"}
                  sx={{ fontWeight: 700 }}
                >
                  {f}
                </TableCell>
              ))}
            </TableRow>
          )}
        </TableBody>
      </Table>
    </Box>
  );
}
