"use client";

import * as React from "react";
import { Alert, Box, CircularProgress, IconButton, Paper, Tooltip } from "@mui/material";
import { Pencil as EditIcon, Trash2 as DeleteIcon } from "lucide-react";
import type { WidthPicksBlock } from "../types";
import WidthRegisterSheet from "./WidthRegisterSheet";

type Props = {
	blocks: WidthPicksBlock[];
	loading: boolean;
	onDelete: (id: number) => void;
	onEdit: (block: WidthPicksBlock) => void;
	/** Sheet currently loaded in the form, highlighted here. */
	editingId: number | null;
};

/** Saved width-check sheets for the selected date, in the register layout. */
export default function WidthPicksByDate({ blocks, loading, onDelete, onEdit, editingId }: Props) {
	if (loading) {
		return (
			<Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
				<CircularProgress />
			</Box>
		);
	}

	if (blocks.length === 0) {
		return <Alert severity="info">No width check entries for this date.</Alert>;
	}

	return (
		<Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
			{blocks.map((block) => (
				<Paper
					key={block.width_picks_id}
					variant="outlined"
					sx={{ p: 2, ...(editingId === block.width_picks_id && { borderColor: "warning.main", borderWidth: 2 }) }}
				>
					<WidthRegisterSheet
						block={block}
						action={
							<Box sx={{ display: "flex", gap: 0.5 }}>
							<Tooltip title="Edit sheet">
								<IconButton
									size="small"
									color="primary"
									onClick={() => onEdit(block)}
									sx={{ minWidth: 40, minHeight: 40 }}
								>
									<EditIcon size={16} />
								</IconButton>
							</Tooltip>
							<Tooltip title="Delete sheet">
								<IconButton
									size="small"
									color="error"
									onClick={() => onDelete(block.width_picks_id)}
									sx={{ minWidth: 40, minHeight: 40 }}
								>
									<DeleteIcon size={16} />
								</IconButton>
							</Tooltip>
							</Box>
						}
					/>
				</Paper>
			))}
		</Box>
	);
}
