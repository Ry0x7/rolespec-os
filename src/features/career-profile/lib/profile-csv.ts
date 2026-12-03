import type { CapabilityRow, EvidenceRow } from "../types"

/**
 * CSV cell escaping: quotes, commas, newlines and padding are wrapped in
 * quotes. Padding has to be quoted as well, otherwise a reader that trims
 * unquoted cells would silently drop it.
 */
function esc(value: string | null | undefined): string {
  const s = value ?? ""
  return /[",\n\r]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function iso(date: Date | null): string {
  return date ? new Date(date).toISOString().slice(0, 10) : ""
}

/** Full timestamp for confirmation state, which is not a calendar date. */
function timestamp(date: Date | null | undefined): string {
  return date ? new Date(date).toISOString() : ""
}

/**
 * Evidence rows → CSV text. Pure, no AI, no network. Provenance and the
 * candidate's source link are appended after the original columns, so older
 * backups still parse and an older build importing a new backup simply ignores
 * the extra columns.
 */
export function evidenceToCsv(rows: EvidenceRow[]): string {
  const header =
    "kind,title,organization,details,outcome,startDate,endDate,source,status,confirmedAt,sourceUrl"
  const lines = rows.map((r) =>
    [
      r.kind,
      esc(r.title),
      esc(r.organization),
      esc(r.details),
      esc(r.outcome),
      iso(r.startDate),
      iso(r.endDate),
      r.source,
      r.status,
      timestamp(r.confirmedAt),
      esc(r.sourceUrl),
    ].join(",")
  )
  return [header, ...lines].join("\n")
}

/** Capabilities → CSV text. Confirmation is appended for the same reason. */
export function capabilitiesToCsv(rows: CapabilityRow[]): string {
  const header = "name,category,selfAssessment,notes,confirmed,confirmedAt"
  const lines = rows.map((r) =>
    [
      esc(r.name),
      esc(r.category),
      r.selfAssessment ?? "",
      esc(r.notes),
      r.confirmed ? "true" : "false",
      timestamp(r.confirmedAt),
    ].join(",")
  )
  return [header, ...lines].join("\n")
}

interface CsvField {
  value: string
  quoted: boolean
}

interface CsvRecord {
  line: number
  fields: CsvField[]
}

/**
 * Splits CSV text into records, not lines. A quoted field may contain commas,
 * doubled quotes and line breaks, so splitting on newlines first corrupts any
 * multi-line value. Records carry their starting line for error messages.
 */
function parseRecords(text: string): { records: CsvRecord[]; errors: string[] } {
  const records: CsvRecord[] = []
  const errors: string[] = []
  let record: CsvField[] = []
  let value = ""
  let quoted = false
  let inQuotes = false
  let line = 1
  let recordLine = 1

  const pushField = () => {
    record.push({ value, quoted })
    value = ""
    quoted = false
  }

  const pushRecord = () => {
    // Preserve whitespace-only rows that are quoted, but skip blank lines.
    if (record.length === 0 && !quoted && value.trim() === "") return
    pushField()
    records.push({ line: recordLine, fields: record })
    record = []
  }

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          value += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        value += ch
        if (ch === "\n") line++
      }
      continue
    }
    if (ch === '"' && value.length === 0) {
      quoted = true
      inQuotes = true
    } else if (ch === ",") {
      pushField()
    } else if (ch === "\n" || ch === "\r") {
      pushRecord()
      if (ch === "\r" && text[i + 1] === "\n") i++
      line++
      recordLine = line
    } else {
      value += ch
    }
  }

  if (inQuotes) {
    errors.push(`Line ${recordLine}: unterminated quoted field`)
  } else {
    pushRecord()
  }
  return { records, errors }
}

/** An unquoted cell is trimmed as before; a quoted cell keeps its exact value. */
function cell(field: CsvField | undefined): string | undefined {
  if (!field) return undefined
  return field.quoted ? field.value : field.value.trim()
}

export interface ParsedEvidenceRow {
  kind: string
  title: string
  organization?: string
  details?: string
  outcome?: string
  startDate?: string
  endDate?: string
  /** Present only in backups written after provenance was added to the CSV. */
  source?: string
  status?: string
  confirmedAt?: string
  /** Present only in backups that recorded the candidate's public source page. */
  sourceUrl?: string
}

/**
 * Parses an evidence CSV previously produced by `evidenceToCsv` (or
 * hand-edited to the same header). Returns valid rows plus per-line errors —
 * callers import only the valid rows and show the errors inline.
 */
export function parseEvidenceCsv(text: string): { rows: ParsedEvidenceRow[]; errors: string[] } {
  const rows: ParsedEvidenceRow[] = []
  const { records, errors } = parseRecords(text)
  if (records.length === 0) return { rows, errors: errors.length > 0 ? errors : ["File is empty"] }
  const header = records[0].fields.map((f) => f.value.trim().toLowerCase())
  const idx = (name: string) => header.indexOf(name)
  const kindIdx = idx("kind")
  const titleIdx = idx("title")
  if (kindIdx === -1 || titleIdx === -1) {
    return { rows, errors: ['Header must include at least "kind" and "title"'] }
  }
  const orgIdx = idx("organization")
  const detIdx = idx("details")
  const outIdx = idx("outcome")
  const startIdx = idx("startdate")
  const endIdx = idx("enddate")
  const sourceIdx = idx("source")
  const statusIdx = idx("status")
  const confirmedAtIdx = idx("confirmedat")
  const sourceUrlIdx = idx("sourceurl")

  for (let n = 1; n < records.length; n++) {
    const cols = records[n].fields.map(cell)
    const kind = (cols[kindIdx] ?? "").trim().toUpperCase()
    const title = (cols[titleIdx] ?? "").trim()
    if (!title) {
      errors.push(`Line ${records[n].line}: missing title — skipped`)
      continue
    }
    if (!kind) {
      errors.push(`Line ${records[n].line}: missing kind — skipped`)
      continue
    }
    rows.push({
      kind,
      title,
      organization: orgIdx >= 0 ? cols[orgIdx] : undefined,
      details: detIdx >= 0 ? cols[detIdx] : undefined,
      outcome: outIdx >= 0 ? cols[outIdx] : undefined,
      startDate: startIdx >= 0 ? cols[startIdx] : undefined,
      endDate: endIdx >= 0 ? cols[endIdx] : undefined,
      // Legacy backups have none of these columns; leave the keys absent so
      // their import keeps today's default provenance.
      ...(sourceIdx >= 0 ? { source: cols[sourceIdx] } : {}),
      ...(statusIdx >= 0 ? { status: cols[statusIdx] } : {}),
      ...(confirmedAtIdx >= 0 ? { confirmedAt: cols[confirmedAtIdx] } : {}),
      ...(sourceUrlIdx >= 0 ? { sourceUrl: cols[sourceUrlIdx] } : {}),
    })
    if (rows.length >= 500) {
      errors.push("Stopped at 500 rows — split larger files first")
      break
    }
  }
  return { rows, errors }
}

export interface ParsedCapabilityRow {
  name: string
  category?: string
  selfAssessment?: string
  notes?: string
  /** Present only in backups written after confirmation was added to the CSV. */
  confirmed?: string
  confirmedAt?: string
}

/** Parses the capabilities CSV produced by `capabilitiesToCsv`. */
export function parseCapabilitiesCsv(text: string): {
  rows: ParsedCapabilityRow[]
  errors: string[]
} {
  const rows: ParsedCapabilityRow[] = []
  const { records, errors } = parseRecords(text)
  if (records.length === 0) return { rows, errors: errors.length > 0 ? errors : ["File is empty"] }
  const header = records[0].fields.map((f) => f.value.trim().toLowerCase())
  const idx = (name: string) => header.indexOf(name)
  const nameIdx = idx("name")
  if (nameIdx === -1) {
    return { rows, errors: ['Header must include at least "name"'] }
  }
  const catIdx = idx("category")
  const selfIdx = idx("selfassessment")
  const notesIdx = idx("notes")
  const confirmedIdx = idx("confirmed")
  const confirmedAtIdx = idx("confirmedat")

  for (let n = 1; n < records.length; n++) {
    const cols = records[n].fields.map(cell)
    const name = (cols[nameIdx] ?? "").trim()
    if (!name) {
      errors.push(`Line ${records[n].line}: missing name — skipped`)
      continue
    }
    rows.push({
      name,
      category: catIdx >= 0 ? cols[catIdx] : undefined,
      selfAssessment: selfIdx >= 0 ? cols[selfIdx] : undefined,
      notes: notesIdx >= 0 ? cols[notesIdx] : undefined,
      ...(confirmedIdx >= 0 ? { confirmed: cols[confirmedIdx] } : {}),
      ...(confirmedAtIdx >= 0 ? { confirmedAt: cols[confirmedAtIdx] } : {}),
    })
    if (rows.length >= 500) {
      errors.push("Stopped at 500 rows — split larger files first")
      break
    }
  }
  return { rows, errors }
}

/** Header-only inspection so the importer can route the right parser. */
export function profileCsvKind(text: string): "evidence" | "capabilities" | null {
  const { records } = parseRecords(text)
  if (records.length === 0) return null
  const header = records[0].fields.map((f) => f.value.trim().toLowerCase())
  if (header.includes("kind") && header.includes("title")) return "evidence"
  if (header.includes("name")) return "capabilities"
  return null
}

/** Triggers a browser download for CSV text without any server round-trip. */
export function downloadCsv(filename: string, text: string): void {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
