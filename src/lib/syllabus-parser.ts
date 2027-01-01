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

const CHAPTER_MARK = /(?:Chapter|Unit|Ch\.?|باب|یونٹ)\s*\d+/i;

function expandChapterLines(text: string) {
  return text
    .replace(/\r/g, "")
    .replace(new RegExp(`([^\\n])\\s+(?=${CHAPTER_MARK.source})`, "gi"), "$1\n")
    .replace(/\s*\/\s*(?=\d+[\.\)]\s+)/g, "\n")
    .replace(/([^\n])\s+(?=\d+[\.\)]\s+\S)/g, "$1\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function cleanTopic(value: string) {
  return value.replace(/[.;,۔\s/]+$/g, "").trim();
}

function fieldValue(text: string, label: string) {
  const match = text.match(
    new RegExp(`${label}\\s*[:\\-]\\s*([^|]+?)(?=\\s*\\||\\s*(?:Topics|Included|Excluded|عنوانات|شامل|خارج)\\s*[:\\-]|$)`, "i"),
  );
  return cleanTopic(match?.[1] ?? "");
}

function chapterTitleFrom(chapterNo: number, rest: string) {
  const withoutLead = rest.replace(/^[\s:.\-|]+/, "");
  const rawTitle =
    withoutLead
      .split(/\s+-\s+(?:Topics|Included|Excluded|عنوانات|شامل|خارج|\d+\s*MCQ)\b|\s+(?:Topics|Included|Excluded|عنوانات|شامل|خارج)\s*[:\-]|\|/i)[0]
      ?.replace(/\s+\d+\s*MCQ.*$/i, "")
      .replace(/\d+\s*MCQ.*/i, "")
      .replace(/[\s.;:\-/۔]+$/g, "")
      .trim() || "";
  if (
    !rawTitle ||
    /^(included|excluded|partial|topics)\b/i.test(rawTitle) ||
    /^\d+\s*(MCQ|Short|Long)\b/i.test(rawTitle)
  ) {
    return `Chapter ${chapterNo}`;
  }
  return rawTitle;
}

function pairingFrom(chapterNo: number, title: string, rest: string): PairingRow | null {
  const mcq = Number(rest.match(/(\d+)\s*MCQ/i)?.[1] ?? 0);
  const short = Number(rest.match(/(\d+)\s*Short/i)?.[1] ?? 0);
  const longCount = Number(rest.match(/(\d+)\s*Long/i)?.[1] ?? 0);
  const longSlot = rest.match(/Q\s*\d+\s*\([ab]\)/i)?.[0]?.replace(/\s+/g, "") ?? (longCount ? `Long ${longCount}` : "");
  if (!mcq && !short && !longSlot) return null;
  return {
    chapterNo,
    chapterTitle: title,
    mcq,
    short,
    longSlot,
    marks: mcq + short * 2 + (longSlot ? 8 : 0),
  };
}

function smartFrom(chapterNo: number, title: string, rest: string): SmartRow | null {
  const included = fieldValue(rest, "Included") || fieldValue(rest, "Topics") || fieldValue(rest, "عنوانات") || fieldValue(rest, "شامل");
  const excluded = fieldValue(rest, "Excluded") || fieldValue(rest, "خارج");
  if (!included && !excluded && !/included|excluded|partial|عنوانات|شامل|خارج/i.test(rest)) return null;
  return {
    chapterNo,
    chapterTitle: title,
    status: excluded && included ? "partial" : excluded && !included ? "excluded" : "included",
    includedTopics: included,
    excludedTopics: excluded,
  };
}

function pipeSmartRow(line: string): SmartRow | null {
  if (!line.includes("|") || /(?:included|excluded|topics)\s*[:\-]/i.test(line)) return null;
  const cells = line.split("|").map((cell) => cell.trim()).filter(Boolean);
  if (cells.length < 2) return null;
  const chapterNo = Number(cells[0].match(/\d+/)?.[0] ?? 0);
  if (!chapterNo) return null;
  const statusCell = cells.find((cell) => /^(included|excluded|partial)$/i.test(cell));
  const title = /^(included|excluded|partial)$/i.test(cells[1]) ? `Chapter ${chapterNo}` : cells[1];
  const topicCells = cells.slice(2).filter((cell) => !/^(included|excluded|partial)$/i.test(cell));
  return {
    chapterNo,
    chapterTitle: title || `Chapter ${chapterNo}`,
    status: statusOf(statusCell || "included"),
    includedTopics: topicCells[0] ?? "",
    excludedTopics: topicCells[1] ?? "",
  };
}

export function parseNoticeText(text: string): ParsedScheme {
  const smartRows: SmartRow[] = [];
  const pairingRows: PairingRow[] = [];
  const lines = expandChapterLines(text);
  let lastChapterNo = 0;
  let lastTitle = "";

  for (const line of lines) {
    const pipeRow = pipeSmartRow(line);
    if (pipeRow) {
      smartRows.push(pipeRow);
      lastChapterNo = pipeRow.chapterNo;
      lastTitle = pipeRow.chapterTitle;
      const pairing = pairingFrom(pipeRow.chapterNo, pipeRow.chapterTitle, line);
      if (pairing) pairingRows.push(pairing);
      continue;
    }

    const chapterMatch = line.match(/^(?:(?:Chapter|Unit|Ch\.?|باب|یونٹ)\s*)?(\d+)\b(?:[:.\-\s]+(.*))?$/i);
    let chapterNo = lastChapterNo;
    let title = lastTitle;
    let rest = line;

    if (chapterMatch) {
      chapterNo = Number(chapterMatch[1]);
      rest = chapterMatch[2] ?? "";
      title = chapterTitleFrom(chapterNo, rest);
      lastChapterNo = chapterNo;
      lastTitle = title;
    } else if (!lastChapterNo) {
      continue;
    }

    if (!chapterNo) continue;

    const smart = smartFrom(chapterNo, title || `Chapter ${chapterNo}`, rest)
      ?? (chapterMatch && title && title !== `Chapter ${chapterNo}` && !pairingFrom(chapterNo, title, rest)
        ? {
            chapterNo,
            chapterTitle: title,
            status: "included" as const,
            includedTopics: "",
            excludedTopics: "",
          }
        : null);
    if (smart) {
      const existing = smartRows.find((row) => row.chapterNo === smart.chapterNo);
      if (!existing) smartRows.push(smart);
      else {
        existing.includedTopics = smart.includedTopics || existing.includedTopics;
        existing.excludedTopics = smart.excludedTopics || existing.excludedTopics;
        if (smart.chapterTitle !== `Chapter ${smart.chapterNo}`) existing.chapterTitle = smart.chapterTitle;
        existing.status =
          existing.excludedTopics && existing.includedTopics
            ? "partial"
            : existing.excludedTopics
              ? "excluded"
              : "included";
      }
    }

    const pairing = pairingFrom(chapterNo, title || `Chapter ${chapterNo}`, rest);
    if (pairing) pairingRows.push(pairing);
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
