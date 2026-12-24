import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { mockExams } from "@/db/schema";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function MockExamLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const exam = (await db.select({ id: mockExams.id, isActive: mockExams.isActive }).from(mockExams).where(eq(mockExams.id, id)).limit(1))[0];
  if (!exam || !exam.isActive) notFound();
  return children;
}
