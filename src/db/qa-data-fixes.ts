import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { chapters, grades, mockExamQuestions, paperQuestions, questionAnswers, questions, subjects } from "./schema";

type Db = ReturnType<typeof drizzle>;

const STEM_REWRITES = [
  {
    grade: "9",
    subject: "mathematics",
    chapter: "algebraic-expressions",
    from: "Factorize $x^2 + 5x + 6$.",
    to: "Factorise the quadratic $x^2 + 5x + 6$.",
    stemUr: "دو درجی $x^2 + 5x + 6$ کے اجزائے ضربی بنائیں۔",
  },
  {
    grade: "10",
    subject: "chemistry",
    chapter: "organic",
    from: "Differentiate between saturated and unsaturated hydrocarbons.",
    to: "Compare saturated hydrocarbons with unsaturated hydrocarbons.",
    stemUr: "سیر شدہ ہائیڈرو کاربن کا غیر سیر شدہ ہائیڈرو کاربن سے موازنہ کریں۔",
    answerKeyUr: "سیر شدہ میں صرف اکہرے بند ہوتے ہیں؛ غیر سیر شدہ میں دوہرے یا تہرے بند ہوتے ہیں۔",
  },
  {
    grade: "11",
    subject: "physics",
    chapter: "measurements",
    from: "The SI unit of electric current is:",
    to: "Which SI unit is used to measure electric current?",
    stemUr: "برقی رو ناپنے کے لیے کون سی ایس آئی اکائی استعمال ہوتی ہے؟",
  },
  {
    grade: "11",
    subject: "physics",
    chapter: "force-and-motion",
    from: "The SI unit of momentum is:",
    to: "Which SI unit is used to measure momentum?",
    stemUr: "معیار حرکت ناپنے کے لیے کون سی ایس آئی اکائی استعمال ہوتی ہے؟",
  },
  {
    grade: "12",
    subject: "physics",
    chapter: "electrostatics",
    from: "State Coulomb's law.",
    to: "State Coulomb's law of electrostatic force.",
    stemUr: "برقی سکونی قوت کا کولمب قانون بیان کریں۔",
  },
  {
    grade: "12",
    subject: "physics",
    chapter: "thermal-physics",
    from: "What is an ideal gas?",
    to: "Define an ideal gas.",
    stemUr: "مثالی گیس کی تعریف کریں۔",
  },
  {
    grade: "12",
    subject: "physics",
    chapter: "space-and-environment",
    from: "What is the greenhouse effect?",
    to: "Define the greenhouse effect.",
    stemUr: "گرین ہاؤس اثر کی تعریف کریں۔",
  },
  {
    grade: "12",
    subject: "biology",
    chapter: "ecology",
    from: "What is biodiversity?",
    to: "Define biodiversity.",
    stemUr: "حیاتیاتی تنوع کی تعریف کریں۔",
  },
  {
    grade: "12",
    subject: "mathematics",
    chapter: "analytical-geometry",
    from: "Write the distance formula between two points.",
    to: "State the distance formula for two points in a plane.",
    stemUr: "مستوی میں دو نقاط کے فاصلے کا کلیہ بیان کریں۔",
  },
  {
    grade: "12",
    subject: "chemistry",
    chapter: "carbonyl-compounds-and-carboxylic-acids",
    from: "Write the formula of ethanoic acid.",
    to: "Write the molecular formula of ethanoic acid.",
    stemUr: "ایتھانوئک ایسڈ کا سالمی کلیہ لکھیں۔",
  },
] as const;

const URDU_STEMS: { stemEn: string; stemUr: string; optionsUr: string[]; answerKeyUr: string }[] = [
  { stemEn: "If $20\\%$ of a number is $16$, the number is:", stemUr: "اگر کسی عدد کا $20\\%$، $16$ ہو تو وہ عدد ہے:", optionsUr: ["$32$", "$64$", "$80$", "$96$"], answerKeyUr: "$80$" },
  { stemEn: "The average of $12$, $18$ and $30$ is:", stemUr: "$12$، $18$ اور $30$ کا اوسط ہے:", optionsUr: ["$18$", "$20$", "$22$", "$24$"], answerKeyUr: "$20$" },
  { stemEn: "If $3x + 5 = 20$, then $x$ equals:", stemUr: "اگر $3x + 5 = 20$ ہو تو $x$ برابر ہے:", optionsUr: ["$3$", "$5$", "$7$", "$15$"], answerKeyUr: "$5$" },
  { stemEn: "The value of $\\frac{a}{b}$ if $a=12$ and $b=3$ is:", stemUr: "اگر $a=12$ اور $b=3$ ہو تو $\\frac{a}{b}$ کی قیمت ہے:", optionsUr: ["$3$", "$4$", "$9$", "$36$"], answerKeyUr: "$4$" },
  { stemEn: "The area of a rectangle of length $8\\,\\mathrm{cm}$ and width $5\\,\\mathrm{cm}$ is:", stemUr: "لمبائی $8\\,\\mathrm{cm}$ اور چوڑائی $5\\,\\mathrm{cm}$ والے مستطیل کا رقبہ ہے:", optionsUr: ["$13\\,\\mathrm{cm^2}$", "$26\\,\\mathrm{cm^2}$", "$40\\,\\mathrm{cm^2}$", "$80\\,\\mathrm{cm^2}$"], answerKeyUr: "$40\\,\\mathrm{cm^2}$" },
  { stemEn: "Physician is to hospital as teacher is to:", stemUr: "طبیب کا ہسپتال سے جو تعلق ہے، استاد کا اس سے ہے:", optionsUr: ["کتاب", "اسکول", "طالب علم", "چاک"], answerKeyUr: "اسکول" },
  { stemEn: "Pen is to writing as knife is to:", stemUr: "قلم کا لکھائی سے جو تعلق ہے، چاقو کا اس سے ہے:", optionsUr: ["تیز", "کاٹنا", "باورچی خانہ", "دھات"], answerKeyUr: "کاٹنا" },
  { stemEn: "Choose the best completion: Regular revision ______ exam anxiety.", stemUr: "بہترین تکمیل منتخب کریں: باقاعدہ نظرثانی امتحان کی گھبراہٹ ______۔", optionsUr: ["بڑھاتی ہے", "کم کرتی ہے", "نظرانداز کرتی ہے", "مؤخر کرتی ہے"], answerKeyUr: "کم کرتی ہے" },
  { stemEn: "The opposite of 'scarce' is:", stemUr: "'scarce' کا متضاد ہے:", optionsUr: ["نایاب", "وافر", "تھوڑا", "کم"], answerKeyUr: "وافر" },
  { stemEn: "The acceleration due to gravity near Earth's surface is approximately:", stemUr: "زمین کی سطح کے قریب کشش ثقل کی اسراع تقریباً ہے:", optionsUr: ["$9.8\\,\\mathrm{m/s^2}$", "$8.9\\,\\mathrm{m/s^2}$", "$10.8\\,\\mathrm{m/s^2}$", "$1.6\\,\\mathrm{m/s^2}$"], answerKeyUr: "$9.8\\,\\mathrm{m/s^2}$" },
  { stemEn: "Kinetic energy of a mass $m$ moving with speed $v$ is:", stemUr: "کمیت $m$ کی حرکی توانائی جو رفتار $v$ سے حرکت کر رہی ہو:", optionsUr: ["$mv$", "$\\frac{1}{2}mv^2$", "$mgh$", "$\\frac{1}{2}mv$"], answerKeyUr: "$\\frac{1}{2}mv^2$" },
  { stemEn: "Ohm's law is expressed as:", stemUr: "اوہم کا قانون یوں لکھا جاتا ہے:", optionsUr: ["$V = IR$", "$V = I/R$", "$P = IV$", "$Q = It$"], answerKeyUr: "$V = IR$" },
  { stemEn: "A resistor of $4\\,\\Omega$ carries a current of $3\\,\\mathrm{A}$. The potential difference is:", stemUr: "$4\\,\\Omega$ کی مزاحمت میں $3\\,\\mathrm{A}$ رو گزر رہی ہے۔ برقی دباؤ کا فرق ہے:", optionsUr: ["$7\\,\\mathrm{V}$", "$12\\,\\mathrm{V}$", "$1.3\\,\\mathrm{V}$", "$0.75\\,\\mathrm{V}$"], answerKeyUr: "$12\\,\\mathrm{V}$" },
  { stemEn: "The roots of $x^2 - 5x + 6 = 0$ are:", stemUr: "$x^2 - 5x + 6 = 0$ کے جذر ہیں:", optionsUr: ["$1$ اور $6$", "$2$ اور $3$", "$-2$ اور $-3$", "$0$ اور $5$"], answerKeyUr: "$2$ اور $3$" },
  { stemEn: "The slope of the line $y = 2x + 1$ is:", stemUr: "خط $y = 2x + 1$ کا میلان ہے:", optionsUr: ["$1$", "$2$", "$-2$", "$0$"], answerKeyUr: "$2$" },
  { stemEn: "$\\sin 30^\\circ$ equals:", stemUr: "$\\sin 30^\\circ$ برابر ہے:", optionsUr: ["$0$", "$\\frac{1}{2}$", "$\\frac{\\sqrt{3}}{2}$", "$1$"], answerKeyUr: "$\\frac{1}{2}$" },
  { stemEn: "$\\sin^2\\theta + \\cos^2\\theta$ equals:", stemUr: "$\\sin^2\\theta + \\cos^2\\theta$ برابر ہے:", optionsUr: ["$0$", "$1$", "$2$", "$\\tan\\theta$"], answerKeyUr: "$1$" },
  { stemEn: "Solve $2x - 7 = 9$.", stemUr: "$2x - 7 = 9$ حل کریں۔", optionsUr: ["$x = 1$", "$x = 8$", "$x = 16$", "$x = 2$"], answerKeyUr: "$x = 8$" },
  { stemEn: "Expand $(x+3)(x-3)$.", stemUr: "$(x+3)(x-3)$ کو پھیلائیں۔", optionsUr: ["$x^2 - 9$", "$x^2 + 9$", "$x^2 - 6x - 9$", "$x^2 + 6x - 9$"], answerKeyUr: "$x^2 - 9$" },
  { stemEn: "The interior angle sum of a triangle is:", stemUr: "مثلث کے اندرونی زاویوں کا مجموعہ ہے:", optionsUr: ["$90^\\circ$", "$180^\\circ$", "$270^\\circ$", "$360^\\circ$"], answerKeyUr: "$180^\\circ$" },
  { stemEn: "Speed is defined as:", stemUr: "رفتار کی تعریف ہے:", optionsUr: ["فاصلہ $\\times$ وقت", "فاصلہ / وقت", "وقت / فاصلہ", "اسراع $\\times$ وقت"], answerKeyUr: "فاصلہ / وقت" },
  { stemEn: "A car travels $150\\,\\mathrm{m}$ in $10\\,\\mathrm{s}$. Its average speed is:", stemUr: "ایک کار $10\\,\\mathrm{s}$ میں $150\\,\\mathrm{m}$ طے کرتی ہے۔ اس کی اوسط رفتار ہے:", optionsUr: ["$15\\,\\mathrm{m/s}$", "$1500\\,\\mathrm{m/s}$", "$0.067\\,\\mathrm{m/s}$", "$140\\,\\mathrm{m/s}$"], answerKeyUr: "$15\\,\\mathrm{m/s}$" },
  { stemEn: "Gravitational potential energy is given by:", stemUr: "ثقلی مخفی توانائی کا کلیہ ہے:", optionsUr: ["$\\frac{1}{2}mv^2$", "$mgh$", "$Fd$", "$\\frac{1}{2}kx^2$"], answerKeyUr: "$mgh$" },
  { stemEn: "A $2\\,\\mathrm{kg}$ mass is lifted through $5\\,\\mathrm{m}$. Taking $g = 10\\,\\mathrm{m/s^2}$, the gain in GPE is:", stemUr: "$2\\,\\mathrm{kg}$ کمیت کو $5\\,\\mathrm{m}$ اٹھایا گیا۔ $g = 10\\,\\mathrm{m/s^2}$ لیتے ہوئے ثقلی مخفی توانائی میں اضافہ ہے:", optionsUr: ["$10\\,\\mathrm{J}$", "$50\\,\\mathrm{J}$", "$100\\,\\mathrm{J}$", "$20\\,\\mathrm{J}$"], answerKeyUr: "$100\\,\\mathrm{J}$" },
  { stemEn: "The pH of a neutral solution is:", stemUr: "غیر جانبدار محلول کا پی ایچ ہے:", optionsUr: ["0", "7", "14", "1"], answerKeyUr: "7" },
  { stemEn: "The SI unit of length is:", stemUr: "لمبائی کی ایس آئی اکائی ہے:", optionsUr: ["سینٹی میٹر", "میٹر", "کلومیٹر", "ملی میٹر"], answerKeyUr: "میٹر" },
];

async function findQuestion(db: Db, grade: string, subject: string, chapter: string, stemEn: string) {
  const rows = await db
    .select({ id: questions.id })
    .from(questions)
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
    .innerJoin(grades, eq(subjects.gradeId, grades.id))
    .where(and(eq(grades.slug, grade), eq(subjects.slug, subject), eq(chapters.slug, chapter), eq(questions.stemEn, stemEn)))
    .limit(1);
  return rows[0]?.id ?? null;
}

export async function applyQaDataFixes(db: Db) {
  for (const item of STEM_REWRITES) {
    const oldId = await findQuestion(db, item.grade, item.subject, item.chapter, item.from);
    if (!oldId) continue;
    const newId = await findQuestion(db, item.grade, item.subject, item.chapter, item.to);
    if (newId && newId !== oldId) {
      const paperUse = await db.select({ id: paperQuestions.paperId }).from(paperQuestions).where(eq(paperQuestions.questionId, oldId)).limit(1);
      const mockUse = await db.select({ id: mockExamQuestions.mockExamId }).from(mockExamQuestions).where(eq(mockExamQuestions.questionId, oldId)).limit(1);
      if (!paperUse[0] && !mockUse[0]) await db.delete(questions).where(eq(questions.id, oldId));
      continue;
    }
    await db.update(questions).set({ stemEn: item.to, stemUr: item.stemUr }).where(eq(questions.id, oldId));
    if ("answerKeyUr" in item && item.answerKeyUr) {
      await db.update(questions).set({ answerKeyUr: item.answerKeyUr }).where(eq(questions.id, oldId));
      await db.update(questionAnswers).set({ answerKeyUr: item.answerKeyUr, updatedAt: new Date() }).where(eq(questionAnswers.questionId, oldId));
    }
  }

  const urduFixes = [
    { stemEn: "The factors of $x^2 - 9$ are:", stemUr: "$x^2 - 9$ کے اجزائے ضربی کیا ہیں؟" },
    { stemEn: "Find the circumference of a circle of radius $7\\,\\mathrm{cm}$. Use $\\pi = \\frac{22}{7}$.", stemUr: "$7\\,\\mathrm{cm}$ رداس والے دائرے کا محیط معلوم کریں۔ $\\pi = \\frac{22}{7}$ استعمال کریں۔", answerKeyUr: "$C = 2\\pi r = 44\\,\\mathrm{cm}$" },
    { stemEn: "Explain the terms wavelength, frequency and speed of sound.", stemUr: "طول موج، تعدد اور آواز کی رفتار کی وضاحت کریں۔", answerKeyUr: "v = f λ" },
    { stemEn: "Define a base according to Arrhenius.", stemUr: "آرہینیس کے مطابق اساس کی تعریف کریں۔", answerKeyUr: "وہ مادہ جو پانی میں OH- آئن پیدا کرے۔" },
    { stemEn: "Distinguish between scalar and vector quantities.", stemUr: "اسکیلر اور ویکٹر مقداروں میں امتیاز کریں۔", answerKeyUr: "غیر سمتی مقدار میں صرف مقدار ہوتی ہے؛ سمتی مقدار میں مقدار اور سمت دونوں ہوتی ہیں۔" },
    { stemEn: "Define work, kinetic energy and power, and write their SI units.", stemUr: "کام، حرکی توانائی اور طاقت کی تعریف کریں اور ان کی ایس آئی اکائیاں لکھیں۔", answerKeyUr: "کام = F d، حرکی توانائی = 1/2 mv^2، طاقت = کام/وقت۔" },
  ];
  for (const item of urduFixes) {
    const rows = await db.select({ id: questions.id }).from(questions).where(eq(questions.stemEn, item.stemEn));
    for (const row of rows) {
      await db.update(questions).set({ stemUr: item.stemUr, ...(item.answerKeyUr ? { answerKeyUr: item.answerKeyUr } : {}) }).where(eq(questions.id, row.id));
      if (item.answerKeyUr) {
        await db.update(questionAnswers).set({ answerKeyUr: item.answerKeyUr, updatedAt: new Date() }).where(eq(questionAnswers.questionId, row.id));
      }
    }
  }

  for (const item of URDU_STEMS) {
    const rows = await db.select({ id: questions.id }).from(questions).where(eq(questions.stemEn, item.stemEn));
    for (const row of rows) {
      await db
        .update(questions)
        .set({ stemUr: item.stemUr, optionsUr: item.optionsUr, answerKeyUr: item.answerKeyUr })
        .where(eq(questions.id, row.id));
      await db
        .update(questionAnswers)
        .set({ answerKeyUr: item.answerKeyUr, updatedAt: new Date() })
        .where(eq(questionAnswers.questionId, row.id));
    }
  }
}
