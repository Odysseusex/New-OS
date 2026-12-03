import { REVENUE_VIEW_ROLES, Role } from "@bakery-os/shared";
import { ROLES_KEY } from "../common/decorators/roles.decorator";
import { DashboardController } from "../dashboard/dashboard.controller";
import { SalesController } from "./sales.controller";

// The operator rings up sales and works with the list of checks, but does not
// see the takings as totals — the owner's decision. The client manager works
// only in the CRM and sees no takings either.

const rolesOf = (target: object, method: string): Role[] | undefined =>
  Reflect.getMetadata(ROLES_KEY, (target as Record<string, unknown>)[method] as object);

describe("revenue totals", () => {
  it("are closed to the operator, the client manager and the till's own staff, and to no one else", () => {
    expect(REVENUE_VIEW_ROLES).not.toContain(Role.OPERATOR);
    expect(REVENUE_VIEW_ROLES).not.toContain(Role.CLIENT_MANAGER);
    // The till closes its shift by a blind count: the day's takings as a total would give the answer.
    expect(REVENUE_VIEW_ROLES).not.toContain(Role.CASHIER);
    expect(REVENUE_VIEW_ROLES).not.toContain(Role.SENIOR_CASHIER);
    // One-screen logins: the door laptop, the phone count, the CRM viewer.
    expect(REVENUE_VIEW_ROLES).not.toContain(Role.DISPATCHER);
    expect(REVENUE_VIEW_ROLES).not.toContain(Role.SHELF_COUNTER);
    expect(REVENUE_VIEW_ROLES).not.toContain(Role.CRM_VIEWER);
    expect(REVENUE_VIEW_ROLES).toHaveLength(Object.values(Role).length - 7);
  });

  it("gate every totals route, but not the list of checks or selling", () => {
    for (const method of ["summary", "report", "profitability", "dynamics", "demandAnalysis"]) {
      expect(rolesOf(SalesController.prototype, method)).toEqual(REVENUE_VIEW_ROLES);
    }
    expect(rolesOf(DashboardController.prototype, "summary")).toEqual(REVENUE_VIEW_ROLES);
    expect(rolesOf(SalesController.prototype, "findAll")).toBeUndefined();
    expect(rolesOf(SalesController.prototype, "create")).toContain(Role.OPERATOR);
  });
});
