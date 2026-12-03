import "server-only";
import { ADMIN_ROLES, requireUser, STAFF_ROLES } from "@/server/auth";

/** Page-level guards. Server actions re-check roles independently. */
export const requireAdmin = (next = "/admin") => requireUser({ roles: ADMIN_ROLES, next });
export const requireStaff = (next = "/admin") => requireUser({ roles: STAFF_ROLES, next });
