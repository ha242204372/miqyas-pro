export const DEMO_ROLES = ["admin", "sub_admin", "teacher", "student", "platform"] as const;
export type DemoRole = (typeof DEMO_ROLES)[number];

export const DEMO_EMAILS: Record<DemoRole, string> = {
  admin: process.env.DEMO_ADMIN_EMAIL ?? "admin@miqyas.local",
  sub_admin: process.env.DEMO_SUB_ADMIN_EMAIL ?? "subadmin@miqyas.local",
  teacher: process.env.DEMO_TEACHER_EMAIL ?? "teacher@miqyas.local",
  student: process.env.DEMO_STUDENT_EMAIL ?? "student1@miqyas.local",
  platform: process.env.DEMO_PLATFORM_EMAIL ?? "platform@miqyas.local",
};

export function isDemoRole(value: string): value is DemoRole {
  return (DEMO_ROLES as readonly string[]).includes(value);
}

/** Platform demo sign-in can confirm payments, so it stays off in production unless DEMO_LOGIN=1. */
export function platformDemoEnabled() {
  return process.env.NODE_ENV !== "production" || process.env.DEMO_LOGIN === "1";
}

export function demoRoleAllowed(role: DemoRole) {
  return role !== "platform" || platformDemoEnabled();
}
