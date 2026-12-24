import { and, eq } from "drizzle-orm";
import type { drizzle } from "drizzle-orm/node-postgres";
import {
  chapters,
  curricula,
  grades,
  paperQuestions,
  papers,
  questions,
  readyPapers,
  subjects,
  syllabusProfiles,
} from "./schema";
import { questionTypeId } from "../lib/catalog-refs";

type Db = ReturnType<typeof drizzle>;

const jobQuestions = [
  { chapter: "gk", stemEn: "The capital of Pakistan is:", stemUr: "پاکستان کا دارالحکومت ہے:", optionsEn: ["Karachi", "Lahore", "Islamabad", "Peshawar"], optionsUr: ["کراچی", "لاہور", "اسلام آباد", "پشاور"], correct: 2 },
  { chapter: "gk", stemEn: "Who wrote the national anthem of Pakistan?", stemUr: "پاکستان کا قومی ترانہ کس نے لکھا؟", optionsEn: ["Allama Iqbal", "Hafeez Jalandhari", "Faiz Ahmed Faiz", "Josh Malihabadi"], optionsUr: ["علامہ اقبال", "حفیظ جالندھری", "فیض احمد فیض", "جوش ملیح آبادی"], correct: 1 },
  { chapter: "gk", stemEn: "The largest province of Pakistan by area is:", stemUr: "رقبے کے لحاظ سے پاکستان کا سب سے بڑا صوبہ ہے:", optionsEn: ["Punjab", "Sindh", "Balochistan", "KPK"], optionsUr: ["پنجاب", "سندھ", "بلوچستان", "خیبر پختونخوا"], correct: 2 },
  { chapter: "gk", stemEn: "K2 is located in:", stemUr: "کے ٹو واقع ہے:", optionsEn: ["Himalayas", "Karakoram", "Hindu Kush", "Salt Range"], optionsUr: ["ہمالیہ", "قراقرم", "ہندوکش", "سالٹ رینج"], correct: 1 },
  { chapter: "quantitative", stemEn: "If $20\\%$ of a number is $30$, the number is:", stemUr: "اگر کسی عدد کا $20\\%$ برابر $30$ ہو تو عدد ہے:", optionsEn: ["$100$", "$120$", "$150$", "$180$"], optionsUr: ["$100$", "$120$", "$150$", "$180$"], correct: 2 },
  { chapter: "quantitative", stemEn: "The average of $10$, $20$ and $30$ is:", stemUr: "$10$، $20$ اور $30$ کا اوسط ہے:", optionsEn: ["$15$", "$20$", "$25$", "$30$"], optionsUr: ["$15$", "$20$", "$25$", "$30$"], correct: 1 },
  { chapter: "quantitative", stemEn: "A train travels $120\\,\\mathrm{km}$ in $2$ hours. Its speed is:", stemUr: "ایک ٹرین $2$ گھنٹے میں $120\\,\\mathrm{km}$ چلتی ہے۔ رفتار ہے:", optionsEn: ["$40\\,\\mathrm{km/h}$", "$60\\,\\mathrm{km/h}$", "$80\\,\\mathrm{km/h}$", "$240\\,\\mathrm{km/h}$"], optionsUr: ["$40\\,\\mathrm{km/h}$", "$60\\,\\mathrm{km/h}$", "$80\\,\\mathrm{km/h}$", "$240\\,\\mathrm{km/h}$"], correct: 1 },
  { chapter: "quantitative", stemEn: "The next number in $2, 6, 12, 20, \\ldots$ is:", stemUr: "$2, 6, 12, 20, \\ldots$ کا اگلا عدد ہے:", optionsEn: ["$24$", "$28$", "$30$", "$32$"], optionsUr: ["$24$", "$28$", "$30$", "$32$"], correct: 2 },
  { chapter: "analytical", stemEn: "Find the odd one out:", stemUr: "مختلف کا انتخاب کریں:", optionsEn: ["Triangle", "Square", "Circle", "Cube"], optionsUr: ["مثلث", "مربع", "دائرہ", "مکعب"], correct: 3 },
  { chapter: "analytical", stemEn: "If CAT is coded as 24, then DOG is coded as:", stemUr: "اگر CAT کو 24 لکھا جائے تو DOG کو لکھا جائے گا:", optionsEn: ["26", "28", "30", "32"], optionsUr: ["26", "28", "30", "32"], correct: 0 },
  { chapter: "analytical", stemEn: "Book is to reading as fork is to:", stemUr: "کتاب کا تعلق پڑھنے سے ہے تو کانٹے کا تعلق ہے:", optionsEn: ["Kitchen", "Eating", "Steel", "Plate"], optionsUr: ["باورچی خانہ", "کھانا", "اسٹیل", "پلیٹ"], correct: 1 },
  { chapter: "analytical", stemEn: "Which number does not belong: $3, 5, 7, 9, 11$?", stemUr: "کون سا عدد مختلف ہے: $3, 5, 7, 9, 11$؟", optionsEn: ["$3$", "$5$", "$9$", "$11$"], optionsUr: ["$3$", "$5$", "$9$", "$11$"], correct: 2 },
  { chapter: "pakistan-affairs", stemEn: "Pakistan Resolution was passed in:", stemUr: "قرارداد پاکستان منظور ہوئی:", optionsEn: ["1929", "1930", "1940", "1947"], optionsUr: ["1929", "1930", "1940", "1947"], correct: 2 },
  { chapter: "pakistan-affairs", stemEn: "The first Governor-General of Pakistan was:", stemUr: "پاکستان کے پہلے گورنر جنرل تھے:", optionsEn: ["Liaquat Ali Khan", "Quaid-e-Azam", "Khawaja Nazimuddin", "Iskander Mirza"], optionsUr: ["لیاقت علی خان", "قائد اعظم", "خواجہ ناظم الدین", "سکندر مرزا"], correct: 1 },
  { chapter: "pakistan-affairs", stemEn: "The Indus Waters Treaty was signed in:", stemUr: "سندھ طاس معاہدہ ہوا:", optionsEn: ["1948", "1960", "1965", "1971"], optionsUr: ["1948", "1960", "1965", "1971"], correct: 1 },
  { chapter: "pakistan-affairs", stemEn: "Minar-e-Pakistan is located in:", stemUr: "مینار پاکستان واقع ہے:", optionsEn: ["Karachi", "Lahore", "Islamabad", "Multan"], optionsUr: ["کراچی", "لاہور", "اسلام آباد", "ملتان"], correct: 1 },
];

async function chapterId(db: Db, curriculum: string, grade: string, subject: string, chapter: string) {
  const rows = await db
    .select({ chapterId: chapters.id, curriculumId: curricula.id, subjectId: subjects.id })
    .from(chapters)
    .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
    .innerJoin(grades, eq(subjects.gradeId, grades.id))
    .innerJoin(curricula, eq(grades.curriculumId, curricula.id))
    .where(
      and(
        eq(curricula.slug, curriculum),
        eq(grades.slug, grade),
        eq(subjects.slug, subject),
        eq(chapters.slug, chapter),
      ),
    )
    .limit(1);
  return rows[0];
}

export async function seedPhase3(db: Db, instituteId: string, adminId: string) {
  await db.update(chapters).set({ smartSyllabusStatus: "included" });
  const dynamics = await chapterId(db, "ptb", "9", "physics", "dynamics");
  const logs = await chapterId(db, "ptb", "9", "mathematics", "logarithms");
  const algebra = await chapterId(db, "ptb", "9", "mathematics", "algebraic-expressions");
  if (dynamics) await db.update(chapters).set({ smartSyllabusStatus: "partial" }).where(eq(chapters.id, dynamics.chapterId));
  if (logs) await db.update(chapters).set({ smartSyllabusStatus: "excluded" }).where(eq(chapters.id, logs.chapterId));
  if (algebra) await db.update(chapters).set({ smartSyllabusStatus: "included" }).where(eq(chapters.id, algebra.chapterId));

  const job = await chapterId(db, "job-tests", "general", "general", "gk");
  if (job) {
    for (const q of jobQuestions) {
      const node = await chapterId(db, "job-tests", "general", "general", q.chapter);
      if (!node) continue;
      const existing = await db
        .select()
        .from(questions)
        .where(and(eq(questions.chapterId, node.chapterId), eq(questions.stemEn, q.stemEn)))
        .limit(1);
      const values = {
        chapterId: node.chapterId,
        curriculumId: node.curriculumId,
        questionTypeId: await questionTypeId("mcq"),
        difficulty: "medium" as const,
        marks: 1,
        stemEn: q.stemEn,
        stemUr: q.stemUr,
        optionsEn: q.optionsEn,
        optionsUr: q.optionsUr,
        correctOptionIndex: q.correct,
        answerKeyEn: q.optionsEn[q.correct],
        boardTag: "JOB",
        syllabusTags: ["job-tests-2026"],
        isCustom: false,
      };
      if (!existing[0]) await db.insert(questions).values(values);
      else await db.update(questions).set(values).where(eq(questions.id, existing[0].id));
    }
  }

  const fbise = (await db.select().from(curricula).where(eq(curricula.slug, "fbise")).limit(1))[0];
  if (fbise) {
    const existing = await db
      .select()
      .from(syllabusProfiles)
      .where(eq(syllabusProfiles.slug, "fbise-2026-slo"))
      .limit(1);
    const profile = {
      curriculumId: fbise.id,
      slug: "fbise-2026-slo",
      nameEn: "FBISE 2026 50% MCQ SLO Blueprint",
      nameAr: "مخطط FBISE 2026",
      nameUr: "ایف بی آئی ایس ای 2026 ایس ایل او بلیو پرنٹ",
      academicYear: "2026",
      profileType: "board_blueprint" as const,
      descriptionEn: "40 direct MCQs + 20 stimulus-based MCQs, with 50% subjective SLO distribution.",
      rulesJson: {
        counts: { mcq: 8, short: 4, long: 2 },
        mcqDirect: 40,
        mcqStimulus: 20,
        subjectivePercent: 50,
        includedSloCodes: [],
        excludedSloCodes: [],
        chapterWeightages: { kinematics: 50, dynamics: 50 },
        smartSyllabus2027: true,
      },
      isActive: true,
    };
    if (!existing[0]) await db.insert(syllabusProfiles).values(profile);
    else await db.update(syllabusProfiles).set(profile).where(eq(syllabusProfiles.id, existing[0].id));
  }

  const templates = [
    { slug: "ptb-phy9-dual", title: "PTB Class 9 Physics Dual-Medium Test", curriculumSlug: "ptb", classLabel: "Class 9", subjectLabel: "Physics", medium: "dual_en_ur", paperTitle: "PTB Class 9 Physics Dual-Medium Test", syllabusSlug: "ptb-alp-2026" },
    { slug: "igcse-phy-core", title: "IGCSE Physics Core Paper", curriculumSlug: "cambridge", classLabel: "IGCSE", subjectLabel: "Physics", medium: "en", paperTitle: "IGCSE Physics Core Paper", syllabusSlug: null },
    { slug: "job-general-ability", title: "PPSC / FPSC / NTS General Ability Practice", curriculumSlug: "job-tests", classLabel: "Job Test", subjectLabel: "General Ability", medium: "dual_en_ur" as const, paperTitle: "PPSC / FPSC / NTS General Ability Practice", syllabusSlug: "job-tests-2026", gradeSlug: "general", subjectSlug: "general" },
    { slug: "fbise-phy9", title: "FBISE Class 9 Physics SLO Paper", curriculumSlug: "fbise", classLabel: "Class 9", subjectLabel: "Physics", medium: "en" as const, paperTitle: "FBISE Class 9 Physics SLO Paper", syllabusSlug: "fbise-2026-slo", gradeSlug: "9", subjectSlug: "physics" },
  ];

  async function ensureReadyPaper(title: string, curriculumSlug: string, gradeSlug: string, subjectSlug: string, medium: "en" | "dual_en_ur") {
    const existing = (
      await db.select().from(papers).where(and(eq(papers.instituteId, instituteId), eq(papers.title, title))).limit(1)
    )[0];
    if (existing) return existing.id;
    const subject = (
      await db
        .select({ subjectId: subjects.id, curriculumId: curricula.id })
        .from(subjects)
        .innerJoin(grades, eq(subjects.gradeId, grades.id))
        .innerJoin(curricula, eq(grades.curriculumId, curricula.id))
        .where(and(eq(curricula.slug, curriculumSlug), eq(grades.slug, gradeSlug), eq(subjects.slug, subjectSlug)))
        .limit(1)
    )[0];
    if (!subject) return null;
    const questionRows = await db
      .select({ id: questions.id, marks: questions.marks })
      .from(questions)
      .innerJoin(chapters, eq(questions.chapterId, chapters.id))
      .where(eq(chapters.subjectId, subject.subjectId));
    let picked = questionRows.slice(0, 8);
    if (!picked.length && curriculumSlug === "fbise") {
      const fallback = await db
        .select({ id: questions.id, marks: questions.marks })
        .from(questions)
        .innerJoin(chapters, eq(questions.chapterId, chapters.id))
        .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
        .innerJoin(grades, eq(subjects.gradeId, grades.id))
        .innerJoin(curricula, eq(grades.curriculumId, curricula.id))
        .where(and(eq(curricula.slug, "ptb"), eq(grades.slug, "9"), eq(subjects.slug, "physics")));
      picked = fallback.slice(0, 8);
    }
    if (!picked.length) return null;
    const inserted = (
      await db
        .insert(papers)
        .values({
          instituteId,
          createdBy: adminId,
          title,
          curriculumId: subject.curriculumId,
          subjectId: subject.subjectId,
          medium,
          layoutMode: "1-P",
          watermarkText: "MIQYAS PRO",
          showAnswerKey: false,
          showOmrSheet: true,
          totalMarks: picked.reduce((sum, row) => sum + row.marks, 0),
          status: "published",
          headerJson: { institute: "Miqyas Demo Academy" },
        })
        .returning()
    )[0];
    for (const [index, question] of picked.entries()) {
      await db.insert(paperQuestions).values({
        paperId: inserted.id,
        questionId: question.id,
        sortOrder: index,
        marksOverride: question.marks,
      });
    }
    return inserted.id;
  }

  for (const t of templates) {
    let paperId: string | null = null;
    if (t.paperTitle) {
      const paper = (
        await db
          .select()
          .from(papers)
          .where(and(eq(papers.instituteId, instituteId), eq(papers.title, t.paperTitle)))
          .limit(1)
      )[0];
      paperId = paper?.id ?? null;
      if (!paperId && "gradeSlug" in t && t.gradeSlug && t.subjectSlug) {
        paperId = await ensureReadyPaper(t.paperTitle, t.curriculumSlug, t.gradeSlug, t.subjectSlug, t.medium);
      }
    }
    const existing = await db.select().from(readyPapers).where(eq(readyPapers.slug, t.slug)).limit(1);
    const values = {
      slug: t.slug,
      title: t.title,
      curriculumSlug: t.curriculumSlug,
      classLabel: t.classLabel,
      subjectLabel: t.subjectLabel,
      medium: t.medium,
      paperId,
      syllabusSlug: t.syllabusSlug,
      descriptionEn: `${t.subjectLabel} ready paper for ${t.classLabel}.`,
      isPublic: true,
    };
    if (!existing[0]) await db.insert(readyPapers).values(values);
    else await db.update(readyPapers).set(values).where(eq(readyPapers.id, existing[0].id));
  }

}
