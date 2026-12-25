const BIDI_MARKS = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

export function stripBidiMarks(text: string) {
  return text.replace(BIDI_MARKS, "");
}

export function isolateMathForRtl(text: string) {
  const clean = stripBidiMarks(text);
  const isolated = clean.replace(/\$([^$]+)\$/g, "\u2066$$$1$\u2069");
  return /[\u0600-\u06FF]/.test(isolated) ? `\u200F${isolated}` : isolated;
}
