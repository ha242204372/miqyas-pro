export const STAFF_ROLES = ["admin", "sub_admin", "teacher"] as const;
export const ACADEMY_ADMIN_ROLES = ["admin", "sub_admin"] as const;

export function isStudent(role: string) {
  return role === "student";
}

export function isPlatformAdmin(role: string) {
  return role === "platform";
}

export function isAcademyAdmin(role: string) {
  return (ACADEMY_ADMIN_ROLES as readonly string[]).includes(role);
}

export function isStaff(role: string) {
  return (STAFF_ROLES as readonly string[]).includes(role);
}

export function canReviewReports(role: string) {
  return isAcademyAdmin(role);
}

export function canSubmitUpgrade(role: string) {
  return isAcademyAdmin(role);
}

export function canSeeBillingAdmin(role: string) {
  return isAcademyAdmin(role) || isPlatformAdmin(role);
}
