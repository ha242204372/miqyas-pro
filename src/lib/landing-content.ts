export type HeroSlide = {
  id: string;
  kicker: string;
  title: string;
  body: string;
  points: string[];
  preview: "papers" | "bundle" | "mock" | "suite";
};

export const HERO_SLIDES: HeroSlide[] = [
  {
    id: "board-papers",
    kicker: "Board-pattern A4 papers",
    title: "Print PTB, FBISE, and Cambridge papers in English, Urdu, and OMR.",
    body: "Build instant board-pattern A4 exams with Nastaleeq Urdu, Set A–D shuffling, and automatic OMR bubble sheets for classroom and board practice.",
    points: ["Dual EN + RTL Urdu Nastaleeq", "Sets A–D from one paper", "Automatic OMR bubble sheets"],
    preview: "papers",
  },
  {
    id: "ready-bundle",
    kicker: "Ready-made papers",
    title: "Open free PTB 9th Biology papers, then export the full Sets A–D bundle.",
    body: "Browse chapter, quarter, half, full-book, and board-pattern papers with no login. One click downloads Sets A–D, answer keys, OMR sheets, and an editable Word file.",
    points: ["No login for ready papers", "1-click .zip bundle", "Editable .docx export"],
    preview: "bundle",
  },
  {
    id: "cbt-mocks",
    kicker: "Live timed CBT mocks",
    title: "Turn any exam paper into a timed online mock with instant grading.",
    body: "Publish a paper as a computer-based test, collect attempts, auto-grade MCQs, and share the mock link with students on WhatsApp.",
    points: ["Timed CBT runner", "Instant auto-grading", "1-click WhatsApp sharing"],
    preview: "mock",
  },
  {
    id: "academic-suite",
    kicker: "Complete school suite",
    title: "Plan the year, print date sheets, issue certificates, and ingest PDFs under human review.",
    body: "Syllabus Planner, Exam Date Sheets, Revision Planner, bulk Urdu A4 certificates from CSV, and 100% AI-less human-controlled bulk PDF ingest.",
    points: ["Syllabus, date sheet, revision", "Bulk Urdu A4 certificates", "Human-controlled PDF ingest"],
    preview: "suite",
  },
];

export const AUDIENCE_CARDS = [
  {
    title: "Schools & Colleges",
    body: "Run board-pattern papers, date sheets, and timed mocks from one institute console with teacher seats and a shared question bank.",
  },
  {
    title: "Coaching Academies",
    body: "Prepare chapter tests, send WhatsApp mock links, and print Sets A–D with OMR sheets for weekend and evening batches.",
  },
  {
    title: "Individual Teachers",
    body: "Paste a chapter, pick the medium, and print an A4 paper the same day — English, Urdu, Arabic, or dual-medium.",
  },
  {
    title: "Pakistan & GCC Education Networks",
    body: "Cover PTB, FBISE, Cambridge IGCSE/O-Level, and bilingual EN/UR/AR workflows on portable PostgreSQL you can self-host.",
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
    title: "Pick Chapters or Paste Text",
    body: "Choose catalog chapters from the bank, or paste a worksheet into Text-to-Paper.",
  },
  {
    step: "2",
    title: "Set Medium, Sets A–D & OMR",
    body: "Select English, Urdu, Arabic, or dual medium, then enable shuffled sets and OMR sheets.",
  },
  {
    step: "3",
    title: "Print A4, Export Bundle or Launch Mock",
    body: "Print the board-pattern paper, download the .zip/.docx bundle, or publish a timed CBT mock.",
  },
] as const;

export const QUICK_LINKS = [
  {
    href: "/ready-papers/ptb/9th-class/biology",
    title: "PTB 9th Biology papers",
    body: "Free chapter, quarter, half, full-book, and board-pattern papers.",
  },
  {
    href: "/text-to-paper",
    title: "Text-to-Paper",
    body: "Paste questions and assemble a paper with zero AI extraction.",
  },
  {
    href: "/certificates",
    title: "Bulk Urdu certificates",
    body: "Upload a CSV and print A4 certificates in Urdu or English.",
  },
  {
    href: "/date-sheet",
    title: "Exam date sheet",
    body: "Build a dated exam timetable with weekday names in EN and UR.",
  },
  {
    href: "/syllabus-planner",
    title: "Syllabus planner",
    body: "Spread chapters across teaching weeks with test milestones.",
  },
  {
    href: "/dashboard",
    title: "Academy dashboard",
    body: "Open live question-bank metrics, quota, and console quick actions.",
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
    prices: ["PKR 0", "SAR 0", "AED 0"],
    features: [
      "Public Ready Papers with no login",
      "Print and PDF preview",
      "Free practice mocks",
    ],
  },
  {
    name: "Academy Pro",
    audience: "A coaching academy sharing one verified question bank",
    prices: ["PKR 15,000/year (10 teachers)", "SAR 1,800/year (10 seats)", "AED 1,800/year (10 seats)"],
    features: [
      "Sets A–D, answer keys, and OMR",
      "Timed CBT mocks",
      "School portal",
    ],
  },
  {
    name: "School Network",
    audience: "A school group running papers across more teacher seats",
    prices: ["PKR 25,000/year (30 teachers)", "SAR 1,800/year (school seats)", "AED 3,500/year (25 seats)"],
    features: [
      "Academy Pro for the listed seats",
      "White-label institute console",
      "Academic suite planners",
    ],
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
