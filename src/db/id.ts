import { randomUUID } from "node:crypto";

export type IdPrefix =
  | "usr" // User
  | "evt" // Event
  | "rsk" // Risk assessment
  | "int" // Intervention
  | "alt" // Alert
  | "ack" // Alert acknowledgment
  | "act" // Alert action
  | "del" // Delivery attempt
  | "tml" // Timeline / audit entry
  | "idm" // Idempotency record
  | "med" // Medication schedule
  | "dos"; // Medication dose event

/**
 * Generates a stable, sortable, prefixed ID (e.g., usr_01jk47m..., evt_01jk47m...).
 */
export function generatePrefixedId(prefix: IdPrefix): string {
  const timestamp = Date.now().toString(36);
  const randomPart = randomUUID().replace(/-/g, "").slice(0, 16);
  return `${prefix}_${timestamp}${randomPart}`;
}

export function isValidPrefixedId(id: string, prefix: IdPrefix): boolean {
  return typeof id === "string" && id.startsWith(`${prefix}_`);
}
