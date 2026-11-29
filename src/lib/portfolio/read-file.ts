import type { Cell } from "./types";

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_SHEET_ROWS = 20000;

export type Sheet = { name: string; rows: Cell[][] };

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** Reads a broker CSV or Excel file in the browser. Call from an event handler. */
export async function readSpreadsheet(file: File): Promise<Sheet[]> {
  if (file.size > MAX_FILE_BYTES) throw new Error("This file is bigger than 5 MB. Export a shorter date range and try again.");
  const ext = file.name.split(".").pop()?.toLowerCase();

  if (ext === "csv" || ext === "tsv" || ext === "txt") {
    const Papa = (await import("papaparse")).default;
    const text = (await file.text()).replace(/^\uFEFF/, "");
    const result = Papa.parse<string[]>(text, { skipEmptyLines: false, delimiter: ext === "tsv" ? "\t" : "" });
    const error = result.errors.find((issue) => issue.type === "Quotes");
    if (error) throw new Error(`Couldn't read row ${(error.row ?? 0) + 1}: ${error.message}`);
    if (result.data.length > MAX_SHEET_ROWS) throw new Error("This file has too many rows. Export a shorter date range.");
    return [{ name: file.name, rows: result.data.map((row) => row.map((c) => (c.trim() ? c.trim() : null))) }];
  }

  if (ext === "xlsx" || ext === "xls") {
    const XLSX = await import("xlsx");
    const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
    return workbook.SheetNames.map((name) => {
      const sheet = workbook.Sheets[name];
      const ref = sheet?.["!ref"];
      if (!sheet || !ref) return { name, rows: [] };
      const range = XLSX.utils.decode_range(ref);
      const lastRow = Math.min(range.e.r, range.s.r + MAX_SHEET_ROWS);
      const rows: Cell[][] = [];
      for (let r = range.s.r; r <= lastRow; r++) {
        const row: Cell[] = [];
        for (let c = range.s.c; c <= range.e.c; c++) {
          const cell = sheet[XLSX.utils.encode_cell({ r, c })];
          if (!cell || cell.v == null) {
            row.push(null);
          } else if (cell.t === "n" && cell.z && XLSX.SSF.is_date(cell.z)) {
            const d = XLSX.SSF.parse_date_code(cell.v as number);
            row.push(`${d.y}-${pad(d.m)}-${pad(d.d)}`);
          } else if (cell.t === "n") {
            row.push(cell.v as number);
          } else if (cell.t === "d" && cell.v instanceof Date) {
            const d = cell.v;
            row.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
          } else {
            const text = String(cell.w ?? cell.v).trim();
            row.push(text || null);
          }
        }
        rows.push(row);
      }
      return { name, rows };
    });
  }

  throw new Error("Upload a .csv or .xlsx file exported from your broker.");
}
