export type CertificateRecipient = {
  name: string;
  rollNo: string;
  className: string;
  position: string;
  remarks: string;
};

export type CertificateCsvResult = {
  recipients: CertificateRecipient[];
  rowCount: number;
  skippedBlank: number;
  errors: string[];
  headers: string[];
};

const HEADER_ALIASES: Record<keyof CertificateRecipient, string[]> = {
  name: ["name", "student", "studentname", "student_name", "naam", "fullname", "full_name"],
  rollNo: ["rollno", "roll", "roll_no", "rollnumber", "roll_number", "roll#"],
  className: ["classname", "class", "class_name", "jamaat", "grade"],
  position: ["position", "rank", "pos", "place"],
  remarks: ["remarks", "remark", "note", "notes", "comment"],
};

function normalizeHeader(value: string) {
  return value.replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function aliasKey(header: string): keyof CertificateRecipient | null {
  const normalized = normalizeHeader(header).replace(/_/g, "");
  const compact = normalizeHeader(header);
  for (const [key, aliases] of Object.entries(HEADER_ALIASES) as [keyof CertificateRecipient, string[]][]) {
    if (aliases.includes(compact) || aliases.includes(normalized) || aliases.includes(compact.replace(/_/g, ""))) {
      return key;
    }
  }
  return null;
}

export function parseCsvRecords(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ",") {
      row.push(field);
      field = "";
      continue;
    }
    if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      continue;
    }
    field += ch;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function isBlankRecord(record: string[]) {
  return record.every((cell) => !cell.trim());
}

export function parseCertificateCsv(text: string): CertificateCsvResult {
  const records = parseCsvRecords(text);
  const errors: string[] = [];
  let skippedBlank = 0;
  const usable = records.filter((record) => {
    if (isBlankRecord(record)) {
      skippedBlank += 1;
      return false;
    }
    return true;
  });

  if (!usable.length) {
    return { recipients: [], rowCount: 0, skippedBlank, errors: ["CSV is empty."], headers: [] };
  }

  const headers = usable[0].map((cell) => cell.trim());
  const indexByKey: Partial<Record<keyof CertificateRecipient, number>> = {};
  headers.forEach((header, index) => {
    const key = aliasKey(header);
    if (key && indexByKey[key] === undefined) indexByKey[key] = index;
  });

  if (indexByKey.name === undefined) {
    errors.push("CSV must include a name column (name, student, or studentName).");
  }

  const recipients: CertificateRecipient[] = [];
  usable.slice(1).forEach((record, offset) => {
    const line = offset + 2;
    const read = (key: keyof CertificateRecipient) => {
      const index = indexByKey[key];
      return index === undefined ? "" : (record[index] ?? "").trim();
    };
    const name = read("name");
    if (!name) {
      errors.push(`Row ${line}: name is required.`);
      return;
    }
    recipients.push({
      name,
      rollNo: read("rollNo"),
      className: read("className"),
      position: read("position"),
      remarks: read("remarks"),
    });
  });

  return {
    recipients,
    rowCount: recipients.length,
    skippedBlank,
    errors,
    headers,
  };
}

export function interpolateCitation(
  template: string,
  recipient: Pick<CertificateRecipient, "name" | "className" | "position" | "rollNo">,
) {
  return template
    .replaceAll("{{name}}", recipient.name)
    .replaceAll("{{class}}", recipient.className)
    .replaceAll("{{position}}", recipient.position)
    .replaceAll("{{rollNo}}", recipient.rollNo);
}

export const SAMPLE_CERTIFICATE_CSV = `name,rollNo,className,position,remarks
Ayesha Khan,101,9th Biology,1st,Academic Excellence
محمد علی,102,9th Biology,2nd,پوزیشن ہولڈر
Fatima Noor,103,9th Biology,3rd,Best Attendance
"Hassan, Ahmed",104,10th Physics,,Course Completion
زینب فاطمہ,105,9th Biology,,مسلسل حاضری

Hamza Sheikh,106,1st Year ICS,,Science Fair
`;

export const SAMPLE_CERTIFICATE_CSV_FILENAME = "miqyas-certificates-sample.csv";
