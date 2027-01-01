export type HeroPreviewRow = {
  title: string;
  detail: string;
  meta: string;
};

export type HeroSlide = {
  id: string;
  kicker: string;
  body: string;
  previewTitle: string;
  previewSubtitle: string;
  rows: HeroPreviewRow[];
};

export const HERO_URDU_LINE =
  "ایک بینک، دو نتائج: پرنٹ کے لیے تیار بورڈ پیپرز اور فوری آن لائن ٹائمڈ موکس۔";

export const HERO_SAMPLE_LINKS = [
  { href: "/api/public/samples/paper?region=pk&set=A", label: "Sample Set A PDF" },
  { href: "/ready-papers/ptb/9th-class/biology", label: "PTB 9th Biology papers" },
  { href: "/e-sheet", label: "E-Sheet 2027 sample" },
  { href: "/practice", label: "Free timed mock" },
] as const;

export const HERO_SLIDES: HeroSlide[] = [
  {
    id: "board-papers",
    kicker: "Board-pattern A4 papers",
    body: "Print PTB, FBISE, and Cambridge papers with Nastaleeq Urdu, Set A–D shuffling, and automatic OMR bubble sheets.",
    previewTitle: "Dual-medium paper",
    previewSubtitle: "Three outputs from one verified bank",
    rows: [
      { title: "A4 Paper", detail: "EN / UR · KaTeX", meta: "Print" },
      { title: "Sets A–D", detail: "Shuffled board variants", meta: "ZIP" },
      { title: "OMR Sheet", detail: "Board-ready bubbles", meta: "A4" },
    ],
  },
  {
    id: "ready-bundle",
    kicker: "Ready-made papers",
    body: "Browse free PTB 9th Biology chapter, quarter, half, full-book, and board-pattern papers, then export the Sets A–D bundle.",
    previewTitle: "Ready library",
    previewSubtitle: "No login for preview, print, and PDF",
    rows: [
      { title: "Ready Papers", detail: "PTB 9th Biology", meta: "Free" },
      { title: "Full Bundle", detail: "Keys + OMR sheets", meta: "ZIP" },
      { title: "Word Export", detail: "Editable .docx", meta: "DOCX" },
    ],
  },
  {
    id: "cbt-mocks",
    kicker: "Live timed CBT mocks",
    body: "Turn any exam paper into a timed online mock with instant auto-grading and 1-click WhatsApp sharing.",
    previewTitle: "Timed CBT mock",
    previewSubtitle: "Live runner with instant scoring",
    rows: [
      { title: "Mock Exam", detail: "Timed question runner", meta: "Live" },
      { title: "Auto-grade", detail: "Instant MCQ score", meta: "92%" },
      { title: "WhatsApp", detail: "Share the mock link", meta: "Send" },
    ],
  },
  {
    id: "academic-suite",
    kicker: "Complete school suite",
    body: "Syllabus Planner, Exam Date Sheets, Revision Planner, bulk Urdu A4 certificates, and human-controlled bulk PDF ingest.",
    previewTitle: "Academic suite",
    previewSubtitle: "Plan, print, and review in one console",
    rows: [
      { title: "Syllabus Planner", detail: "Weekly test milestones", meta: "Plan" },
      { title: "Date Sheet", detail: "EN + UR weekdays", meta: "Print" },
      { title: "PDF Ingest", detail: "Human review queue", meta: "Queue" },
    ],
  },
];

export const BOARD_TABS = [
  {
    id: "pakistan",
    label: "Pakistan Boards",
    cards: [
      { title: "PTB Punjab", href: "/pakistan", body: "Class 9–12 board-pattern papers with English, Urdu, and OMR sheets." },
      { title: "FBISE", href: "/ready-papers", body: "Federal board layouts from the same verified question bank." },
      { title: "Cambridge Pakistan", href: "/guides/cambridge-o-a-level-paper-generator", body: "IGCSE and O-Level papers for schools that run Cambridge tracks." },
      { title: "BISE E-Sheet 2027", href: "/e-sheet", body: "Public Punjab e-sheet sample for board-style OMR practice." },
    ],
  },
  {
    id: "gcc",
    label: "GCC Exams",
    cards: [
      { title: "Saudi Qudurat", href: "/gcc", body: "Quantitative and verbal mock practice for school centers." },
      { title: "Saudi Tahsili", href: "/gcc", body: "Subject papers and timed mocks in English and Arabic." },
      { title: "Cambridge IGCSE / O-Level", href: "/guides/cambridge-o-a-level-paper-generator", body: "Core and extended papers with bilingual classroom support." },
      { title: "UAE school tracks", href: "/gcc", body: "Cambridge and IB classroom papers for UAE schools and centers." },
    ],
  },
] as const;

export const COMPARISON_ROWS = [
  {
    capability: "Dual EN + RTL Urdu Nastaleeq + Arabic A4 formatting",
    miqyas: "Print-ready bilingual and trilingual A4 papers with isolated math",
    traditional: "English-only layouts or broken Urdu wrapping",
  },
  {
    capability: "1-Click Sets A–D + Answer Keys + OMR Bundle (.zip) + Editable .docx",
    miqyas: "One export produces shuffled sets, keys, OMR sheets, and Word",
    traditional: "Manual copy-paste and separate OMR files",
  },
  {
    capability: "Instant Timed CBT Online Mock Exams from any paper",
    miqyas: "Publish a saved paper as a timed mock with auto-grading",
    traditional: "Print-only workflow with no live attempts",
  },
  {
    capability: "100% AI-Less Human-Controlled Bulk Multi-PDF Ingest",
    miqyas: "Teachers review every extracted item before it enters the bank",
    traditional: "Unreviewed generators or opaque AI drafts",
  },
  {
    capability: "Built-in Academic Suite",
    miqyas: "Syllabus Planner, Date Sheet, Revision Planner, Bulk Urdu Certificates",
    traditional: "Separate spreadsheets and certificate templates",
  },
  {
    capability: "Portable Zero-Lock-In Architecture",
    miqyas: "Standard PostgreSQL, local or GCC/Pakistan datacenter ready",
    traditional: "Hosted tools that keep the bank on a vendor cloud",
  },
] as const;

export const WORKFLOW_STEPS = [
  {
    step: "1",
    tone: "navy",
    title: "Pick Chapters or Paste Text",
    body: "Choose catalog chapters from the bank, or paste a worksheet into Text-to-Paper.",
  },
  {
    step: "2",
    tone: "aqua",
    title: "Set Medium, Sets A–D & OMR",
    body: "Select English, Urdu, Arabic, or dual medium, then enable shuffled sets and OMR sheets.",
  },
  {
    step: "3",
    tone: "coral",
    title: "Print A4, Export Bundle or Launch Mock",
    body: "Print the board-pattern paper, download the .zip/.docx bundle, or publish a timed CBT mock.",
  },
] as const;

export const BENTO_CARDS = [
  {
    href: "/ready-papers",
    title: "Sets A–D ZIP",
    body: "Download shuffled papers, answer keys, and OMR sheets in one bundle, plus editable Word.",
  },
  {
    href: "/e-sheet",
    title: "BISE 2027 E-Sheet",
    body: "Open the public Punjab e-sheet sample and print board-style OMR practice.",
  },
  {
    href: "/resources",
    title: "Academic Suite",
    body: "Syllabus Planner, Date Sheet, Revision Planner, and bulk Urdu A4 certificates.",
  },
  {
    href: "/ingest",
    title: "AI-less Bulk PDF Ingest",
    body: "Upload papers, review every extracted item, and save only teacher-approved questions.",
  },
] as const;

export const FALLBACK_STATS = {
  questions: 2120,
  readyPapers: 18,
};

export const LANDING_PRICING = [
  {
    name: "Free Teachers",
    audience: "Individual teachers previewing board papers before they subscribe",
    pkr: ["PKR 0"],
    gcc: ["SAR 0", "AED 0"],
    features: ["Public Ready Papers with no login", "Print and PDF preview", "Free practice mocks"],
  },
  {
    name: "Academy Pro",
    audience: "A coaching academy sharing one verified question bank",
    pkr: ["PKR 15,000/year (10 teachers)"],
    gcc: ["SAR 1,800/year (10 seats)", "AED 1,800/year (10 seats)"],
    features: ["Sets A–D, answer keys, and OMR", "Timed CBT mocks", "School portal"],
  },
  {
    name: "School Network",
    audience: "A school group running papers across more teacher seats",
    pkr: ["PKR 25,000/year (30 teachers)"],
    gcc: ["SAR 1,800/year (school seats)", "AED 3,500/year (25 seats)"],
    features: ["Academy Pro for the listed seats", "White-label institute console", "Academic suite planners"],
  },
] as const;

export const LANDING_FAQS = [
  {
    question: "Are Ready Papers free?",
    answer:
      "Yes. PTB 9th Biology chapter, quarter, half, full-book, and board-pattern papers can be previewed, printed, and downloaded without an account.",
  },
  {
    question: "Do papers support Urdu Nastaleeq and OMR sheets?",
    answer:
      "Yes. Board-pattern A4 papers can print English, RTL Urdu Nastaleeq, Arabic, or dual medium, and MCQ papers can attach automatic OMR bubble sheets.",
  },
  {
    question: "Can I export Sets A–D from one paper?",
    answer:
      "Yes. One click builds Sets A–D with shuffled order, matching answer keys, OMR sheets, a .zip bundle, and an editable Word .docx file.",
  },
  {
    question: "Can a school self-host Miqyas Pro without vendor lock-in?",
    answer:
      "Yes. The platform runs on standard PostgreSQL and Node.js, so an institute can host it locally or in a Pakistan or GCC datacenter.",
  },
  {
    question: "Can any saved paper become a timed online mock?",
    answer:
      "Yes. A paper can be published as a timed CBT mock with instant auto-grading and a WhatsApp share link for students.",
  },
] as const;
