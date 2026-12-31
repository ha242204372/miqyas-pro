import { and, eq } from "drizzle-orm";
import type { drizzle } from "drizzle-orm/node-postgres";
import {
  aiQuestionDrafts,
  chapters,
  curricula,
  grades,
  knowledgeSources,
  learningOutcomes,
  questions,
  questionTypes,
  subjects,
  syllabusProfiles,
} from "./schema";
import { questionTypeId } from "../lib/catalog-refs";
import { isSeedOwnedQuestion } from "../lib/seed-ownership";

type Db = ReturnType<typeof drizzle>;

type SloSeed = {
  curriculum: string;
  grade: string;
  subject: string;
  chapter: string;
  code: string;
  titleEn: string;
  titleAr: string;
  titleUr: string;
  bloom: "remember" | "understand" | "apply" | "analyze";
  alp?: boolean;
};

const slos: SloSeed[] = [
  { curriculum: "ptb", grade: "9", subject: "physics", chapter: "kinematics", code: "PTB-PHY9-KIN-01", titleEn: "Define rest, motion and types of motion", titleAr: "تعريف السكون والحركة وأنواعها", titleUr: "سکون، حرکت اور حرکت کی اقسام کی تعریف", bloom: "remember" },
  { curriculum: "ptb", grade: "9", subject: "physics", chapter: "kinematics", code: "PTB-PHY9-KIN-02", titleEn: "Apply equations of motion to linear problems", titleAr: "تطبيق معادلات الحركة", titleUr: "حرکت کی مساوات کا اطلاق", bloom: "apply" },
  { curriculum: "ptb", grade: "9", subject: "physics", chapter: "kinematics", code: "PTB-PHY9-KIN-03", titleEn: "Interpret velocity-time graphs", titleAr: "تفسير منحنيات السرعة والزمن", titleUr: "رفتار وقت گراف کی تشریح", bloom: "analyze" },
  { curriculum: "ptb", grade: "9", subject: "physics", chapter: "dynamics", code: "PTB-PHY9-DYN-01", titleEn: "State Newton's laws of motion", titleAr: "صياغة قوانين نيوتن", titleUr: "نیوٹن کے قوانین حرکت بیان کرنا", bloom: "understand" },
  { curriculum: "ptb", grade: "9", subject: "physics", chapter: "dynamics", code: "PTB-PHY9-DYN-02", titleEn: "Solve force, mass and acceleration problems", titleAr: "حل مسائل القوة والكتلة والتسارع", titleUr: "قوت، کمیت اور اسراع کے سوالات حل کرنا", bloom: "apply" },
  { curriculum: "ptb", grade: "9", subject: "mathematics", chapter: "matrices", code: "PTB-MTH9-MAT-01", titleEn: "Identify matrix order and types", titleAr: "تحديد رتبة المصفوفة وأنواعها", titleUr: "میٹرکس کا درجہ اور اقسام پہچاننا", bloom: "remember" },
  { curriculum: "ptb", grade: "9", subject: "mathematics", chapter: "matrices", code: "PTB-MTH9-MAT-02", titleEn: "Add matrices and use additive identity", titleAr: "جمع المصفوفات", titleUr: "میٹرکس جمع کرنا", bloom: "apply" },
  { curriculum: "ptb", grade: "9", subject: "mathematics", chapter: "logarithms", code: "PTB-MTH9-LOG-01", titleEn: "Apply laws of logarithms", titleAr: "تطبيق قوانين اللوغاريتمات", titleUr: "لوگارتھم کے قوانین کا اطلاق", bloom: "apply" },
  { curriculum: "ptb", grade: "9", subject: "mathematics", chapter: "algebraic-expressions", code: "PTB-MTH9-ALG-01", titleEn: "Expand and factor algebraic identities", titleAr: "توسيع وتحليل المتطابقات", titleUr: "الجبری مماثلوں کی توسیع اور اجزا", bloom: "apply" },
  { curriculum: "qudurat", grade: "gat", subject: "quantitative", chapter: "arithmetic", code: "GAT-Q-ARITH-01", titleEn: "Solve percentage and average problems", titleAr: "حل مسائل النسب والمتوسط", titleUr: "فیصد اور اوسط کے سوالات", bloom: "apply" },
  { curriculum: "qudurat", grade: "gat", subject: "quantitative", chapter: "algebra", code: "GAT-Q-ALG-01", titleEn: "Solve linear equations and ratios", titleAr: "حل المعادلات الخطية والنسب", titleUr: "خطی مساوات اور نسبت", bloom: "apply" },
  { curriculum: "qudurat", grade: "gat", subject: "quantitative", chapter: "geometry", code: "GAT-Q-GEO-01", titleEn: "Compute area of plane figures", titleAr: "حساب مساحة الأشكال المستوية", titleUr: "مستوی اشکال کا رقبہ", bloom: "apply" },
  { curriculum: "qudurat", grade: "gat", subject: "verbal", chapter: "analogy", code: "GAT-V-ANA-01", titleEn: "Identify verbal analogies", titleAr: "تحديد التناظر اللفظي", titleUr: "لفظی مماثلت", bloom: "analyze" },
  { curriculum: "tahsili", grade: "saat", subject: "physics", chapter: "mechanics", code: "SAAT-PHY-MEC-01", titleEn: "Apply gravity and kinetic energy relations", titleAr: "تطبيق علاقات الجاذبية والطاقة الحركية", titleUr: "کشش اور حرکی توانائی", bloom: "apply" },
  { curriculum: "tahsili", grade: "saat", subject: "physics", chapter: "electricity", code: "SAAT-PHY-ELE-01", titleEn: "Apply Ohm's law", titleAr: "تطبيق قانون أوم", titleUr: "اوہم کا قانون", bloom: "apply" },
  { curriculum: "tahsili", grade: "saat", subject: "mathematics", chapter: "algebra", code: "SAAT-MTH-ALG-01", titleEn: "Solve quadratic equations and slopes", titleAr: "حل المعادلات التربيعية والميول", titleUr: "دو درجی مساوات اور میلان", bloom: "apply" },
  { curriculum: "tahsili", grade: "saat", subject: "mathematics", chapter: "trigonometry", code: "SAAT-MTH-TRI-01", titleEn: "Use basic trigonometric identities", titleAr: "استخدام المتطابقات المثلثية", titleUr: "بنیادی مثلثی مماثلیں", bloom: "understand" },
  { curriculum: "cambridge", grade: "igcse", subject: "mathematics", chapter: "algebra", code: "IGCSE-MTH-ALG-01", titleEn: "Solve linear equations and expand products", titleAr: "حل المعادلات الخطية", titleUr: "خطی مساوات حل کرنا", bloom: "apply" },
  { curriculum: "cambridge", grade: "igcse", subject: "mathematics", chapter: "geometry", code: "IGCSE-MTH-GEO-01", titleEn: "Use triangle angle sum and circle measures", titleAr: "مجموع زوايا المثلث وقياسات الدائرة", titleUr: "مثلث کے زاویے اور دائرہ", bloom: "apply" },
  { curriculum: "cambridge", grade: "igcse", subject: "physics", chapter: "forces-and-motion", code: "IGCSE-PHY-MOT-01", titleEn: "Calculate speed from distance and time", titleAr: "حساب السرعة من المسافة والزمن", titleUr: "فاصلہ اور وقت سے رفتار", bloom: "apply" },
  { curriculum: "cambridge", grade: "igcse", subject: "physics", chapter: "energy", code: "IGCSE-PHY-ENE-01", titleEn: "Calculate gravitational potential energy", titleAr: "حساب طاقة الوضع الثقالية", titleUr: "ثقلی مخفی توانائی", bloom: "apply" },
];

async function resolveChapter(db: Db, curriculum: string, grade: string, subject: string, chapter: string) {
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
  if (!rows[0]) throw new Error(`Missing chapter ${curriculum}/${chapter}`);
  return rows[0];
}

function tagsFor(curriculumSlug: string) {
  if (curriculumSlug === "ptb") return ["ptb-alp-2026", "ptb-pairing-2026"];
  if (curriculumSlug === "qudurat") return ["qudurat-2026-blueprint"];
  if (curriculumSlug === "tahsili") return ["tahsili-2026"];
  if (curriculumSlug === "cambridge") return ["igcse-2026"];
  return [];
}

function sloForQuestion(chapterSlug: string, stem: string, type: string) {
  const s = stem.toLowerCase();
  if (chapterSlug === "kinematics") {
    if (s.includes("graph") || type === "long") return "PTB-PHY9-KIN-03";
    if (s.includes("rest") || s.includes("initial velocity")) return "PTB-PHY9-KIN-01";
    return "PTB-PHY9-KIN-02";
  }
  if (chapterSlug === "dynamics") {
    if (s.includes("newton") || s.includes("inertia") || s.includes("unit of force")) return "PTB-PHY9-DYN-01";
    return "PTB-PHY9-DYN-02";
  }
  if (chapterSlug === "matrices") return s.includes("add") || s.includes("a+b") ? "PTB-MTH9-MAT-02" : "PTB-MTH9-MAT-01";
  if (chapterSlug === "logarithms") return "PTB-MTH9-LOG-01";
  if (chapterSlug === "algebraic-expressions") return "PTB-MTH9-ALG-01";
  if (chapterSlug === "arithmetic") return "GAT-Q-ARITH-01";
  if (chapterSlug === "algebra" && s.includes("3x")) return "GAT-Q-ALG-01";
  if (chapterSlug === "geometry" && s.includes("rectangle")) return "GAT-Q-GEO-01";
  if (chapterSlug === "analogy" || chapterSlug === "sentence-completion") return "GAT-V-ANA-01";
  if (chapterSlug === "mechanics") return "SAAT-PHY-MEC-01";
  if (chapterSlug === "electricity") return "SAAT-PHY-ELE-01";
  if (chapterSlug === "trigonometry") return "SAAT-MTH-TRI-01";
  if (chapterSlug === "algebra") return "SAAT-MTH-ALG-01";
  if (chapterSlug === "geometry") return "IGCSE-MTH-GEO-01";
  if (chapterSlug === "forces-and-motion") return "IGCSE-PHY-MOT-01";
  if (chapterSlug === "energy") return "IGCSE-PHY-ENE-01";
  return null;
}

export async function seedPhase2(db: Db, instituteId: string) {
  const sloIds = new Map<string, string>();
  for (const slo of slos) {
    const node = await resolveChapter(db, slo.curriculum, slo.grade, slo.subject, slo.chapter);
    const existing = await db.select().from(learningOutcomes).where(eq(learningOutcomes.code, slo.code)).limit(1);
    if (!existing[0]) {
      const inserted = await db
        .insert(learningOutcomes)
        .values({
          chapterId: node.chapterId,
          code: slo.code,
          titleEn: slo.titleEn,
          titleAr: slo.titleAr,
          titleUr: slo.titleUr,
          bloomLevel: slo.bloom,
          isAlpIncluded: slo.alp ?? true,
        })
        .returning();
      sloIds.set(slo.code, inserted[0].id);
    } else {
      await db
        .update(learningOutcomes)
        .set({
          titleEn: slo.titleEn,
          titleAr: slo.titleAr,
          titleUr: slo.titleUr,
          bloomLevel: slo.bloom,
          isAlpIncluded: slo.alp ?? true,
        })
        .where(eq(learningOutcomes.id, existing[0].id));
      sloIds.set(slo.code, existing[0].id);
    }
  }

  const ptb = (await db.select().from(curricula).where(eq(curricula.slug, "ptb")).limit(1))[0];
  const qudurat = (await db.select().from(curricula).where(eq(curricula.slug, "qudurat")).limit(1))[0];

  const profiles = [
    {
      curriculumId: ptb.id,
      slug: "ptb-alp-2026",
      nameEn: "PTB Class 9 ALP 2026",
      nameAr: "خطة التعلم المسرّع 2026",
      nameUr: "پی ٹی بی جماعت نہم اے ایل پی 2026",
      academicYear: "2026",
      profileType: "alp" as const,
      descriptionEn: "Accelerated Learning Programme outcomes for PTB Class 9 Physics and Mathematics.",
      rulesJson: {
        includedSloCodes: slos.filter((s) => s.curriculum === "ptb").map((s) => s.code),
        excludedSloCodes: [],
        chapterWeightages: { kinematics: 20, dynamics: 20, matrices: 20, logarithms: 20, "algebraic-expressions": 20 },
        counts: { mcq: 8, short: 4, long: 2 },
      },
    },
    {
      curriculumId: ptb.id,
      slug: "ptb-pairing-2026",
      nameEn: "PTB Class 9 Board Pairing Scheme 2026",
      nameAr: "مخطط الاقتران لمجلس البنجاب 2026",
      nameUr: "پی ٹی بی جماعت نہم پیئرنگ اسکیم 2026",
      academicYear: "2026",
      profileType: "pairing_scheme" as const,
      descriptionEn: "Board pairing scheme with chapter weightage and mixed item types.",
      rulesJson: {
        includedSloCodes: slos.filter((s) => s.curriculum === "ptb").map((s) => s.code),
        excludedSloCodes: [],
        chapterWeightages: { kinematics: 25, dynamics: 25, matrices: 15, logarithms: 15, "algebraic-expressions": 20 },
        counts: { mcq: 6, short: 5, long: 2 },
      },
    },
    {
      curriculumId: qudurat.id,
      slug: "qudurat-2026-blueprint",
      nameEn: "Saudi Qudurat 2026 Quantitative Blueprint",
      nameAr: "مخطط القدرات الكمي 2026",
      nameUr: "سعودی قدرات مقداری بلیو پرنٹ 2026",
      academicYear: "2026",
      profileType: "gcc_blueprint" as const,
      descriptionEn: "Quantitative GAT blueprint covering arithmetic, algebra and geometry.",
      rulesJson: {
        includedSloCodes: ["GAT-Q-ARITH-01", "GAT-Q-ALG-01", "GAT-Q-GEO-01"],
        excludedSloCodes: [],
        chapterWeightages: { arithmetic: 40, algebra: 40, geometry: 20 },
        counts: { mcq: 5, short: 0, long: 0 },
      },
    },
  ];

  for (const profile of profiles) {
    const existing = await db.select().from(syllabusProfiles).where(eq(syllabusProfiles.slug, profile.slug)).limit(1);
    if (!existing[0]) {
      await db.insert(syllabusProfiles).values({ ...profile, isActive: true });
    } else {
      await db
        .update(syllabusProfiles)
        .set({
          nameEn: profile.nameEn,
          nameAr: profile.nameAr,
          nameUr: profile.nameUr,
          descriptionEn: profile.descriptionEn,
          rulesJson: profile.rulesJson,
          isActive: true,
        })
        .where(eq(syllabusProfiles.id, existing[0].id));
    }
  }

  const qRows = await db
    .select({
      question: questions,
      questionType: questionTypes.code,
      chapterSlug: chapters.slug,
      curriculumSlug: curricula.slug,
    })
    .from(questions)
    .innerJoin(questionTypes, eq(questions.questionTypeId, questionTypes.id))
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
    .innerJoin(grades, eq(subjects.gradeId, grades.id))
    .innerJoin(curricula, eq(grades.curriculumId, curricula.id));

  for (const row of qRows) {
    if (
      !isSeedOwnedQuestion({
        boardTag: row.question.boardTag,
        isCustom: row.question.isCustom,
        syllabusTags: row.question.syllabusTags,
      })
    ) {
      continue;
    }
    const code = sloForQuestion(row.chapterSlug, row.question.stemEn, row.questionType);
    await db
      .update(questions)
      .set({
        syllabusTags: tagsFor(row.curriculumSlug),
        sloId: code ? sloIds.get(code) ?? null : null,
      })
      .where(eq(questions.id, row.question.id));
  }

  const physics = await resolveChapter(db, "ptb", "9", "physics", "kinematics");
  const qud = await resolveChapter(db, "qudurat", "gat", "quantitative", "algebra");

  async function ensureSource(title: string, curriculumId: string, subjectId: string, text: string) {
    const existing = await db
      .select()
      .from(knowledgeSources)
      .where(and(eq(knowledgeSources.instituteId, instituteId), eq(knowledgeSources.title, title)))
      .limit(1);
    if (existing[0]) return existing[0];
    const inserted = await db
      .insert(knowledgeSources)
      .values({
        instituteId,
        curriculumId,
        subjectId,
        title,
        sourceType: "raw_text",
        extractedText: text,
        status: "processed",
      })
      .returning();
    return inserted[0];
  }

  const phySource = await ensureSource(
    "Seeded PTB Physics review source",
    physics.curriculumId,
    physics.subjectId,
    "Seeded review drafts for PTB Class 9 Physics.",
  );
  const gatSource = await ensureSource(
    "Seeded Qudurat review source",
    qud.curriculumId,
    qud.subjectId,
    "Seeded review draft for Saudi Qudurat.",
  );

  const drafts = [
    {
      sourceId: phySource.id,
      chapterId: physics.chapterId,
      sloId: sloIds.get("PTB-PHY9-KIN-02") ?? null,
      questionType: "mcq" as const,
      difficulty: "medium" as const,
      marks: 1,
      stemEn: "A body starts from rest and accelerates at $3\\,\\mathrm{m/s^2}$. Its velocity after $4\\,\\mathrm{s}$ is:",
      stemUr: "ایک جسم سکون سے $3\\,\\mathrm{m/s^2}$ کی اسراع سے حرکت کرتا ہے۔ $4\\,\\mathrm{s}$ کے بعد رفتار ہے:",
      optionsEn: ["$7\\,\\mathrm{m/s}$", "$12\\,\\mathrm{m/s}$", "$3\\,\\mathrm{m/s}$", "$4\\,\\mathrm{m/s}$"],
      optionsUr: ["$7\\,\\mathrm{m/s}$", "$12\\,\\mathrm{m/s}$", "$3\\,\\mathrm{m/s}$", "$4\\,\\mathrm{m/s}$"],
      correctOptionIndex: 1,
      answerKeyEn: "$12\\,\\mathrm{m/s}$",
      explanationEn: "$v_f = v_i + at = 12\\,\\mathrm{m/s}$.",
      syllabusTags: ["ptb-alp-2026", "ptb-pairing-2026"],
    },
    {
      sourceId: phySource.id,
      chapterId: physics.chapterId,
      sloId: sloIds.get("PTB-PHY9-KIN-03") ?? null,
      questionType: "long" as const,
      difficulty: "hard" as const,
      marks: 5,
      stemEn: "Long Question: Derive $S = v_i t + \\frac{1}{2}at^2$ from a velocity-time graph.",
      stemUr: "تفصیلی سوال: رفتار-وقت گراف سے $S = v_i t + \\frac{1}{2}at^2$ اخذ کریں۔",
      answerKeyEn: "Area under the graph equals displacement.",
      answerKeyUr: "گراف کے نیچے رقبہ فاصلہ کے برابر ہے۔",
      syllabusTags: ["ptb-alp-2026"],
    },
    {
      sourceId: gatSource.id,
      chapterId: qud.chapterId,
      sloId: sloIds.get("GAT-Q-ALG-01") ?? null,
      questionType: "mcq" as const,
      difficulty: "easy" as const,
      marks: 1,
      stemEn: "If $2x + 4 = 12$, then $x$ equals:",
      stemAr: "إذا كان $2x + 4 = 12$ فإن $x$ يساوي:",
      optionsEn: ["$2$", "$4$", "$6$", "$8$"],
      optionsAr: ["$2$", "$4$", "$6$", "$8$"],
      correctOptionIndex: 1,
      answerKeyAr: "$4$",
      explanationAr: "$2x = 8$ إذن $x = 4$.",
      syllabusTags: ["qudurat-2026-blueprint"],
    },
  ];

  for (const draft of drafts) {
    const existing = await db
      .select()
      .from(aiQuestionDrafts)
      .where(and(eq(aiQuestionDrafts.sourceId, draft.sourceId), eq(aiQuestionDrafts.stemEn, draft.stemEn)))
      .limit(1);
    if (!existing[0]) {
      const { questionType, ...draftRow } = draft;
      await db.insert(aiQuestionDrafts).values({
        ...draftRow,
        questionTypeId: await questionTypeId(questionType),
        stemUr: draft.stemUr ?? null,
        stemAr: draft.stemAr ?? null,
        optionsEn: draft.optionsEn ?? null,
        optionsUr: draft.optionsUr ?? null,
        optionsAr: draft.optionsAr ?? null,
        latexValid: true,
        duplicateScore: 0,
        status: "pending_review",
      });
    }
  }
}
