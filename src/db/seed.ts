import "dotenv/config";
import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import {
  chapters,
  curricula,
  grades,
  institutes,
  mockExamQuestions,
  mockExams,
  paperQuestions,
  papers,
  questions,
  questionTypes,
  subjectQuestionTypes,
  subjects,
  users,
} from "./schema";
import { countryIdForSlug, questionTypeId } from "../lib/catalog-refs";
import { seedQuestions } from "./seed-questions";

const databaseUrl =
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/miqyas_pro";

type Catalog = {
  slug: string;
  region: "PK" | "GCC";
  nameEn: string;
  nameAr: string;
  nameUr: string;
  grades: {
    slug: string;
    nameEn: string;
    nameAr: string;
    nameUr: string;
    subjects: {
      slug: string;
      nameEn: string;
      nameAr: string;
      nameUr: string;
      chapters: { slug: string; nameEn: string; nameAr: string; nameUr: string }[];
    }[];
  }[];
};

const catalog: Catalog[] = [
  {
    slug: "ptb",
    region: "PK",
    nameEn: "PTB / PECTAA (Punjab)",
    nameAr: "مجلس البنجاب للكتب المدرسية",
    nameUr: "پی ٹی بی / پیکٹا (پنجاب)",
    grades: [
      {
        slug: "9",
        nameEn: "Class 9",
        nameAr: "الصف التاسع",
        nameUr: "جماعت نہم",
        subjects: [
          {
            slug: "physics",
            nameEn: "Physics",
            nameAr: "الفيزياء",
            nameUr: "طبیعیات",
            chapters: [
              { slug: "kinematics", nameEn: "Kinematics", nameAr: "علم الحركة", nameUr: "حرکیات" },
              { slug: "dynamics", nameEn: "Dynamics", nameAr: "الديناميكا", nameUr: "حرکیات قوت" },
            ],
          },
          {
            slug: "mathematics",
            nameEn: "Mathematics",
            nameAr: "الرياضيات",
            nameUr: "ریاضی",
            chapters: [
              { slug: "matrices", nameEn: "Matrices and Determinants", nameAr: "المصفوفات", nameUr: "میٹرکس" },
              { slug: "logarithms", nameEn: "Logarithms", nameAr: "اللوغاريتمات", nameUr: "لوگارتھم" },
              {
                slug: "algebraic-expressions",
                nameEn: "Algebraic Expressions",
                nameAr: "التعابير الجبرية",
                nameUr: "الجبری جملے",
              },
            ],
          },
        ],
      },
      {
        slug: "10",
        nameEn: "Class 10",
        nameAr: "الصف العاشر",
        nameUr: "جماعت دہم",
        subjects: [
          {
            slug: "physics",
            nameEn: "Physics",
            nameAr: "الفيزياء",
            nameUr: "طبیعیات",
            chapters: [
              { slug: "shm", nameEn: "Simple Harmonic Motion", nameAr: "الحركة التوافقية", nameUr: "سادہ ہارمونک حرکت" },
              { slug: "sound", nameEn: "Sound", nameAr: "الصوت", nameUr: "آواز" },
            ],
          },
          {
            slug: "chemistry",
            nameEn: "Chemistry",
            nameAr: "الكيمياء",
            nameUr: "کیمیا",
            chapters: [
              { slug: "acids-bases", nameEn: "Acids, Bases and Salts", nameAr: "الأحماض والقواعد", nameUr: "تیزاب، اساس اور نمکیات" },
              { slug: "organic", nameEn: "Organic Chemistry", nameAr: "الكيمياء العضوية", nameUr: "نامیاتی کیمیا" },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "fbise",
    region: "PK",
    nameEn: "Federal Board (FBISE)",
    nameAr: "المجلس الاتحادي FBISE",
    nameUr: "وفاقی بورڈ (ایف بی آئی ایس ای)",
    grades: [
      {
        slug: "9",
        nameEn: "Class 9",
        nameAr: "الصف التاسع",
        nameUr: "جماعت نہم",
        subjects: [
          {
            slug: "physics",
            nameEn: "Physics",
            nameAr: "الفيزياء",
            nameUr: "طبیعیات",
            chapters: [
              { slug: "kinematics", nameEn: "Kinematics", nameAr: "علم الحركة", nameUr: "حرکیات" },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "oxford-snc",
    region: "PK",
    nameEn: "Oxford SNC",
    nameAr: "أكسفورد SNC",
    nameUr: "آکسفورڈ ایس این سی",
    grades: [
      {
        slug: "9",
        nameEn: "Class 9",
        nameAr: "الصف التاسع",
        nameUr: "جماعت نہم",
        subjects: [
          {
            slug: "mathematics",
            nameEn: "Mathematics",
            nameAr: "الرياضيات",
            nameUr: "ریاضی",
            chapters: [
              { slug: "algebra", nameEn: "Algebra", nameAr: "الجبر", nameUr: "الجبر" },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "kpk",
    region: "PK",
    nameEn: "KPK Board",
    nameAr: "مجلس خيبر بختونخوا",
    nameUr: "خیبر پختونخوا بورڈ",
    grades: [
      {
        slug: "9",
        nameEn: "Class 9",
        nameAr: "الصف التاسع",
        nameUr: "جماعت نہم",
        subjects: [
          {
            slug: "physics",
            nameEn: "Physics",
            nameAr: "الفيزياء",
            nameUr: "طبیعیات",
            chapters: [
              { slug: "dynamics", nameEn: "Dynamics", nameAr: "الديناميكا", nameUr: "حرکیات قوت" },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "sindh",
    region: "PK",
    nameEn: "Sindh Board",
    nameAr: "مجلس سندھ",
    nameUr: "سندھ بورڈ",
    grades: [
      {
        slug: "9",
        nameEn: "Class 9",
        nameAr: "الصف التاسع",
        nameUr: "جماعت نہم",
        subjects: [
          {
            slug: "mathematics",
            nameEn: "Mathematics",
            nameAr: "الرياضيات",
            nameUr: "ریاضی",
            chapters: [
              { slug: "matrices", nameEn: "Matrices", nameAr: "المصفوفات", nameUr: "میٹرکس" },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "qudurat",
    region: "GCC",
    nameEn: "Saudi Qudurat (GAT)",
    nameAr: "القدرات العامة (قياس)",
    nameUr: "سعودی قدرات (GAT)",
    grades: [
      {
        slug: "gat",
        nameEn: "GAT Track",
        nameAr: "مسار القدرات",
        nameUr: "GAT ٹریک",
        subjects: [
          {
            slug: "quantitative",
            nameEn: "Quantitative",
            nameAr: "القسم الكمي",
            nameUr: "مقداری",
            chapters: [
              { slug: "arithmetic", nameEn: "Arithmetic", nameAr: "الحساب", nameUr: "حساب" },
              { slug: "algebra", nameEn: "Algebra", nameAr: "الجبر", nameUr: "الجبر" },
              { slug: "geometry", nameEn: "Geometry", nameAr: "الهندسة", nameUr: "جیومیٹری" },
            ],
          },
          {
            slug: "verbal",
            nameEn: "Verbal",
            nameAr: "القسم اللفظي",
            nameUr: "لفظی",
            chapters: [
              { slug: "analogy", nameEn: "Analogy", nameAr: "التناظر اللفظي", nameUr: "مماثلت" },
              {
                slug: "sentence-completion",
                nameEn: "Sentence Completion",
                nameAr: "إكمال الجمل",
                nameUr: "جملے کی تکمیل",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "tahsili",
    region: "GCC",
    nameEn: "Saudi Tahsili (SAAT)",
    nameAr: "التحصيلي (قياس)",
    nameUr: "سعودی تحصیلی (SAAT)",
    grades: [
      {
        slug: "saat",
        nameEn: "SAAT Track",
        nameAr: "مسار التحصيلي",
        nameUr: "SAAT ٹریک",
        subjects: [
          {
            slug: "physics",
            nameEn: "Physics",
            nameAr: "الفيزياء",
            nameUr: "طبیعیات",
            chapters: [
              { slug: "mechanics", nameEn: "Mechanics", nameAr: "الميكانيكا", nameUr: "میکانکس" },
              { slug: "electricity", nameEn: "Electricity", nameAr: "الكهرباء", nameUr: "بجلی" },
            ],
          },
          {
            slug: "mathematics",
            nameEn: "Mathematics",
            nameAr: "الرياضيات",
            nameUr: "ریاضی",
            chapters: [
              { slug: "algebra", nameEn: "Algebra", nameAr: "الجبر", nameUr: "الجبر" },
              { slug: "trigonometry", nameEn: "Trigonometry", nameAr: "حساب المثلثات", nameUr: "مثلثیات" },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "cambridge",
    region: "GCC",
    nameEn: "Cambridge IGCSE / O & A Levels",
    nameAr: "كامبريدج IGCSE / O و A",
    nameUr: "کیمبرج IGCSE / او اور اے لیول",
    grades: [
      {
        slug: "igcse",
        nameEn: "IGCSE",
        nameAr: "IGCSE",
        nameUr: "IGCSE",
        subjects: [
          {
            slug: "mathematics",
            nameEn: "Mathematics",
            nameAr: "الرياضيات",
            nameUr: "ریاضی",
            chapters: [
              { slug: "algebra", nameEn: "Algebra", nameAr: "الجبر", nameUr: "الجبر" },
              { slug: "geometry", nameEn: "Geometry", nameAr: "الهندسة", nameUr: "جیومیٹری" },
            ],
          },
          {
            slug: "physics",
            nameEn: "Physics",
            nameAr: "الفيزياء",
            nameUr: "طبیعیات",
            chapters: [
              {
                slug: "forces-and-motion",
                nameEn: "Forces and Motion",
                nameAr: "القوى والحركة",
                nameUr: "قوتیں اور حرکت",
              },
              { slug: "energy", nameEn: "Energy", nameAr: "الطاقة", nameUr: "توانائی" },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "ib",
    region: "GCC",
    nameEn: "IB Diploma / MYP",
    nameAr: "البكالوريا الدولية",
    nameUr: "آئی بی ڈپلومہ",
    grades: [
      {
        slug: "dp",
        nameEn: "Diploma Programme",
        nameAr: "برنامج الدبلوم",
        nameUr: "ڈپلومہ پروگرام",
        subjects: [
          {
            slug: "mathematics",
            nameEn: "Mathematics",
            nameAr: "الرياضيات",
            nameUr: "ریاضی",
            chapters: [
              { slug: "algebra", nameEn: "Algebra", nameAr: "الجبر", nameUr: "الجبر" },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "sat",
    region: "GCC",
    nameEn: "SAT",
    nameAr: "اختبار SAT",
    nameUr: "ایس اے ٹی",
    grades: [
      {
        slug: "sat",
        nameEn: "SAT Track",
        nameAr: "مسار SAT",
        nameUr: "SAT ٹریک",
        subjects: [
          {
            slug: "mathematics",
            nameEn: "Mathematics",
            nameAr: "الرياضيات",
            nameUr: "ریاضی",
            chapters: [
              { slug: "algebra", nameEn: "Heart of Algebra", nameAr: "الجبر", nameUr: "الجبر" },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "job-tests",
    region: "PK",
    nameEn: "PPSC / FPSC / NTS Job Tests",
    nameAr: "اختبارات الوظائف",
    nameUr: "پی پی ایس سی / ایف پی ایس سی / این ٹی ایس",
    grades: [
      {
        slug: "general",
        nameEn: "General Recruitment",
        nameAr: "التوظيف العام",
        nameUr: "عمومی بھرتی",
        subjects: [
          {
            slug: "general",
            nameEn: "General Ability",
            nameAr: "القدرة العامة",
            nameUr: "عمومی قابلیت",
            chapters: [
              { slug: "gk", nameEn: "General Knowledge", nameAr: "معلومات عامة", nameUr: "عمومی معلومات" },
              { slug: "quantitative", nameEn: "Quantitative", nameAr: "كمي", nameUr: "مقداری" },
              { slug: "analytical", nameEn: "Analytical", nameAr: "تحليلي", nameUr: "تجزیاتی" },
              { slug: "pakistan-affairs", nameEn: "Pakistan Affairs", nameAr: "شؤون باكستان", nameUr: "امور پاکستان" },
            ],
          },
        ],
      },
    ],
  },
];

async function upsertCatalog(db: ReturnType<typeof drizzle>) {
  for (const c of catalog) {
    const existing = await db.select().from(curricula).where(eq(curricula.slug, c.slug)).limit(1);
    let curriculumId = existing[0]?.id;
    if (!curriculumId) {
      const inserted = await db
        .insert(curricula)
        .values({
          slug: c.slug,
          countryId: await countryIdForSlug(c.slug),
          nameEn: c.nameEn,
          nameAr: c.nameAr,
          nameUr: c.nameUr,
        })
        .returning();
      curriculumId = inserted[0].id;
    } else {
      await db
        .update(curricula)
        .set({
          countryId: await countryIdForSlug(c.slug),
          nameEn: c.nameEn,
          nameAr: c.nameAr,
          nameUr: c.nameUr,
        })
        .where(eq(curricula.id, curriculumId));
    }

    for (const [gi, g] of c.grades.entries()) {
      const gExisting = await db
        .select()
        .from(grades)
        .where(and(eq(grades.curriculumId, curriculumId), eq(grades.slug, g.slug)))
        .limit(1);
      let gradeId = gExisting[0]?.id;
      if (!gradeId) {
        const inserted = await db
          .insert(grades)
          .values({
            curriculumId,
            slug: g.slug,
            nameEn: g.nameEn,
            nameAr: g.nameAr,
            nameUr: g.nameUr,
            sortOrder: gi,
          })
          .returning();
        gradeId = inserted[0].id;
      }

      for (const s of g.subjects) {
        const sExisting = await db
          .select()
          .from(subjects)
          .where(and(eq(subjects.gradeId, gradeId), eq(subjects.slug, s.slug)))
          .limit(1);
        let subjectId = sExisting[0]?.id;
        if (!subjectId) {
          const inserted = await db
            .insert(subjects)
            .values({
              gradeId,
              slug: s.slug,
              nameEn: s.nameEn,
              nameAr: s.nameAr,
              nameUr: s.nameUr,
            })
            .returning();
          subjectId = inserted[0].id;
        }

        for (const [ci, ch] of s.chapters.entries()) {
          const chExisting = await db
            .select()
            .from(chapters)
            .where(and(eq(chapters.subjectId, subjectId), eq(chapters.slug, ch.slug)))
            .limit(1);
          if (!chExisting[0]) {
            await db.insert(chapters).values({
              subjectId,
              slug: ch.slug,
              nameEn: ch.nameEn,
              nameAr: ch.nameAr,
              nameUr: ch.nameUr,
              sortOrder:
                c.slug === "ptb" && g.slug === "9" && s.slug === "physics"
                  ? ({ kinematics: 2, dynamics: 3 }[ch.slug] ?? ci + 1)
                  : c.slug === "ptb" && g.slug === "9" && s.slug === "mathematics"
                    ? ({ matrices: 14, logarithms: 2, "algebraic-expressions": 15 }[ch.slug] ?? ci + 1)
                    : c.slug === "ptb" && g.slug === "9"
                      ? ci + 1
                      : ci,
            });
          }
        }
      }
    }
  }
}

async function resolveChapter(
  db: ReturnType<typeof drizzle>,
  curriculumSlug: string,
  gradeSlug: string,
  subjectSlug: string,
  chapterSlug: string,
) {
  const rows = await db
    .select({
      chapterId: chapters.id,
      curriculumId: curricula.id,
      subjectId: subjects.id,
    })
    .from(chapters)
    .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
    .innerJoin(grades, eq(subjects.gradeId, grades.id))
    .innerJoin(curricula, eq(grades.curriculumId, curricula.id))
    .where(
      and(
        eq(curricula.slug, curriculumSlug),
        eq(grades.slug, gradeSlug),
        eq(subjects.slug, subjectSlug),
        eq(chapters.slug, chapterSlug),
      ),
    )
    .limit(1);
  if (!rows[0]) {
    throw new Error(
      `Missing catalog node ${curriculumSlug}/${gradeSlug}/${subjectSlug}/${chapterSlug}`,
    );
  }
  return rows[0];
}

async function main() {
  const pool = new Pool({ connectionString: databaseUrl });
  const db = drizzle(pool);

  const demoEmail = process.env.DEMO_ADMIN_EMAIL ?? "admin@miqyas.local";
  const demoPassword = process.env.DEMO_ADMIN_PASSWORD ?? "MiqyasPro-Admin-2026";
  const passwordHash = await bcrypt.hash(demoPassword, 12);

  let institute = (
    await db.select().from(institutes).where(eq(institutes.name, "Miqyas Demo Academy")).limit(1)
  )[0];
  if (!institute) {
    const inserted = await db
      .insert(institutes)
      .values({
        name: "Miqyas Demo Academy",
        city: "Lahore",
        country: "Pakistan",
        logoUrl: "/logo.svg",
        subscriptionPlan: "pro",
        subscriptionExpiresAt: new Date("2027-03-31T00:00:00.000Z"),
        maxPapersQuota: 50,
      })
      .returning();
    institute = inserted[0];
  }

  const existingUser = await db.select().from(users).where(eq(users.email, demoEmail)).limit(1);
  let adminId = existingUser[0]?.id;
  if (!adminId) {
    const inserted = await db
      .insert(users)
      .values({
        instituteId: institute.id,
        fullName: "Adnan Admin",
        email: demoEmail,
        passwordHash,
        role: "admin",
      })
      .returning();
    adminId = inserted[0].id;
  } else {
    await db.update(users).set({ passwordHash, role: "admin" }).where(eq(users.id, adminId));
  }

  await upsertCatalog(db);
  const { seedOfficialSchemes } = await import("./seed-official-schemes");
  await seedOfficialSchemes(db, institute.id);
  const { applyQaDataFixes } = await import("./qa-data-fixes");
  await applyQaDataFixes(db);

  for (const q of seedQuestions) {
    const node = await resolveChapter(db, q.curriculum, q.grade, q.subject, q.chapter);
    const existing = await db
      .select()
      .from(questions)
      .where(and(eq(questions.chapterId, node.chapterId), eq(questions.stemEn, q.stemEn)))
      .limit(1);
    const values = {
      chapterId: node.chapterId,
      curriculumId: node.curriculumId,
      questionTypeId: await questionTypeId(q.questionType),
      difficulty: q.difficulty,
      marks: q.marks,
      stemEn: q.stemEn,
      stemUr: q.stemUr ?? null,
      stemAr: q.stemAr ?? null,
      optionsEn: q.optionsEn ?? null,
      optionsUr: q.optionsUr ?? null,
      optionsAr: q.optionsAr ?? null,
      correctOptionIndex: q.correctOptionIndex ?? null,
      answerKeyEn: q.answerKeyEn ?? null,
      answerKeyUr: q.answerKeyUr ?? null,
      answerKeyAr: q.answerKeyAr ?? null,
      explanationEn: q.explanationEn ?? null,
      explanationAr: q.explanationAr ?? null,
      boardTag: q.boardTag,
      isCustom: false,
    };
    if (!existing[0]) {
      await db.insert(questions).values(values);
    } else {
      await db.update(questions).set(values).where(eq(questions.id, existing[0].id));
    }
  }

  const ptbPhysics = await resolveChapter(db, "ptb", "9", "physics", "kinematics");
  const quduratQuant = await resolveChapter(db, "qudurat", "gat", "quantitative", "arithmetic");
  const igcsePhysics = await resolveChapter(
    db,
    "cambridge",
    "igcse",
    "physics",
    "forces-and-motion",
  );

  async function questionsForSubject(curriculumSlug: string, subjectSlug: string, gradeSlug: string) {
    return db
      .select({
        id: questions.id,
        marks: questions.marks,
        questionType: questionTypes.code,
      })
      .from(questions)
      .innerJoin(questionTypes, eq(questions.questionTypeId, questionTypes.id))
      .innerJoin(chapters, eq(questions.chapterId, chapters.id))
      .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
      .innerJoin(grades, eq(subjects.gradeId, grades.id))
      .innerJoin(curricula, eq(grades.curriculumId, curricula.id))
      .where(
        and(
          eq(curricula.slug, curriculumSlug),
          eq(grades.slug, gradeSlug),
          eq(subjects.slug, subjectSlug),
        ),
      );
  }

  async function ensurePaper(opts: {
    title: string;
    curriculumId: string;
    subjectId: string;
    medium: "en" | "ur" | "ar" | "dual_en_ur" | "dual_en_ar";
    questionRows: { id: string; marks: number; questionType: string }[];
    showOmr: boolean;
  }) {
    const existing = await db
      .select()
      .from(papers)
      .where(and(eq(papers.instituteId, institute.id), eq(papers.title, opts.title)))
      .limit(1);
    const mcqs = opts.questionRows.filter((q) => q.questionType === "mcq").slice(0, 8);
    const totalMarks = mcqs.reduce((sum, q) => sum + q.marks, 0);
    let paperId = existing[0]?.id;
    if (!paperId) {
      const inserted = await db
        .insert(papers)
        .values({
          instituteId: institute.id,
          createdBy: adminId!,
          title: opts.title,
          curriculumId: opts.curriculumId,
          subjectId: opts.subjectId,
          medium: opts.medium,
          layoutMode: "1-P",
          watermarkText: "MIQYAS PRO",
          showAnswerKey: false,
          showOmrSheet: opts.showOmr,
          totalMarks,
          status: "published",
          headerJson: {
            institute: institute.name,
            city: institute.city,
          },
        })
        .returning();
      paperId = inserted[0].id;
    }
    for (const [i, q] of mcqs.entries()) {
      const link = await db
        .select()
        .from(paperQuestions)
        .where(and(eq(paperQuestions.paperId, paperId), eq(paperQuestions.questionId, q.id)))
        .limit(1);
      if (!link[0]) {
        await db.insert(paperQuestions).values({
          paperId,
          questionId: q.id,
          sortOrder: i,
          marksOverride: q.marks,
        });
      }
    }
    return { paperId, totalMarks, questionIds: mcqs.map((q) => q.id) };
  }

  const ptbQs = await questionsForSubject("ptb", "physics", "9");
  const quduratQs = await questionsForSubject("qudurat", "quantitative", "gat");
  const igcseQs = await questionsForSubject("cambridge", "physics", "igcse");

  const ptbPaper = await ensurePaper({
    title: "PTB Class 9 Physics Dual-Medium Test",
    curriculumId: ptbPhysics.curriculumId,
    subjectId: ptbPhysics.subjectId,
    medium: "dual_en_ur",
    questionRows: ptbQs,
    showOmr: true,
  });
  const igcsePaper = await ensurePaper({
    title: "IGCSE Physics Core Paper",
    curriculumId: igcsePhysics.curriculumId,
    subjectId: igcsePhysics.subjectId,
    medium: "en",
    questionRows: igcseQs,
    showOmr: true,
  });

  async function ensureMock(opts: {
    title: string;
    paperId: string | null;
    curriculumId: string;
    language: "en" | "ar" | "ur";
    duration: number;
    accessCode: string;
    questionIds: string[];
    totalMarks: number;
  }) {
    const existing = await db
      .select()
      .from(mockExams)
      .where(eq(mockExams.accessCode, opts.accessCode))
      .limit(1);
    let mockId = existing[0]?.id;
    if (!mockId) {
      const inserted = await db
        .insert(mockExams)
        .values({
          paperId: opts.paperId,
          instituteId: institute.id,
          title: opts.title,
          curriculumId: opts.curriculumId,
          language: opts.language,
          durationMinutes: opts.duration,
          totalMarks: opts.totalMarks,
          shuffleQuestions: false,
          accessCode: opts.accessCode,
          isActive: true,
        })
        .returning();
      mockId = inserted[0].id;
    }
    for (const [i, qid] of opts.questionIds.entries()) {
      const link = await db
        .select()
        .from(mockExamQuestions)
        .where(
          and(eq(mockExamQuestions.mockExamId, mockId), eq(mockExamQuestions.questionId, qid)),
        )
        .limit(1);
      if (!link[0]) {
        await db.insert(mockExamQuestions).values({
          mockExamId: mockId,
          questionId: qid,
          sortOrder: i,
          marks: 1,
        });
      }
    }
  }

  await ensureMock({
    title: "PTB Class 9 Physics Dual-Medium Test",
    paperId: ptbPaper.paperId,
    curriculumId: ptbPhysics.curriculumId,
    language: "ur",
    duration: 25,
    accessCode: "PTB-PHY-9",
    questionIds: ptbPaper.questionIds,
    totalMarks: ptbPaper.totalMarks,
  });
  await ensureMock({
    title: "Saudi Qudurat Quantitative Mock #1",
    paperId: null,
    curriculumId: quduratQuant.curriculumId,
    language: "ar",
    duration: 20,
    accessCode: "GAT-QUANT-1",
    questionIds: quduratQs.filter((q) => q.questionType === "mcq").map((q) => q.id),
    totalMarks: quduratQs.filter((q) => q.questionType === "mcq").length,
  });
  await ensureMock({
    title: "IGCSE Physics Core Mock",
    paperId: igcsePaper.paperId,
    curriculumId: igcsePhysics.curriculumId,
    language: "en",
    duration: 20,
    accessCode: "IGCSE-PHY-1",
    questionIds: igcsePaper.questionIds,
    totalMarks: igcsePaper.totalMarks,
  });

  const failures: string[] = [];
  async function runStep(name: string, step: () => Promise<unknown>) {
    try {
      await step();
    } catch (error) {
      failures.push(name);
      console.error(`Seed step ${name} failed; continuing with the remaining steps.`, error);
    }
  }

  try {
    const { seedPhase2 } = await import("./seed-phase2");
    await runStep("phase2", () => seedPhase2(db, institute.id));
    const { seedPhase3 } = await import("./seed-phase3");
    await runStep("phase3", () => seedPhase3(db, institute.id, adminId!));
    const { seedPhase4 } = await import("./seed-phase4");
    await runStep("phase4 demo accounts", () => seedPhase4(db, institute.id, adminId!));
    await runStep("official schemes", () => seedOfficialSchemes(db, institute.id));
    const { seedPtbClass9Catalog } = await import("./seed-ptb-class9-catalog");
    await runStep("ptb class 9 catalog", () => seedPtbClass9Catalog(db));
    const { seedBio9Chapter2 } = await import("./seed-bio9-ch2");
    await runStep("biology chapter 2", () => seedBio9Chapter2(db, institute.id));
    const { seedBiologyAdnan } = await import("./seed-biology-adnan");
    await runStep("biology bank", () => seedBiologyAdnan(db));
    const { seedPhysicsAdnan } = await import("./seed-physics-adnan");
    await runStep("physics bank", () => seedPhysicsAdnan(db));
    const { seedComputerScienceAdnan } = await import("./seed-computer-science-adnan");
    await runStep("computer science bank", () => seedComputerScienceAdnan(db));
    const { seedMathematicsAdnan } = await import("./seed-mathematics-adnan");
    await runStep("mathematics bank", () => seedMathematicsAdnan(db));
    const { seedChemistryAdnan } = await import("./seed-chemistry-adnan");
    await runStep("chemistry bank", () => seedChemistryAdnan(db));
    const { seedGeneralScienceAdnan } = await import("./seed-general-science-adnan");
    await runStep("general science bank", () => seedGeneralScienceAdnan(db));
    const { seedChemistryTechAdnan } = await import("./seed-chemistry-tech-adnan");
    await runStep("chemistry-tech bank", () => seedChemistryTechAdnan(db));
    const { seedEnglishAdnan } = await import("./seed-english-adnan");
    await runStep("english bank", () => seedEnglishAdnan(db));
    await runStep("subject question types", async () => {
      const typeRows = await db.select().from(questionTypes);
      const subjectRows = await db.select().from(subjects);
      for (const subject of subjectRows) {
        for (const type of typeRows) {
          const existingLink = await db
            .select()
            .from(subjectQuestionTypes)
            .where(and(eq(subjectQuestionTypes.subjectId, subject.id), eq(subjectQuestionTypes.questionTypeId, type.id)))
            .limit(1);
          if (!existingLink[0]) {
            await db.insert(subjectQuestionTypes).values({ subjectId: subject.id, questionTypeId: type.id });
          }
        }
      }
    });
    const { seedPtbNineToTwelve } = await import("./seed-ptb-9-12");
    await runStep("ptb 9-12", () => seedPtbNineToTwelve(db));
    const { backfillMissingQuestionAnswers } = await import("../lib/question-answers");
    await runStep("question answers", () => backfillMissingQuestionAnswers());
    await runStep("qa data fixes", () => applyQaDataFixes(db));

    const qCount = await db.select().from(questions);
    const tagged = qCount.filter((q) => (q.syllabusTags ?? []).length > 0).length;
    console.log(`Seed complete. Questions: ${qCount.length}. Tagged: ${tagged}`);
    if (failures.length) {
      throw new Error(`Seed finished with failed steps: ${failures.join(", ")}`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
