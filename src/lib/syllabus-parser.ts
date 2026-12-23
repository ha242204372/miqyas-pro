export type SmartRow = {
  chapterNo: number;
  chapterTitle: string;
  status: "included" | "partial" | "excluded";
  includedTopics: string;
  excludedTopics: string;
};

export type PairingRow = {
  chapterNo: number;
  chapterTitle: string;
  mcq: number;
  short: number;
  longSlot: string;
  marks: number;
};

export type ParsedScheme = {
  kind: "smart_syllabus" | "pairing_scheme" | "combined";
  smartRows: SmartRow[];
  pairingRows: PairingRow[];
};

function statusOf(value: string): SmartRow["status"] {
  const v = value.toLowerCase();
  if (v.includes("exclu") || v.includes("cut")) return "excluded";
  if (v.includes("part")) return "partial";
  return "included";
}

function splitCsvLine(line: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === "," && !quoted) {
      cells.push(current.trim());
      current = "";
    } else current += ch;
  }
  cells.push(current.trim());
  return cells;
}

export function parseCsv(text: string): ParsedScheme {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return { kind: "combined", smartRows: [], pairingRows: [] };
  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const smartRows: SmartRow[] = [];
  const pairingRows: PairingRow[] = [];
  const hasPairing = header.some((h) => h.includes("mcq") || h.includes("long"));
  const hasSmart = header.some((h) => h.includes("status") || h.includes("included"));

  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    const get = (name: string) => {
      const idx = header.findIndex((h) => h.includes(name));
      return idx >= 0 ? cells[idx] ?? "" : "";
    };
    const chapterNo = Number(get("chapter") || cells[0] || 0);
    const chapterTitle = get("title") || cells[1] || `Chapter ${chapterNo}`;
    if (hasSmart) {
      smartRows.push({
        chapterNo,
        chapterTitle,
        status: statusOf(get("status") || "included"),
        includedTopics: get("included") || "",
        excludedTopics: get("excluded") || "",
      });
    }
    if (hasPairing) {
      const mcq = Number(get("mcq") || 0);
      const short = Number(get("short") || 0);
      const longSlot = get("long") || get("slot") || "";
      pairingRows.push({
        chapterNo,
        chapterTitle,
        mcq,
        short,
        longSlot,
        marks: Number(get("mark") || mcq + short * 2 + (longSlot ? 8 : 0)),
      });
    }
  }

  return {
    kind: hasSmart && hasPairing ? "combined" : hasPairing ? "pairing_scheme" : "smart_syllabus",
    smartRows,
    pairingRows,
  };
}

export function parseJson(text: string): ParsedScheme {
  const data = JSON.parse(text) as Record<string, unknown>;
  if (Array.isArray(data)) {
    return parseCsv(
      ["chapter_no,chapter_title,status,included_topics,excluded_topics,mcq,short,long_slot,marks"]
        .concat(
          data.map((row) => {
            const r = row as Record<string, unknown>;
            return [
              r.chapterNo ?? r.chapter_no ?? "",
              r.chapterTitle ?? r.chapter_title ?? "",
              r.status ?? "included",
              r.includedTopics ?? r.included_topics ?? "",
              r.excludedTopics ?? r.excluded_topics ?? "",
              r.mcq ?? "",
              r.short ?? "",
              r.longSlot ?? r.long_slot ?? "",
              r.marks ?? "",
            ].join(",");
          }),
        )
        .join("\n"),
    );
  }
  return {
    kind: (data.kind as ParsedScheme["kind"]) || "combined",
    smartRows: (data.smartRows as SmartRow[]) ?? [],
    pairingRows: (data.pairingRows as PairingRow[]) ?? [],
  };
}

export function parseNoticeText(text: string): ParsedScheme {
  const smartRows: SmartRow[] = [];
  const pairingRows: PairingRow[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  for (const line of lines) {
    const chapterMatch = line.match(/(?:ch(?:apter)?\s*)?(\d+)[:.\-\s]+(.+)/i);
    if (!chapterMatch) continue;
    const chapterNo = Number(chapterMatch[1]);
    const rest = chapterMatch[2];
    const rawTitle = rest.split(/[:|\-]/)[0]?.replace(/\d+\s*MCQ.*/i, "").trim() || "";
    const title = !rawTitle || /^(included|excluded|partial)$/i.test(rawTitle) ? `Chapter ${chapterNo}` : rawTitle;

    const included = rest.match(/included[:\s]+([^|]+)/i)?.[1]?.trim() ?? "";
    const excluded = rest.match(/excluded[:\s]+([^|]+)/i)?.[1]?.trim() ?? "";
    if (included || excluded || /included|excluded|partial/i.test(rest)) {
      smartRows.push({
        chapterNo,
        chapterTitle: title.replace(/included.*/i, "").trim() || title,
        status: excluded && included ? "partial" : excluded && !included ? "excluded" : "included",
        includedTopics: included,
        excludedTopics: excluded,
      });
    }

    const mcq = Number(rest.match(/(\d+)\s*MCQ/i)?.[1] ?? 0);
    const short = Number(rest.match(/(\d+)\s*Short/i)?.[1] ?? 0);
    const longSlot = rest.match(/Q\s*\d+\s*\([ab]\)/i)?.[0]?.replace(/\s+/g, "") ?? "";
    if (mcq || short || longSlot) {
      pairingRows.push({
        chapterNo,
        chapterTitle: title,
        mcq,
        short,
        longSlot,
        marks: mcq + short * 2 + (longSlot ? 8 : 0),
      });
    }
  }

  return {
    kind: smartRows.length && pairingRows.length ? "combined" : pairingRows.length ? "pairing_scheme" : "smart_syllabus",
    smartRows,
    pairingRows,
  };
}

export function pairingTotals(rows: PairingRow[]) {
  return rows.reduce(
    (acc, row) => ({
      mcq: acc.mcq + row.mcq,
      short: acc.short + row.short,
      long: acc.long + (row.longSlot ? 1 : 0),
      marks: acc.marks + row.marks,
    }),
    { mcq: 0, short: 0, long: 0, marks: 0 },
  );
}
