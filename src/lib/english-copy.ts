const ARABIC_SCRIPT = /[\u0600-\u06FF]/;

/** English text that is only a copy of the Urdu, or is Arabic script, is not a separate English line. */
export function englishCopy(english: string | null | undefined, urdu?: string | null): string {
  const value = (english ?? "").trim();
  if (!value) return "";
  const ur = (urdu ?? "").trim();
  if (ur && value === ur) return "";
  if (ARABIC_SCRIPT.test(value)) return "";
  return value;
}

export function englishOptionCopies(
  optionsEn: string[] | null | undefined,
  optionsUr?: string[] | null,
): string[] {
  return (optionsEn ?? []).map((option, index) => englishCopy(option, optionsUr?.[index]));
}

export function hasEnglishOptions(optionsEn: string[] | null | undefined, optionsUr?: string[] | null): boolean {
  return englishOptionCopies(optionsEn, optionsUr).some((option) => option.trim());
}
