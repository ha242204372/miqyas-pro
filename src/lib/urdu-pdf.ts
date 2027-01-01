const FORMS: Record<string, [string, string, string, string]> = {
  "\u0621": ["\uFE80", "\uFE80", "\uFE80", "\uFE80"],
  "\u0622": ["\u0622", "\uFE82", "\u0622", "\uFE82"],
  "\u0623": ["\u0623", "\uFE84", "\u0623", "\uFE84"],
  "\u0624": ["\u0624", "\uFE86", "\u0624", "\uFE86"],
  "\u0625": ["\u0625", "\uFE88", "\u0625", "\uFE88"],
  "\u0626": ["\u0626", "\uFE8A", "\uFE8B", "\uFE8C"],
  "\u0627": ["\u0627", "\uFE8E", "\u0627", "\uFE8E"],
  "\u0628": ["\u0628", "\uFE90", "\uFE91", "\uFE92"],
  "\u0629": ["\u0629", "\uFE94", "\u0629", "\uFE94"],
  "\u062A": ["\u062A", "\uFE96", "\uFE97", "\uFE98"],
  "\u062B": ["\u062B", "\uFE9A", "\uFE9B", "\uFE9C"],
  "\u062C": ["\u062C", "\uFE9E", "\uFE9F", "\uFEA0"],
  "\u062D": ["\u062D", "\uFEA2", "\uFEA3", "\uFEA4"],
  "\u062E": ["\u062E", "\uFEA6", "\uFEA7", "\uFEA8"],
  "\u062F": ["\u062F", "\uFEAA", "\u062F", "\uFEAA"],
  "\u0630": ["\u0630", "\uFEAC", "\u0630", "\uFEAC"],
  "\u0631": ["\u0631", "\uFEAE", "\u0631", "\uFEAE"],
  "\u0632": ["\u0632", "\uFEB0", "\u0632", "\uFEB0"],
  "\u0633": ["\u0633", "\uFEB2", "\uFEB3", "\uFEB4"],
  "\u0634": ["\u0634", "\uFEB6", "\uFEB7", "\uFEB8"],
  "\u0635": ["\u0635", "\uFEBA", "\uFEBB", "\uFEBC"],
  "\u0636": ["\u0636", "\uFEBE", "\uFEBF", "\uFEC0"],
  "\u0637": ["\u0637", "\uFEC2", "\uFEC3", "\uFEC4"],
  "\u0638": ["\u0638", "\uFEC6", "\uFEC7", "\uFEC8"],
  "\u0639": ["\u0639", "\uFECA", "\uFECB", "\uFECC"],
  "\u063A": ["\u063A", "\uFECE", "\uFECF", "\uFED0"],
  "\u0641": ["\u0641", "\uFED2", "\uFED3", "\uFED4"],
  "\u0642": ["\u0642", "\uFED6", "\uFED7", "\uFED8"],
  "\u0643": ["\u0643", "\uFEDA", "\uFEDB", "\uFEDC"],
  "\u0644": ["\u0644", "\uFEDE", "\uFEDF", "\uFEE0"],
  "\u0645": ["\u0645", "\uFEE2", "\uFEE3", "\uFEE4"],
  "\u0646": ["\u0646", "\uFEE6", "\uFEE7", "\uFEE8"],
  "\u0647": ["\u0647", "\uFEEA", "\uFEEB", "\uFEEC"],
  "\u0648": ["\u0648", "\uFEEE", "\u0648", "\uFEEE"],
  "\u0649": ["\u0649", "\uFEF0", "\uFBE8", "\uFBE9"],
  "\u064A": ["\u064A", "\uFEF2", "\uFEF3", "\uFEF4"],
  "\u0679": ["\u0679", "\uFB67", "\uFB68", "\uFB69"],
  "\u067E": ["\u067E", "\uFB57", "\uFB58", "\uFB59"],
  "\u0686": ["\u0686", "\uFB7B", "\uFB7C", "\uFB7D"],
  "\u0688": ["\u0688", "\uFB89", "\u0688", "\uFB89"],
  "\u0691": ["\u0691", "\uFB8D", "\u0691", "\uFB8D"],
  "\u0698": ["\u0698", "\uFB8B", "\u0698", "\uFB8B"],
  "\u06A9": ["\u06A9", "\uFB8F", "\uFB90", "\uFB91"],
  "\u06AF": ["\u06AF", "\uFB93", "\uFB94", "\uFB95"],
  "\u06BA": ["\u06BA", "\uFB9F", "\u06BA", "\uFB9F"],
  "\u06BE": ["\u06BE", "\uFBAB", "\uFBAC", "\uFBAD"],
  "\u06C1": ["\u06C1", "\uFBA7", "\uFBA8", "\uFBA9"],
  "\u06CC": ["\u06CC", "\uFBFD", "\uFBFE", "\uFBFF"],
  "\u06D2": ["\u06D2", "\uFBAF", "\u06D2", "\uFBAF"],
};

const NON_JOINING = new Set(["\u0621", "\u0622", "\u0623", "\u0624", "\u0625", "\u0627", "\u0629", "\u062F", "\u0630", "\u0631", "\u0632", "\u0648", "\u0691", "\u0698", "\u0688", "\u06D2", "\u06BA"]);

function joinsNext(ch: string) {
  return Boolean(FORMS[ch]) && !NON_JOINING.has(ch);
}

export function shapeUrdu(text: string) {
  const chars = [...text];
  const shaped: string[] = [];
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const forms = FORMS[ch];
    if (!forms) {
      shaped.push(ch);
      continue;
    }
    const prev = chars[i - 1] ?? "";
    const next = chars[i + 1] ?? "";
    const prevJoin = joinsNext(prev);
    const nextJoin = Boolean(FORMS[next]);
    if (ch === "\u0644" && (next === "\u0627" || next === "\u0622" || next === "\u0623" || next === "\u0625")) {
      const lig = next === "\u0622" ? "\uFEF6" : next === "\u0623" ? "\uFEF8" : next === "\u0625" ? "\uFEFA" : "\uFEFC";
      shaped.push(prevJoin ? lig : lig === "\uFEF6" ? "\uFEF5" : lig === "\uFEF8" ? "\uFEF7" : lig === "\uFEFA" ? "\uFEF9" : "\uFEFB");
      i += 1;
      continue;
    }
    if (prevJoin && nextJoin) shaped.push(forms[3]);
    else if (prevJoin) shaped.push(forms[1]);
    else if (nextJoin) shaped.push(forms[2]);
    else shaped.push(forms[0]);
  }
  return shaped.reverse().join("");
}

export function hasArabicScript(text: string) {
  return /[\u0600-\u06FF]/.test(text);
}
