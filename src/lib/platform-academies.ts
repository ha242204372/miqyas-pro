import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { institutes, users } from "@/db/schema";
import type { SessionUser } from "@/lib/auth";
import { normalizeStatus } from "@/lib/account-status";
import { isPlatformAdmin } from "@/lib/roles";

export async function listPlatformAcademies(user: SessionUser) {
  if (!isPlatformAdmin(user.role)) {
    return { error: "Only a platform admin can list academies.", status: 403 as const };
  }

  const rows = await db
    .select({
      id: institutes.id,
      name: institutes.name,
      createdAt: institutes.createdAt,
      accountStatus: institutes.accountStatus,
      trialEndsAt: institutes.trialEndsAt,
      adminEmail: users.email,
      adminRole: users.role,
    })
    .from(institutes)
    .leftJoin(users, eq(users.instituteId, institutes.id))
    .orderBy(desc(institutes.createdAt));

  const byId = new Map<
    string,
    {
      id: string;
      name: string;
      adminEmail: string | null;
      createdAt: string;
      status: string;
      trialEndsAt: string | null;
    }
  >();

  for (const row of rows) {
    const current = byId.get(row.id);
    const preferAdmin = row.adminRole === "admin" || row.adminRole === "sub_admin";
    if (!current) {
      byId.set(row.id, {
        id: row.id,
        name: row.name,
        adminEmail: preferAdmin ? row.adminEmail : row.adminEmail,
        createdAt: row.createdAt.toISOString(),
        status: normalizeStatus(row.accountStatus),
        trialEndsAt: row.trialEndsAt?.toISOString() ?? null,
      });
      continue;
    }
    if (preferAdmin && row.adminEmail) current.adminEmail = row.adminEmail;
  }

  return { academies: [...byId.values()] };
}
