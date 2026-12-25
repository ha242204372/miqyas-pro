import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  classSections,
  mockAttempts,
  mockExams,
  schools,
  studentEnrollments,
  testAssignments,
  users,
} from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { getBranding } from "@/lib/branding";
import { error, json, readJson, withUser } from "@/lib/http";

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;

  const schoolRow = (
    await db.select().from(schools).where(eq(schools.instituteId, auth.user.instituteId)).limit(1)
  )[0];
  const branding = await getBranding(auth.user.instituteId);
  const school = schoolRow
    ? {
        ...schoolRow,
        nameEn: branding.nameEn || schoolRow.nameEn,
        nameUr: branding.nameUr,
        nameAr: branding.nameAr,
        tagline: branding.tagline,
        address: branding.address,
        contactWhatsapp: branding.contactWhatsapp,
        logoData: branding.logoData,
        watermarkText: branding.watermarkText,
        watermarkOpacity: branding.watermarkOpacity,
        headerStyle: branding.headerStyle,
      }
    : null;
  const staff = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      role: users.role,
    })
    .from(users)
    .where(eq(users.instituteId, auth.user.instituteId));

  const sections = school
    ? await db.select().from(classSections).where(eq(classSections.schoolId, school.id))
    : [];
  const sectionIds = sections.map((s) => s.id);
  const enrollments = sectionIds.length
    ? await db
        .select({
          enrollment: studentEnrollments,
          studentName: users.fullName,
          studentEmail: users.email,
        })
        .from(studentEnrollments)
        .innerJoin(users, eq(studentEnrollments.studentUserId, users.id))
        .where(inArray(studentEnrollments.classSectionId, sectionIds))
    : [];
  const assignments = sectionIds.length
    ? await db
        .select({
          assignment: testAssignments,
          examTitle: mockExams.title,
          accessCode: mockExams.accessCode,
        })
        .from(testAssignments)
        .leftJoin(mockExams, eq(testAssignments.mockExamId, mockExams.id))
        .where(inArray(testAssignments.classSectionId, sectionIds))
        .orderBy(desc(testAssignments.createdAt))
    : [];
  const exams = await db.select().from(mockExams).where(eq(mockExams.isActive, true));

  const emails = enrollments.map((e) => e.studentEmail);
  const attempts = emails.length
    ? await db.select().from(mockAttempts).where(inArray(mockAttempts.studentEmail, emails))
    : [];

  const sloTotals: Record<string, { title: string; correct: number; total: number }> = {};
  for (const attempt of attempts) {
    const slos = (attempt.breakdownJson?.slos ?? {}) as Record<
      string,
      { title?: string; correct?: number; total?: number }
    >;
    for (const [code, row] of Object.entries(slos)) {
      sloTotals[code] ??= { title: row.title ?? code, correct: 0, total: 0 };
      sloTotals[code].correct += row.correct ?? 0;
      sloTotals[code].total += row.total ?? 0;
    }
  }
  const analytics = Object.entries(sloTotals)
    .map(([code, row]) => ({
      code,
      title: row.title,
      accuracy: row.total ? Math.round((row.correct / row.total) * 100) : 0,
      total: row.total,
    }))
    .sort((a, b) => a.accuracy - b.accuracy);

  const students = enrollments.map((row) => {
    const latest = attempts
      .filter((a) => a.studentEmail === row.studentEmail && a.submittedAt)
      .sort((a, b) => (b.submittedAt?.getTime() ?? 0) - (a.submittedAt?.getTime() ?? 0))[0];
    const studentSlos = (latest?.breakdownJson?.slos ?? {}) as Record<string, { title?: string; correct?: number; total?: number }>;
    const weak = latest
      ? Object.values(studentSlos)
          .filter((slo) => (slo.total ?? 0) > 0 && ((slo.correct ?? 0) / (slo.total ?? 1)) * 100 < 60)
          .map((slo) => slo.title ?? "")
          .filter(Boolean)
      : [];
    const text = `Miqyas Pro scorecard\n${row.studentName}\nScore: ${latest?.score ?? "—"}/${latest?.totalMarks ?? "—"} (${latest?.percentage ?? "—"}%)\nWeak SLOs: ${weak.join(", ") || "None"}`;
    return {
      id: row.enrollment.studentUserId,
      name: row.studentName,
      email: row.studentEmail,
      rollNumber: row.enrollment.rollNumber,
      sectionId: row.enrollment.classSectionId,
      latestScore: latest ? `${latest.score}/${latest.totalMarks}` : null,
      whatsappUrl: `https://wa.me/?text=${encodeURIComponent(text)}`,
    };
  });

  return json({
    school,
    teachers: staff.filter((u) => u.role === "teacher" || u.role === "admin" || u.role === "sub_admin"),
    students,
    sections,
    assignments: assignments.map((a) => ({
      id: a.assignment.id,
      title: a.assignment.title,
      dueAt: a.assignment.dueAt,
      sectionId: a.assignment.classSectionId,
      examTitle: a.examTitle,
      accessCode: a.accessCode,
    })),
    exams: exams.map((e) => ({ id: e.id, title: e.title, accessCode: e.accessCode })),
    analytics,
  });
}

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  if (auth.user.role === "student") return error("Students cannot manage the school portal", 403);
  const parsed = await readJson(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;

  if (body.action === "create-user") {
    if (!body.email || !body.password || !body.fullName || !body.role) {
      return error("fullName, email, password and role are required");
    }
    if (body.role !== "teacher" && body.role !== "student") return error("Role must be teacher or student");
    const passwordHash = await hashPassword(String(body.password));
    const inserted = await db
      .insert(users)
      .values({
        instituteId: auth.user.instituteId,
        fullName: String(body.fullName),
        email: String(body.email).toLowerCase(),
        passwordHash,
        role: body.role,
      })
      .returning({ id: users.id, email: users.email, role: users.role, fullName: users.fullName });
    if (body.role === "student" && body.sectionId) {
      await db.insert(studentEnrollments).values({
        classSectionId: body.sectionId,
        studentUserId: inserted[0].id,
        rollNumber: String(body.rollNumber ?? "00000"),
      });
    }
    return json({ user: inserted[0] }, 201);
  }

  if (body.action === "assign-test") {
    if (!body.sectionId || !body.mockExamId || !body.title) {
      return error("sectionId, mockExamId and title are required");
    }
    const inserted = await db
      .insert(testAssignments)
      .values({
        classSectionId: body.sectionId,
        mockExamId: body.mockExamId,
        assignedBy: auth.user.id,
        title: String(body.title),
        dueAt: body.dueAt ? new Date(body.dueAt) : null,
      })
      .returning();
    return json({ assignment: inserted[0] }, 201);
  }

  return error("Unknown action");
}
