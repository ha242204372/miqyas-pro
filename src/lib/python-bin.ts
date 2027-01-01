/** Python executable for ingest and tests. Windows `python3` is often a Store stub. */
export function pythonCommand() {
  const override = process.env.MIQYAS_PYTHON?.trim();
  if (override) return override;
  return process.platform === "win32" ? "python" : "python3";
}

export function pythonCandidates() {
  const preferred = pythonCommand();
  const rest = process.platform === "win32" ? ["python", "py"] : ["python3", "python"];
  return [preferred, ...rest.filter((bin) => bin !== preferred)];
}
