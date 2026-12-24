import type { Membership } from "@prisma/client";
import { evaluate, type MembershipCtx } from "./rbac";

// Page-level permission helpers for server components (render side only).
// Same rule as the server actions (`assertCan` → `evaluate`): OWNER = everything · MANAGER = full · STAFF = explicit keys.
// A page that shows data only its action-holders need calls `canAny(...)` and answers `notFound()` when it is false
// (404-not-403, same convention as the member/account pages). Server actions keep their own `assertCan` — this never replaces it.

type ActiveMembership = Pick<Membership, "role" | "unitAccess" | "permissions">;

export function membershipCtx(active: ActiveMembership): MembershipCtx {
  return {
    role: active.role,
    unitAccess: (Array.isArray(active.unitAccess) ? active.unitAccess : []) as string[],
    permissions: (active.permissions ?? {}) as Record<string, unknown>,
  };
}

/** True when the membership may perform at least one of `actions` of `module` (tenant-level, no unit). */
export function canAny(active: ActiveMembership, module: string, actions: readonly string[]): boolean {
  const m = membershipCtx(active);
  return actions.some((action) => evaluate(m, { module, action }));
}
