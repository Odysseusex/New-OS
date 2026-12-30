export enum Role {
  OWNER = "OWNER",
  REGIONAL_MANAGER = "REGIONAL_MANAGER",
  STORE_MANAGER = "STORE_MANAGER",
  PRODUCTION_MANAGER = "PRODUCTION_MANAGER",
  PRODUCTION_STAFF = "PRODUCTION_STAFF",
  WAREHOUSE_STAFF = "WAREHOUSE_STAFF",
  DRIVER = "DRIVER",
  CASHIER = "CASHIER",
  ACCOUNTANT = "ACCOUNTANT",
  HR_MANAGER = "HR_MANAGER",
  ADMIN = "ADMIN",
  // A single employee who handles documents (invoices, purchase orders)
  // without access to inventory corrections, recipes, users, or settings —
  // for small operations where one person covers several duties that don't
  // otherwise map to one existing role. Location-scoped, like WAREHOUSE_STAFF.
  OPERATOR = "OPERATOR",
  // The person who works with retail customers in the CRM (/crm): messages,
  // follow-ups, cake orders. Sees the customer base, not the books; the web app
  // keeps them on /crm the way a cashier is kept on /pos.
  CLIENT_MANAGER = "CLIENT_MANAGER",
  // «Старший кассир» (ТЗ §5.4): a cashier who may also give a discount, take a
  // return and remove a line, and who approves those for a cashier with a PIN.
  SENIOR_CASHIER = "SENIOR_CASHIER",
  // «Помощник»: the owner's AI assistant working through the API with a key (never a password,
  // never a screen). Day-to-day documents and every report; nothing that cannot be undone —
  // see ASSISTANT_REFUSALS in the API's role-scope and docs/ASSISTANT.md.
  ASSISTANT = "ASSISTANT",
  // «Выдача накладных» (owner, 25.11.2026): a shared login on the laptop by the door where drivers
  // collect goods. One screen (/dispatch): the bakers' notes of the day, print and WhatsApp — it
  // reads them and changes nothing. The API holds it to that (ROLE_API_SCOPE in role-scope.ts).
  DISPATCHER = "DISPATCHER",
  // A point's shared phone login for counting the shelf («Пересчёт»): one screen, blind.
  SHELF_COUNTER = "SHELF_COUNTER",
  // «CRM: просмотр» (owner, 03.12.2026): the person answering WhatsApp, on her own phone. Reads the whole CRM
  // (today's board, clients, groups, orders, chats) and marks «написали» — nothing else: no points, no edits,
  // no orders, no messages from the program. The API holds it to that (ROLE_API_SCOPE + CRM_VIEWER write lock).
  CRM_VIEWER = "CRM_VIEWER",
}

export const ROLE_LABELS_RU: Record<Role, string> = {
  [Role.OWNER]: "Разработчик",
  [Role.REGIONAL_MANAGER]: "Региональный директор",
  [Role.STORE_MANAGER]: "Управляющий точкой",
  [Role.PRODUCTION_MANAGER]: "Технолог",
  [Role.PRODUCTION_STAFF]: "Пекарь",
  [Role.WAREHOUSE_STAFF]: "Кладовщик",
  [Role.DRIVER]: "Водитель",
  [Role.CASHIER]: "Кассир",
  [Role.ACCOUNTANT]: "Бухгалтер",
  [Role.HR_MANAGER]: "HR-менеджер",
  [Role.ADMIN]: "Администратор",
  [Role.OPERATOR]: "Оператор",
  [Role.CLIENT_MANAGER]: "Менеджер по клиентам",
  [Role.SENIOR_CASHIER]: "Старший кассир",
  [Role.ASSISTANT]: "Помощник",
  [Role.DISPATCHER]: "Выдача накладных",
  [Role.SHELF_COUNTER]: "Пересчёт остатков",
  [Role.CRM_VIEWER]: "CRM: просмотр",
};

// The till's own people: kept on /pos, their price at the till is the point's.
export const TILL_ROLES: Role[] = [Role.CASHIER, Role.SENIOR_CASHIER];

// Who may give a discount, take a return or remove a line at the till, and
// approve those by PIN for a cashier.
export const TILL_APPROVER_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.STORE_MANAGER, Role.SENIOR_CASHIER];

// Roles that see data across the whole organization instead of being pinned
// to a single location. Everyone else is scoped to their assigned location.
// HR_MANAGER is here because a bakery network typically has one company-wide
// HR function rather than a separate HR person per store.
export const ORG_WIDE_ROLES: Role[] = [
  Role.OWNER,
  Role.ADMIN,
  Role.REGIONAL_MANAGER,
  Role.ACCOUNTANT,
  Role.HR_MANAGER,
  Role.CLIENT_MANAGER,
  Role.ASSISTANT,
  Role.CRM_VIEWER,
];

// Who sees the business's takings as figures: today's/weekly revenue, average
// ticket, sales reports and dynamics, revenue per point. Everyone but OPERATOR —
// the owner's decision: the operator rings up sales and works with documents and
// with the list of individual checks, but not with the totals.
// The client manager works only in the CRM and sees no takings either.
// The till's own staff are out as well (25.11.2026): they close the shift by a blind count, and the
// day's takings as a total would hand them the figure the count is meant to check.
export const REVENUE_VIEW_ROLES: Role[] = Object.values(Role).filter(
  (role) => role !== Role.OPERATOR && role !== Role.CLIENT_MANAGER && role !== Role.DISPATCHER && role !== Role.SHELF_COUNTER && role !== Role.CRM_VIEWER && !TILL_ROLES.includes(role),
);

export const SALE_CREATE_ROLES: Role[] = [
  Role.OWNER,
  Role.ADMIN,
  Role.STORE_MANAGER,
  Role.CASHIER,
  Role.SENIOR_CASHIER,
  Role.OPERATOR,
  Role.ASSISTANT,
];

// «Сверка дня» (till + shelf against the ledgers). Cashiers are deliberately left
// out: the people being checked must count blind, without seeing what the system
// expects. The operator is in because in a small bakery she keeps the documents.
export const RECONCILIATION_ROLES: Role[] = [
  Role.OWNER,
  Role.ADMIN,
  Role.REGIONAL_MANAGER,
  Role.STORE_MANAGER,
  Role.ACCOUNTANT,
  Role.OPERATOR,
  Role.ASSISTANT,
];

// Refunds are money leaving the till against goods coming back, which is the
// classic till-fraud shape — so this is deliberately NARROWER than
// SALE_CREATE_ROLES: a cashier can sell but not refund. Widen it only if the
// owner decides a lone cashier on shift needs to handle returns unsupervised.
export const SALE_RETURN_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.STORE_MANAGER, Role.SENIOR_CASHIER];
// Giving a gift certificate away for nothing (a paid one is issued by whoever may sell).
export const GIFT_CERTIFICATE_GIFT_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.ASSISTANT];
// Cancelling a gift certificate: with its money handed back this is cash out of the till, so nobody who
// works there may do it (the owner, 30.12.2026). The same people are told about every certificate.
export const GIFT_CERTIFICATE_CANCEL_ROLES: Role[] = [Role.OWNER, Role.ADMIN];
// Seeing every certificate ever issued (the till sees its own of today).
export const GIFT_CERTIFICATE_VIEW_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.STORE_MANAGER, Role.REGIONAL_MANAGER, Role.ACCOUNTANT, Role.OPERATOR, Role.ASSISTANT];
// A cashier may take a return only with a senior cashier's PIN (checked by the service).
export const SALE_RETURN_WITH_APPROVAL_ROLES: Role[] = [...SALE_RETURN_ROLES, Role.CASHIER];

export const INVENTORY_MANAGE_ROLES: Role[] = [
  Role.OWNER,
  Role.ADMIN,
  Role.STORE_MANAGER,
  Role.WAREHOUSE_STAFF,
  Role.PRODUCTION_MANAGER,
  Role.ASSISTANT,
];

export const PRODUCT_MANAGE_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.PRODUCTION_MANAGER, Role.ASSISTANT];

export const RECIPE_MANAGE_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.PRODUCTION_MANAGER, Role.ASSISTANT];

// OPERATOR is here because in a small bakery the one person who does the documents also
// bakes: she plans and completes production tasks. Production is a documented flow
// (like purchase orders), so this does NOT give her manual stock corrections, recipe
// editing (RECIPE_MANAGE_ROLES) or any other inventory right.
export const PRODUCTION_MANAGE_ROLES: Role[] = [
  Role.OWNER,
  Role.ADMIN,
  Role.PRODUCTION_MANAGER,
  Role.PRODUCTION_STAFF,
  Role.OPERATOR,
  Role.ASSISTANT,
];

// «Требование-накладная»: whoever plans production or keeps the store may draw one up;
// posting it moves stock between points, so it is the store side plus OPERATOR (a
// documented flow, like receiving a purchase order).
export const MATERIAL_REQUISITION_CREATE_ROLES: Role[] = [
  Role.OWNER,
  Role.ADMIN,
  Role.STORE_MANAGER,
  Role.WAREHOUSE_STAFF,
  Role.PRODUCTION_MANAGER,
  Role.PRODUCTION_STAFF,
  Role.OPERATOR,
  Role.ASSISTANT,
];
export const MATERIAL_REQUISITION_POST_ROLES: Role[] = [
  Role.OWNER,
  Role.ADMIN,
  Role.STORE_MANAGER,
  Role.WAREHOUSE_STAFF,
  Role.PRODUCTION_MANAGER,
  Role.OPERATOR,
  Role.ASSISTANT,
];

export const SUPPLIER_MANAGE_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.WAREHOUSE_STAFF, Role.ASSISTANT];

// OPERATOR is included here (and on invoices below) but deliberately left
// out of INVENTORY_MANAGE_ROLES — receiving via a purchase order/invoice is
// a documented, auditable flow, unlike ad-hoc manual stock receipt/write-off/
// adjustment, which stays restricted to warehouse/ownership roles.
export const PURCHASE_ORDER_MANAGE_ROLES: Role[] = [
  Role.OWNER,
  Role.ADMIN,
  Role.WAREHOUSE_STAFF,
  Role.OPERATOR,
  Role.ASSISTANT,
];

// Correcting an order that is already on the shelf and in the payables changes
// stock value and the supplier debt after the fact, so it is not day-to-day
// receiving work: the roles that answer for the books.
export const PURCHASE_ORDER_REVISE_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.ACCOUNTANT, Role.ASSISTANT];
// «Возврат поставщику»: goods leave the shelf and the supplier's debt (or money
// handed back) changes — the same people who may correct a received order.
export const SUPPLIER_RETURN_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.ACCOUNTANT, Role.ASSISTANT];

// Recording and confirming supplier delivery notes is the same day-to-day
// receiving job as purchase orders, so it follows the same roles.
export const INVOICE_MANAGE_ROLES: Role[] = [
  Role.OWNER,
  Role.ADMIN,
  Role.WAREHOUSE_STAFF,
  Role.OPERATOR,
  Role.ASSISTANT,
];

// Roles that can create/cancel vehicles and delivery routes. Drivers don't
// plan routes, but they do execute their assigned ones (see LogisticsService).
export const LOGISTICS_MANAGE_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.WAREHOUSE_STAFF];

export const ROUTE_EXECUTE_ROLES: Role[] = [...LOGISTICS_MANAGE_ROLES, Role.DRIVER];

// Financial data (margins, P&L, expenses) is restricted to the same roles
// that already see the whole network rather than a single location.
export const FINANCE_VIEW_ROLES: Role[] = ORG_WIDE_ROLES;
// Debts by counterparty, the counterparty card and the акт сверки: the same
// people who see Финансы.
export const DEBT_VIEW_ROLES: Role[] = FINANCE_VIEW_ROLES;

export const EXPENSE_MANAGE_ROLES: Role[] = ORG_WIDE_ROLES;

// Consignment settlements — what we owe a supplier for their goods we sold,
// and paying it. Money leaving the business against a debt, so the same tier
// as expenses; deliberately NOT open to a store manager, who can already see
// the goods but has no business deciding what gets paid out.
// Written out rather than reusing HARD_DELETE_ROLES, which is declared
// further down this file — referencing it from here would be a temporal
// dead zone error at module load, not a compile error.
export const CONSIGNMENT_VIEW_ROLES: Role[] = ORG_WIDE_ROLES;
export const CONSIGNMENT_PAY_ROLES: Role[] = [Role.OWNER, Role.ADMIN];

// Bank accounts and the income/expense category catalog are org-wide
// financial configuration — same tier as expenses, not opened up to
// location-level operational roles.
export const CASH_ACCOUNT_MANAGE_ROLES: Role[] = ORG_WIDE_ROLES;
export const FINANCE_CATEGORY_MANAGE_ROLES: Role[] = ORG_WIDE_ROLES;

// Planned (not actual) fixed costs — rent, utilities, internet. Same tier as
// the category catalog they hang off: org-wide financial configuration.
// Note this deliberately needs no separate salary gate even though the
// planned break-even it feeds includes a payroll total: FINANCE_VIEW_ROLES
// and SALARY_VIEW_ROLES already resolve to the same five roles, so the
// Finance controller's existing class-level guard is exactly as tight.
export const PLANNED_FIXED_COST_MANAGE_ROLES: Role[] = FINANCE_CATEGORY_MANAGE_ROLES;

// Day-to-day cash register operations (пополнение/снятие) at a location are
// closer to a sales-floor task than network-wide finance oversight, so
// store-level roles that already handle a till are included alongside the
// org-wide ones.
export const CASH_REGISTER_MANAGE_ROLES: Role[] = [
  Role.OWNER,
  Role.ADMIN,
  Role.ACCOUNTANT,
  Role.STORE_MANAGER,
  Role.CASHIER,
  Role.SENIOR_CASHIER,
];
// A transfer between own accounts. «Помощник» is let in only for a transfer to or from a participant's
// personal account (paying a participant back) — the service checks that, not the route.
export const CASH_TRANSFER_ROLES: Role[] = [...CASH_REGISTER_MANAGE_ROLES, Role.ASSISTANT];

// Correcting a cash movement after the fact (the CashMovement ledger is
// append-only — see CashMovement's schema comment) is materially more
// sensitive than an everyday deposit/withdrawal, so it's held to the same
// bar as a hard delete, plus the accountant who actually reconciles books.
export const CASH_ADJUSTMENT_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.ACCOUNTANT];

// Recording that a supplier invoice has been paid is a financial-oversight
// action, not a receiving/warehouse one — deliberately follows
// EXPENSE_MANAGE_ROLES rather than INVOICE_MANAGE_ROLES, which governs who
// can receive goods.
export const SUPPLIER_PAYMENT_ROLES: Role[] = EXPENSE_MANAGE_ROLES;

// Roles that can schedule shifts and view attendance/KPI for their team.
// Store/production managers manage their own location; HR-wide roles see all.
export const HR_MANAGE_ROLES: Role[] = [
  Role.OWNER,
  Role.ADMIN,
  Role.REGIONAL_MANAGER,
  Role.HR_MANAGER,
  Role.STORE_MANAGER,
  Role.PRODUCTION_MANAGER,
];

// Creating/editing Employee records (name, position, location, status,
// linking a User) is day-to-day HR administration — same bar as shifts.
export const EMPLOYEE_MANAGE_ROLES: Role[] = HR_MANAGE_ROLES;

// Compensation is more sensitive than ordinary HR admin: a Store/Production
// manager can schedule their team's shifts but has no business seeing or
// setting anyone's pay rate — deliberately narrower than HR_MANAGE_ROLES.
export const SALARY_VIEW_ROLES: Role[] = [
  Role.OWNER,
  Role.ADMIN,
  Role.REGIONAL_MANAGER,
  Role.HR_MANAGER,
  Role.ACCOUNTANT,
];
export const SALARY_MANAGE_ROLES: Role[] = SALARY_VIEW_ROLES;

// Customer directory is organization-wide (a wholesale client isn't tied to
// one location), so viewing/using it follows the same people who record
// sales, plus accounting for reconciliation.
export const CUSTOMER_VIEW_ROLES: Role[] = [...SALE_CREATE_ROLES, Role.ACCOUNTANT];

export const CUSTOMER_MANAGE_ROLES: Role[] = [
  Role.OWNER,
  Role.ADMIN,
  Role.STORE_MANAGER,
  Role.ACCOUNTANT,
  Role.ASSISTANT,
];

export const PAYMENT_RECORD_ROLES: Role[] = CUSTOMER_VIEW_ROLES;

// Adding/editing locations and comparing performance across the whole
// network is an organization-structure decision, so it follows the same
// roles as finance/HR network-wide oversight rather than per-store roles.
export const LOCATION_MANAGE_ROLES: Role[] = [
  Role.OWNER,
  Role.ADMIN,
  Role.REGIONAL_MANAGER,
];

export const NETWORK_VIEW_ROLES: Role[] = ORG_WIDE_ROLES;

// Quality/write-off reporting is visible to the same roles that already
// manage a location's day-to-day operations and to org-wide oversight
// roles. Actually recording a write-off still goes through
// INVENTORY_MANAGE_ROLES.
export const QUALITY_VIEW_ROLES: Role[] = [
  Role.OWNER,
  Role.ADMIN,
  Role.REGIONAL_MANAGER,
  Role.STORE_MANAGER,
  Role.PRODUCTION_MANAGER,
  Role.ASSISTANT,
];

// Deleting a record is permanent (unlike archiving, which can always be
// undone), so it's reserved for Owner/Admin even for roles that can
// otherwise create/edit/archive the same entity type.
export const HARD_DELETE_ROLES: Role[] = [Role.OWNER, Role.ADMIN];

// «Списать сырьё за прошлые выпуски» for products released without a техкарта (owner, 09.12.2026: only
// after his yes) — the owner and the admin, never the assistant.
export const RECIPELESS_SETTLE_ROLES: Role[] = [Role.OWNER, Role.ADMIN];

// Closing a month (ТЗ §9.1: «Финансист … закрытие периода»). Reopening stays the owner's alone.
export const PERIOD_CLOSE_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.ACCOUNTANT];

// Approving an accounting policy changes what the numbers mean, so it is held
// to the same bar as a permanent delete.
export const POLICY_MANAGE_ROLES: Role[] = HARD_DELETE_ROLES;

// The audit log shows who changed prices, roles and financial settings — the
// same people who can make those changes permanently.
export const AUDIT_VIEW_ROLES: Role[] = HARD_DELETE_ROLES;

// Counting is warehouse work; approving a count changes stock value, so a
// manager of the counted location does not approve their own count.
export const STOCKTAKE_MANAGE_ROLES: Role[] = INVENTORY_MANAGE_ROLES;
export const STOCKTAKE_APPROVE_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.ACCOUNTANT];

// "Запуск финансового учёта" declares the whole company's opening financial
// position, once, ever — the most sensitive single action in the app, so it
// follows the same bar as a permanent hard delete rather than ordinary
// finance oversight.
export const FINANCE_SETUP_ROLES: Role[] = HARD_DELETE_ROLES;

// Force-deleting a product bypasses the usage check that normally blocks
// HARD_DELETE_ROLES from removing a product referenced by sales, purchase
// orders, invoices, routes, recipes or production history — it strips those
// references outright. That's a materially bigger blast radius than a normal
// hard delete (which only ever succeeds on an unused row), so it's reserved
// for Owner alone rather than reusing HARD_DELETE_ROLES.
export const PRODUCT_FORCE_DELETE_ROLES: Role[] = [Role.OWNER];

// Managing employee accounts (creating logins, assigning roles) is an
// access-control decision, so it's restricted the same way as location
// management rather than opened up to operational roles.
export const USER_MANAGE_ROLES: Role[] = [Role.OWNER, Role.ADMIN];

// Creating/editing a marketing promotion (campaign + category rules),
// generating coupon codes, and voiding one manually — administrative,
// financially-consequential configuration, same tier as customer/location
// management. Deliberately NOT the same as SALE_CREATE_ROLES: a cashier
// applies an already-issued coupon at the till (that's just selling), but
// does not get to invent a new discount campaign.
export const PROMOTION_MANAGE_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.STORE_MANAGER];

// AI-центр surfaces cross-module financial data (margin, cash balances,
// AR/AP) that isn't otherwise open to location-scoped operational roles —
// same breadth as Finance/Network/Reports, not a per-insight ACL. A
// location-scoped manager still gets the same signal today via
// Notifications (low stock, stale documents); AI-центр's cross-module
// correlation view is deliberately owner/oversight-level only for now.
export const AI_INSIGHTS_VIEW_ROLES: Role[] = ORG_WIDE_ROLES;

// Fixed assets: registering and depreciating them is bookkeeping; disposal and
// opening assets declared after go-live change the declared position, so they
// are the narrow tier.
export const FIXED_ASSET_MANAGE_ROLES: Role[] = ORG_WIDE_ROLES;
export const FIXED_ASSET_DISPOSE_ROLES: Role[] = HARD_DELETE_ROLES;

// Planning reads the books to plan the future; it needs the same eyes as finance.
export const PLANNING_VIEW_ROLES: Role[] = FINANCE_VIEW_ROLES;
export const PLANNING_MANAGE_ROLES: Role[] = ORG_WIDE_ROLES;

// General ledger (Phase 10). Viewing books is narrower than FINANCE_VIEW_ROLES:
// journal entries expose every posting, so it is the bookkeeping tier only.
// Posting manual entries / reversals / the opening balance is bookkeeping too;
// switching the ledger on and creating its system accounts changes how the
// whole organization is accounted for, so that is the narrow tier.
export const LEDGER_VIEW_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.ACCOUNTANT, Role.ASSISTANT];
export const LEDGER_MANAGE_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.ACCOUNTANT];
export const LEDGER_SETUP_ROLES: Role[] = HARD_DELETE_ROLES;

// Annulling an erroneous receipt/write-off pair takes a loss out of the books.
// That is a decision about the owner's own numbers, so the narrow tier only.
export const STOCK_VOID_ROLES: Role[] = HARD_DELETE_ROLES;

// Loyalty programme (retail customers by phone). Whoever stands at the till
// finds a customer by phone, registers a new one and records what they agreed
// to — including a withdrawal, which must never be harder to record than the
// consent was.
export const LOYALTY_TILL_ROLES: Role[] = [...SALE_CREATE_ROLES.filter((role) => role !== Role.ASSISTANT), Role.CLIENT_MANAGER];

// Browsing the whole base is a list of people's phone numbers, so it is kept
// to management rather than every cashier.
export const LOYALTY_MANAGE_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.STORE_MANAGER, Role.CLIENT_MANAGER];

// The CRM (/crm): today's follow-ups, the customer cards, groups, cake orders.
export const CRM_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.REGIONAL_MANAGER, Role.STORE_MANAGER, Role.CLIENT_MANAGER];

// Reading the base and the CRM without changing anything: «Помощник» was added on the owner's request
// (28.11.2026) so it can analyse customers. Writes stay refused twice: these lists sit only on GET routes,
// and `ASSISTANT_REFUSALS.readOnly` (/loyalty, /crm) refuses any other method for the role.
export const LOYALTY_VIEW_ROLES: Role[] = [...LOYALTY_MANAGE_ROLES, Role.ASSISTANT, Role.CRM_VIEWER];
export const CRM_VIEW_ROLES: Role[] = [...CRM_ROLES, Role.ASSISTANT, Role.CRM_VIEWER];
// Who opens the CRM screens (the assistant works through the API only).
export const CRM_SCREEN_ROLES: Role[] = [...CRM_ROLES, Role.CRM_VIEWER];
// Marking «написали» (a contact record — moves nothing): the CRM roles and the viewer.
export const CRM_CONTACT_ROLES: Role[] = [...CRM_ROLES, Role.CRM_VIEWER];

// Merging duplicates (one-way) and importing a file of customers.
export const LOYALTY_ADMIN_ROLES: Role[] = HARD_DELETE_ROLES;

// «Песочница»: creating, viewing and deleting the sandbox company. Owner only —
// it puts a whole organization into the database, and the same role is the one
// that can download all data.
export const DEMO_COMPANY_ROLES: Role[] = [Role.OWNER];

// Загрузка банковской выписки: it writes money into the books, so the people
// who answer for them.
export const BANK_IMPORT_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.ACCOUNTANT, Role.ASSISTANT];

// Choosing how common costs are shared between directions («Прибыль по направлениям»).
export const DIRECTION_ALLOCATION_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.ACCOUNTANT];
// Справочник направлений: add, rename, set the responsible person, archive.
export const DIRECTION_MANAGE_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.ACCOUNTANT];

// Кассовая смена: whoever sells at the till opens, moves cash in/out, prints X and closes with Z.
export const TILL_SHIFT_ROLES: Role[] = SALE_CREATE_ROLES.filter((role) => role !== Role.ASSISTANT);
// The shifts' history (differences per cashier) and the «смена обязательна» switch.
export const TILL_SHIFT_HISTORY_ROLES: Role[] = RECONCILIATION_ROLES;
export const TILL_SHIFT_SETTINGS_ROLES: Role[] = HARD_DELETE_ROLES;

// Setting a till PIN for an employee, and the «удаление позиции — с PIN» switch.
export const TILL_PIN_MANAGE_ROLES: Role[] = USER_MANAGE_ROLES;
