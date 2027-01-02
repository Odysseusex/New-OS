import type {
  AnswerBakerQuestionRequestDto,
  BakerQuestionDto,
  BakerQuestionStatus,
  CloseBakerQuestionRequestDto,
  CancelGiftCertificateRequestDto,
  GiftCertificateDto,
  IssueGiftCertificateRequestDto, SellGiftCertificateRequestDto, BakerHistoryDto, BakerLowStockDto, BakerStockDto, BakerStorageTakeDto, BakerStorageTakeRequestDto, BakerWriteOffProductDto, BakerSalaryInfoDto, BakerSalaryReportDto, BakerWriteOffsDayDto, CreateBakerWriteOffRequestDto, CreateNeighborSaleRequestDto, NeighborSaleDto, NeighborSalesDayDto, ShelfCountReportDto } from "@bakery-os/shared";
import type { RequisitionIssueReportDto, BakerAutoPostSettingsDto, AddShelfCountEntryRequestDto, ZeroUncountedRequestDto, ZeroUncountedResultDto, ShelfCountDto, ShelfCountStatusDto, ShelfCountSettingsDto, UpdateShelfCountSettingsRequestDto, StaffPushSubscribeRequestDto
} from "@bakery-os/shared";
import type { CutSourceResultDto, SetCutSourceRequestDto } from "@bakery-os/shared";
import type { CreateDirectionRequestDto, DirectionDto, UpdateDirectionRequestDto } from "@bakery-os/shared";
import type { CleanStartPreviewDto, CleanStartResultDto } from "@bakery-os/shared";
import type {
  BakerCatalogDto,
  BakerDayDto,
  BakerDayPostRequestDto,
  BakerDayPostResultDto,
  CreatePrintJobRequestDto,
  PendingPrintJobDto,
  PrintJobStatusDto,
  BakerDayPreviewDto,
  BakerNoteDto,
  SaveBakerNoteRequestDto,
  CreateSupplierIntakeRequestDto,
  ResolveSupplierIntakeRequestDto,
  SupplierIntakeDocumentDto,
  SupplierIntakeDto,
  SupplierIntakeMineFilter,
  PriceListDto,
} from "@bakery-os/shared";
import type {
  CashFlowMonthlyDto,
  CashFlowOperationsDto,
  CounterpartyStatementDto,
  DebtCounterpartyKind,
  DebtReportDto,
  OrganizationRequisitesDto,
  UpdateOrganizationRequisitesRequestDto,
  CreateCrmContactRequestDto,
  CrmContactDto,
  CrmMemberListDto,
  CrmMemberProfileDto,
  CrmOrderDto,
  CrmTodayDto,
  CrmChatListDto,
  MailingDto,
  MailingOverviewDto,
  MailingState,
  StartMailingRequestDto,
  CrmComebackDto,
  CrmChatOverviewDto,
  CrmChatThreadDto,
  CrmChatBroadcastDto,
  ClubChatMessageDto,
  SaveCrmOrderRequestDto,
  DemoCompanyCredentialsDto,
  DemoCompanyStatusDto,
  StockBatchRequestDto,
  StockBatchResultDto,
  ProductDayTrailDto,
  DailyReconciliationDto,
  ReconciliationHistoryItemDto,
  SaveDailyReconciliationRequestDto,
  LoyaltyTelegramStatusDto,
  SendLoyaltyTelegramResultDto,
  LoyaltyAnalyticsDto,
  LoyaltyRegistrationsDto,
  LoyaltyChurnSettings,
  AdjustLoyaltyPointsRequestDto,
  LoyaltySettingsDto,
  LoyaltyWhatsAppStatusDto,
  LoyaltyWhatsAppTemplateDto,
  LoyaltyFamilyMemberDto,
  SaveLoyaltyFamilyMemberRequestDto,
  LoyaltySummaryDto,
  UpdateLoyaltySettingsRequestDto,
  LoyaltyImportPreviewDto,
  LoyaltyImportResultDto,
  LoyaltyImportRowInput,
  LoyaltyLookupDto,
  LoyaltyMemberDetailDto,
  LoyaltyMemberDto,
  LoyaltyMemberListDto,
  MergeLoyaltyMembersRequestDto,
  RecordLoyaltyConsentRequestDto,
  RegisterLoyaltyMemberRequestDto,
  UpdateLoyaltyMemberRequestDto,
  AddEmployeeCompensationRequestDto,
  CreateStockVoidRequestDto,
  StockVoidCandidateDto,
  StockVoidDto,
  StockVoidPreviewDto,
  CreateLedgerAccountInput,
  EnableLedgerInput,
  GeneralLedgerDto,
  GlBalanceSheetDto,
  GlCashFlowDto,
  GlPnlDto,
  JournalEntryDto,
  LedgerAccountDto,
  LedgerCoverageDto,
  LedgerDiagnosticsReportDto,
  LedgerStatusDto,
  ManualJournalEntryInput,
  OpeningBalanceInput,
  OpeningBalanceProposalDto,
  PnlReconciliationDto,
  PostPendingResultDto,
  SystemAccountKey,
  TrialBalanceDto,
  UpdateLedgerAccountInput,
  AdjustStockRequestDto,
  AiExecutiveSummaryDto,
  AiInsightsResponseDto,
  AiLocationDeviationResponseDto,
  BreakEvenDto,
  CancelProductionBatchRequestDto,
  CashAccountDto,
  CashAdjustmentRequestDto,
  CategoryClassification,
  CashDepositRequestDto,
  CashMovementDto,
  CashTransferRequestDto,
  CashWithdrawalRequestDto,
  CategoryDto,
  ClockInForRequestDto,
  ClockInRequestDto,
  CostBehavior,
  CreateCashAccountRequestDto,
  CreateCategoryRequestDto,
  StandardCatalogResultDto,
  ClassificationApplyRequestDto,
  ClassificationBatchDto,
  ClassificationPreviewDto,
  ClassificationRevertRequestDto,
  ClassificationRevertResultDto,
  ClassificationRowInput,
  CreateCustomerRequestDto,
  CreateDeliveryRouteRequestDto,
  CreateEmployeeRequestDto,
  CreateExpenseRequestDto,
  CreateFinanceCategoryRequestDto,
  CreateInvoiceRequestDto,
  CreatePlannedFixedCostRequestDto,
  CreateProductRequestDto,
  CreatePurchaseOrderRequestDto,
  CreateRecipeRequestDto,
  CreateRecipeStageTypeRequestDto,
  CreateSaleRequestDto,
  CreateShiftRequestDto,
  CreateStockMovementRequestDto,
  CreateSupplierRequestDto,
  CreateUserAccountRequestDto,
  CreateVehicleRequestDto,
  CreateLocationRequestDto,
  CustomerDetailDto,
  CustomerDto,
  DashboardSummaryDto,
  DashboardFinanceDto,
  PnlByLocationDto,
  DeliveryRouteDto,
  DismissAiInsightResponseDto,
  DriverDto,
  EmployeeCompensationDto,
  EmployeeDto,
  ExpenseDto,
  FinanceCategoryDto,
  FinanceCategoryKind,
  FinanceDashboardDto,
  FinanceSetupStatusDto,
  InventoryValuationDto,
  HrKpiResponseDto,
  InvoiceDto,
  LocationComparisonDto,
  LocationDto,
  LocationOverviewDto,
  LoginResponseDto,
  NotificationDto,
  PlannedBreakEvenDto,
  PlannedFixedCostDto,
  PromotionDto,
  PromotionCouponDto,
  PromotionCouponPreviewDto,
  PromotionCouponStatus,
  PromotionReportDto,
  CreatePromotionRequestDto,
  UpdatePromotionRequestDto,
  GeneratePromotionCouponsResponseDto,
  ConsignmentBalanceDto,
  ConsignmentDetailDto,
  CreateConsignmentPaymentRequestDto,
  LocationPriceRowDto,
  LocationPriceSourceDto,
  ProductDto,
  ProductionBatchDto,
  ProductPnLDetailDto,
  ProfitAndLossDto,
  LocationNonCashAccountDto,
  BankStatementDto,
  BankStatementSummaryDto,
  PostBankLinesRequestDto,
  PostBankLinesResultDto,
  UploadBankStatementRequestDto,
  DirectionPnlDto,
  OpenCrmOrderDto,
  TillCustomOrderDto,
  TillCardShareDto,
  CashFlowDto,
  BusinessContextDto,
  BusinessContextLevel,
  BusinessContextModule,
  PurchaseOrderDto,
  QualitySummaryDto,
  RecipeBreakdownDto,
  RecipeDto,
  RecipeStageTypeDto,
  ReconcileInvoicesRequestDto,
  RecordExpensePaymentRequestDto,
  RecordPaymentRequestDto,
  RecordSupplierPaymentRequestDto,
  RegionDto,
  SaleDetailDto,
  SaleDto,
  SalesCustomerTrendDto,
  SalesDemandAnalysisDto,
  SalesReportDto,
  SalesDynamicsDto,
  ProductProfitabilityDto,
  SalesSummaryDto,
  ShiftDto,
  StockLevelDto,
  StockMovementDto,
  SupplierDto,
  TelegramLinkTokenDto,
  TelegramStatusDto,
  FiscalStatusDto,
  FiscalReceiptDto,
  FiscalReconcileResultDto,
  SaleReturnDto,
  BalanceSheetDto,
  InventoryRollForwardDto,
  MonthlyReportDto,
  AbcXyzReportDto,
  ForecastDto,
  ModelBaselineDto,
  ModelDriversDto,
  PlanFactDto,
  ReplenishmentReportDto,
  SaveScenarioRequestDto,
  ScenarioComparisonDto,
  ScenarioDto,
  SetPlanRequestDto,
  AccountingPolicyDto,
  AuditLogEntryDto,
  UpdateAccountingPolicyRequestDto,
  CreateSaleReturnRequestDto,
  DepreciationRunResultDto,
  DisposeFixedAssetRequestDto,
  FixedAssetDto,
  RegisterFixedAssetRequestDto,
  SetDepreciationTermsRequestDto,
  UnregisteredCapitalExpenseDto,
  FinancialPeriodDto,
  PeriodPreflightDto,
  PeriodSnapshotDto,
  CostCorrectionDto,
  StockTurnoverDto,
  ReceivePurchaseOrderRequestDto,
  RevisePurchaseOrderRequestDto,
  SupplierReturnRequestDto,
  DocumentHistoryEntryDto,
  RecordPurchaseOrderPaymentRequestDto,
  ReversePurchaseOrderPaymentRequestDto,
  PurchaseWorkflowDto,
  StocktakeDto,
  StocktakeLineDto,
  StocktakeSummaryDto,
  CreateStocktakeRequestDto,
  UpdateStocktakeLineRequestDto,
  TimeEntryDto,
  UpdateCashAccountRequestDto,
  UpdateCategoryRequestDto,
  UpdateCustomerRequestDto,
  UpdateEmployeeRequestDto,
  UpdateFinanceCategoryRequestDto,
  UpdateLocationRequestDto,
  UpdateProductRequestDto,
  UpdateRecipeRequestDto,
  UpdateSupplierRequestDto,
  UpdateUserAccountRequestDto,
  UpdateVehicleRequestDto,
  UserAccountDto,
  VehicleDto,
  ProductionDeviationReportDto,
  MaterialRequisitionDto,
  ProductionBatchDocumentDto,
  RecipelessReleaseGroupDto,
  RecipelessSettlePreviewDto,
  RecipelessSettleRequestDto,
  RecipelessSettleResultDto,
  ProductionReleasePreviewDto,
  ProductionReleaseRequestDto,
  ProductionReleaseResultDto,
  SaveStandingOrderRequestDto,
  StandingOrderLineDto,
  CreateStockTransferRequestDto,
  RequisitionNeedDto,
  CreateMaterialRequisitionRequestDto,
  UpdateMaterialRequisitionRequestDto,
  RecordCustomerPaymentRequestDto,
  CustomerPaymentResultDto,
  ProductionOutputReportDto,
  ProductionUnitCostTrendDto,
  ReferenceCell,
  BankKeywordRuleDto,
  CreateBankKeywordRuleRequestDto,
  BankImportProfileDto,
  TillApprovalRequestDto,
  TillApprovalDto,
  TillShiftStateDto,
  TillShiftDto,
  TillShiftDetailDto,
  TillShiftReportDto,
  OpenTillShiftRequestDto,
  TillShiftCashRequestDto,
  CloseTillShiftRequestDto,
  DirectionAllocationDto,
  ReferenceExportDto,
  ReferenceImportPreviewDto,
  ReferenceImportResultDto,
  ReferenceKind,
} from "@bakery-os/shared";

import { noteServerDate } from "./server-clock";
import { isServerDown, waitForServer } from "./server-wait";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export class ApiError extends Error {
  // HTTP status of the refused request (409 = «уже есть, заменить?» and the like).
  status?: number;
  // Our own server said so, in words (as opposed to the hosting answering in its place).
  answered?: boolean;
}

async function send<T>(path: string, options: RequestInit): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem("bakery_token") : null;

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  noteServerDate(res.headers.get("date"));

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    // The server's bare «Unauthorized» means the login has run out — say so in Russian.
    const message =
      res.status === 401 && (!body.message || body.message === "Unauthorized")
        ? "Время входа истекло. Нажмите «Обновить» и войдите снова — товары в чеке сохранятся."
        : body.message;
    const error = new ApiError(message ?? `Ошибка запроса: ${res.status}`);
    error.status = res.status;
    error.answered = !!body.message;
    throw error;
  }

  return res.json() as Promise<T>;
}

// Reads (and signing in) sit out a server that is waking up or restarting: they wait for it and ask again, instead of
// failing on every screen at once. Anything that WRITES is sent exactly once, as before — a sale must never go twice.
const READ_TIMEOUT_MS = 60_000;
const waiting = new Map<string, Promise<unknown>>();

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isRead = !options.method || options.method === "GET";
  if (!isRead && path !== "/auth/login") return send<T>(path, options);
  try {
    return await readOnce<T>(path, options);
  } catch (err) {
    if (!isServerDown(err)) throw err;
    // The same screen may ask again while the first question still waits: they share the answer.
    const shared = waiting.get(path) as Promise<T> | undefined;
    if (isRead && shared) return shared;
    const retry = waitForServer().then((back) => {
      if (!back) throw err;
      return readOnce<T>(path, options);
    });
    if (!isRead) return retry;
    waiting.set(path, retry);
    return retry.finally(() => waiting.delete(path));
  }
}

async function readOnce<T>(path: string, options: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), READ_TIMEOUT_MS);
  try {
    return await send<T>(path, { ...options, signal: controller.signal });
  } catch (err) {
    if (controller.signal.aborted) throw new ApiError("Сервер долго не отвечает. Нажмите «Обновить».");
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// A file behind the login (an <img> cannot send the token): fetched here and shown from memory.
export async function fetchApiBlob(path: string): Promise<Blob> {
  const token = typeof window !== "undefined" ? localStorage.getItem("bakery_token") : null;
  const res = await fetch(`${API_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) {
    const error = new ApiError(`Ошибка запроса: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res.blob();
}

// ДДС for one point / one account / one business direction (empty = all).
export interface CashScope {
  locationId?: string;
  accountId?: string;
  direction?: string;
}

function withQuery(path: string, params: Record<string, string | undefined>) {
  const query = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value as string)}`)
    .join("&");
  return query ? `${path}?${query}` : path;
}

export const api = {
  login: (email: string, password: string) =>
    request<LoginResponseDto>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  me: () => request<LoginResponseDto["user"]>("/auth/me"),
  // «Накладные пекарей»: the phone screen (/baker) and the operator's day.
  baker: {
    device: () => request<{ deviceToken: string }>("/auth/baker-device", { method: "POST" }),
    pinLogin: (deviceToken: string, pin: string) =>
      request<LoginResponseDto>("/auth/baker-pin", { method: "POST", body: JSON.stringify({ deviceToken, pin }) }),
    catalog: (sourceLocationId?: string) => request<BakerCatalogDto>(withQuery("/baker/catalog", { sourceLocationId })),
    day: (day?: string, sourceLocationId?: string) => request<BakerDayDto>(withQuery("/baker/day", { day, sourceLocationId })),
    note: (id: string) => request<BakerNoteDto>(`/baker/notes/${id}`),
    previous: (params: { kind?: string; customerId?: string; locationId?: string; sourceLocationId?: string }) =>
      request<{ note: BakerNoteDto | null }>(withQuery("/baker/notes/previous", params)),
    create: (dto: SaveBakerNoteRequestDto) => request<BakerNoteDto>("/baker/notes", { method: "POST", body: JSON.stringify(dto) }),
    update: (id: string, dto: SaveBakerNoteRequestDto) => request<BakerNoteDto>(`/baker/notes/${id}`, { method: "PUT", body: JSON.stringify(dto) }),
    cancel: (id: string) => request<BakerNoteDto>(`/baker/notes/${id}/cancel`, { method: "POST" }),
    preview: (day: string, sourceLocationId: string) => request<BakerDayPreviewDto>(withQuery("/baker/day/preview", { day, sourceLocationId })),
    post: (dto: BakerDayPostRequestDto) => request<BakerDayPostResultDto>("/baker/day/post", { method: "POST", body: JSON.stringify(dto) }),
    // «Проводить накладные сразу».
    saveSettings: (dto: BakerAutoPostSettingsDto) => request<BakerAutoPostSettingsDto>("/baker/settings", { method: "PUT", body: JSON.stringify(dto) }),
    // «Рейс»: bakers press «Рейс готов»; when all have, the new notes print on the door laptop.
    neighborSales: (day?: string, sourceLocationId?: string, defect?: boolean) => request<NeighborSalesDayDto>(withQuery("/baker/neighbor-sales", { day, sourceLocationId, defect: defect ? "true" : undefined })),
    history: (from: string | undefined, to: string | undefined, sourceLocationId?: string) => request<BakerHistoryDto>(withQuery("/baker/history", { from, to, sourceLocationId })),
    intake: (id: string) => request<SupplierIntakeDto>(`/baker/intakes/${id}`),
    lowStock: (sourceLocationId?: string) => request<BakerLowStockDto>(withQuery("/baker/low-stock", { sourceLocationId })),
    stock: (sourceLocationId?: string, locationId?: string) => request<BakerStockDto>(withQuery("/baker/stock", { sourceLocationId, locationId })),
    storageTake: (dto: BakerStorageTakeRequestDto) => request<BakerStorageTakeDto>("/baker/storage-take", { method: "POST", body: JSON.stringify(dto) }),
    writeOffs: (day?: string, sourceLocationId?: string) => request<BakerWriteOffsDayDto>(withQuery("/baker/write-offs", { day, sourceLocationId })),
    writeOffProducts: (sourceLocationId?: string) => request<BakerWriteOffProductDto[]>(withQuery("/baker/write-offs/products", { sourceLocationId })),
    writeOff: (dto: CreateBakerWriteOffRequestDto) => request<BakerWriteOffsDayDto>("/baker/write-offs", { method: "POST", body: JSON.stringify(dto) }),
    salaryInfo: () => request<BakerSalaryInfoDto>("/baker/salary/info"),
    salaryReport: (from: string, to: string) => request<BakerSalaryReportDto>(withQuery("/baker/salary/report", { from, to })),
    sellToNeighbor: (dto: CreateNeighborSaleRequestDto) => request<NeighborSaleDto>("/baker/neighbor-sales", { method: "POST", body: JSON.stringify(dto) }),
    pushKey: () => request<{ publicKey: string }>("/baker/push/key"),
    pushSubscribe: (dto: StaffPushSubscribeRequestDto) => request<{ subscribed: true }>("/baker/push/subscribe", { method: "POST", body: JSON.stringify(dto) }),
    pushUnsubscribe: (endpoint: string) => request<{ subscribed: false }>("/baker/push/unsubscribe", { method: "POST", body: JSON.stringify({ endpoint }) }),
    markPrinted: (noteIds: string[]) => request<{ marked: number }>("/baker/notes/print-marks", { method: "POST", body: JSON.stringify({ noteIds }) }),
    // «Печать на ноутбуке выдачи».
    sendToLaptop: (dto: CreatePrintJobRequestDto) => request<PrintJobStatusDto>("/baker/print-jobs", { method: "POST", body: JSON.stringify(dto) }),
    printJob: (id: string) => request<PrintJobStatusDto>(`/baker/print-jobs/${id}`),
    printLaptop: () => request<{ laptopSeenAt: string | null }>("/baker/print-jobs/laptop"),
    pendingPrintJobs: () => request<PendingPrintJobDto[]>("/baker/print-jobs/pending"),
    claimPrintJob: (id: string) => request<{ claimed: boolean }>(`/baker/print-jobs/${id}/claim`, { method: "POST" }),
    // «Приход от поставщика»: photographs of a supplier's накладная.
    intakes: (params: { day?: string; pending?: string }) => request<SupplierIntakeDto[]>(withQuery("/baker/intakes", params)),
    priceList: (locationId?: string) => request<PriceListDto>(withQuery("/baker/price-list", { locationId })),
    myIntakes: (before?: number, status?: SupplierIntakeMineFilter) =>
      request<SupplierIntakeDto[]>(
        withQuery("/baker/intakes/mine", { before: before !== undefined ? String(before) : undefined, status: status && status !== "all" ? status : undefined }),
      ),
    intakeDocument: (id: string) => request<{ document: SupplierIntakeDocumentDto | null }>(`/baker/intakes/${id}/document`),
    createIntake: (dto: CreateSupplierIntakeRequestDto) => request<SupplierIntakeDto>("/baker/intakes", { method: "POST", body: JSON.stringify(dto) }),
    addIntakePhoto: (id: string, dataUrl: string) =>
      request<SupplierIntakeDto>(`/baker/intakes/${id}/photos`, { method: "POST", body: JSON.stringify({ dataUrl }) }),
    sendIntake: (id: string) => request<SupplierIntakeDto>(`/baker/intakes/${id}/send`, { method: "POST" }),
    resolveIntake: (id: string, dto: ResolveSupplierIntakeRequestDto) =>
      request<SupplierIntakeDto>(`/baker/intakes/${id}/resolve`, { method: "POST", body: JSON.stringify(dto) }),
    // «Вопросы»: the phone reads its own and answers; the program's side lists, closes and cancels.
    questionsMine: () => request<{ open: BakerQuestionDto[]; answered: BakerQuestionDto[] }>("/baker/questions/mine"),
    questions: (status?: BakerQuestionStatus) => request<BakerQuestionDto[]>(withQuery("/baker/questions", { status })),
    answerQuestion: (id: string, dto: AnswerBakerQuestionRequestDto) =>
      request<BakerQuestionDto>(`/baker/questions/${id}/answer`, { method: "POST", body: JSON.stringify(dto) }),
    closeQuestion: (id: string, dto: CloseBakerQuestionRequestDto) =>
      request<BakerQuestionDto>(`/baker/questions/${id}/close`, { method: "POST", body: JSON.stringify(dto) }),
    cancelQuestion: (id: string) => request<BakerQuestionDto>(`/baker/questions/${id}/cancel`, { method: "POST" }),
  },
  tillPin: {
    login: (pin: string) => request<LoginResponseDto>("/auth/pin-login", { method: "POST", body: JSON.stringify({ pin }) }),
    // A fresh login for the till; `token` renews a login kept aside (the point's shared till login).
    refresh: (token?: string) =>
      request<{ accessToken: string }>("/auth/refresh", { method: "POST", ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}) }),
    approve: (dto: TillApprovalRequestDto) => request<TillApprovalDto>("/auth/till-approval", { method: "POST", body: JSON.stringify(dto) }),
  },
  crm: {
    today: () => request<CrmTodayDto>("/crm/today"),
    chats: () => request<CrmChatListDto>("/crm/chats"),
    chatsUnread: () => request<{ unread: number }>("/crm/chats/unread"),
    chatsOverview: () => request<CrmChatOverviewDto>("/crm/chats/overview"),
    chatThread: (memberId: string) => request<CrmChatThreadDto>(`/crm/chats/${memberId}`),
    chatReply: (memberId: string, text: string) => request<ClubChatMessageDto>(`/crm/chats/${memberId}`, { method: "POST", body: JSON.stringify({ text }) }),
    chatBroadcast: (audience: string, text: string) => request<CrmChatBroadcastDto>("/crm/chats/broadcast", { method: "POST", body: JSON.stringify({ audience, text }) }),
    mailing: () => request<MailingOverviewDto>("/crm/mailing"),
    mailingTest: (dto: StartMailingRequestDto & { phone: string }) => request<{ name: string | null; state: MailingState }>("/crm/mailing/test", { method: "POST", body: JSON.stringify(dto) }),
    mailingStart: (dto: StartMailingRequestDto) => request<MailingDto>("/crm/mailing", { method: "POST", body: JSON.stringify(dto) }),
    mailingStop: () => request<MailingDto>("/crm/mailing/stop", { method: "POST" }),
    comeback: () => request<CrmComebackDto>("/crm/comeback"),
    comebackSwitch: (enabled: boolean) => request<{ enabled: boolean }>("/crm/comeback", { method: "PUT", body: JSON.stringify({ enabled }) }),
    recordContact: (dto: CreateCrmContactRequestDto) => request<CrmContactDto>("/crm/contacts", { method: "POST", body: JSON.stringify(dto) }),
    members: (params: { q?: string; segment?: string; sort?: string; tier?: string }) => request<CrmMemberListDto>(withQuery("/crm/members", params)),
    profile: (id: string) => request<CrmMemberProfileDto>(`/crm/members/${id}`),
    orders: () => request<CrmOrderDto[]>("/crm/orders"),
    createOrder: (dto: SaveCrmOrderRequestDto) => request<CrmOrderDto>("/crm/orders", { method: "POST", body: JSON.stringify(dto) }),
    updateOrder: (id: string, dto: SaveCrmOrderRequestDto) => request<CrmOrderDto>(`/crm/orders/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
  },
  demoCompany: {
    status: () => request<DemoCompanyStatusDto>("/demo-company"),
    create: () => request<DemoCompanyCredentialsDto>("/demo-company", { method: "POST" }),
    resetPassword: () => request<DemoCompanyCredentialsDto>("/demo-company/password", { method: "POST" }),
    remove: () => request<{ deleted: true }>("/demo-company", { method: "DELETE" }),
  },

  cleanStart: {
    preview: () => request<CleanStartPreviewDto>("/clean-start/preview"),
    execute: (confirmation: string) => request<CleanStartResultDto>("/clean-start", { method: "POST", body: JSON.stringify({ confirmation }) }),
  },
  backup: {
    status: () => request<{ lastExportAt: string | null; lastExportBy: string | null }>("/backup/status"),
    // The file is built by the server while it streams; the browser keeps it as a download.
    download: async (): Promise<{ filename: string; size: number }> => {
      const token = typeof window !== "undefined" ? localStorage.getItem("bakery_token") : null;
      const res = await fetch(`${API_URL}/backup/export`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new ApiError(body.message ?? `Ошибка запроса: ${res.status}`);
      }
      const blob = await res.blob();
      // A file cut off on the way is detectable: it has no closing marker.
      const tail = await blob.slice(Math.max(0, blob.size - 40)).text();
      if (!tail.includes('"complete":true')) throw new ApiError("Файл скачался не полностью — повторите");
      // Named here: the browser may not read the server's Content-Disposition across origins.
      const filename = `aramir-data-${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Almaty" }).format(new Date())}.json`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      return { filename, size: blob.size };
    },
  },
  dashboardSummary: (locationId?: string) => request<DashboardSummaryDto>(withQuery("/dashboard/summary", { locationId })),
  dashboardFinance: (locationId?: string, directionId?: string) =>
    request<DashboardFinanceDto>(withQuery("/dashboard/finance", { locationId, directionId })),
  directions: {
    list: () => request<DirectionDto[]>("/directions"),
    create: (dto: CreateDirectionRequestDto) => request<DirectionDto>("/directions", { method: "POST", body: JSON.stringify(dto) }),
    update: (id: string, dto: UpdateDirectionRequestDto) =>
      request<DirectionDto>(`/directions/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
    remove: (id: string) => request<{ deleted: true }>(`/directions/${id}`, { method: "DELETE" }),
  },
  locations: {
    list: (includeArchived?: boolean) =>
      request<LocationDto[]>(withQuery("/locations", { includeArchived: includeArchived ? "true" : undefined })),
    overview: () => request<LocationOverviewDto[]>("/locations/overview"),
    regions: () => request<RegionDto[]>("/locations/regions"),
    comparison: (from: string, to: string) =>
      request<LocationComparisonDto[]>(withQuery("/locations/comparison", { from, to })),
    create: (dto: CreateLocationRequestDto) =>
      request<LocationDto>("/locations", { method: "POST", body: JSON.stringify(dto) }),
    update: (id: string, dto: UpdateLocationRequestDto) =>
      request<LocationDto>(`/locations/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
    archive: (id: string) => request<LocationDto>(`/locations/${id}/archive`, { method: "POST" }),
    restore: (id: string) => request<LocationDto>(`/locations/${id}/restore`, { method: "POST" }),
    remove: (id: string) => request<{ deleted: true }>(`/locations/${id}`, { method: "DELETE" }),
  },

  products: {
    customOrder: () => request<ProductDto>("/products/custom-order"),
    // `locationId` resolves each product's effectivePrice against that point
    // of sale; without it effectivePrice is just the default price.
    setPhoto: (id: string, dataUrl: string) =>
      request<ProductDto>(`/products/${id}/photo`, { method: "PUT", body: JSON.stringify({ dataUrl }) }),
    removePhoto: (id: string) => request<ProductDto>(`/products/${id}/photo`, { method: "DELETE" }),
    list: (includeArchived?: boolean, locationId?: string) =>
      request<ProductDto[]>(
        withQuery("/products", {
          includeArchived: includeArchived ? "true" : undefined,
          locationId: locationId || undefined,
        }),
      ),
    locationPrices: (locationId: string) =>
      request<LocationPriceRowDto[]>(`/products/location-prices/${locationId}`),
    setLocationPrice: (locationId: string, productId: string, price: number) =>
      request<LocationPriceRowDto>(`/products/location-prices/${locationId}/${productId}`, {
        method: "PUT",
        body: JSON.stringify({ price }),
      }),
    priceSource: (locationId: string) =>
      request<LocationPriceSourceDto>(`/products/location-prices/${locationId}/source`),
    setPriceSource: (locationId: string, sourceLocationId: string | null) =>
      request<LocationPriceSourceDto>(`/products/location-prices/${locationId}/source`, {
        method: "PUT",
        body: JSON.stringify({ sourceLocationId }),
      }),
    clearLocationPrice: (locationId: string, productId: string) =>
      request<{ cleared: true }>(`/products/location-prices/${locationId}/${productId}`, {
        method: "DELETE",
      }),
    create: (dto: CreateProductRequestDto) =>
      request<ProductDto>("/products", { method: "POST", body: JSON.stringify(dto) }),
    update: (id: string, dto: UpdateProductRequestDto) =>
      request<ProductDto>(`/products/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
    setConsignmentLocationForAll: (locationId: string | null) =>
      request<{ updated: number }>("/products/consignment-location", {
        method: "PUT",
        body: JSON.stringify({ locationId }),
      }),
    archive: (id: string) => request<ProductDto>(`/products/${id}/archive`, { method: "POST" }),
    restore: (id: string) => request<ProductDto>(`/products/${id}/restore`, { method: "POST" }),
    remove: (id: string) => request<{ deleted: true }>(`/products/${id}`, { method: "DELETE" }),
    forceRemove: (id: string) => request<{ deleted: true }>(`/products/${id}/force`, { method: "DELETE" }),
  },

  categories: {
    list: (includeArchived?: boolean) =>
      request<CategoryDto[]>(withQuery("/categories", { includeArchived: includeArchived ? "true" : undefined })),
    create: (dto: CreateCategoryRequestDto) =>
      request<CategoryDto>("/categories", { method: "POST", body: JSON.stringify(dto) }),
    update: (id: string, dto: UpdateCategoryRequestDto) =>
      request<CategoryDto>(`/categories/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
    archive: (id: string) => request<CategoryDto>(`/categories/${id}/archive`, { method: "POST" }),
    restore: (id: string) => request<CategoryDto>(`/categories/${id}/restore`, { method: "POST" }),
    remove: (id: string) => request<{ deleted: true }>(`/categories/${id}`, { method: "DELETE" }),
    standardCatalogPreview: () => request<StandardCatalogResultDto>("/categories/standard-catalog"),
    standardCatalogApply: () => request<StandardCatalogResultDto>("/categories/standard-catalog", { method: "POST" }),
  },

  classification: {
    preview: (rows: ClassificationRowInput[]) =>
      request<ClassificationPreviewDto>("/classification/preview", { method: "POST", body: JSON.stringify({ rows }) }),
    apply: (dto: ClassificationApplyRequestDto) =>
      request<ClassificationBatchDto>("/classification/apply", { method: "POST", body: JSON.stringify(dto) }),
    batches: () => request<ClassificationBatchDto[]>("/classification/batches"),
    revert: (id: string, dto: ClassificationRevertRequestDto) =>
      request<ClassificationRevertResultDto>(`/classification/batches/${id}/revert`, { method: "POST", body: JSON.stringify(dto) }),
  },

  tillShifts: {
    current: (locationId: string) => request<TillShiftStateDto>(withQuery("/till-shifts/current", { locationId })),
    open: (dto: OpenTillShiftRequestDto) => request<TillShiftDto>("/till-shifts", { method: "POST", body: JSON.stringify(dto) }),
    moveCash: (id: string, dto: TillShiftCashRequestDto) =>
      request<TillShiftReportDto>(`/till-shifts/${id}/cash`, { method: "POST", body: JSON.stringify(dto) }),
    close: (id: string, dto: CloseTillShiftRequestDto) =>
      request<TillShiftDetailDto>(`/till-shifts/${id}/close`, { method: "POST", body: JSON.stringify(dto) }),
    list: (from: string, to: string, locationId?: string) => request<TillShiftDto[]>(withQuery("/till-shifts", { from, to, locationId })),
    detail: (id: string) => request<TillShiftDetailDto>(`/till-shifts/${id}`),
    setRequired: (required: boolean) =>
      request<{ required: boolean }>("/till-shifts/required", { method: "PUT", body: JSON.stringify({ required }) }),
    setLineRemovalApproval: (required: boolean) =>
      request<{ required: boolean }>("/till-shifts/line-removal-approval", { method: "PUT", body: JSON.stringify({ required }) }),
  },

  referenceData: {
    export: (kind: ReferenceKind) => request<ReferenceExportDto>(`/reference-data/${kind}/export`),
    preview: (kind: ReferenceKind, grid: ReferenceCell[][]) =>
      request<ReferenceImportPreviewDto>(`/reference-data/${kind}/preview`, { method: "POST", body: JSON.stringify({ grid }) }),
    apply: (kind: ReferenceKind, grid: ReferenceCell[][]) =>
      request<ReferenceImportResultDto>(`/reference-data/${kind}/apply`, { method: "POST", body: JSON.stringify({ grid }) }),
  },

  distribution: {
    standingOrders: () => request<StandingOrderLineDto[]>("/distribution/standing-orders"),
    saveStandingOrder: (dto: SaveStandingOrderRequestDto) =>
      request<StandingOrderLineDto[]>("/distribution/standing-orders", { method: "PUT", body: JSON.stringify(dto) }),
  },

  inventory: {
    transfer: (dto: CreateStockTransferRequestDto) =>
      request<MaterialRequisitionDto>("/inventory/transfers", { method: "POST", body: JSON.stringify(dto) }),
    stockSettings: () => request<{ allowNegativeStock: boolean; financeStarted: boolean }>("/inventory/settings"),
    setStockSettings: (allowNegativeStock: boolean) =>
      request<{ allowNegativeStock: boolean; financeStarted: boolean }>("/inventory/settings", {
        method: "PUT",
        body: JSON.stringify({ allowNegativeStock }),
      }),
    stockLevels: (locationId?: string) =>
      request<StockLevelDto[]>(withQuery("/inventory/stock-levels", { locationId })),
    movements: (filter: { locationId?: string; productId?: string; type?: string; from?: string; to?: string } = {}) =>
      request<StockMovementDto[]>(withQuery("/inventory/movements", filter)),
    turnover: (filter: { from: string; to: string; locationId?: string }) =>
      request<StockTurnoverDto>(withQuery("/inventory/turnover", filter)),
    receive: (dto: CreateStockMovementRequestDto) =>
      request<StockMovementDto>("/inventory/receipts", {
        method: "POST",
        body: JSON.stringify(dto),
      }),
    writeOff: (dto: CreateStockMovementRequestDto) =>
      request<StockMovementDto>("/inventory/write-offs", {
        method: "POST",
        body: JSON.stringify(dto),
      }),
    // Several products in one document, all-or-nothing.
    batch: (kind: "receipts" | "write-offs" | "adjustments", dto: StockBatchRequestDto) =>
      request<StockBatchResultDto>(`/inventory/${kind}/batch`, { method: "POST", body: JSON.stringify(dto) }),
    adjust: (dto: AdjustStockRequestDto) =>
      request<StockMovementDto>("/inventory/adjustments", {
        method: "POST",
        body: JSON.stringify(dto),
      }),
    voidCandidates: (productId: string) =>
      request<StockVoidCandidateDto[]>(withQuery("/inventory/voids/candidates", { productId })),
    previewVoid: (productId: string, movementIds: string[]) =>
      request<StockVoidPreviewDto>("/inventory/voids/preview", {
        method: "POST",
        body: JSON.stringify({ productId, movementIds }),
      }),
    createVoid: (dto: CreateStockVoidRequestDto) =>
      request<StockVoidDto>("/inventory/voids", { method: "POST", body: JSON.stringify(dto) }),
    voids: (productId?: string) => request<StockVoidDto[]>(withQuery("/inventory/voids", { productId })),
  },

  // «Пересчёт» on the cashiers' phones.
  count: {
    get: () => request<ShelfCountDto>("/count"),
    addEntry: (dto: AddShelfCountEntryRequestDto) => request<{ saved: true }>("/count/entries", { method: "POST", body: JSON.stringify(dto) }),
    zeroUncounted: (dto: ZeroUncountedRequestDto) =>
      request<ZeroUncountedResultDto>("/count/zero-uncounted", { method: "POST", body: JSON.stringify(dto) }),
    send: () => request<ShelfCountDto>("/count/send", { method: "POST" }),
    report: (date?: string) => request<ShelfCountReportDto>(withQuery("/count/report", { date })),
    settings: () => request<ShelfCountSettingsDto>("/count/settings"),
    updateSettings: (dto: UpdateShelfCountSettingsRequestDto) =>
      request<ShelfCountSettingsDto>("/count/settings", { method: "PUT", body: JSON.stringify(dto) }),
  },
  reconciliation: {
    phoneCount: (locationId: string, date: string) => request<ShelfCountStatusDto>(withQuery("/reconciliation/phone-count", { locationId, date })),
    reopenPhoneCount: (locationId: string, date: string) =>
      request<ShelfCountStatusDto>("/reconciliation/phone-count/reopen", { method: "POST", body: JSON.stringify({ locationId, date }) }),
    get: (locationId: string | undefined, date: string) =>
      request<DailyReconciliationDto>(withQuery("/reconciliation", { locationId, date })),
    save: (dto: SaveDailyReconciliationRequestDto) =>
      request<DailyReconciliationDto>("/reconciliation", { method: "PUT", body: JSON.stringify(dto) }),
    history: (locationId?: string) =>
      request<ReconciliationHistoryItemDto[]>(withQuery("/reconciliation/history", { locationId })),
    productTrail: (locationId: string, date: string, productId: string) =>
      request<ProductDayTrailDto>(withQuery("/reconciliation/product-trail", { locationId, date, productId })),
    apply: (locationId: string, date: string) =>
      request<DailyReconciliationDto>("/reconciliation/apply", { method: "POST", body: JSON.stringify({ locationId, date }) }),
  },

  stocktakes: {
    list: (locationId?: string) =>
      request<StocktakeSummaryDto[]>(withQuery("/stocktakes", { locationId })),
    get: (id: string) => request<StocktakeDto>(`/stocktakes/${id}`),
    create: (dto: CreateStocktakeRequestDto) =>
      request<StocktakeDto>("/stocktakes", { method: "POST", body: JSON.stringify(dto) }),
    updateLine: (id: string, lineId: string, dto: UpdateStocktakeLineRequestDto) =>
      request<StocktakeLineDto>(`/stocktakes/${id}/lines/${lineId}`, { method: "PUT", body: JSON.stringify(dto) }),
    submit: (id: string) => request<StocktakeDto>(`/stocktakes/${id}/submit`, { method: "POST" }),
    reopen: (id: string) => request<StocktakeDto>(`/stocktakes/${id}/reopen`, { method: "POST" }),
    approve: (id: string, opts: { opening?: boolean; uncountedAsZero?: boolean } = {}) =>
      request<StocktakeDto>(`/stocktakes/${id}/approve`, { method: "POST", body: JSON.stringify(opts) }),
    cancel: (id: string, reason: string) =>
      request<StocktakeDto>(`/stocktakes/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason }) }),
  },

  quality: {
    writeOffs: (locationId?: string, from?: string, to?: string) =>
      request<StockMovementDto[]>(withQuery("/quality/write-offs", { locationId, from, to })),
    summary: (from: string, to: string, locationId?: string) =>
      request<QualitySummaryDto>(withQuery("/quality/summary", { from, to, locationId })),
  },

  notifications: {
    list: () => request<NotificationDto[]>("/notifications"),
    dismiss: (key: string) =>
      request<{ dismissed: true }>(`/notifications/${encodeURIComponent(key)}/dismiss`, { method: "POST" }),
    dismissAll: () => request<{ dismissed: true }>("/notifications/dismiss-all", { method: "POST" }),
  },

  giftCertificates: {
    list: (today = false) => request<GiftCertificateDto[]>(`/gift-certificates${today ? "?today=true" : ""}`),
    get: (id: string) => request<GiftCertificateDto>(`/gift-certificates/${id}`),
    lookup: (code: string) => request<GiftCertificateDto>(`/gift-certificates/lookup?code=${encodeURIComponent(code)}`),
    issue: (dto: IssueGiftCertificateRequestDto) => request<GiftCertificateDto>("/gift-certificates", { method: "POST", body: JSON.stringify(dto) }),
    sell: (dto: SellGiftCertificateRequestDto) => request<GiftCertificateDto>("/gift-certificates/sell", { method: "POST", body: JSON.stringify(dto) }),
    cancel: (id: string, dto: CancelGiftCertificateRequestDto) =>
      request<GiftCertificateDto>(`/gift-certificates/${id}/cancel`, { method: "POST", body: JSON.stringify(dto) }),
  },

  sales: {
    customerPayment: (dto: RecordCustomerPaymentRequestDto) =>
      request<CustomerPaymentResultDto>("/sales/customer-payments", { method: "POST", body: JSON.stringify(dto) }),
    returns: {
      list: (saleId: string) => request<SaleReturnDto[]>(`/sales/${saleId}/returns`),
      create: (saleId: string, dto: CreateSaleReturnRequestDto) =>
        request<SaleReturnDto>(`/sales/${saleId}/returns`, { method: "POST", body: JSON.stringify(dto) }),
    },
    list: (
      locationId?: string,
      limit?: number,
      offset?: number,
      from?: string,
      to?: string,
      productId?: string,
      search: { number?: string; cashierId?: string; paymentMethod?: string; minTotal?: string; maxTotal?: string } = {},
    ) =>
      request<SaleDto[]>(
        withQuery("/sales", {
          locationId,
          limit: limit ? String(limit) : undefined,
          offset: offset ? String(offset) : undefined,
          from,
          to,
          productId,
          ...search,
        }),
      ),
    openOrders: () => request<OpenCrmOrderDto[]>("/sales/open-orders"),
    tillOrders: () => request<TillCustomOrderDto[]>("/sales/till-orders"),
    tillCardShare: (locationId: string) =>
      request<TillCardShareDto>(`/sales/till-card-share?locationId=${encodeURIComponent(locationId)}`),
    handOverOrder: (id: string) => request<{ handed: true }>(`/sales/till-orders/${id}/handed`, { method: "POST" }),
    cashiers: (locationId?: string) => request<{ id: string; name: string }[]>(withQuery("/sales/cashiers", { locationId })),
    summary: (locationId?: string) =>
      request<SalesSummaryDto>(withQuery("/sales/summary", { locationId })),
    report: (from: string, to: string, locationId?: string) =>
      request<SalesReportDto>(withQuery("/sales/report", { from, to, locationId })),
    profitability: (from: string, to: string, locationId?: string, directionId?: string) =>
      request<ProductProfitabilityDto>(withQuery("/sales/profitability", { from, to, locationId, directionId })),
    dynamics: (from: string, to: string, locationId?: string) =>
      request<SalesDynamicsDto>(withQuery("/sales/dynamics", { from, to, locationId })),
    demand: (
      from: string,
      to: string,
      opts?: { locationId?: string; customerId?: string; categoryId?: string; productId?: string },
    ) =>
      request<SalesDemandAnalysisDto>(
        withQuery("/sales/demand", {
          from,
          to,
          locationId: opts?.locationId,
          customerId: opts?.customerId,
          categoryId: opts?.categoryId,
          productId: opts?.productId,
        }),
      ),
    customerTrend: (customerId: string, from: string, to: string, locationId?: string) =>
      request<SalesCustomerTrendDto>(
        withQuery("/sales/customer-trend", { customerId, from, to, locationId }),
      ),
    findOne: (id: string) => request<SaleDetailDto>(`/sales/${id}`),
    create: (dto: CreateSaleRequestDto) =>
      request<SaleDetailDto>("/sales", { method: "POST", body: JSON.stringify(dto) }),
    recordPayment: (id: string, dto: RecordPaymentRequestDto) =>
      request<SaleDetailDto>(`/sales/${id}/record-payment`, {
        method: "POST",
        body: JSON.stringify(dto),
      }),
    payments: (id: string) => request<CashMovementDto[]>(`/sales/${id}/payments`),
  },

  promotions: {
    list: (locationId?: string) => request<PromotionDto[]>(withQuery("/promotions", { locationId })),
    findOne: (id: string) => request<PromotionDto>(`/promotions/${id}`),
    create: (dto: CreatePromotionRequestDto) =>
      request<PromotionDto>("/promotions", { method: "POST", body: JSON.stringify(dto) }),
    update: (id: string, dto: UpdatePromotionRequestDto) =>
      request<PromotionDto>(`/promotions/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
    coupons: (id: string, status?: PromotionCouponStatus) =>
      request<PromotionCouponDto[]>(withQuery(`/promotions/${id}/coupons`, { status })),
    generateCoupons: (id: string, count: number) =>
      request<GeneratePromotionCouponsResponseDto>(`/promotions/${id}/coupons`, {
        method: "POST",
        body: JSON.stringify({ count }),
      }),
    voidCoupon: (id: string, couponId: string, reason?: string) =>
      request<{ voided: true }>(`/promotions/${id}/coupons/${couponId}`, {
        method: "DELETE",
        body: JSON.stringify({ reason }),
      }),
    // Preview only — never changes the coupon's status. Thrown ApiError
    // carries the exact reason a code can't be used right now.
    lookupCoupon: (code: string, locationId: string) =>
      request<PromotionCouponPreviewDto>(withQuery("/promotions/lookup-coupon", { code, locationId })),
    report: (id: string, from: string, to: string) =>
      request<PromotionReportDto>(withQuery(`/promotions/${id}/report`, { from, to })),
  },

  customers: {
    list: (includeArchived?: boolean) =>
      request<CustomerDto[]>(withQuery("/customers", { includeArchived: includeArchived ? "true" : undefined })),
    findOne: (id: string) => request<CustomerDetailDto>(`/customers/${id}`),
    create: (dto: CreateCustomerRequestDto) =>
      request<CustomerDto>("/customers", { method: "POST", body: JSON.stringify(dto) }),
    update: (id: string, dto: UpdateCustomerRequestDto) =>
      request<CustomerDto>(`/customers/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
    archive: (id: string) => request<CustomerDto>(`/customers/${id}/archive`, { method: "POST" }),
    restore: (id: string) => request<CustomerDto>(`/customers/${id}/restore`, { method: "POST" }),
    remove: (id: string) => request<{ deleted: true }>(`/customers/${id}`, { method: "DELETE" }),
  },

  // «Игра» in the customer app: which products are cards, and the game as one customer sees it.
  game: {
    config: () => request<import("@bakery-os/shared").GameConfigSetDto[]>("/game/config"),
    save: (sets: import("@bakery-os/shared").GameConfigSetDto[]) =>
      request<import("@bakery-os/shared").GameConfigSetDto[]>("/game/config", { method: "PUT", body: JSON.stringify({ sets }) }),
    previewMembers: () => request<{ id: string; name: string | null; phoneTail: string; checks: number }[]>("/game/preview/members"),
    preview: (memberId: string) => request<import("@bakery-os/shared").ClubGameDto & { memberName: string | null }>(`/game/preview/${memberId}`),
  },

  loyalty: {
    lookup: (phone: string) => request<LoyaltyLookupDto>(withQuery("/loyalty/members/lookup", { phone })),
    // The rotating QR from the customer app, as the till's scanner read it.
    card: (code: string) => request<LoyaltyLookupDto>(withQuery("/loyalty/members/card", { code })),
    list: (q?: string, status?: string) =>
      request<LoyaltyMemberListDto>(withQuery("/loyalty/members", { q, status })),
    findOne: (id: string) => request<LoyaltyMemberDetailDto>(`/loyalty/members/${id}`),
    register: (dto: RegisterLoyaltyMemberRequestDto) =>
      request<LoyaltyMemberDto>("/loyalty/members", { method: "POST", body: JSON.stringify(dto) }),
    update: (id: string, dto: UpdateLoyaltyMemberRequestDto) =>
      request<LoyaltyMemberDto>(`/loyalty/members/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
    recordConsent: (id: string, dto: RecordLoyaltyConsentRequestDto) =>
      request<LoyaltyMemberDto>(`/loyalty/members/${id}/consents`, { method: "POST", body: JSON.stringify(dto) }),
    merge: (dto: MergeLoyaltyMembersRequestDto) =>
      request<LoyaltyMemberDetailDto>("/loyalty/members/merge", { method: "POST", body: JSON.stringify(dto) }),
    previewImport: (rows: LoyaltyImportRowInput[]) =>
      request<LoyaltyImportPreviewDto>("/loyalty/members/import/preview", { method: "POST", body: JSON.stringify({ rows }) }),
    registrations: (from: string, to: string) => request<LoyaltyRegistrationsDto>(withQuery("/loyalty/registrations", { from, to })),
    analytics: (from: string, to: string, churn: LoyaltyChurnSettings) =>
      request<LoyaltyAnalyticsDto>(
        withQuery("/loyalty/analytics", {
          from,
          to,
          minVisits: String(churn.minVisits),
          windowDays: String(churn.windowDays),
          inactiveDays: String(churn.inactiveDays),
        }),
      ),
    telegramStatus: () => request<LoyaltyTelegramStatusDto>("/loyalty/telegram/status"),
    whatsappStatus: () => request<LoyaltyWhatsAppStatusDto>("/loyalty/whatsapp/status"),
    whatsappSubmitTemplates: () => request<LoyaltyWhatsAppTemplateDto[]>("/loyalty/whatsapp/templates", { method: "POST" }),
    telegramSend: (memberIds: string[], text: string) =>
      request<SendLoyaltyTelegramResultDto>("/loyalty/telegram/send", { method: "POST", body: JSON.stringify({ memberIds, text }) }),
    addFamily: (memberId: string, dto: SaveLoyaltyFamilyMemberRequestDto) =>
      request<LoyaltyFamilyMemberDto>(`/loyalty/members/${memberId}/family`, { method: "POST", body: JSON.stringify(dto) }),
    updateFamily: (familyId: string, dto: SaveLoyaltyFamilyMemberRequestDto) =>
      request<LoyaltyFamilyMemberDto>(`/loyalty/members/family/${familyId}`, { method: "PATCH", body: JSON.stringify(dto) }),
    removeFamily: (familyId: string) => request<{ removed: true }>(`/loyalty/members/family/${familyId}`, { method: "DELETE" }),
    settings: () => request<LoyaltySettingsDto>("/loyalty/settings"),
    updateSettings: (dto: UpdateLoyaltySettingsRequestDto) =>
      request<LoyaltySettingsDto>("/loyalty/settings", { method: "PATCH", body: JSON.stringify(dto) }),
    summary: (from: string, to: string) => request<LoyaltySummaryDto>(withQuery("/loyalty/summary", { from, to })),
    activateWelcomeBonusBulk: (dto: { memberIds?: string[]; all?: boolean; afterId?: string }) =>
      request<{ given: number; skipped: number; points: number; nextAfterId: string | null }>("/loyalty/members/welcome-bonus/bulk", { method: "POST", body: JSON.stringify(dto) }),
    activateWelcomeBonus: (id: string, approvalToken?: string) =>
      request<{ points: number }>(`/loyalty/members/${id}/points/welcome`, { method: "POST", body: JSON.stringify({ approvalToken }) }),
    adjustPoints: (id: string, dto: AdjustLoyaltyPointsRequestDto) =>
      request<{ balance: number }>(`/loyalty/members/${id}/points/adjust`, { method: "POST", body: JSON.stringify(dto) }),
    applyImport: (rows: LoyaltyImportRowInput[], note: string) =>
      request<LoyaltyImportResultDto>("/loyalty/members/import/apply", { method: "POST", body: JSON.stringify({ rows, note }) }),
  },

  recipes: {
    list: (includeArchived?: boolean) =>
      request<RecipeDto[]>(withQuery("/recipes", { includeArchived: includeArchived ? "true" : undefined })),
    create: (dto: CreateRecipeRequestDto) =>
      request<RecipeDto>("/recipes", { method: "POST", body: JSON.stringify(dto) }),
    update: (id: string, dto: UpdateRecipeRequestDto) =>
      request<RecipeDto>(`/recipes/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
    archive: (id: string) => request<RecipeDto>(`/recipes/${id}/archive`, { method: "POST" }),
    restore: (id: string) => request<RecipeDto>(`/recipes/${id}/restore`, { method: "POST" }),
    remove: (id: string) => request<{ deleted: true }>(`/recipes/${id}`, { method: "DELETE" }),
    breakdown: (id: string) => request<RecipeBreakdownDto>(`/recipes/${id}/breakdown`),
    // «Нарезается из товара» on the product card (half a cake cut from a whole one).
    setCutSource: (productId: string, dto: SetCutSourceRequestDto) =>
      request<CutSourceResultDto>(`/recipes/cut-source/${productId}`, { method: "PUT", body: JSON.stringify(dto) }),
  },

  recipeStageTypes: {
    list: () => request<RecipeStageTypeDto[]>("/recipe-stage-types"),
    create: (dto: CreateRecipeStageTypeRequestDto) =>
      request<RecipeStageTypeDto>("/recipe-stage-types", { method: "POST", body: JSON.stringify(dto) }),
  },

  production: {
    batches: (locationId?: string) =>
      request<ProductionBatchDto[]>(withQuery("/production/batches", { locationId })),
    deleteBatch: (id: string) =>
      request<{ deleted: true }>(`/production/batches/${id}`, { method: "DELETE" }),
    previewRelease: (dto: ProductionReleaseRequestDto) =>
      request<ProductionReleasePreviewDto>("/production/batches/release/preview", { method: "POST", body: JSON.stringify(dto) }),
    release: (dto: ProductionReleaseRequestDto) =>
      request<ProductionReleaseResultDto>("/production/batches/release", { method: "POST", body: JSON.stringify(dto) }),
    cancelBatch: (id: string, dto: CancelProductionBatchRequestDto = {}) =>
      request<ProductionBatchDto>(`/production/batches/${id}/cancel`, {
        method: "POST",
        body: JSON.stringify(dto),
      }),
    batchDocument: (id: string) => request<ProductionBatchDocumentDto>(`/production/batches/${id}/document`),
    deviations: (params: { from: string; to: string; locationId?: string }) =>
      request<ProductionDeviationReportDto>(withQuery("/production/batches/deviations", params)),
    output: (params: { from: string; to: string; locationId?: string }) =>
      request<ProductionOutputReportDto>(withQuery("/production/batches/output", params)),
    unitCostTrend: (params: { productId: string; months?: number; locationId?: string }) =>
      request<ProductionUnitCostTrendDto>(withQuery("/production/batches/unit-cost-trend", { ...params, months: params.months ? String(params.months) : undefined })),
  },

  recipeless: {
    list: () => request<RecipelessReleaseGroupDto[]>("/production/recipeless"),
    preview: (productId: string, locationId: string) =>
      request<RecipelessSettlePreviewDto>(withQuery("/production/recipeless/preview", { productId, locationId })),
    settle: (dto: RecipelessSettleRequestDto) =>
      request<RecipelessSettleResultDto>("/production/recipeless/settle", { method: "POST", body: JSON.stringify(dto) }),
  },

  requisitions: {
    list: (params: { from?: string; to?: string } = {}) => request<MaterialRequisitionDto[]>(withQuery("/production/requisitions", params)),
    get: (id: string) => request<MaterialRequisitionDto>(`/production/requisitions/${id}`),
    issueReport: (locationId: string, from: string, to: string) =>
      request<RequisitionIssueReportDto>(withQuery("/production/requisitions/issue-report", { locationId, from, to })),
    need: (params: { fromLocationId: string; toLocationId: string; date: string; batchIds?: string[] }) =>
      request<RequisitionNeedDto>(
        withQuery("/production/requisitions/need", {
          fromLocationId: params.fromLocationId,
          toLocationId: params.toLocationId,
          date: params.date,
          batchIds: params.batchIds?.join(","),
        }),
      ),
    create: (dto: CreateMaterialRequisitionRequestDto) =>
      request<MaterialRequisitionDto>("/production/requisitions", { method: "POST", body: JSON.stringify(dto) }),
    update: (id: string, dto: UpdateMaterialRequisitionRequestDto) =>
      request<MaterialRequisitionDto>(`/production/requisitions/${id}`, { method: "PUT", body: JSON.stringify(dto) }),
    post: (id: string) => request<MaterialRequisitionDto>(`/production/requisitions/${id}/post`, { method: "POST" }),
    remove: (id: string) => request<{ deleted: true }>(`/production/requisitions/${id}`, { method: "DELETE" }),
  },

  bankStatements: {
    list: () => request<BankStatementSummaryDto[]>("/bank-statements"),
    get: (id: string) => request<BankStatementDto>(`/bank-statements/${id}`),
    upload: (dto: UploadBankStatementRequestDto) =>
      request<BankStatementDto>("/bank-statements", { method: "POST", body: JSON.stringify(dto) }),
    post: (id: string, dto: PostBankLinesRequestDto) =>
      request<PostBankLinesResultDto>(`/bank-statements/${id}/post`, { method: "POST", body: JSON.stringify(dto) }),
    remove: (id: string) => request<{ deleted: true }>(`/bank-statements/${id}`, { method: "DELETE" }),
    keywordRules: () => request<BankKeywordRuleDto[]>("/bank-statements/keyword-rules"),
    addKeywordRule: (dto: CreateBankKeywordRuleRequestDto) =>
      request<BankKeywordRuleDto[]>("/bank-statements/keyword-rules", { method: "POST", body: JSON.stringify(dto) }),
    removeKeywordRule: (id: string) => request<BankKeywordRuleDto[]>(`/bank-statements/keyword-rules/${id}`, { method: "DELETE" }),
    profiles: () => request<BankImportProfileDto[]>("/bank-statements/profiles"),
    saveProfile: (dto: BankImportProfileDto) =>
      request<BankImportProfileDto[]>("/bank-statements/profiles", { method: "PUT", body: JSON.stringify(dto) }),
  },
  suppliers: {
    list: (includeArchived?: boolean) =>
      request<SupplierDto[]>(withQuery("/suppliers", { includeArchived: includeArchived ? "true" : undefined })),
    create: (dto: CreateSupplierRequestDto) =>
      request<SupplierDto>("/suppliers", { method: "POST", body: JSON.stringify(dto) }),
    update: (id: string, dto: UpdateSupplierRequestDto) =>
      request<SupplierDto>(`/suppliers/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
    archive: (id: string) => request<SupplierDto>(`/suppliers/${id}/archive`, { method: "POST" }),
    restore: (id: string) => request<SupplierDto>(`/suppliers/${id}/restore`, { method: "POST" }),
    remove: (id: string) => request<{ deleted: true }>(`/suppliers/${id}`, { method: "DELETE" }),
  },

  policy: {
    get: () => request<AccountingPolicyDto>("/finance/policy"),
    update: (dto: UpdateAccountingPolicyRequestDto) =>
      request<AccountingPolicyDto>("/finance/policy", { method: "PUT", body: JSON.stringify(dto) }),
  },

  audit: {
    list: (q: { entityType?: string; action?: string; limit?: number; offset?: number }) =>
      request<AuditLogEntryDto[]>(
        withQuery("/audit", {
          entityType: q.entityType,
          action: q.action,
          limit: q.limit === undefined ? undefined : String(q.limit),
          offset: q.offset === undefined ? undefined : String(q.offset),
        }),
      ),
  },

  planning: {
    abcXyz: (from?: string, to?: string) => request<AbcXyzReportDto>(withQuery("/planning/abc-xyz", { from, to })),
    replenishment: (p: { leadTimeDays?: number; safetyDays?: number; reviewDays?: number; lookbackDays?: number }) =>
      request<ReplenishmentReportDto>(
        withQuery("/planning/replenishment", {
          leadTimeDays: p.leadTimeDays === undefined ? undefined : String(p.leadTimeDays),
          safetyDays: p.safetyDays === undefined ? undefined : String(p.safetyDays),
          reviewDays: p.reviewDays === undefined ? undefined : String(p.reviewDays),
          lookbackDays: p.lookbackDays === undefined ? undefined : String(p.lookbackDays),
        }),
      ),
    planFact: (year: number, month: number) =>
      request<PlanFactDto>(withQuery("/planning/plan-fact", { year: String(year), month: String(month) })),
    setPlan: (dto: SetPlanRequestDto) => request<PlanFactDto>("/planning/plan", { method: "PUT", body: JSON.stringify(dto) }),
    baseline: (months?: number) =>
      request<ModelBaselineDto>(withQuery("/planning/model/baseline", { months: months === undefined ? undefined : String(months) })),
    run: (drivers: ModelDriversDto, baselineMonths?: number) =>
      request<ForecastDto>("/planning/model/run", { method: "POST", body: JSON.stringify({ drivers, baselineMonths }) }),
    scenarios: () => request<ScenarioDto[]>("/planning/model/scenarios"),
    saveScenario: (dto: SaveScenarioRequestDto, id?: string) =>
      request<ScenarioDto>(id ? `/planning/model/scenarios/${id}` : "/planning/model/scenarios", {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(dto),
      }),
    deleteScenario: (id: string) => request<{ deleted: true }>(`/planning/model/scenarios/${id}`, { method: "DELETE" }),
    compare: (scenarioIds: string[]) =>
      request<ScenarioComparisonDto>("/planning/model/compare", { method: "POST", body: JSON.stringify({ scenarioIds }) }),
  },

  fixedAssets: {
    list: () => request<FixedAssetDto[]>("/fixed-assets"),
    unregistered: () => request<UnregisteredCapitalExpenseDto[]>("/fixed-assets/unregistered-capital-expenses"),
    register: (dto: RegisterFixedAssetRequestDto) =>
      request<FixedAssetDto>("/fixed-assets", { method: "POST", body: JSON.stringify(dto) }),
    setTerms: (id: string, dto: SetDepreciationTermsRequestDto) =>
      request<FixedAssetDto>(`/fixed-assets/${id}/terms`, { method: "PUT", body: JSON.stringify(dto) }),
    runDepreciation: (year: number, month: number) =>
      request<DepreciationRunResultDto>("/fixed-assets/depreciation/run", {
        method: "POST",
        body: JSON.stringify({ year, month }),
      }),
    dispose: (id: string, dto: DisposeFixedAssetRequestDto) =>
      request<FixedAssetDto>(`/fixed-assets/${id}/dispose`, { method: "POST", body: JSON.stringify(dto) }),
  },

  ledger: {
    status: () => request<LedgerStatusDto>("/ledger/status"),
    initSystemAccounts: () => request<{ created: SystemAccountKey[] }>("/ledger/system-accounts", { method: "POST" }),
    enable: (dto: EnableLedgerInput) => request<LedgerStatusDto>("/ledger/enable", { method: "POST", body: JSON.stringify(dto) }),
    accounts: () => request<LedgerAccountDto[]>("/ledger/accounts"),
    createAccount: (dto: CreateLedgerAccountInput) =>
      request<LedgerAccountDto>("/ledger/accounts", { method: "POST", body: JSON.stringify(dto) }),
    updateAccount: (id: string, dto: UpdateLedgerAccountInput) =>
      request<LedgerAccountDto>(`/ledger/accounts/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
    accountLedger: (id: string, from?: string, to?: string) =>
      request<GeneralLedgerDto>(withQuery(`/ledger/accounts/${id}/ledger`, { from, to })),
    entries: (params: { from?: string; to?: string; accountId?: string; kind?: string; limit?: number; offset?: number } = {}) =>
      request<JournalEntryDto[]>(
        withQuery("/ledger/entries", {
          from: params.from,
          to: params.to,
          accountId: params.accountId,
          kind: params.kind,
          limit: params.limit !== undefined ? String(params.limit) : undefined,
          offset: params.offset !== undefined ? String(params.offset) : undefined,
        }),
      ),
    postManual: (dto: ManualJournalEntryInput) =>
      request<JournalEntryDto>("/ledger/entries", { method: "POST", body: JSON.stringify(dto) }),
    reverse: (id: string, reason: string) =>
      request<JournalEntryDto>(`/ledger/entries/${id}/reverse`, { method: "POST", body: JSON.stringify({ reason }) }),
    trace: (sourceType: string, sourceId: string) =>
      request<JournalEntryDto[]>(`/ledger/trace/${encodeURIComponent(sourceType)}/${encodeURIComponent(sourceId)}`),
    openingProposal: () => request<OpeningBalanceProposalDto>("/ledger/opening/proposal"),
    postOpening: (dto: OpeningBalanceInput) =>
      request<JournalEntryDto>("/ledger/opening", { method: "POST", body: JSON.stringify(dto) }),
    postPending: () => request<PostPendingResultDto>("/ledger/post-pending", { method: "POST" }),
    trialBalance: (from?: string, to?: string) => request<TrialBalanceDto>(withQuery("/ledger/trial-balance", { from, to })),
    pnl: (from: string, to: string) => request<GlPnlDto>(withQuery("/ledger/reports/pnl", { from, to })),
    balance: (asOf?: string) => request<GlBalanceSheetDto>(withQuery("/ledger/reports/balance", { asOf })),
    cashFlow: (from: string, to: string) => request<GlCashFlowDto>(withQuery("/ledger/reports/cash-flow", { from, to })),
    pnlReconciliation: (from: string, to: string) =>
      request<PnlReconciliationDto>(withQuery("/ledger/reports/pnl-reconciliation", { from, to })),
    diagnostics: () => request<LedgerDiagnosticsReportDto>("/ledger/diagnostics"),
    coverage: () => request<LedgerCoverageDto>("/ledger/coverage"),
  },

  periods: {
    list: () => request<FinancialPeriodDto[]>("/finance/periods"),
    preflight: (year: number, month: number) =>
      request<PeriodPreflightDto>(`/finance/periods/${year}/${month}/preflight`),
    snapshot: (year: number, month: number, version?: number) =>
      request<PeriodSnapshotDto>(withQuery(`/finance/periods/${year}/${month}/snapshot`, { version: version ? String(version) : undefined })),
    snapshots: (year: number, month: number) =>
      request<PeriodSnapshotDto[]>(`/finance/periods/${year}/${month}/snapshots`),
    costCorrection: (year: number, month: number) =>
      request<CostCorrectionDto>(`/finance/periods/${year}/${month}/cost-correction`),
    close: (year: number, month: number) =>
      request<PeriodSnapshotDto>(`/finance/periods/${year}/${month}/close`, { method: "POST" }),
    reopen: (year: number, month: number, reason: string) =>
      request<FinancialPeriodDto>(`/finance/periods/${year}/${month}/reopen`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      }),
  },

  procurement: {
    orders: (locationId?: string) =>
      request<PurchaseOrderDto[]>(withQuery("/procurement/orders", { locationId })),
    order: (id: string) => request<PurchaseOrderDto>(`/procurement/orders/${id}`),
    createOrder: (dto: CreatePurchaseOrderRequestDto) =>
      request<PurchaseOrderDto>("/procurement/orders", {
        method: "POST",
        body: JSON.stringify(dto),
      }),
    receiveOrder: (id: string, dto?: ReceivePurchaseOrderRequestDto) =>
      request<PurchaseOrderDto>(`/procurement/orders/${id}/receive`, {
        method: "POST",
        body: JSON.stringify(dto ?? {}),
      }),
    payOrder: (id: string, dto: RecordPurchaseOrderPaymentRequestDto) =>
      request<PurchaseOrderDto>(`/procurement/orders/${id}/payments`, { method: "POST", body: JSON.stringify(dto) }),
    reversePayment: (id: string, paymentId: string, dto: ReversePurchaseOrderPaymentRequestDto) =>
      request<PurchaseOrderDto>(`/procurement/orders/${id}/payments/${paymentId}/reverse`, {
        method: "POST",
        body: JSON.stringify(dto),
      }),
    workflow: () => request<PurchaseWorkflowDto>("/procurement/workflow"),
    activateWorkflow: () => request<PurchaseWorkflowDto>("/procurement/workflow/activate", { method: "POST" }),
    cancelOrder: (id: string) =>
      request<PurchaseOrderDto>(`/procurement/orders/${id}/cancel`, { method: "POST" }),
    reviseOrder: (id: string, dto: RevisePurchaseOrderRequestDto) =>
      request<PurchaseOrderDto>(`/procurement/orders/${id}/revise`, { method: "POST", body: JSON.stringify(dto) }),
    orderHistory: (id: string) => request<DocumentHistoryEntryDto[]>(`/procurement/orders/${id}/history`),
    returnToSupplier: (id: string, dto: SupplierReturnRequestDto) =>
      request<PurchaseOrderDto>(`/procurement/orders/${id}/supplier-return`, { method: "POST", body: JSON.stringify(dto) }),
  },

  debts: {
    receivables: (asOf?: string) => request<DebtReportDto>(withQuery("/debts/receivables", { asOf })),
    payables: (asOf?: string) => request<DebtReportDto>(withQuery("/debts/payables", { asOf })),
    statement: (q: { kind: DebtCounterpartyKind; id: string; from?: string; to?: string }) =>
      request<CounterpartyStatementDto>(withQuery("/debts/statement", q)),
  },

  organization: {
    requisites: () => request<OrganizationRequisitesDto>("/organization/requisites"),
    updateRequisites: (dto: UpdateOrganizationRequisitesRequestDto) =>
      request<OrganizationRequisitesDto>("/organization/requisites", { method: "PATCH", body: JSON.stringify(dto) }),
  },

  invoices: {
    list: (locationId?: string) => request<InvoiceDto[]>(withQuery("/invoices", { locationId })),
    create: (dto: CreateInvoiceRequestDto) =>
      request<InvoiceDto>("/invoices", { method: "POST", body: JSON.stringify(dto) }),
    confirm: (id: string) => request<InvoiceDto>(`/invoices/${id}/confirm`, { method: "POST" }),
    cancel: (id: string) => request<InvoiceDto>(`/invoices/${id}/cancel`, { method: "POST" }),
    recordPayment: (id: string, dto: RecordSupplierPaymentRequestDto) =>
      request<InvoiceDto>(`/invoices/${id}/payments`, { method: "POST", body: JSON.stringify(dto) }),
  },

  vehicles: {
    list: (includeArchived?: boolean) =>
      request<VehicleDto[]>(withQuery("/vehicles", { includeArchived: includeArchived ? "true" : undefined })),
    create: (dto: CreateVehicleRequestDto) =>
      request<VehicleDto>("/vehicles", { method: "POST", body: JSON.stringify(dto) }),
    update: (id: string, dto: UpdateVehicleRequestDto) =>
      request<VehicleDto>(`/vehicles/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
    archive: (id: string) => request<VehicleDto>(`/vehicles/${id}/archive`, { method: "POST" }),
    restore: (id: string) => request<VehicleDto>(`/vehicles/${id}/restore`, { method: "POST" }),
    remove: (id: string) => request<{ deleted: true }>(`/vehicles/${id}`, { method: "DELETE" }),
  },

  logistics: {
    routes: () => request<DeliveryRouteDto[]>("/logistics/routes"),
    drivers: () => request<DriverDto[]>("/logistics/drivers"),
    createRoute: (dto: CreateDeliveryRouteRequestDto) =>
      request<DeliveryRouteDto>("/logistics/routes", { method: "POST", body: JSON.stringify(dto) }),
    deliverStop: (routeId: string, stopId: string) =>
      request<DeliveryRouteDto>(`/logistics/routes/${routeId}/stops/${stopId}/deliver`, {
        method: "POST",
      }),
    cancelRoute: (routeId: string) =>
      request<DeliveryRouteDto>(`/logistics/routes/${routeId}/cancel`, { method: "POST" }),
  },

  users: {
    // «Помощник»: a new key (shown once; the earlier one stops working) or, with revoke, none.
    assistantKey: (id: string, revoke = false) =>
      request<{ key: string | null; expiresAt: string | null }>(`/users/${id}/assistant-key`, { method: "POST", body: JSON.stringify({ revoke }) }),
    setPin: (id: string, pin: string | null) => request<UserAccountDto>(`/users/${id}/pin`, { method: "PUT", body: JSON.stringify({ pin }) }),
    list: (includeArchived?: boolean) =>
      request<UserAccountDto[]>(withQuery("/users", { includeArchived: includeArchived ? "true" : undefined })),
    create: (dto: CreateUserAccountRequestDto) =>
      request<UserAccountDto>("/users", { method: "POST", body: JSON.stringify(dto) }),
    update: (id: string, dto: UpdateUserAccountRequestDto) =>
      request<UserAccountDto>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
    archive: (id: string) => request<UserAccountDto>(`/users/${id}/archive`, { method: "POST" }),
    restore: (id: string) => request<UserAccountDto>(`/users/${id}/restore`, { method: "POST" }),
  },

  finance: {
    dashboard: (from?: string, to?: string) =>
      request<FinanceDashboardDto>(withQuery("/finance/dashboard", { from, to })),
    inventoryValuation: () => request<InventoryValuationDto>("/finance/inventory-valuation"),
    pnl: (from: string, to: string, locationId?: string) =>
      request<ProfitAndLossDto>(withQuery("/finance/pnl", { from, to, locationId })),
    pnlLocations: (from: string, to: string) => request<PnlByLocationDto>(withQuery("/finance/pnl/locations", { from, to })),
    pnlDirections: (from: string, to: string, locationId?: string) =>
      request<DirectionPnlDto>(withQuery("/finance/pnl/directions", { from, to, locationId })),
    setDirectionAllocation: (dto: DirectionAllocationDto) =>
      request<DirectionAllocationDto>("/finance/pnl/directions/allocation", { method: "PUT", body: JSON.stringify(dto) }),
    productPnl: (productId: string, from: string, to: string, locationId?: string) =>
      request<ProductPnLDetailDto>(withQuery("/finance/pnl/product", { productId, from, to, locationId })),
    balance: (asOf?: string) => request<BalanceSheetDto>(withQuery("/finance/balance", { asOf })),
    inventoryRollForward: (from: string, to: string) =>
      request<InventoryRollForwardDto>(withQuery("/finance/inventory-rollforward", { from, to })),
    monthlyReport: (year: number, month: number) =>
      request<MonthlyReportDto>(withQuery("/finance/monthly-report", { year: String(year), month: String(month) })),
    cashFlow: (from: string, to: string, scope: CashScope = {}) =>
      request<CashFlowDto>(withQuery("/finance/cash-flow", { from, to, ...scope })),
    cashFlowMonthly: (fromMonth: string, toMonth: string, scope: CashScope = {}) =>
      request<CashFlowMonthlyDto>(withQuery("/finance/cash-flow/monthly", { fromMonth, toMonth, ...scope })),
    cashFlowOperations: (q: { section: string; label: string; fromMonth: string; toMonth: string } & CashScope) =>
      request<CashFlowOperationsDto>(withQuery("/finance/cash-flow/operations", { ...q })),
    cashFlowByDate: (granularity: "week" | "day", fromDate: string, toDate: string, scope: CashScope = {}) =>
      request<CashFlowMonthlyDto>(withQuery("/finance/cash-flow/by-date", { granularity, fromDate, toDate, ...scope })),
    cashFlowOperationsByDate: (q: { section: string; label: string; fromDate: string; toDate: string } & CashScope) =>
      request<CashFlowOperationsDto>(withQuery("/finance/cash-flow/operations-by-date", { ...q })),
    breakEven: (from: string, to: string, locationId?: string) =>
      request<BreakEvenDto>(withQuery("/finance/break-even", { from, to, locationId })),
    plannedBreakEven: (from: string, to: string, locationId?: string) =>
      request<PlannedBreakEvenDto>(withQuery("/finance/break-even/planned", { from, to, locationId })),
    plannedFixedCosts: {
      list: (includeHistory?: boolean) =>
        request<PlannedFixedCostDto[]>(
          withQuery("/finance/planned-fixed-costs", { includeHistory: includeHistory ? "true" : undefined }),
        ),
      create: (dto: CreatePlannedFixedCostRequestDto) =>
        request<PlannedFixedCostDto>("/finance/planned-fixed-costs", {
          method: "POST",
          body: JSON.stringify(dto),
        }),
      close: (id: string) =>
        request<PlannedFixedCostDto>(`/finance/planned-fixed-costs/${id}/close`, { method: "POST" }),
    },
    expenses: (locationId?: string) =>
      request<ExpenseDto[]>(withQuery("/finance/expenses", { locationId })),
    createExpense: (dto: CreateExpenseRequestDto) =>
      request<ExpenseDto>("/finance/expenses", { method: "POST", body: JSON.stringify(dto) }),
    confirmExpense: (id: string) => request<ExpenseDto>(`/finance/expenses/${id}/confirm`, { method: "POST" }),
    cancelExpense: (id: string) => request<ExpenseDto>(`/finance/expenses/${id}/cancel`, { method: "POST" }),
    recordExpensePayment: (id: string, dto: RecordExpensePaymentRequestDto) =>
      request<ExpenseDto>(`/finance/expenses/${id}/payments`, { method: "POST", body: JSON.stringify(dto) }),
    accounts: {
      list: (includeArchived?: boolean) =>
        request<CashAccountDto[]>(withQuery("/finance/accounts", { includeArchived: includeArchived ? "true" : undefined })),
      create: (dto: CreateCashAccountRequestDto) =>
        request<CashAccountDto>("/finance/accounts", { method: "POST", body: JSON.stringify(dto) }),
      update: (id: string, dto: UpdateCashAccountRequestDto) =>
        request<CashAccountDto>(`/finance/accounts/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
      setDefault: (id: string) => request<CashAccountDto>(`/finance/accounts/${id}/set-default`, { method: "POST" }),
      nonCash: () => request<LocationNonCashAccountDto[]>("/finance/accounts/non-cash"),
      setNonCash: (locationId: string, accountId: string | null) =>
        request<LocationNonCashAccountDto[]>(`/finance/accounts/non-cash/${locationId}`, { method: "PUT", body: JSON.stringify({ accountId }) }),
      archive: (id: string) => request<CashAccountDto>(`/finance/accounts/${id}/archive`, { method: "POST" }),
      restore: (id: string) => request<CashAccountDto>(`/finance/accounts/${id}/restore`, { method: "POST" }),
    },
    categories: {
      list: (kind?: FinanceCategoryKind, includeArchived?: boolean) =>
        request<FinanceCategoryDto[]>(
          withQuery("/finance/categories", { kind, includeArchived: includeArchived ? "true" : undefined }),
        ),
      create: (dto: CreateFinanceCategoryRequestDto) =>
        request<FinanceCategoryDto>("/finance/categories", { method: "POST", body: JSON.stringify(dto) }),
      update: (id: string, dto: UpdateFinanceCategoryRequestDto) =>
        request<FinanceCategoryDto>(`/finance/categories/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
      archive: (id: string) => request<FinanceCategoryDto>(`/finance/categories/${id}/archive`, { method: "POST" }),
      restore: (id: string) => request<FinanceCategoryDto>(`/finance/categories/${id}/restore`, { method: "POST" }),
      remove: (id: string) => request<{ deleted: true }>(`/finance/categories/${id}`, { method: "DELETE" }),
      setClassification: (id: string, dto: CategoryClassification & { reason?: string }) =>
        request<FinanceCategoryDto>(`/finance/categories/${id}/classification`, {
          method: "PATCH",
          body: JSON.stringify(dto),
        }),
      setCostBehavior: (id: string, costBehavior: CostBehavior) =>
        request<FinanceCategoryDto>(`/finance/categories/${id}/cost-behavior`, {
          method: "PATCH",
          body: JSON.stringify({ costBehavior }),
        }),
    },
    movements: {
      list: (accountId?: string, limit?: number, offset?: number) =>
        request<CashMovementDto[]>(
          withQuery("/finance/movements", {
            accountId,
            limit: limit ? String(limit) : undefined,
            offset: offset ? String(offset) : undefined,
          }),
        ),
      deposit: (dto: CashDepositRequestDto) =>
        request<CashMovementDto>("/finance/movements/deposit", { method: "POST", body: JSON.stringify(dto) }),
      withdraw: (dto: CashWithdrawalRequestDto) =>
        request<CashMovementDto>("/finance/movements/withdraw", { method: "POST", body: JSON.stringify(dto) }),
      transfer: (dto: CashTransferRequestDto) =>
        request<CashMovementDto>("/finance/movements/transfer", { method: "POST", body: JSON.stringify(dto) }),
      adjust: (dto: CashAdjustmentRequestDto) =>
        request<CashMovementDto>("/finance/movements/adjust", { method: "POST", body: JSON.stringify(dto) }),
    },
    setup: {
      status: () => request<FinanceSetupStatusDto>("/finance/setup/status"),
      reconcileInvoices: (dto: ReconcileInvoicesRequestDto) =>
        request<{ updated: number }>("/finance/setup/reconcile-invoices", {
          method: "POST",
          body: JSON.stringify(dto),
        }),
      complete: () => request<FinanceSetupStatusDto>("/finance/setup/complete", { method: "POST" }),
    },
  },

  hr: {
    employees: {
      list: (locationId?: string, includeArchived?: boolean) =>
        request<EmployeeDto[]>(
          withQuery("/hr/employees", { locationId, includeArchived: includeArchived ? "true" : undefined }),
        ),
      create: (dto: CreateEmployeeRequestDto) =>
        request<EmployeeDto>("/hr/employees", { method: "POST", body: JSON.stringify(dto) }),
      update: (id: string, dto: UpdateEmployeeRequestDto) =>
        request<EmployeeDto>(`/hr/employees/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
      archive: (id: string) => request<EmployeeDto>(`/hr/employees/${id}/archive`, { method: "POST" }),
      restore: (id: string) => request<EmployeeDto>(`/hr/employees/${id}/restore`, { method: "POST" }),
      remove: (id: string) => request<{ deleted: true }>(`/hr/employees/${id}`, { method: "DELETE" }),
      compensations: (id: string) => request<EmployeeCompensationDto[]>(`/hr/employees/${id}/compensations`),
      addCompensation: (id: string, dto: AddEmployeeCompensationRequestDto) =>
        request<EmployeeCompensationDto>(`/hr/employees/${id}/compensations`, {
          method: "POST",
          body: JSON.stringify(dto),
        }),
      clockIn: (id: string, dto: ClockInForRequestDto) =>
        request<TimeEntryDto>(`/hr/employees/${id}/clock-in`, { method: "POST", body: JSON.stringify(dto) }),
      clockOut: (id: string) => request<TimeEntryDto>(`/hr/employees/${id}/clock-out`, { method: "POST" }),
    },
    shifts: (locationId?: string) => request<ShiftDto[]>(withQuery("/hr/shifts", { locationId })),
    myShifts: () => request<ShiftDto[]>("/hr/shifts/me"),
    createShift: (dto: CreateShiftRequestDto) =>
      request<ShiftDto>("/hr/shifts", { method: "POST", body: JSON.stringify(dto) }),
    cancelShift: (id: string) => request<ShiftDto>(`/hr/shifts/${id}/cancel`, { method: "POST" }),
    timeEntries: (locationId?: string) =>
      request<TimeEntryDto[]>(withQuery("/hr/time-entries", { locationId })),
    myTimeEntries: () => request<TimeEntryDto[]>("/hr/time-entries/me"),
    clockIn: (dto: ClockInRequestDto) =>
      request<TimeEntryDto>("/hr/time-entries/clock-in", { method: "POST", body: JSON.stringify(dto) }),
    clockOut: () => request<TimeEntryDto>("/hr/time-entries/clock-out", { method: "POST" }),
    kpi: (from: string, to: string, locationId?: string) =>
      request<HrKpiResponseDto>(withQuery("/hr/kpi", { from, to, locationId })),
  },

  ai: {
    summary: (days?: number) => request<AiExecutiveSummaryDto>(withQuery("/ai/summary", { days: days ? String(days) : undefined })),
    locations: (days?: number) =>
      request<AiLocationDeviationResponseDto>(withQuery("/ai/locations", { days: days ? String(days) : undefined })),
    insights: () => request<AiInsightsResponseDto>("/ai/insights"),
    dismiss: (key: string) =>
      request<DismissAiInsightResponseDto>(`/ai/insights/${encodeURIComponent(key)}/dismiss`, { method: "POST" }),
    dismissAll: () => request<DismissAiInsightResponseDto>("/ai/insights/dismiss-all", { method: "POST" }),
    // The provider-agnostic business context. Returns the DTO, not text:
    // rendering it to Markdown is a pure transform in @bakery-os/shared, so
    // the same contract can later be posted straight to an AI provider.
    businessContext: (params: {
      from: string;
      to: string;
      level: BusinessContextLevel;
      locationId?: string;
      modules?: BusinessContextModule[];
    }) =>
      request<BusinessContextDto>(
        withQuery("/ai/business-context", {
          from: params.from,
          to: params.to,
          level: params.level,
          locationId: params.locationId,
          modules: params.modules?.length ? params.modules.join(",") : undefined,
        }),
      ),
  },

  telegram: {
    status: () => request<TelegramStatusDto>("/telegram/status"),
    linkToken: () => request<TelegramLinkTokenDto>("/telegram/link-token", { method: "POST" }),
    unlink: () => request<{ unlinked: true }>("/telegram/unlink", { method: "POST" }),
  },

  fiscal: {
    status: () => request<FiscalStatusDto>("/fiscal/status"),
    needsAttention: () => request<FiscalReceiptDto[]>("/fiscal/needs-attention"),
    reconcile: () => request<FiscalReconcileResultDto>("/fiscal/reconcile", { method: "POST" }),
  },

  consignment: {
    balances: () => request<ConsignmentBalanceDto[]>("/consignment/balances"),
    detail: (supplierId: string) =>
      request<ConsignmentDetailDto>(`/consignment/balances/${supplierId}`),
    pay: (dto: CreateConsignmentPaymentRequestDto) =>
      request<{ id: string }>("/consignment/payments", {
        method: "POST",
        body: JSON.stringify(dto),
      }),
  },
};
