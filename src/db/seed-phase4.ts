import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import type { drizzle } from "drizzle-orm/node-postgres";
import {
  brandingSettings,
  classSections,
  lessonPlans,
  mockAttempts,
  mockExams,
  schools,
  studentEnrollments,
  testAssignments,
  users,
} from "./schema";

type Db = ReturnType<typeof drizzle>;

async function upsertUser(
  db: Db,
  instituteId: string,
  email: string,
  fullName: string,
  role: "sub_admin" | "teacher" | "student" | "platform",
  password: string,
) {
  const passwordHash = await bcrypt.hash(password, 12);
  const existing = (await db.select().from(users).where(eq(users.email, email)).limit(1))[0];
  if (!existing) {
    const inserted = await db
      .insert(users)
      .values({ instituteId, fullName, email, passwordHash, role })
      .returning();
    return inserted[0];
  }
  await db.update(users).set({ passwordHash, role, fullName }).where(eq(users.id, existing.id));
  return { ...existing, passwordHash, role, fullName };
}

export async function seedPhase4(db: Db, instituteId: string, adminId: string) {
  const schoolValues = {
    instituteId,
    nameEn: "Miqyas Demo Academy",
  };

  let school = (await db.select().from(schools).where(eq(schools.instituteId, instituteId)).limit(1))[0];
  if (!school) {
    school = (await db.insert(schools).values(schoolValues).returning())[0];
  } else {
    await db.update(schools).set(schoolValues).where(eq(schools.id, school.id));
  }

  const branding = {
    instituteId,
    schoolId: school.id,
    nameEn: schoolValues.nameEn,
    nameUr: "مقیاس ڈیمو اکیڈمی",
    nameAr: "أكاديمية مقياس التجريبية",
    tagline: "Pakistan + GCC assessment suite",
    address: "Lahore, Pakistan",
    contactWhatsapp: "0300-0000000",
    logoData: "/logo.svg",
    watermarkText: "Miqyas Pro",
    watermarkOpacity: 0.07,
    headerStyle: "classic",
    updatedAt: new Date(),
  };
  const existingBrand = (
    await db.select().from(brandingSettings).where(eq(brandingSettings.instituteId, instituteId)).limit(1)
  )[0];
  if (!existingBrand) await db.insert(brandingSettings).values(branding);
  else await db.update(brandingSettings).set(branding).where(eq(brandingSettings.id, existingBrand.id));

  await upsertUser(
    db,
    instituteId,
    process.env.DEMO_SUB_ADMIN_EMAIL ?? "subadmin@miqyas.local",
    "Sana Sub Admin",
    "sub_admin",
    process.env.DEMO_SUB_ADMIN_PASSWORD ?? "MiqyasPro-SubAdmin-2026",
  );
  const teacher = await upsertUser(
    db,
    instituteId,
    "teacher@miqyas.local",
    "Ayesha Teacher",
    "teacher",
    process.env.DEMO_TEACHER_PASSWORD ?? "MiqyasPro-Teacher-2026",
  );
  const studentA = await upsertUser(
    db,
    instituteId,
    "student1@miqyas.local",
    "Hassan Student",
    "student",
    process.env.DEMO_STUDENT_PASSWORD ?? "MiqyasPro-Student-2026",
  );
  const studentB = await upsertUser(
    db,
    instituteId,
    "student2@miqyas.local",
    "Fatima Student",
    "student",
    process.env.DEMO_STUDENT_PASSWORD ?? "MiqyasPro-Student-2026",
  );
  await upsertUser(
    db,
    instituteId,
    process.env.DEMO_PLATFORM_EMAIL ?? "platform@miqyas.local",
    "Miqyas Platform",
    "platform",
    process.env.DEMO_PLATFORM_PASSWORD ?? "MiqyasPro-Platform-2026",
  );

  let section = (
    await db
      .select()
      .from(classSections)
      .where(and(eq(classSections.schoolId, school.id), eq(classSections.name, "Class 9-A")))
      .limit(1)
  )[0];
  if (!section) {
    section = (
      await db
        .insert(classSections)
        .values({
          schoolId: school.id,
          name: "Class 9-A",
          gradeLabel: "Class 9",
          sectionLabel: "A",
          academicYear: "2027",
        })
        .returning()
    )[0];
  }

  for (const [student, roll] of [
    [studentA, "09001"],
    [studentB, "09002"],
  ] as const) {
    const existing = (
      await db
        .select()
        .from(studentEnrollments)
        .where(
          and(
            eq(studentEnrollments.classSectionId, section.id),
            eq(studentEnrollments.studentUserId, student.id),
          ),
        )
        .limit(1)
    )[0];
    if (!existing) {
      await db.insert(studentEnrollments).values({
        classSectionId: section.id,
        studentUserId: student.id,
        rollNumber: roll,
      });
    } else {
      await db.update(studentEnrollments).set({ rollNumber: roll }).where(eq(studentEnrollments.id, existing.id));
    }
  }

  const exam = (await db.select().from(mockExams).where(eq(mockExams.accessCode, "PTB-PHY-9")).limit(1))[0];
  if (exam) {
    const existingAssign = (
      await db
        .select()
        .from(testAssignments)
        .where(and(eq(testAssignments.classSectionId, section.id), eq(testAssignments.title, "PTB Physics Class Test")))
        .limit(1)
    )[0];
    if (!existingAssign) {
      await db.insert(testAssignments).values({
        classSectionId: section.id,
        mockExamId: exam.id,
        assignedBy: teacher.id,
        title: "PTB Physics Class Test",
        dueAt: new Date("2027-03-15T00:00:00.000Z"),
      });
    }

    const existingAttempt = (
      await db
        .select()
        .from(mockAttempts)
        .where(and(eq(mockAttempts.mockExamId, exam.id), eq(mockAttempts.studentEmail, studentA.email)))
        .limit(1)
    )[0];
    if (!existingAttempt) {
      await db.insert(mockAttempts).values({
        mockExamId: exam.id,
        studentName: studentA.fullName,
        studentEmail: studentA.email,
        submittedAt: new Date(),
        score: 2,
        totalMarks: 5,
        percentage: "40.00",
        timeSpentSeconds: 420,
        breakdownJson: {
          slos: {
            "PTB-PHY-KIN-01": {
              code: "PTB-PHY-KIN-01",
              title: "Describe distance, displacement and speed",
              titleUr: "فاصلہ، نقل مکانی اور رفتار",
              correct: 0,
              total: 2,
              accuracy: 0,
            },
            "PTB-PHY-DYN-01": {
              code: "PTB-PHY-DYN-01",
              title: "Apply Newton's laws",
              titleUr: "نیوٹن کے قوانین",
              correct: 2,
              total: 3,
              accuracy: 67,
            },
          },
        },
      });
    }
  }

  const plan = {
    instituteId,
    createdBy: teacher.id,
    title: "Class 9 Physics: Kinematics introduction",
    objectives: "Students distinguish distance and displacement and compute average speed.",
    activities: "Board derivation, paired numericals, exit ticket.",
    assessment: "4 MCQs + 1 short question on velocity-time graphs.",
    homework: "Exercise 2.1 Q1–Q4.",
  };
  const existingPlan = (
    await db
      .select()
      .from(lessonPlans)
      .where(and(eq(lessonPlans.instituteId, instituteId), eq(lessonPlans.title, plan.title)))
      .limit(1)
  )[0];
  if (!existingPlan) await db.insert(lessonPlans).values(plan);
  else await db.update(lessonPlans).set(plan).where(eq(lessonPlans.id, existingPlan.id));

  void adminId;
}
