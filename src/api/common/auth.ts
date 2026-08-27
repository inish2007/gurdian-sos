import { ApiError } from "./response";
import { db } from "@/db";

export type UserRole = "PATIENT" | "CAREGIVER" | "RESPONDER" | "ADMIN" | "DEMO";

export interface AuthContext {
  userId: string;
  role: UserRole;
  name: string;
}

/**
 * Environment configuration for authentication.
 * Defaults are safe fallback secrets for the hackathon demo environment.
 */
const AUTH_ENABLED = process.env["GUARDIAN_AUTH_ENABLED"] !== "false";
const DEMO_SECRET = process.env["GUARDIAN_DEMO_SECRET"] ?? "guardian_demo_secret_2026";

/**
 * Extracts and resolves the calling actor's identity and role.
 * Supports:
 *  1. `X-User-Role: CAREGIVER | PATIENT | RESPONDER | ADMIN | DEMO`
 *  2. `Authorization: Bearer <role | token>`
 *  3. `X-User-Id: usr_...` (resolves role from database)
 */
export function resolveAuth(request: Request): AuthContext {
  const headers = request.headers;

  // 1. Direct explicit role header
  const rawRoleHeader = headers.get("X-User-Role")?.trim().toUpperCase();
  if (
    rawRoleHeader === "PATIENT" ||
    rawRoleHeader === "CAREGIVER" ||
    rawRoleHeader === "RESPONDER" ||
    rawRoleHeader === "ADMIN" ||
    rawRoleHeader === "DEMO"
  ) {
    const rawUserId = headers.get("X-User-Id") ?? `usr_${rawRoleHeader.toLowerCase()}_01`;
    return {
      userId: rawUserId,
      role: rawRoleHeader,
      name: `${rawRoleHeader.charAt(0) + rawRoleHeader.slice(1).toLowerCase()} User`,
    };
  }

  // 2. Bearer token matching
  const authHeader = headers.get("Authorization")?.trim();
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.substring(7).trim().toLowerCase();

    if (token.includes("caregiver")) {
      return { userId: "usr_caregiver_01", role: "CAREGIVER", name: "Alice Caregiver" };
    }
    if (token.includes("patient")) {
      return { userId: "usr_12345", role: "PATIENT", name: "Grandma" };
    }
    if (token.includes("responder") || token.includes("asha")) {
      return { userId: "usr_asha_01", role: "RESPONDER", name: "Nurse Maya" };
    }
    if (token.includes("admin")) {
      return { userId: "usr_admin_01", role: "ADMIN", name: "System Administrator" };
    }
    if (token.includes("demo") || token === DEMO_SECRET.toLowerCase()) {
      return { userId: "usr_demo_01", role: "DEMO", name: "Demo User" };
    }
  }

  // 3. User ID lookup from DB
  const rawUserId = headers.get("X-User-Id")?.trim();
  if (rawUserId) {
    const user = db.getUser(rawUserId);
    if (user) {
      return {
        userId: user.id,
        role: user.role,
        name: user.name,
      };
    }
  }

  // 4. Default fallback in hackathon demo mode: DEMO role
  return {
    userId: "usr_caregiver_01",
    role: "DEMO",
    name: "Caregiver Demo Actor",
  };
}

/**
 * Enforces role-based authorization guard.
 * Throws 403 ApiError if actor's role is not within allowedRoles.
 */
export function requireRole(request: Request, allowedRoles: UserRole[]): AuthContext {
  const auth = resolveAuth(request);

  // If role is DEMO or ADMIN, they have broad access for demo agility
  if (auth.role === "ADMIN" || auth.role === "DEMO") {
    return auth;
  }

  if (!allowedRoles.includes(auth.role)) {
    throw new ApiError(
      "FORBIDDEN",
      `Role '${auth.role}' is not authorized to perform this mutation. Required: [${allowedRoles.join(", ")}]`,
      403,
      {
        currentRole: auth.role,
        requiredRoles: allowedRoles,
      }
    );
  }

  return auth;
}
