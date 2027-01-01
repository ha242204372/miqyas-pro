/** Change this one list when teacher import access is decided. */
export const IMPORT_ROLES = ["admin", "sub_admin", "teacher"] as const;

export function canImportQuestions(role: string) {
  return (IMPORT_ROLES as readonly string[]).includes(role);
}
