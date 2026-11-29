import { useMemo, useRef, useState } from "react";
import { AlertCircle, FileSpreadsheet, Loader2, UploadCloud, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BrokerGuide } from "./BrokerGuide";
import {
  autoMap,
  detectHeaderRow,
  detectKind,
  fieldsFor,
  missingRequired,
  type ImportKind,
  type Mapping,
} from "@/lib/portfolio/columns";
import { previewHoldings, previewTransactions } from "@/lib/portfolio/import";
import { readSpreadsheet, type Sheet } from "@/lib/portfolio/read-file";
import { saveHoldings, saveTransactions } from "@/lib/portfolio/data";
import type { Cell } from "@/lib/portfolio/types";
import { cn } from "@/lib/utils";

const KINDS: { value: ImportKind; label: string; body: string }[] = [
  { value: "holdings", label: "Holdings", body: "What you own today" },
  { value: "transactions", label: "Order history", body: "Your past buys and sells" },
];

function columnLetter(i: number) {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

function pickSheet(sheets: Sheet[]) {
  const usable = sheets.findIndex((s) => {
    const kind = detectKind(s.rows);
    const header = s.rows[detectHeaderRow(s.rows, kind)] ?? [];
    return missingRequired(autoMap(header, kind), kind).length === 0;
  });
  if (usable >= 0) return usable;
  return Math.max(0, sheets.findIndex((s) => s.rows.length > 0));
}

function show(cell: Cell | undefined) {
  return cell == null ? "" : String(cell);
}

export function ImportPanel({ hasHoldings, onDone }: { hasHoldings: boolean; onDone: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<ImportKind>("holdings");
  const [file, setFile] = useState<File | null>(null);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [headerIndex, setHeaderIndex] = useState(0);
  const [mapping, setMapping] = useState<Mapping>({});
  const [replace, setReplace] = useState(false);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const rows = sheets[sheetIndex]?.rows ?? [];
  const header = rows[headerIndex] ?? [];

  function setup(nextRows: Cell[][], nextKind: ImportKind) {
    const h = detectHeaderRow(nextRows, nextKind);
    setKind(nextKind);
    setHeaderIndex(h);
    setMapping(autoMap(nextRows[h] ?? [], nextKind));
  }

  async function handleFile(f: File | undefined) {
    if (!f) return;
    setReadError(null);
    setReading(true);
    try {
      const read = await readSpreadsheet(f);
      const index = pickSheet(read);
      const sheetRows = read[index]?.rows ?? [];
      if (!sheetRows.some((r) => r.some((c) => c != null))) throw new Error("This file looks empty.");
      setFile(f);
      setSheets(read);
      setSheetIndex(index);
      setup(sheetRows, detectKind(sheetRows));
    } catch (error) {
      setReadError(error instanceof Error ? error.message : "Couldn't read this file.");
    } finally {
      setReading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function reset() {
    setFile(null);
    setSheets([]);
    setMapping({});
    setReadError(null);
  }

  const missing = file ? missingRequired(mapping, kind) : [];
  const preview = useMemo(() => {
    if (!file || missing.length) return null;
    try {
      return kind === "holdings" ? previewHoldings(rows, headerIndex, mapping) : previewTransactions(rows, headerIndex, mapping);
    } catch (error) {
      return { failure: error instanceof Error ? error.message : "Couldn't check this file." };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, rows, headerIndex, mapping, kind, missing.length]);

  const ready = preview && "ready" in preview ? preview.ready : [];

  async function handleSave() {
    if (!file || !preview || !("ready" in preview) || !preview.ready.length) return;
    setSaving(true);
    try {
      if (kind === "holdings") {
        const count = await saveHoldings(previewHoldings(rows, headerIndex, mapping).ready, file.name, replace);
        toast.success(`Saved ${count} holding${count === 1 ? "" : "s"} from ${file.name}`);
      } else {
        const { added, alreadySaved } = await saveTransactions(previewTransactions(rows, headerIndex, mapping).ready, file.name);
        toast.success(
          `Added ${added} trade${added === 1 ? "" : "s"}` + (alreadySaved ? ` · ${alreadySaved} were already saved` : ""),
        );
      }
      reset();
      onDone();
    } catch (error) {
      console.error(error);
      toast.error("Couldn't save this file. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const fields = fieldsFor(kind);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        {KINDS.map((k) => (
          <button
            key={k.value}
            type="button"
            onClick={() => (file ? setup(rows, k.value) : setKind(k.value))}
            className={cn(
              "rounded-2xl border p-4 text-left transition-colors",
              kind === k.value ? "border-primary bg-secondary ring-1 ring-primary" : "border-border bg-card hover:border-primary/40",
            )}
            aria-pressed={kind === k.value}
          >
            <span className="block font-semibold">{k.label}</span>
            <span className="text-sm text-muted-foreground">{k.body}</span>
          </button>
        ))}
      </div>

      {!file && (
        <>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void handleFile(e.dataTransfer.files[0]);
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-12 text-center transition-colors",
              dragging ? "border-primary bg-secondary" : "border-input bg-card hover:border-primary/60",
            )}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".csv,.xlsx,.xls,.tsv"
              className="sr-only"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
            {reading ? (
              <Loader2 className="size-10 animate-spin text-primary" />
            ) : (
              <UploadCloud className="size-10 text-primary" />
            )}
            <p className="mt-4 font-display text-2xl tracking-tight">
              {reading ? "Reading your file…" : "Drop your broker file here"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">or click to choose · CSV or Excel (.xlsx) · up to 5 MB</p>
          </label>
          {readError && (
            <p className="flex items-center gap-2 text-sm text-destructive">
              <AlertCircle className="size-4" /> {readError}
            </p>
          )}
          <BrokerGuide kind={kind} />
        </>
      )}

      {file && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3">
            <FileSpreadsheet className="size-5 text-primary" />
            <span className="min-w-0 flex-1 truncate font-medium">{file.name}</span>
            {sheets.length > 1 && (
              <Select
                value={String(sheetIndex)}
                onValueChange={(v) => {
                  const i = Number(v);
                  setSheetIndex(i);
                  setup(sheets[i]?.rows ?? [], kind);
                }}
              >
                <SelectTrigger className="h-9 w-44" aria-label="Sheet">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {sheets.map((s, i) => (
                    <SelectItem key={s.name} value={String(i)}>
                      Sheet: {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button variant="ghost" size="sm" onClick={reset}>
              <X /> Change file
            </Button>
          </div>

          <section>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="font-display text-xl tracking-tight">Match the columns</h3>
                <p className="text-sm text-muted-foreground">We matched what we could. Fix anything that looks wrong.</p>
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor="header-row" className="text-sm text-muted-foreground">
                  Headings are on row
                </Label>
                <Input
                  id="header-row"
                  type="number"
                  min={1}
                  max={Math.max(1, rows.length)}
                  value={headerIndex + 1}
                  onChange={(e) => {
                    const h = Math.min(Math.max(1, Number(e.target.value) || 1), Math.max(1, rows.length)) - 1;
                    setHeaderIndex(h);
                    setMapping(autoMap(rows[h] ?? [], kind));
                  }}
                  className="h-9 w-20"
                />
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {fields.map((field) => (
                <div key={field.key} className="space-y-1.5">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {field.label}
                    {field.required && <span className="text-destructive"> *</span>}
                  </Label>
                  <Select
                    value={mapping[field.key] === undefined ? "none" : String(mapping[field.key])}
                    onValueChange={(v) =>
                      setMapping((m) => {
                        const next = { ...m };
                        if (v === "none") delete next[field.key];
                        else next[field.key] = Number(v);
                        return next;
                      })
                    }
                  >
                    <SelectTrigger className="h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Not in this file</SelectItem>
                      {header.map((cell, i) =>
                        cell == null || !String(cell).trim() ? null : (
                          <SelectItem key={i} value={String(i)}>
                            {columnLetter(i)} · {String(cell)}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                  {field.hint && <p className="text-xs text-muted-foreground">{field.hint}</p>}
                </div>
              ))}
            </div>
            {missing.length > 0 && (
              <p className="mt-4 flex items-center gap-2 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
                <AlertCircle className="size-4 shrink-0" />
                Choose a column for: {missing.map((f) => f.label).join(", ")}
              </p>
            )}
          </section>

          {preview && "failure" in preview && (
            <p className="flex items-center gap-2 text-sm text-destructive">
              <AlertCircle className="size-4" /> {preview.failure}
            </p>
          )}

          {preview && "rows" in preview && (
            <section className="space-y-4">
              <div className="flex flex-wrap gap-2 text-sm">
                <span className="rounded-full bg-secondary px-3 py-1 font-semibold">{preview.rows.length} rows</span>
                <span className="rounded-full bg-gain/15 px-3 py-1 font-semibold text-gain">
                  {preview.ready.length} ready to save
                </span>
                {preview.errorCount > 0 && (
                  <span className="rounded-full bg-destructive/10 px-3 py-1 font-semibold text-destructive">
                    {preview.errorCount} with problems
                  </span>
                )}
                {preview.skippedCount > 0 && (
                  <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">{preview.skippedCount} skipped</span>
                )}
                {preview.mergedCount > 0 && (
                  <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
                    {preview.mergedCount} repeats combined
                  </span>
                )}
              </div>

              {preview.errorCount > 0 && (
                <ul className="space-y-1 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
                  {preview.rows
                    .filter((r) => r.errors.length)
                    .slice(0, 5)
                    .map((r) => (
                      <li key={r.record}>
                        <span className="font-semibold">Row {r.record}:</span> {r.errors.join(" ")}
                      </li>
                    ))}
                  {preview.errorCount > 5 && <li className="text-muted-foreground">…and {preview.errorCount - 5} more</li>}
                </ul>
              )}

              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-left text-sm">
                  <thead className="bg-secondary/60 text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      {fields
                        .filter((f) => mapping[f.key] !== undefined)
                        .map((f) => (
                          <th key={f.key} className="whitespace-nowrap px-3 py-2">
                            {f.label}
                          </th>
                        ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.slice(0, 6).map((r) => {
                      const cells = rows[r.record - 1] ?? [];
                      return (
                        <tr key={r.record} className={cn("border-t border-border", r.errors.length && "bg-destructive/5")}>
                          <td className="px-3 py-2 text-muted-foreground">{r.record}</td>
                          {fields
                            .filter((f) => mapping[f.key] !== undefined)
                            .map((f) => (
                              <td key={f.key} className="max-w-56 truncate whitespace-nowrap px-3 py-2">
                                {show(cells[mapping[f.key]!])}
                              </td>
                            ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {preview.rows.length > 6 && (
                <p className="text-xs text-muted-foreground">Showing the first 6 of {preview.rows.length} rows.</p>
              )}

              {kind === "holdings" && hasHoldings && (
                <RadioGroup
                  value={replace ? "replace" : "merge"}
                  onValueChange={(v) => setReplace(v === "replace")}
                  className="gap-3 rounded-2xl border border-border bg-card p-4"
                >
                  <label className="flex items-start gap-3 text-sm">
                    <RadioGroupItem value="merge" className="mt-0.5" />
                    <span>
                      <span className="font-semibold">Add to my holdings</span>
                      <span className="block text-muted-foreground">
                        New ones are added; ones already there get this file's numbers.
                      </span>
                    </span>
                  </label>
                  <label className="flex items-start gap-3 text-sm">
                    <RadioGroupItem value="replace" className="mt-0.5" />
                    <span>
                      <span className="font-semibold">Replace all my holdings</span>
                      <span className="block text-muted-foreground">Removes what's saved now and keeps only this file.</span>
                    </span>
                  </label>
                </RadioGroup>
              )}
              {kind === "transactions" && (
                <p className="text-sm text-muted-foreground">Trades you've uploaded before are skipped, so nothing is counted twice.</p>
              )}

              <Button size="lg" onClick={handleSave} disabled={saving || !ready.length} className="w-full sm:w-auto">
                {saving && <Loader2 className="animate-spin" />}
                Save {ready.length} {kind === "holdings" ? `holding${ready.length === 1 ? "" : "s"}` : `trade${ready.length === 1 ? "" : "s"}`}
              </Button>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
