import { eq } from "drizzle-orm";
import { db } from "@/db";
import { userGuideProgress } from "@/db/schema";
import { guideStepsForRole } from "@/lib/guide";
import { json, readJson, withUser } from "@/lib/http";

async function loadProgress(userId: string) {
  const row = (await db.select().from(userGuideProgress).where(eq(userGuideProgress.userId, userId)).limit(1))[0];
  return (
    row ?? {
      userId,
      currentStep: 1,
      completedSteps: [] as number[],
      hidden: false,
      updatedAt: new Date(),
    }
  );
}

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const progress = await loadProgress(auth.user.id);
  const steps = guideStepsForRole(auth.user.role);
  return json({
    progress: {
      currentStep: progress.currentStep,
      completedSteps: progress.completedSteps ?? [],
      hidden: progress.hidden,
    },
    steps,
    total: steps.length,
  });
}

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson<{ action?: string; step?: number }>(request, { allowEmpty: true });
  if (parsed.response) return parsed.response;
  const steps = guideStepsForRole(auth.user.role);
  const current = await loadProgress(auth.user.id);
  const action = parsed.data.action ?? "next";
  let currentStep = current.currentStep;
  const completed = [...(current.completedSteps ?? [])];
  let hidden = current.hidden;

  if (action === "hide") hidden = true;
  if (action === "resume") hidden = false;
  if (action === "complete") {
    const step = Number(parsed.data.step ?? currentStep);
    if (!completed.includes(step)) completed.push(step);
    currentStep = Math.min(steps.length, step + 1);
    hidden = false;
  }
  if (action === "next") {
    if (!completed.includes(currentStep)) completed.push(currentStep);
    currentStep = Math.min(steps.length, currentStep + 1);
  }
  if (action === "goto") {
    currentStep = Math.min(steps.length, Math.max(1, Number(parsed.data.step ?? 1)));
    hidden = false;
  }

  await db
    .insert(userGuideProgress)
    .values({
      userId: auth.user.id,
      currentStep,
      completedSteps: completed,
      hidden,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: userGuideProgress.userId,
      set: { currentStep, completedSteps: completed, hidden, updatedAt: new Date() },
    });

  return json({
    progress: { currentStep, completedSteps: completed, hidden },
    steps,
    total: steps.length,
  });
}
