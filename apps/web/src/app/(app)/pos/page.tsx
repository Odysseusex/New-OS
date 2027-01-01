"use client";

import { coverWithCertificates, GiftCertificateStatus, parseCertificateBarcode, type GiftCertificateDto } from "@bakery-os/shared";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import {
  ArrowLeft,
  Banknote,
  CakeSlice,
  ChevronDown,
  ClipboardList,
  CreditCard,
  Gift,
  History,
  LayoutGrid,
  LogOut,
  Maximize2,
  Minimize2,
  Minus,
  MonitorSmartphone,
  MoreHorizontal,
  PauseCircle,
  Percent,
  Plus,
  Printer,
  RefreshCw,
  ScanLine,
  Search,
  Split,
  Tag,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import type {
  OpenCrmOrderDto,
  TillCustomOrderRequestDto,
  CategoryDto,
  LocationDto,
  ProductDto,
  PromotionCouponPreviewDto,
  SaleDetailDto,
  SaleFiscalReceiptDto,
  LoyaltyMemberDto,
  LoyaltySettingsDto,
} from "@bakery-os/shared";
import {
  FiscalReceiptStatus,
  ORG_WIDE_ROLES,
  PAYMENT_METHOD_LABELS_RU,
  PaymentMethod,
  ProductType,
  MARKDOWN_PERCENTS,
  markdownPrice,
  applyDiscountPercent,
  categoryIdsWithDescendants,
  resolveCategoryRule,
  SALE_CREATE_ROLES,
  LOYALTY_TILL_ROLES,
  TILL_ROLES,
  distributePointsDiscount,
  loyaltyRedeemCap,
  isCheckDiscountableLine,
  UNIT_LABELS_RU,
  TILL_APPROVER_ROLES,
  isPointsRedeemableLine,
  manualDiscountTarget,
  parseCardPayload,
  LoyaltyMemberStatus,
  isWeighedUnit,
  parseWeightBarcode,
  fromRussianLayout,
  parsePieceBarcode,
  ean13CheckDigit,
  weightProductCode,
} from "@bakery-os/shared";
import { CheckDiscountModal, PinLoginModal, SeniorPinModal, type AppliedDiscount } from "@/components/till-approval";
import { Modal } from "@/components/modal";
import { UiScaleControl } from "@/components/ui-scale-control";
import { UiPaletteControl } from "@/components/ui-palette-control";
import { reloadPage, setReloadGuard } from "@/lib/refresh";
import { TextKeypadModal } from "@/components/text-keypad";
import { NumberPad } from "@/components/number-pad";
import { NumberKeypadModal } from "@/components/numeric-keypad";
import { LabelPrintPicker } from "@/components/label-print-modal";
import { CustomerScreenPickerModal } from "@/components/customer-screen-picker";
import {
  openCustomerDisplay,
  useCustomerDisplayPublisher,
  type CustomerState,
  type ScreenPlacement,
} from "@/lib/customer-display";
import { SaleHistoryModal } from "@/components/sale-history-modal";
import { TerminalPaymentPanel } from "@/components/terminal-payment-panel";
import { TerminalConnectionForm } from "@/components/kaspi-terminal-card";
import { isConfigured as isTerminalConfigured, type KaspiTransaction } from "@/lib/kaspi-terminal";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { keepTillSessionAlive } from "@/lib/till-session";
import { LoyaltyLookupPanel } from "@/components/loyalty-lookup-panel";
import { PosLoyaltyBlock } from "@/components/pos-loyalty";
import { PosOrderBlock } from "@/components/pos-order";
import { GiftCertificatesModal } from "@/components/gift-certificates";
import { PosCardShare } from "@/components/pos-card-share";
import { CustomOrderModal, formatDue, PosCustomOrderButtons, TillOrdersModal } from "@/components/pos-custom-order";
import { formatMoney, formatPoints, formatQuantity } from "@/lib/format";
import { productPhotoUrl } from "@/lib/product-photo";
import { ScrollButtons, useTapGuard } from "@/components/pos-scroll";
import { usePhoneTill, useWideCheck } from "@/lib/pos-layout";
import { CameraScan } from "@/components/camera-scan";
import { PhoneLineSheet, PhoneMoreSheet, PhoneSaleDone, PhoneTill, type PhoneAction, type PhoneLine } from "@/components/pos-phone";

// A cart line carries its own price rather than reading it off the product,
// because an open-price line's amount is typed by the cashier and two such
// lines in one order are different amounts of the same product row. `key` is
// what identifies a line in the cart — product.id for catalogue items, a
// minted id for open-price ones, so they never merge into each other.
interface CartLine {
  key: string;
  product: ProductDto;
  quantity: number;
  unitPrice: number;
  // Stale goods sold marked down: the percent taken off (one of
  // MARKDOWN_PERCENTS), null at full price. Off by default and stays off unless
  // the cashier says so: most of what crosses this counter is fresh, and the
  // system cannot tell yesterday's bread from today's — only the person at
  // the shelf can.
  markdown: number | null;
}

// The check survives a page reload (owner, 10.12.2026: an expired login made cashiers refresh and lose the
// whole check). Only product, quantity and markdown are kept; prices are taken again from the point's list.
const CART_STORAGE_KEY = "pos_cart";
const CART_KEEP_HOURS = 12;
interface SavedCart {
  locationId: string;
  savedAt: number;
  lines: { productId: string; quantity: number; markdown: number | null }[];
}
function saveCart(locationId: string, cart: CartLine[]) {
  try {
    const lines = savedLines(cart);
    if (lines.length === 0) localStorage.removeItem(CART_STORAGE_KEY);
    else localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ locationId, savedAt: Date.now(), lines } satisfies SavedCart));
  } catch {
    // Storage blocked: the check simply is not kept across a reload.
  }
}
// Saved lines back into a check at the point's prices of today (a product gone from the till is dropped).
function linesFromSaved(lines: SavedCart["lines"], products: ProductDto[]): CartLine[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  return lines.flatMap((line) => {
    const product = byId.get(line.productId);
    if (!product || !(line.quantity > 0)) return [];
    const markdown = line.markdown && (MARKDOWN_PERCENTS as readonly number[]).includes(line.markdown) ? line.markdown : null;
    const unitPrice = markdown !== null ? markdownPrice(product.effectivePrice, markdown) : product.effectivePrice;
    return [{ key: product.id, product, quantity: line.quantity, unitPrice, markdown }];
  });
}
function savedLines(cart: CartLine[]): SavedCart["lines"] {
  return cart
    .filter((line) => !line.product.isCustomOrder)
    .map((line) => ({ productId: line.product.id, quantity: line.quantity, markdown: line.markdown }));
}
function restoreCart(locationId: string, products: ProductDto[]): CartLine[] {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) ?? "null") as SavedCart | null;
    if (!saved || saved.locationId !== locationId || Date.now() - saved.savedAt > CART_KEEP_HOURS * 3_600_000) return [];
    return linesFromSaved(saved.lines, products);
  } catch {
    return [];
  }
}

// «Отложить» (owner, 21.12.2026): a buyer stepped away for one more thing, the next one is served meanwhile. A
// parked check lives only in this browser — nothing is sold, reserved or written until it is paid. Lines and the
// bonus card are kept; a coupon, points, a check discount or an order are applied again when it is paid.
const PARKED_STORAGE_KEY = "pos_parked";
const PARKED_MAX = 5;
interface ParkedCheck {
  id: string;
  locationId: string;
  savedAt: number;
  lines: SavedCart["lines"];
  // What the cashier sees on the chip: the check as it was when parked.
  total: number;
  itemCount: number;
  member: LoyaltyMemberDto | null;
}
function loadParked(): ParkedCheck[] {
  try {
    const all = JSON.parse(localStorage.getItem(PARKED_STORAGE_KEY) ?? "[]") as ParkedCheck[];
    return Array.isArray(all) ? all.filter((p) => Date.now() - p.savedAt <= CART_KEEP_HOURS * 3_600_000) : [];
  } catch {
    return [];
  }
}
function storeParked(all: ParkedCheck[]) {
  try {
    if (all.length === 0) localStorage.removeItem(PARKED_STORAGE_KEY);
    else localStorage.setItem(PARKED_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Storage blocked: parked checks live while the page is open.
  }
}

// Payment buttons at the till. Deliberately no "в долг" option: a walk-in
// sale is settled on the spot, and a credit sale belongs to a named customer,
// which is what the Продажи form is for.
// Which payment dialog is open. `null` = none.
type PayMode = "cash" | "card" | "mixed" | "certificate";

// Everything needed to record one sale. Kept as an object rather than four
// positional arguments so that a payment the terminal already took can be
// stored whole and replayed byte-for-byte if recording it fails.
interface PayArgs {
  method: PaymentMethod;
  // The note the buyer handed over — never sent to the server (a walk-in sale
  // is always settled in full), it only works out the change and the slip.
  cashGiven?: number;
  // Sent: it decides which accounts the money lands in.
  split?: { method: PaymentMethod; amount: number }[];
  // Set only when the card half went through the Kaspi terminal. By the time
  // this is used the money has already moved, so a failure to record the sale
  // is a problem to shout about, not to retry silently.
  terminalPayment?: { method: string; transactionId: string; cardMask?: string };
}

const PAYMENT_BUTTONS: { mode: PayMode; label: string; icon: typeof Banknote }[] = [
  { mode: "cash", label: "Наличные", icon: Banknote },
  { mode: "card", label: "Карта", icon: CreditCard },
  { mode: "mixed", label: "Картой и наличными", icon: Split },
];

export default function PosPage() {
  const { user, logout } = useAuth();
  // A till's login is renewed while the screen is in use, so it never runs out mid-shift.
  const isTillStaff = !!user && TILL_ROLES.includes(user.role);
  useEffect(() => (isTillStaff ? keepTillSessionAlive() : undefined), [isTillStaff]);
  const canSell = user ? SALE_CREATE_ROLES.includes(user.role) : false;
  const isOrgWide = user ? ORG_WIDE_ROLES.includes(user.role) : false;

  const [products, setProducts] = useState<ProductDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [locations, setLocations] = useState<LocationDto[]>([]);
  const [locationId, setLocationId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  // A product sold by weight waiting for its weight (a new line, or an existing line being re-weighed).
  const [weighing, setWeighing] = useState<{ product: ProductDto; lineKey?: string; initial: number } | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  // Phone only: is the check (under the product grid) on screen? The bar that
  // jumps to it hides while it is.
  const [checkInView, setCheckInView] = useState(false);
  // The check never reaches below the screen on a wide screen: its height = from where it stands to the
  // bottom of the window (it is sticky, so this grows as the page scrolls), measured, not guessed — the
  // monoblocks differ in size and in their screen scale.
  const checkPanelRef = useRef<HTMLDivElement | null>(null);
  const [checkMaxHeight, setCheckMaxHeight] = useState<number | null>(null);
  // «Чек на весь экран»: the lines take the place of the product grid.
  const { wide, setWide } = useWideCheck();
  // On a phone the till is a screen of its own (components/pos-phone.tsx); the rules below are the same.
  const { phone, zoom: phoneZoom } = usePhoneTill();
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [phoneLine, setPhoneLine] = useState<string | null>(null);
  const [typingQuantity, setTypingQuantity] = useState<string | null>(null);
  const [clearAsked, setClearAsked] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [lastLineKey, setLastLineKey] = useState<string | null>(null);
  const [markdownFor, setMarkdownFor] = useState<string | null>(null);
  const linesAreaRef = useRef<HTMLDivElement | null>(null);
  const [linesFit, setLinesFit] = useState(12);
  // The check is kept in this browser until it is paid or cleared, so a reload loses nothing.
  // Nothing is saved before the saved check of this point has been read back (the empty check of the first
  // render would wipe it).
  const cartRestoredFor = useRef<string | null>(null);
  useEffect(() => {
    if (!locationId || cartRestoredFor.current !== locationId) return;
    saveCart(locationId, cart);
  }, [cart, locationId]);
  useEffect(() => {
    const el = document.getElementById("pos-check");
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setCheckInView(entry.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, [cart.length === 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  // The fiscal receipt for the sale just rung up. Unlike `flash` this does
  // NOT time out: the buyer may want to scan the QR, and a receipt number
  // that vanishes after four seconds is worse than none at all.
  const [receipt, setReceipt] = useState<{ amount: number; fiscal: SaleFiscalReceiptDto } | null>(null);
  // The full sale just rung up, kept regardless of fiscalisation state — a
  // printed slip for the buyer is a separate capability from a fiscal
  // receipt, and useful even with FISCALIZATION_ENABLED off (which is every
  // sale so far). Feeds the print-only block below; the on-screen flash/
  // ReceiptPanel above it stay exactly as they were.
  const [lastSale, setLastSale] = useState<SaleDetailDto | null>(null);
  const [payMode, setPayMode] = useState<PayMode | null>(null);
  const [certificatesOpen, setCertificatesOpen] = useState(false);
  // A prepared certificate just scanned: the window opens on selling it.
  const [paperToSell, setPaperToSell] = useState<GiftCertificateDto | null>(null);
  // Gift certificates scanned into this check. Scanning spends nothing: the recorded sale does.
  const [certificates, setCertificates] = useState<GiftCertificateDto[]>([]);
  // A payment the terminal has ALREADY taken, whose sale did not record. The
  // money has moved, so the only safe retry is one that re-sends this exact
  // transaction — running the card again would charge the buyer twice. Held
  // until the sale lands, and it blocks every payment button meanwhile.
  const [chargedButUnrecorded, setChargedButUnrecorded] = useState<PayArgs | null>(null);
  // Cash handed over and change due for the sale just rung up, kept only long
  // enough to print them on the slip. Deliberately not persisted: the server
  // records what the sale cost, not which note the buyer produced.
  const [cashDetails, setCashDetails] = useState<{ given: number; change: number } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Labels are printed at the till because that is where the label printer is
  // plugged in — the monoblock is the only machine it is attached to.
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [loyaltyOpen, setLoyaltyOpen] = useState(false);
  // Bonus programme on the current order. Settings say whether it is on and
  // how much of a check points may pay; null until loaded (or when the role
  // cannot read them), which simply hides the block.
  const [loyaltySettings, setLoyaltySettings] = useState<LoyaltySettingsDto | null>(null);
  const [loyaltyMember, setLoyaltyMember] = useState<LoyaltyMemberDto | null>(null);
  const [crmOrder, setCrmOrder] = useState<OpenCrmOrderDto | null>(null);
  // «Заказ торта»: the order being taken on this check (its one line is «Торт на заказ» at the order's price).
  const [customOrder, setCustomOrder] = useState<TillCustomOrderRequestDto | null>(null);
  const [customOrderOpen, setCustomOrderOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  // «Скидка на чек» and the senior cashier's approvals (ТЗ §5.4).
  const [checkDiscount, setCheckDiscount] = useState<AppliedDiscount | null>(null);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [pinLoginOpen, setPinLoginOpen] = useState(false);
  const [pendingLine, setPendingLine] = useState<{ key: string; quantity: number; detail: string } | null>(null);
  const [lineRemovalApproval, setLineRemovalApproval] = useState(false);
  // The «Смена» button is off the till (owner, 23.12.2026: a few cashiers and the baristas share one till); the
  // line-removal switch it used to bring is read here instead.
  useEffect(() => {
    if (!locationId) return;
    api.tillShifts
      .current(locationId)
      .then((st) => setLineRemovalApproval(st.lineRemovalApproval))
      .catch(() => undefined);
  }, [locationId, lastSale]);
  // The two-screen till's monitors, while the cashier is choosing the customer's.
  const [screenPicker, setScreenPicker] = useState<{ screens: ScreenPlacement[]; hostIndex: number | null } | null>(
    null,
  );
  // An older sale the cashier asked for another copy of. Takes precedence
  // over `lastSale` on the printable slip, and clears itself once printed.
  const [reprintSale, setReprintSale] = useState<SaleDetailDto | null>(null);
  const [terminalSettingsOpen, setTerminalSettingsOpen] = useState(false);
  const [terminalPaired, setTerminalPaired] = useState(isTerminalConfigured);
  // A promotion coupon typed in at the till. `appliedCoupon` is only ever a
  // PREVIEW (see api.promotions.lookupCoupon) — it never claims the coupon.
  // The actual claim happens server-side, atomically with the sale, when
  // `couponCode` is submitted with it.
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<PromotionCouponPreviewDto | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  // Checks put aside on this monoblock (all points; the chips show this point's only).
  const [parked, setParked] = useState<ParkedCheck[]>([]);
  const [parkedToDrop, setParkedToDrop] = useState<ParkedCheck | null>(null);
  useEffect(() => setParked(loadParked()), []);

  const scanRef = useRef<HTMLInputElement>(null);
  // A drag across the tiles scrolls; only a clean press adds a product (touch monoblock).
  const gridTap = useTapGuard<HTMLDivElement>();

  // The scan box must own the keyboard: a USB scanner is just a keyboard that
  // types very fast and presses Enter, so whatever is focused receives the
  // barcode. Pulling focus back after every tap keeps a scan working even
  // once the cashier has been clicking tiles.
  //
  // `preventScroll` is the whole point of this being a helper. The scan box
  // sits at the top of the page, so focusing it scrolls it into view — which
  // meant that tapping a product far down the grid threw the cashier back to
  // the top, and tapping the same tile twice to ring up two of something was
  // impossible: the tile was no longer under their finger.
  // On a phone there is no scan box, so this does nothing there: focusing a field would pop the keyboard up.
  const focusScan = useCallback(() => scanRef.current?.focus({ preventScroll: true }), []);

  useEffect(() => {
    api.categories.list().then(setCategories).catch(() => {});
    api.loyalty.settings().then(setLoyaltySettings).catch(() => setLoyaltySettings(null));
    api.locations.list().then(setLocations).catch(() => {});
  }, []);

  // Reloaded whenever the point of sale changes, because the price depends on
  // it: the retail point charges its own prices, everywhere else charges the
  // organization's default. Waits for a location rather than loading the
  // defaults first, so the grid never briefly shows the wrong prices.
  useEffect(() => {
    if (!locationId) return;
    // A sale moves finished goods; raw materials are never rung up at a till.
    // The open-price row is filtered out too — it gets its own button rather
    // than sitting in the grid as a meaningless 0 ₸ tile.
    api.products
      .list(false, locationId)
      .then((all) => {
        const sellable = all.filter((p) => p.isActive && p.type === ProductType.FINISHED_GOOD && !p.isOpenPrice);
        setProducts(sellable);
        // A reload (an expired login, «Обновить») no longer empties the check: what was in it at this point is put
        // back at today's prices.
        const restored = restoreCart(locationId, sellable);
        cartRestoredFor.current = locationId;
        if (restored.length > 0) setCart((current) => (current.length === 0 ? restored : current));
      })
      .catch(() => setError("Не удалось загрузить товары"));
    // A part-built order belongs to the point it was priced at. Carrying it
    // across would keep the old prices while the grid shows new ones.
    setCart([]);
    setLoyaltyMember(null);
    setCrmOrder(null);
    setPointsToRedeem(0);
    // A coupon is validated against one specific location (see
    // Promotion.locationId) — switching points invalidates whatever was
    // typed in, same reasoning as clearing the cart above.
    setAppliedCoupon(null);
    setCouponCode("");
    setCouponError(null);
  }, [locationId]);

  // A location-scoped cashier sells at their own point and nowhere else.
  // They deliberately do NOT fall back to locations[0] when unassigned: that
  // silently sold at whichever point sorted first alphabetically, using ITS
  // prices, with no picker on their screen to reveal or correct it. Refusing
  // to guess turns an invisible wrong price into an obvious blocked till.
  useEffect(() => {
    if (locationId) return;
    if (!isOrgWide) {
      if (user?.locationId) setLocationId(user.locationId);
      return;
    }
    if (locations.length > 0) setLocationId(locations[0].id);
  }, [locations, locationId, isOrgWide, user]);

  const activeLocationName = locations.find((l) => l.id === locationId)?.name ?? null;
  const missingLocation = !isOrgWide && !user?.locationId;

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = checkPanelRef.current;
        if (!el || window.innerWidth < 1024) return setCheckMaxHeight(null);
        const top = Math.max(el.getBoundingClientRect().top, 0);
        // The whole-screen check fills exactly what is left of the page, so nothing scrolls but the lines.
        const main = wide ? el.closest("main") : null;
        const bottom = main ? parseFloat(getComputedStyle(main).paddingBottom) || 12 : 12;
        setCheckMaxHeight(Math.max(Math.floor(window.innerHeight - top - bottom), 320));
        const area = linesAreaRef.current;
        if (area) {
          const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
          const columns = Math.max(1, Math.floor((area.clientWidth - 24 + 10) / 260));
          setLinesFit(columns * Math.max(1, Math.floor((area.clientHeight - 24 + 10) / (150 * rem + 10))));
        }
      });
    };
    measure();
    window.addEventListener("resize", measure);
    // The page scrolls inside <main>, not the window: listen on every scroll (capture).
    document.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      document.removeEventListener("scroll", measure, true);
    };
    // The bars above the check (paid, error, receipt) move it: measured again whenever one comes or goes.
  }, [wide, flash, error, receipt, user?.sharedTill, checkMaxHeight, parked.length]);
  // The line just rung up is the one the cashier looks for.
  useEffect(() => {
    if (!wide || !lastLineKey) return;
    linesAreaRef.current?.querySelector(`[data-line="${CSS.escape(lastLineKey)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [wide, lastLineKey, cart]);
  // The usual look too: a scanned customer moves the check down to the card (below), the next product back to its line.
  const lastLineQuantity = cart.find((line) => line.key === lastLineKey)?.quantity;
  const checkScrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (wide || !lastLineKey || !lastLineQuantity || window.innerWidth < 1024) return;
    checkScrollRef.current?.querySelector(`[data-line="${CSS.escape(lastLineKey)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [wide, lastLineKey, lastLineQuantity]);
  // A scanned customer is seen even under a long check.
  const loyaltyRef = useRef<HTMLDivElement>(null);
  const memberId = loyaltyMember?.id;
  useEffect(() => {
    if (memberId && window.innerWidth >= 1024) loyaltyRef.current?.scrollIntoView({ block: "nearest" });
  }, [memberId]);
  useEffect(focusScan, [focusScan]);

  // «Обновить» reloads the page, which drops a check still being rung up.
  const cartCount = cart.length;
  // The order's line removed from the check (trash, «Очистить») = the order is not being taken.
  useEffect(() => {
    if (customOrder && !cart.some((line) => line.product.isCustomOrder)) setCustomOrder(null);
  }, [cart, customOrder]);
  useEffect(() => {
    setReloadGuard(() => (cartCount > 0 ? "В чеке есть товары. Обновить экран и очистить чек?" : null));
    return () => setReloadGuard(null);
  }, [cartCount]);

  // Typing anywhere on the page (including a scan arriving while focus sits on
  // a tile) is redirected into the scan box, so nothing is ever swallowed.
  useEffect(() => {
    // While an amount dialog is open the keypad owns the keyboard — pulling
    // focus back to the scan box would send the cashier's digits into the
    // product search instead of into the amount.
    // History is included for a different reason than the amount dialogs: a
    // scanner firing while the cashier is looking at past receipts would
    // otherwise type into the search box behind the dialog and quietly drop
    // a product into the cart nobody asked for. The customer-by-phone dialog
    // is excluded for the same reason.
    if (searchOpen || historyOpen || loyaltyOpen || certificatesOpen || payMode !== null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName)) return;
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) (scanRef.current ?? phoneInputRef.current)?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [focusScan, searchOpen, historyOpen, loyaltyOpen, certificatesOpen, payMode]);

  const attachCardRef = useRef<(raw: string) => void>(() => undefined);
  useEffect(() => {
    if (!loyaltyOpen) return;
    let text = "";
    let at = 0;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!/^\d$/.test(e.key)) return;
      // The time of the key itself: a busy monoblock handles keys late, but stamps them right.
      text = e.timeStamp - at < 250 ? text + e.key : e.key;
      at = e.timeStamp;
      if (!parseCardPayload(text)) return;
      e.preventDefault();
      e.stopPropagation();
      setLoyaltyOpen(false);
      attachCardRef.current(text);
      focusScan();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [loyaltyOpen, focusScan]);

  // Only categories that actually hold something sellable. Without this the
  // till offers chips like «Сырьё», which can only ever show an empty grid,
  // since raw materials are never rung up here.
  // The till shows MAIN categories only — subcategories are an admin/analytics
  // dimension and never become till tabs. A main category counts as used when it,
  // or any subcategory under it, holds something sellable.
  const sellableCategories = useMemo(() => {
    const usedIds = new Set(products.map((p) => p.categoryId).filter(Boolean));
    const parentOf = new Map(categories.map((c) => [c.id, c.parentId]));
    const topUsed = new Set<string>();
    usedIds.forEach((id) => {
      const parentId = parentOf.get(id as string);
      topUsed.add((parentId ?? id) as string);
    });
    return categories.filter((c) => c.isActive && !c.parentId && topUsed.has(c.id));
  }, [categories, products]);

  const normalizedQuery = query.trim().toLowerCase();
  const visibleProducts = useMemo(() => {
    let list = products;
    // A chosen main category covers everything in its subcategories too.
    if (categoryId) {
      const ids = new Set(categoryIdsWithDescendants(categories, categoryId));
      list = list.filter((p) => p.categoryId !== null && ids.has(p.categoryId));
    }
    if (normalizedQuery) list = list.filter((p) => matchesSearch(p, normalizedQuery));
    return list;
  }, [products, categories, categoryId, normalizedQuery]);

  // Whole-screen check: the goods come up in place of the lines when asked for, or for a typed name. A scanner
  // types into the same field: a code (digits, «PRD-…») never brings them up, nor does anything in its first moment.
  const [searchSettled, setSearchSettled] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setSearchSettled(normalizedQuery), 250);
    return () => window.clearTimeout(timer);
  }, [normalizedQuery]);
  const showCatalogue =
    wide && (catalogOpen || (!!normalizedQuery && normalizedQuery === searchSettled && !/^[\d\s]+$|^\S{3}-\d/.test(normalizedQuery)));
  // More lines than the screen holds: the cards drop their «Уценка» row (one tap on «%» brings it back).
  const denseLines = cart.length > linesFit;

  // The phone's matches, names beginning with what was typed first.
  const phoneResults = useMemo(() => (phone && normalizedQuery ? rankedMatches(products, normalizedQuery).slice(0, 60) : []), [phone, products, normalizedQuery]);

  // Pinned ahead of the category grid, unaffected by the category filter or
  // search — the whole point is a cashier reaching it in one tap regardless
  // of what's currently selected. Still present in visibleProducts too (not
  // exclusive), so browsing/search still finds it normally.
  const quickItems = useMemo(() => products.filter((p) => p.isPosQuickItem), [products]);

  // Category -> percent from the applied coupon's rules, or null when none is
  // applied. A pure lookup table — deciding whether it actually applies to a
  // given line is couponPercentFor() below, since an open-price or
  // already-marked-down line is never eligible.
  const couponRuleByCategory = useMemo(() => {
    if (!appliedCoupon) return null;
    return new Map(appliedCoupon.rules.map((r) => [r.categoryId, r.discountPercent]));
  }, [appliedCoupon]);

  // The coupon's discount is applied by category automatically — a cashier
  // never picks a percent by hand, which is what removes the till-mistake
  // this is guarding against. A line already marked down by hand keeps that
  // discount instead: the two never stack, same rule the server enforces.
  function couponPercentFor(line: CartLine): number | null {
    if (!couponRuleByCategory || line.markdown || line.product.isOpenPrice || !line.product.categoryId) {
      return null;
    }
    // A rule on a category also covers its subcategories; one on the
    // subcategory itself wins — the same lookup the server makes.
    return (
      resolveCategoryRule(couponRuleByCategory, line.product.categoryId, (id) => categories.find((c) => c.id === id)?.parentId) ?? null
    );
  }

  // This is a LIVE PREVIEW only, computed with the same shared formula the
  // server uses — the server is what actually decides and claims the
  // discount when the sale is submitted (see handlePay). Kept in sync so the
  // cashier and the customer screen never show a number the receipt then
  // contradicts.
  function displayUnitPrice(line: CartLine): number {
    const percent = couponPercentFor(line);
    return percent !== null ? applyDiscountPercent(line.unitPrice, percent) : line.unitPrice;
  }

  // The price before the markdown or coupon on a line, null at full price —
  // the same marker the server puts on the line.
  function fullPriceOf(line: CartLine): number | null {
    return line.markdown ? line.product.effectivePrice : couponPercentFor(line) !== null ? line.unitPrice : null;
  }

  const cartTotal = cart.reduce((sum, line) => sum + displayUnitPrice(line) * line.quantity, 0);

  // Points pay part of the check as a discount on the lines at full price.
  // Same shared functions as the server, so the total charged (and sent to the
  // Kaspi terminal) is exactly the one the sale records.
  const loyaltyLines = cart.map((line) => ({
    quantity: line.quantity,
    unitPrice: displayUnitPrice(line),
    fullUnitPrice: fullPriceOf(line),
    consignment: !!line.product.consignmentSupplierId,
    pointsExcluded: line.product.loyaltyExcluded,
  }));
  // Why the limit is below 30 % of the check: the lines points do not pay for.
  const withoutPoints = cart
    .filter((_, i) => !isPointsRedeemableLine(loyaltyLines[i]))
    .map((line) => `${line.product.name.trim()}${line.markdown ? " (уценка)" : fullPriceOf(line) != null ? " (купон)" : ""}`);
  const loyaltyActive = !!loyaltySettings?.enabled && !!loyaltyMember;
  const pointsCap =
    loyaltyActive && loyaltySettings && loyaltyMember
      ? loyaltyRedeemCap(loyaltyLines, loyaltySettings.maxRedeemPercent, loyaltyMember.pointsBalance)
      : 0;
  const pointsRequested = Math.min(pointsToRedeem, pointsCap);
  const pointsDiscount = loyaltyActive && pointsRequested > 0 ? distributePointsDiscount(loyaltyLines, pointsRequested) : null;
  const pointsDiscountByIndex = new Map((pointsDiscount?.lines ?? []).map((l) => [l.index, l]));
  // The check discount: same shared spreading as the server, never with a coupon or points.
  const discountBase =
    Math.round(loyaltyLines.filter(isCheckDiscountableLine).reduce((sum, l) => sum + l.unitPrice * l.quantity, 0) * 100) / 100;
  const checkDiscountSpread =
    checkDiscount && !pointsDiscount && !appliedCoupon ? distributePointsDiscount(loyaltyLines, manualDiscountTarget(discountBase, checkDiscount), isCheckDiscountableLine) : null;
  const total = Math.round((cartTotal - (pointsDiscount?.total ?? 0) - (checkDiscountSpread?.total ?? 0)) * 100) / 100;
  // What the certificates pay and what is left for cash or a card.
  const certificateUses = coverWithCertificates(total, certificates);
  const covered = Math.round(certificateUses.reduce((sum, u) => sum + u.covered, 0) * 100) / 100;
  const toPay = Math.round((total - covered) * 100) / 100;
  const burning = Math.round((certificates.reduce((sum, c) => sum + c.amount, 0) - covered) * 100) / 100;
  const isApprover = !!user && TILL_APPROVER_ROLES.includes(user.role);

  // Lowering a quantity or removing a line: with the switch on, a cashier needs the senior cashier's PIN.
  function changeLine(key: string, quantity: number) {
    const line = cart.find((l) => l.key === key);
    if (line && quantity < line.quantity && lineRemovalApproval && !isApprover) {
      const removed = quantity <= 0 ? line.quantity : line.quantity - quantity;
      setPendingLine({ key, quantity, detail: `${line.product.name} × ${formatQuantity(removed)}` });
      return;
    }
    setLineQuantity(key, quantity);
  }
  // A weighed line is one piece, not «0,532 шт».
  const itemCount = cart.reduce((sum, line) => sum + (isWeighedUnit(line.product.unit) ? 1 : line.quantity), 0);

  async function applyCoupon() {
    const code = couponCode.trim();
    if (!code || !locationId) return;
    setCouponLoading(true);
    setCouponError(null);
    try {
      const preview = await api.promotions.lookupCoupon(code, locationId);
      setAppliedCoupon(preview);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof ApiError ? err.message : "Не удалось проверить купон");
    } finally {
      setCouponLoading(false);
    }
  }

  const parkedHere = parked.filter((p) => p.locationId === locationId);
  function updateParked(next: ParkedCheck[]) {
    setParked(next);
    storeParked(next);
  }
  function currentAsParked(): ParkedCheck {
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      locationId,
      savedAt: Date.now(),
      lines: savedLines(cart),
      total: Math.round(cartTotal * 100) / 100,
      itemCount,
      member: loyaltyMember,
    };
  }
  // The check is emptied the way «Очистить» empties it (a coupon, points, a discount, an order go too).
  function emptyCheck() {
    setCart([]);
    removeCoupon();
    setLoyaltyMember(null);
    setCrmOrder(null);
    setCustomOrder(null);
    setPointsToRedeem(0);
    setCheckDiscount(null);
    setCertificates([]);
  }
  function parkCheck() {
    if (cart.length === 0 || customOrder) return;
    if (parkedHere.length >= PARKED_MAX) {
      setError(`Отложено уже ${PARKED_MAX} чеков — сначала верните или удалите один из них`);
      return;
    }
    updateParked([...parked, currentAsParked()]);
    emptyCheck();
    setError(null);
    focusScan();
  }
  // Back to a parked check. A check being rung up meanwhile is put aside in its place, so two buyers can be
  // switched between with one tap.
  function resumeParked(entry: ParkedCheck) {
    if (customOrder) {
      setError("Сначала завершите или очистите заказ торта");
      return;
    }
    const lines = linesFromSaved(entry.lines, products);
    const rest = parked.filter((p) => p.id !== entry.id);
    updateParked(cart.length > 0 ? [...rest, currentAsParked()] : rest);
    emptyCheck();
    setCart(lines);
    setLoyaltyMember(entry.member);
    setError(lines.length < entry.lines.length ? "Часть товаров отложенного чека больше не продаётся на этой точке" : null);
    // The card's balance may have changed since: read it again (the sale checks it on the server anyway).
    if (entry.member) {
      const phone = entry.member.phone;
      api.loyalty
        .lookup(phone)
        .then((found) => setLoyaltyMember((current) => (current && current.phone === phone && found.member ? found.member : current)))
        .catch(() => {});
    }
    focusScan();
  }
  function dropParked(entry: ParkedCheck) {
    updateParked(parked.filter((p) => p.id !== entry.id));
    setParkedToDrop(null);
    focusScan();
  }

  function removeCoupon() {
    setAppliedCoupon(null);
    setCouponCode("");
    setCouponError(null);
  }

  // What the buyer's screen shows. Derived from the cart rather than pushed
  // at it from each handler, so there is no path that changes the cart and
  // forgets to update the display — every one of them already goes through
  // setCart, and this recomputes from the result.
  //
  // The paid state wins while it is showing: `lastSale` is cleared when the
  // next order starts, and until then the buyer is still looking at what they
  // owe and their change. Deliberately no cost, margin or markdown flag beyond
  // the struck-through price — this screen faces the shop floor.
  const customerState = useMemo<CustomerState>(() => {
    if (cart.length === 0 && lastSale) {
      return {
        kind: "paid",
        locationName: activeLocationName,
        total: lastSale.totalAmount,
        change: cashDetails ? cashDetails.change : null,
        receiptNumber: lastSale.fiscalReceipt?.ticketNumber ?? null,
        qrCode: lastSale.fiscalReceipt?.qrCode ?? null,
        pointsEarned: lastSale.loyalty ? lastSale.loyalty.pointsEarned : null,
      };
    }
    if (cart.length === 0) return { kind: "idle", locationName: activeLocationName };
    return {
      kind: "cart",
      locationName: activeLocationName,
      total: toPay,
      member:
        loyaltyActive && loyaltyMember
          ? { name: loyaltyMember.name, points: loyaltyMember.pointsBalance, redeemed: pointsDiscount?.total ?? 0 }
          : null,
      lines: cart.map((line, index) => {
        const byPoints = pointsDiscountByIndex.get(index);
        return {
          key: line.key,
          name: line.product.name,
          quantity: line.quantity,
          unit: UNIT_LABELS_RU[line.product.unit],
          unitPrice: byPoints ? byPoints.unitPrice : displayUnitPrice(line),
          fullUnitPrice: byPoints ? byPoints.fullUnitPrice : fullPriceOf(line),
          photoUrl: productPhotoUrl(line.product),
        };
      }),
    };
    // couponPercentFor/displayUnitPrice are plain functions closing over
    // couponRuleByCategory, which IS listed — they need no dep of their own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, toPay, lastSale, cashDetails, activeLocationName, couponRuleByCategory, pointsDiscount?.total, loyaltyActive, loyaltyMember]);

  useCustomerDisplayPublisher(customerState);

  function addToCart(product: ProductDto, step = 1) {
    if (customOrder) {
      setError("В чеке заказ торта — он пробивается отдельным чеком. Сначала оплатите или уберите его.");
      return;
    }
    setCart((current) => {
      const existing = current.find((line) => line.key === product.id);
      if (!existing) {
        // effectivePrice, not price: what this point of sale charges, which
        // for the retail point is not the organization's default.
        return [
          ...current,
          { key: product.id, product, quantity: step, unitPrice: product.effectivePrice, markdown: null },
        ];
      }
      return current.map((line) =>
        // Rounded to the gram: two weighed pieces of the same sausage add up without float dust.
        line.key === product.id ? { ...line, quantity: Math.round((line.quantity + step) * 1000) / 1000 } : line,
      );
    });
    setLastLineKey(product.id);
    setCatalogOpen(false);
    setError(null);
    // The previous buyer's confirmation must not still be on screen while the
    // next order is being rung up. Starting the next order is the main way
    // it gets cleared — «Без чека» is for when the cashier wants the screen
    // clean before that.
    setReceipt(null);
    setFlash(null);
  }

  // A tap on a product: goods sold by weight first ask for the piece's weight (our pad, «Вес, кг»),
  // everything else goes straight into the check.
  function pickProduct(product: ProductDto) {
    if (isWeighedUnit(product.unit)) {
      if (customOrder) {
        setError("В чеке заказ торта — он пробивается отдельным чеком. Сначала оплатите или уберите его.");
        return;
      }
      setCameraOpen(false);
      setWeighing({ product, initial: 0 });
      return;
    }
    addToCart(product);
  }

  // «Заказ торта» → the check holds the one line «Торт на заказ» at the order's price.
  async function putCustomOrder(order: TillCustomOrderRequestDto) {
    setError(null);
    try {
      const product = await api.products.customOrder();
      const line: CartLine = {
        key: "custom-order",
        product: { ...product, name: `Торт на заказ: ${order.title}`, effectivePrice: order.price },
        quantity: 1,
        unitPrice: order.price,
        markdown: null,
      };
      setCart([line]);
      setCustomOrder(order);
      setCrmOrder(null);
      setCustomOrderOpen(false);
      setReceipt(null);
      setFlash(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось добавить заказ в чек");
    }
  }

  function toggleMarkdown(key: string, percent: number) {
    setCart((current) =>
      current.map((line) => {
        if (line.key !== key) return line;
        const markdown = line.markdown === percent ? null : percent;
        return {
          ...line,
          markdown,
          // Recomputed from the product's price at this point rather than
          // discounted and scaled back, so switching the markdown off restores
          // the exact original price instead of a rounding artefact.
          unitPrice: markdown !== null ? markdownPrice(line.product.effectivePrice, markdown) : line.product.effectivePrice,
        };
      }),
    );
  }

  function setLineQuantity(key: string, quantity: number) {
    setCart((current) =>
      quantity <= 0
        ? current.filter((line) => line.key !== key)
        : current.map((line) => (line.key === key ? { ...line, quantity } : line)),
    );
  }

  // Enter is what a scanner presses after the digits. An exact barcode match
  // wins over a name match: a scanned code must never be ambiguous just
  // because some product name happens to contain the same digits.
  // `scanned` = a code typed into the search keypad (a scanner fires while it is open).
  const scanSubmitRef = useRef<(scanned?: string) => void>(() => {});
  const completeScanRef = useRef<(text: string) => number>(() => 0);
  useEffect(() => {
    const settle = completeScanRef.current(query);
    if (!settle) return;
    const timer = window.setTimeout(() => {
      if (completeScanRef.current(query)) scanSubmitRef.current(query.trim());
    }, settle);
    return () => window.clearTimeout(timer);
  }, [query]);

  // Some scanners send the code WITHOUT Enter afterwards (owner, 03.12.2026: labels never rang up).
  // A text that is a whole code on its own — one of our labels, or exactly a product's barcode — is
  // rung up by itself once typing stops for a moment; a name being typed never looks like that.
  // Returns how long that moment is, in ms; 0 = not a whole code.
  function isCompleteScan(text: string): number {
    const raw = text.trim();
    if (raw.length < 8 || /\s/.test(raw)) return 0;
    // The customer's card from the app: 16 digits (the phone and its code).
    if (/^\d+$/.test(raw) && parseCardPayload(raw)) return 150;
    if (parseWeightBarcode(raw) || parsePieceBarcode(raw)) return 150;
    const lower = raw.toLowerCase();
    const keyed = fromRussianLayout(raw).toLowerCase();
    const known = products.some((p) => {
      const barcode = (p.barcode ?? "").toLowerCase();
      const sku = p.sku.toLowerCase();
      return barcode === lower || barcode === keyed || (/-\d{6}$/.test(lower) && (sku === lower || sku === keyed));
    });
    if (known) return 150;
    // Every tenth card's first 13 digits pass for a barcode: an unknown code starting with 7 waits for the
    // other three in case the scanner stumbles.
    if (/^\d{13}$/.test(raw) && ean13CheckDigit(raw.slice(0, 12)) === raw[12]) return raw[0] === "7" ? 600 : 150;
    return 0;
  }

  // The customer's card, read by the scanner anywhere on the till: the customer is on the check at once, no button first.
  function attachCard(raw: string) {
    if (!loyaltySettings?.enabled) {
      setError("Бонусная программа выключена");
      return;
    }
    api.loyalty
      .card(raw)
      .then((found) => {
        if (!found.member) {
          setError("Клиент не найден");
        } else if (found.member.status !== LoyaltyMemberStatus.ACTIVE) {
          setError("Клиент не участвует в программе: нет согласия на обработку персональных данных");
        } else {
          setLoyaltyMember(found.member);
          setPointsToRedeem(0);
          setError(null);
          setCameraOpen(false);
        }
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Не удалось прочитать карту клиента"));
  }

  // What the phone's camera read, treated as the scanner's. A 12-digit American barcode is kept in the catalogue
  // either way: as printed, or with the leading zero scanners add.
  function handleCameraCode(raw: string) {
    const code = raw.trim();
    const withZero = /^\d{12}$/.test(code) && !products.some((p) => p.barcode === code) && products.some((p) => p.barcode === `0${code}`);
    scanSubmitRef.current(withZero ? `0${code}` : code);
  }

  function handleScanSubmit(scanned?: string) {
    const raw = (scanned ?? query).trim();
    if (!raw) return;
    const lower = raw.toLowerCase();

    // A gift certificate (23 + random digits): it pays for this check.
    const certificate = parseCertificateBarcode(raw);
    if (certificate) {
      setQuery("");
      if (chargedButUnrecorded) return;
      if (certificates.some((c) => c.code === certificate)) {
        setError("Этот сертификат уже в чеке");
        return;
      }
      api.giftCertificates
        .lookup(certificate)
        .then((found) => {
          setError(null);
          setCameraOpen(false);
          if (found.status === GiftCertificateStatus.PREPARED) {
            setPaperToSell(found);
            setCertificatesOpen(true);
            return;
          }
          setCertificates((current) => (current.some((c) => c.id === found.id) ? current : [...current, found]));
        })
        .catch((err) => setError(err instanceof ApiError ? err.message : "Не удалось проверить сертификат"));
      return;
    }

    // A weight label (21 + product code + grams): the piece goes in with its own weight.
    const weighed = parseWeightBarcode(raw);
    if (weighed) {
      const matches = products.filter(
        (p) => isWeighedUnit(p.unit) && weightProductCode(p.sku) === weighed.productCode,
      );
      setQuery("");
      if (matches.length === 1) addToCart(matches[0], weighed.weightKg);
      else if (matches.length > 1) setError(`Весовая этикетка ${raw}: код ${weighed.productCode} у нескольких товаров — исправьте артикулы`);
      else setError(`Весовая этикетка ${raw}: товара с кодом ${weighed.productCode} нет на этой кассе`);
      return;
    }

    // Our piece label (a cake): 22 + the SKU's number, digits only.
    const pieceCode = parsePieceBarcode(raw);
    if (pieceCode) {
      const matches = products.filter((p) => !(p.barcode ?? "").trim() && weightProductCode(p.sku) === pieceCode);
      if (matches.length === 1) {
        pickProduct(matches[0]);
        setQuery("");
        return;
      }
      if (matches.length > 1) {
        setError(`Этикетка ${raw}: код ${pieceCode} у нескольких товаров — исправьте артикулы`);
        setQuery("");
        return;
      }
    }

    // Barcode first, then SKU. Own production — bread, cakes — carries no
    // manufacturer's barcode, so the label printed for it encodes the SKU
    // instead; matching both is what makes that label ring the product up
    // rather than land as an unrecognised code.
    // Also as the keys meant it: a scan under the Russian layout turns «PRD-000121» into «ЗКВ-000121».
    const keyed = fromRussianLayout(raw).toLowerCase();
    const byCode = products.filter((p) => {
      const barcode = (p.barcode ?? "").toLowerCase();
      const sku = p.sku.toLowerCase();
      return barcode === lower || sku === lower || (keyed !== lower && (barcode === keyed || sku === keyed));
    });
    if (byCode.length === 1) {
      pickProduct(byCode[0]);
      setQuery("");
      return;
    }
    if (byCode.length > 1) {
      setError(`Штрихкод ${raw} привязан к нескольким товарам — исправьте в номенклатуре`);
      setQuery("");
      return;
    }

    // The bonus card from the customer app (ar-amir.com/app): its rotating QR is
    // digits only, the phone then a code. The server checks the code.
    if (byCode.length === 0 && parseCardPayload(raw)) {
      setQuery("");
      attachCard(raw);
      return;
    }

    if (scanned !== undefined) {
      setError(`Товар «${raw}» не найден`);
      setQuery("");
      return;
    }
    if (visibleProducts.length === 1) {
      pickProduct(visibleProducts[0]);
      setQuery("");
      return;
    }
    if (visibleProducts.length === 0) {
      setError(`Товар «${raw}» не найден`);
      // The box must end up empty even when the scan failed: a scanner types
      // straight into it, so a leftover code would prepend itself to the next
      // scan ("0000…" + "4870…") and ring up the wrong product entirely.
      setQuery("");
    }
  }

  // The card scanned while the top «Клиент» window is open: the window goes, the customer is on the check.
  attachCardRef.current = attachCard;
  scanSubmitRef.current = handleScanSubmit;
  completeScanRef.current = isCompleteScan;

  // `cashGiven` is the note the buyer handed over — it is never sent to the
  // server (a walk-in sale is always settled in full, so `amountPaid` is the
  // total either way); it exists only to work out the change and to put both
  // numbers on the printed slip. `split` IS sent: it decides which accounts
  // the money lands in.
  async function handlePay({ method, cashGiven, split, terminalPayment }: PayArgs) {
    if (cart.length === 0 || !locationId) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const sale = await api.sales.create({
        locationId,
        paymentMethod: method,
        ...(split ? { payments: split } : {}),
        ...(terminalPayment ? { terminalPayment } : {}),
        ...(certificates.length > 0 ? { certificateCodes: certificates.map((c) => c.code!) } : {}),
        // The server decides which lines this actually discounts and claims
        // the coupon itself — the cart's per-line unitPrice below is sent
        // unchanged even for lines the coupon preview shows discounted.
        ...(appliedCoupon ? { couponCode: couponCode.trim() } : {}),
        // The same amount the cart discounted by; the server distributes it
        // with the same function and re-checks the balance and the limit.
        ...(loyaltyActive && loyaltyMember
          ? { loyaltyMemberId: loyaltyMember.id, ...(pointsRequested > 0 ? { loyaltyPointsToRedeem: pointsRequested } : {}) }
          : {}),
        ...(crmOrder ? { crmOrderId: crmOrder.id } : {}),
        ...(customOrder ? { customOrder } : {}),
        ...(checkDiscountSpread && checkDiscount
          ? {
              manualDiscount: checkDiscount.percent !== undefined ? { percent: checkDiscount.percent } : { amount: checkDiscount.amount },
              ...(checkDiscount.approvalToken ? { approvalToken: checkDiscount.approvalToken } : {}),
            }
          : {}),
        items: cart.map((line) => ({
          productId: line.product.id,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          ...(line.markdown ? { fullUnitPrice: line.product.effectivePrice } : {}),
        })),
      });
      // With fiscalisation off there is no receipt, and the short green
      // flash is the whole confirmation — exactly as before.
      if (sale.fiscalReceipt) {
        setReceipt({ amount: total, fiscal: sale.fiscalReceipt });
      } else {
        const change = cashGiven !== undefined ? cashGiven - toPay : 0;
        const points = sale.loyalty
          ? `. Баллы: −${formatPoints(sale.loyalty.pointsRedeemed)}, +${formatPoints(sale.loyalty.pointsEarned)}`
          : "";
        setFlash(
          change > 0
            ? `Продажа проведена — ${formatMoney(total)}. Сдача ${formatMoney(change)}${points}`
            : `Продажа проведена — ${formatMoney(total)}${points}`,
        );
      }
      setLastSale(sale);
      setCashDetails(cashGiven !== undefined ? { given: cashGiven, change: cashGiven - toPay } : null);
      setCart([]);
      setQuery("");
      removeCoupon();
      setLoyaltyMember(null);
      setCrmOrder(null);
      setCustomOrder(null);
      setPointsToRedeem(0);
      setCheckDiscount(null);
      setCertificates([]);
      setChargedButUnrecorded(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось провести продажу");
      // The card was already charged, so this cannot be retried by simply
      // pressing «Картой» again — that would run a second payment. The exact
      // arguments are kept for a retry that re-sends the same transaction.
      if (terminalPayment) {
        setChargedButUnrecorded({ method, cashGiven, split, terminalPayment });
      }
    } finally {
      setIsSubmitting(false);
      focusScan();
    }
  }

  // Reprinting an older receipt is deferred by a beat so the history dialog
  // is really gone from the document first — window.print() captures the DOM
  // as it stands, and printing over an open dialog would put the dialog on
  // the slip. The flag is cleared inside the timeout, not in the effect body:
  // clearing it here would re-run the effect and its own cleanup would cancel
  // the print before it fired.
  useEffect(() => {
    if (!reprintSale) return;
    const timer = setTimeout(() => {
      window.print();
      setReprintSale(null);
    }, 50);
    return () => clearTimeout(timer);
  }, [reprintSale]);

  if (user && !canSell) {
    return <p className="mx-auto max-w-6xl text-sm text-muted">У вас нет прав на оформление продаж.</p>;
  }

  function openCamera() {
    setError(null);
    phoneInputRef.current?.blur();
    setCameraOpen(true);
  }
  // The pieces of the till, laid out in two ways below: the product grid with the check beside it, or the check
  // on the whole screen (`wide`).
  const labelsButton = (
    <>
        {/* Same reason as История: the printer hangs off the monoblock, so
            printing a sticker for a cake means standing at this screen. It
            prints — it does not touch stock, money or the cart — so it needs
            no role of its own. */}
        <button
          onClick={() => setLabelsOpen(true)}
          className="flex shrink-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface-muted"
        >
          <Tag className="h-4 w-4" strokeWidth={1.75} />
          Этикетки
        </button>
    </>
  );
  const screenButton = (
    <>
        {/* Opens the buyer's screen on the monoblock's second display. Once
            per boot — the window then just sits there and follows the cart.
            With two screens it asks which one, every time. */}
        <button
          onClick={async () => {
            const result = await openCustomerDisplay();
            if (result.kind === "blocked") {
              setError("Браузер заблокировал новое окно. Разрешите всплывающие окна для этого сайта.");
            } else if (result.kind === "needs-pick") {
              setScreenPicker({ screens: result.screens, hostIndex: result.hostIndex });
            } else if (result.kind !== "placed") {
              setFlash("Экран покупателя открыт. Перетащите окно на второй экран пальцем за верхний край.");
            }
          }}
          className="flex shrink-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface-muted max-md:hidden"
        >
          <MonitorSmartphone className="h-4 w-4" strokeWidth={1.75} />
          Экран покупателя
        </button>
    </>
  );
  const reloadButton = (
    <>
        <button
          onClick={reloadPage}
          title="Обновить товары, цены и остатки"
          className="flex shrink-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface-muted"
        >
          <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
          Обновить
        </button>
    </>
  );
  const checkHeader = (
    <>
          <div className={clsx("flex items-center justify-between border-b border-border px-5", wide ? "flex-wrap gap-2 py-2.5" : "py-4")}>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className={clsx("font-semibold text-foreground", wide ? "mr-1 text-lg" : "text-sm")}>
                Чек{wide && cart.length > 0 ? ` · ${cart.length} поз.` : ""}
              </h2>
              {!wide && (
                <button
                  onClick={() => setWide(true)}
                  title="Чек на весь экран"
                  aria-label="Чек на весь экран"
                  className="flex items-center gap-1.5 rounded-lg border border-border p-1.5 text-xs font-medium text-muted transition hover:text-foreground max-lg:hidden"
                >
                  <Maximize2 className="h-4 w-4" strokeWidth={1.75} />
                  {cart.length === 0 && "На весь экран"}
                </button>
              )}
              {wide && (
                <button
                  onClick={() => {
                    setQuery("");
                    setCatalogOpen(!showCatalogue);
                  }}
                  className="flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-semibold text-foreground transition hover:border-accent hover:text-accent"
                >
                  {showCatalogue ? <ArrowLeft className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}
                  {showCatalogue ? "К чеку" : "Все товары"}
                </button>
              )}
              {wide &&
                !!locationId &&
                quickItems.map((p) => (
                  <button
                    key={`quick-${p.id}`}
                    onClick={() => {
                      pickProduct(p);
                      focusScan();
                    }}
                    className="flex items-center gap-1.5 rounded-xl border border-accent px-3 py-2 text-sm font-semibold text-foreground transition active:scale-[0.98]"
                  >
                    <Plus className="h-4 w-4 text-accent" />
                    {p.name}
                    <span className="text-accent">{formatMoney(p.effectivePrice)}</span>
                  </button>
                ))}
            </div>
            {cart.length > 0 && (
              <div className="flex items-center gap-2">
                {!customOrder && !chargedButUnrecorded && (
                  <button
                    onClick={parkCheck}
                    className="flex items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-sm font-semibold text-foreground transition hover:border-accent hover:text-accent"
                  >
                    <PauseCircle className="h-4 w-4" />
                    Отложить
                  </button>
                )}
                <button
                  onClick={() => {
                    setCart([]);
                    removeCoupon();
                    setLoyaltyMember(null);
                    setCrmOrder(null);
                    setCustomOrder(null);
                    setPointsToRedeem(0);
                    setCertificates([]);
                    focusScan();
                  }}
                  className={clsx("font-medium text-muted transition hover:text-foreground", wide ? "px-3 py-2 text-sm" : "px-1 text-xs")}
                >
                  Очистить
                </button>
              </div>
            )}
          </div>
    </>
  );
  const parkedBlock = (
    <>
          {parkedHere.length > 0 && (
            <div className="border-b border-border px-3 py-2.5">
              <p className="mb-1.5 px-1 text-xs font-medium text-muted">Отложенные чеки</p>
              <div className="flex flex-wrap gap-2">
                {parkedHere.map((p) => (
                  <div key={p.id} className="flex items-stretch overflow-hidden rounded-xl border border-amber-300 bg-amber-50">
                    <button
                      onClick={() => resumeParked(p)}
                      disabled={!!chargedButUnrecorded || payMode !== null}
                      className="px-3 py-2 text-left transition hover:bg-amber-100 disabled:opacity-50"
                    >
                      <span className="block text-sm font-semibold text-amber-900">
                        {formatMoney(p.total)} · {formatQuantity(p.itemCount)} поз.
                      </span>
                      <span className="block text-xs text-amber-800">
                        {new Date(p.savedAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}
                        {p.member ? ` · ${p.member.name ?? "клиент с картой"}` : ""}
                      </span>
                    </button>
                    <button
                      onClick={() => setParkedToDrop(p)}
                      aria-label="Удалить отложенный чек"
                      className="border-l border-amber-300 px-2.5 text-amber-800 transition hover:bg-amber-100"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
    </>
  );
  const checkLines = cart.map((line) => {
                const couponPercent = couponPercentFor(line);
                return (
                <div
                  key={line.key}
                  data-line={line.key}
                  className={
                    wide
                      ? clsx(
                          "flex flex-col justify-between rounded-2xl border bg-surface px-3.5 py-2.5",
                          line.key === lastLineKey ? "border-accent ring-1 ring-accent" : "border-border",
                        )
                      : "border-b border-border px-5 py-3"
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className={clsx("font-semibold text-foreground", wide && !denseLines ? "text-lg leading-snug" : "text-base")}>
                      {line.product.name}
                      {line.product.isOpenPrice && (
                        <span className="ml-1 text-muted">· {formatMoney(line.unitPrice)}</span>
                      )}
                      {line.product.isCustomOrder && customOrder && (
                        <button
                          onClick={() => setCustomOrderOpen(true)}
                          className="mt-0.5 block text-left text-xs font-normal text-muted hover:text-foreground"
                        >
                          {customOrder.customerName} · заберут {formatDue(customOrder.dueAt)} · изменить
                        </button>
                      )}
                    </span>
                    <button
                      onClick={() => changeLine(line.key, 0)}
                      aria-label={`Убрать ${line.product.name}`}
                      className={clsx("shrink-0 text-muted transition hover:text-red-600", wide && "-mr-1.5 -mt-1 p-2")}
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <div className={clsx("flex items-center gap-2", line.product.isCustomOrder && "invisible")}>
                      {isWeighedUnit(line.product.unit) ? (
                        // Sold by weight: no ±1 kg; a tap re-weighs the line on our pad.
                        <button
                          type="button"
                          onClick={() => setWeighing({ product: line.product, lineKey: line.key, initial: line.quantity })}
                          className="rounded-xl border border-border px-3 py-1.5 text-base font-semibold tabular-nums text-foreground transition hover:border-accent"
                        >
                          {formatQuantity(line.quantity)} кг
                        </button>
                      ) : (
                        <>
                          <QtyButton
                            large={wide && !denseLines}
                            onClick={() => changeLine(line.key, line.quantity - 1)}
                            label={`Меньше ${line.product.name}`}
                          >
                            <Minus className="h-3.5 w-3.5" strokeWidth={2} />
                          </QtyButton>
                          <span className="min-w-[3rem] text-center text-base font-semibold text-foreground">
                            {formatQuantity(line.quantity)} {UNIT_LABELS_RU[line.product.unit]}
                          </span>
                          <QtyButton
                            large={wide && !denseLines}
                            onClick={() => setLineQuantity(line.key, line.quantity + 1)}
                            label={`Больше ${line.product.name}`}
                          >
                            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                          </QtyButton>
                        </>
                      )}
                    </div>
                    <div className="text-right">
                      {wide && denseLines && !line.markdown && couponPercent === null && !line.product.isOpenPrice && !line.product.isCustomOrder && (
                        <button
                          type="button"
                          onClick={() => setMarkdownFor((key) => (key === line.key ? null : line.key))}
                          aria-label={`Уценка ${line.product.name}`}
                          className="mr-2 rounded-lg border border-border px-2 py-1 text-xs font-medium text-muted"
                        >
                          %
                        </button>
                      )}
                      {(line.markdown || couponPercent !== null) && (
                        // The old price crossed out, so the cashier can see at
                        // a glance that this line really is discounted.
                        <span className="mr-2 text-xs text-muted line-through">
                          {formatMoney((line.markdown ? line.product.effectivePrice : line.unitPrice) * line.quantity)}
                        </span>
                      )}
                      <span
                        className={clsx(
                          "font-bold",
                          wide && !denseLines ? "text-lg" : "text-base",
                          line.markdown ? "text-amber-800" : couponPercent !== null ? "text-accent" : "text-foreground",
                        )}
                      >
                        {formatMoney(displayUnitPrice(line) * line.quantity)}
                      </span>
                    </div>
                  </div>

                  {/* Full price needs no action at all — this is the only
                      button, and it is only for stale goods. An open-price
                      line has no full price to halve, so it is not offered.
                      Not offered either on a line the applied coupon already
                      discounts by category — the two never stack, and there
                      is nothing for the cashier to toggle: the coupon's
                      discount is automatic. */}
                  {!line.product.isOpenPrice &&
                    !line.product.isCustomOrder &&
                    couponPercent === null &&
                    (!wide || !denseLines || line.markdown !== null || markdownFor === line.key) && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-muted">Уценка:</span>
                      {MARKDOWN_PERCENTS.map((percent) => (
                        <button
                          key={percent}
                          onClick={() => {
                            toggleMarkdown(line.key, percent);
                            focusScan();
                          }}
                          className={clsx(
                            "rounded-lg border px-2.5 py-1 text-xs font-medium transition",
                            line.markdown === percent
                              ? "border-amber-300 bg-amber-50 text-amber-800"
                              : "border-border text-muted hover:bg-surface-muted hover:text-foreground",
                          )}
                        >
                          {line.markdown === percent ? `−${percent}% ✓` : `−${percent}%`}
                        </button>
                      ))}
                    </div>
                  )}
                  {couponPercent !== null && (
                    <span className="mt-2 inline-block rounded-lg border border-accent/30 bg-accent/10 px-2.5 py-1 text-xs font-medium text-accent">
                      {appliedCoupon?.promotionName} −{couponPercent}%
                    </span>
                  )}
                </div>
                );
              });
  const loyaltyCard = loyaltySettings?.enabled ? (
              <PosLoyaltyBlock
                onCamera={phone ? () => openCamera() : undefined}
                allowRegister={!!loyaltySettings?.tillRegistration}
                member={loyaltyMember}
                onMemberChange={setLoyaltyMember}
                onCard={(raw) => {
                  attachCard(raw);
                  focusScan();
                }}
                pointsToRedeem={pointsToRedeem}
                onPointsChange={setPointsToRedeem}
                cap={pointsCap}
                discount={pointsDiscount?.total ?? 0}
                withoutPoints={withoutPoints}
              />
  ) : null;
  const loyaltyBlock = (
    <>
          {loyaltyCard && (
            <div ref={loyaltyRef} className={clsx("border-border px-5 py-3", wide ? "border-b" : "border-t")}>
              {loyaltyCard}
            </div>
          )}
    </>
  );
  const checkExtras = (
    <>
          {/* A coupon is applied once per sale, not per line — matching it
              here rather than in the payment dialogs keeps the discount
              visible on the cart itself while the cashier is still building
              the order, same as the markdown toggle above. */}
          <div className="border-t border-border px-5 py-3">
            {appliedCoupon ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent/10 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-accent">{appliedCoupon.promotionName}</p>
                  <p className="text-xs text-muted">Купон «{couponCode.trim().toUpperCase()}» применён</p>
                </div>
                <button
                  onClick={removeCoupon}
                  aria-label="Отменить купон"
                  className="shrink-0 text-muted transition hover:text-red-600"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => {
                    // The scanner fired while the cursor stood here.
                    if (/^\d+$/.test(e.target.value) && parseCardPayload(e.target.value)) {
                      setCouponCode("");
                      attachCard(e.target.value);
                      focusScan();
                      return;
                    }
                    setCouponCode(e.target.value.toUpperCase());
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      applyCoupon();
                    }
                  }}
                  placeholder="Код купона"
                  className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 py-2 text-sm uppercase text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
                />
                <button
                  onClick={applyCoupon}
                  disabled={!couponCode.trim() || couponLoading}
                  className="shrink-0 rounded-xl border border-border px-3 py-2 text-sm font-medium text-foreground transition hover:bg-surface-muted disabled:opacity-40"
                >
                  {couponLoading ? "…" : "Применить"}
                </button>
              </div>
            )}
            {couponError && <p className="mt-1.5 text-xs text-red-600">{couponError}</p>}
          </div>

          <div className="space-y-2 border-t border-border px-5 py-3">
            <PosCustomOrderButtons
              onNew={() => {
                if (cart.length > 0 && !customOrder) {
                  setError("Заказ торта пробивается отдельным чеком — сначала пробейте или очистите этот чек.");
                  return;
                }
                setCustomOrderOpen(true);
              }}
              onList={() => setOrdersOpen(true)}
              onCertificate={() => setCertificatesOpen(true)}
            />
            {!customOrder && <PosOrderBlock order={crmOrder} onChange={setCrmOrder} />}
          </div>

          <div className="border-t border-border px-5 py-3">
            {checkDiscount && checkDiscountSpread ? (
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-foreground">
                  Скидка {checkDiscount.percent !== undefined ? `${checkDiscount.percent}%` : formatMoney(checkDiscount.amount ?? 0)} · −{formatMoney(checkDiscountSpread.total)}
                  {checkDiscount.approverName && <span className="ml-1 text-xs text-muted">({checkDiscount.approverName})</span>}
                </span>
                <button onClick={() => setCheckDiscount(null)} aria-label="Убрать скидку" className="text-muted hover:text-red-600">
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setDiscountOpen(true)}
                disabled={cart.length === 0 || !!appliedCoupon || pointsRequested > 0}
                className="flex items-center gap-2 text-sm font-medium text-foreground transition hover:text-accent disabled:opacity-40"
              >
                <Percent className="h-4 w-4" strokeWidth={1.75} />
                Скидка на чек
              </button>
            )}
          </div>
    </>
  );
  // The point's shared login never takes money: the PIN comes before any terminal is touched.
  const startPay = (mode: PayMode) => (user?.sharedTill ? setPinLoginOpen(true) : setPayMode(mode));
  const byCertificate = cart.length > 0 && certificates.length > 0 && toPay <= 0;
  const certificateRows = (
    <>
            {certificates.length > 0 && (
              <div className="mb-3 space-y-1.5">
                {certificateUses.map(({ certificate, covered: part }) => (
                  <div key={certificate.id} className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm">
                    <span className="font-semibold text-emerald-900">
                      Сертификат № {certificate.number} на {formatMoney(certificate.amount)}
                    </span>
                    <span className="flex items-center gap-2 font-semibold text-emerald-900">
                      −{formatMoney(part)}
                      <button
                        onClick={() => setCertificates((current) => current.filter((c) => c.id !== certificate.id))}
                        disabled={!!chargedButUnrecorded}
                        aria-label="Убрать сертификат"
                        className="p-1 text-emerald-900 hover:text-red-600 disabled:opacity-40"
                      >
                        <X className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </span>
                  </div>
                ))}
                {cart.length > 0 && burning > 0 && <p className="text-sm font-medium text-amber-700">{formatMoney(burning)} сгорит: сертификат действует один раз</p>}
              </div>
            )}
    </>
  );
  const chargedNotice = (
    <>
            {/* The card has been charged but the sale did not record. Every
                payment button is blocked while this stands, because each one
                would run a SECOND payment — the only way out is to record the
                same transaction again. */}
            {chargedButUnrecorded && (
              <div className="mb-3 rounded-xl bg-amber-50 px-4 py-3">
                <p className="text-sm font-medium text-amber-900">
                  Оплата на терминале прошла, но продажа не записалась
                </p>
                <p className="mt-1 text-sm text-amber-800">
                  Деньги с покупателя уже списаны. <strong>Не проводите оплату заново.</strong>
                </p>
                <button
                  type="button"
                  onClick={() => handlePay(chargedButUnrecorded)}
                  disabled={isSubmitting}
                  className="mt-2 w-full rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground transition hover:opacity-90 disabled:opacity-40"
                >
                  {isSubmitting ? "…" : "Записать продажу ещё раз"}
                </button>
              </div>
            )}
    </>
  );
  const payBlock = (
    <>
          <div className="shrink-0 border-t border-border px-5 py-4">
            {certificateRows}
            <div className="mb-4 flex items-end justify-between">
              <span className="text-base text-muted">{certificates.length > 0 ? "К оплате" : "Итого"}{itemCount > 0 ? ` · ${formatQuantity(itemCount)} шт` : ""}</span>
              <span className="text-3xl font-bold text-foreground">{formatMoney(toPay)}</span>
            </div>
            {chargedNotice}
            {/* Every button opens a dialog rather than settling on the spot:
                a stray tap must never be a completed sale, and the cashier
                gets one place to change their mind. */}
            <div className="grid grid-cols-2 gap-2">
              {byCertificate && (
                <button
                  onClick={() => startPay("certificate")}
                  disabled={isSubmitting || !locationId || chargedButUnrecorded !== null}
                  className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3.5 text-base font-semibold text-accent-foreground transition hover:opacity-90 disabled:opacity-40"
                >
                  <Gift className="h-5 w-5" strokeWidth={1.75} />
                  {isSubmitting ? "…" : "Оплатить сертификатом"}
                </button>
              )}
              {!byCertificate && PAYMENT_BUTTONS.map(({ mode, label, icon: Icon }) => (
                <button
                  key={mode}
                  onClick={() => startPay(mode)}
                  disabled={cart.length === 0 || isSubmitting || !locationId || chargedButUnrecorded !== null}
                  className={clsx(
                    "flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-base font-semibold transition hover:opacity-90 disabled:opacity-40",
                    mode === "mixed"
                      ? "col-span-2 border border-border bg-surface text-foreground hover:bg-surface-muted"
                      : "bg-accent text-accent-foreground",
                  )}
                >
                  <Icon className="h-5 w-5" strokeWidth={1.75} />
                  {isSubmitting ? "…" : label}
                </button>
              ))}
            </div>
          </div>
    </>
  );
  const catalogue = (
    <>
          <div className="mb-3 flex flex-wrap items-center gap-1 rounded-xl bg-surface-muted p-1">
            <CategoryChip active={categoryId === ""} onClick={() => setCategoryId("")}>
              Все
            </CategoryChip>
            {sellableCategories.map((c) => (
              <CategoryChip key={c.id} active={categoryId === c.id} onClick={() => setCategoryId(c.id)}>
                {c.name}
              </CategoryChip>
            ))}
          </div>

          {/* Column count follows the width of THIS column, not the width of
              the window. Breakpoints answered the wrong question: on the
              tablet the grid stayed at four wide columns with room for six,
              and on the shop's monoblock the same rule would have squeezed
              five columns into 646px and wrapped every name onto three
              lines. auto-fill just fits as many ~150px tiles as there is
              room for, on both. */}
          <div
            ref={gridTap.ref}
            {...gridTap.handlers}
            className="grid touch-pan-y select-none grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5"
          >
            {/* Pinned quick-add buttons (e.g. Пакет) — always first, regardless
                of category/search, so a cashier reaches them in one tap. */}
            {!wide &&
              !!locationId &&
              quickItems.map((p) => (
                <button
                  key={`quick-${p.id}`}
                  onClick={() => {
                    pickProduct(p);
                    focusScan();
                  }}
                  className="flex min-h-[5.5rem] flex-col justify-between gap-2 rounded-2xl border border-accent bg-accent/5 p-2.5 text-left transition hover:shadow-card active:scale-[0.98]"
                >
                  <span className="line-clamp-3 text-base font-semibold text-foreground">{p.name}</span>
                  <span className="text-lg font-bold text-accent">
                    {formatMoney(p.effectivePrice)}
                    {isWeighedUnit(p.unit) && <span className="text-sm font-semibold"> / кг</span>}
                  </span>
                </button>
              ))}
            {visibleProducts.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  pickProduct(p);
                  // Found by a typed name: the search is done, back to the check.
                  if (wide) setQuery("");
                  focusScan();
                }}
                // Bigger and heavier than the rest of the app on purpose: this
                // grid is read at arm's length, off-axis, on a glossy panel.
                // Height follows the name instead of being fixed at three
                // lines for everyone — most names are one line, and the
                // reserved space for the other two was pushing whole rows of
                // products below the fold.
                className="flex min-h-[5.5rem] flex-col justify-between gap-2 rounded-2xl border border-border bg-surface p-2.5 text-left transition hover:border-accent hover:shadow-card active:scale-[0.98]"
              >
                {/* A photo only where one was uploaded: tiles without stay compact. */}
                {p.photoVersion ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={productPhotoUrl(p) ?? undefined} alt="" loading="lazy" draggable={false} className="aspect-[4/3] w-full rounded-xl object-cover" />
                ) : null}
                <span className="line-clamp-3 text-base font-semibold text-foreground">{p.name}</span>
                <span className="text-lg font-bold text-accent">
                    {formatMoney(p.effectivePrice)}
                    {isWeighedUnit(p.unit) && <span className="text-sm font-semibold"> / кг</span>}
                  </span>
              </button>
            ))}
            {visibleProducts.length === 0 && (
              <p className="col-span-full py-12 text-center text-sm text-muted">
                {normalizedQuery ? "Ничего не найдено" : "Нет товаров для продажи"}
              </p>
            )}
          </div>
          <ScrollButtons targetRef={gridTap.ref} />
    </>
  );

  // ── The phone ───────────────────────────────────────────────────────────
  const phoneLines: PhoneLine[] = phone
    ? cart.map((line) => {
        const couponPercent = couponPercentFor(line);
        return {
          key: line.key,
          name: line.product.name,
          quantity: line.quantity,
          unit: UNIT_LABELS_RU[line.product.unit],
          weighed: isWeighedUnit(line.product.unit),
          unitPrice: displayUnitPrice(line),
          fullPrice: fullPriceOf(line),
          markdown: line.markdown,
          coupon: couponPercent !== null ? `${appliedCoupon?.promotionName ?? "Купон"} −${couponPercent}%` : null,
          order: line.product.isCustomOrder && customOrder ? `${customOrder.customerName} · ${formatDue(customOrder.dueAt)} · изменить` : null,
        };
      })
    : [];
  const openedLine = phoneLines.find((line) => line.key === phoneLine);
  const countedLine = cart.find((line) => line.key === typingQuantity);
  const lastPhoneLine = phoneLines.find((line) => line.key === lastLineKey);
  const phoneActions: PhoneAction[] = [
    {
      label: "Заказ торта",
      icon: CakeSlice,
      onClick: () =>
        cart.length > 0 && !customOrder
          ? setError("Заказ торта пробивается отдельным чеком — сначала пробейте или очистите этот чек.")
          : setCustomOrderOpen(true),
    },
    { label: "Заказы", icon: ClipboardList, onClick: () => setOrdersOpen(true) },
    { label: "Сертификат", icon: Gift, onClick: () => setCertificatesOpen(true) },
    ...(user && LOYALTY_TILL_ROLES.includes(user.role) ? [{ label: "Карта клиента", icon: UserRound, onClick: () => setLoyaltyOpen(true) }] : []),
    { label: "Сменить кассира", icon: Users, onClick: () => setPinLoginOpen(true) },
    { label: "Терминал Kaspi", icon: CreditCard, onClick: () => setTerminalSettingsOpen(true) },
    { label: "Обновить", icon: RefreshCw, onClick: reloadPage },
    ...(isTillStaff ? [] : [{ label: "Меню программы", icon: LayoutGrid, onClick: () => window.dispatchEvent(new Event("open-app-menu")) }]),
    { label: "Выйти", icon: LogOut, onClick: logout },
  ];
  const phoneTill = phone && (
    <PhoneTill
      place={
        isOrgWide ? (
          <span className="relative flex items-center gap-1">
            <span className="truncate">{activeLocationName ?? "Точка"}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-muted" strokeWidth={2} />
            <select value={locationId} onChange={(e) => setLocationId(e.target.value)} aria-label="Точка продажи" className="absolute inset-0 w-full opacity-0">
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </span>
        ) : (
          (activeLocationName ?? "Касса")
        )
      }
      cashier={user?.sharedTill ? "Кассир не выбран" : (user?.fullName ?? "Кассир")}
      onCashier={() => setPinLoginOpen(true)}
      onHistory={() => setHistoryOpen(true)}
      onMore={() => setMoreOpen(true)}
      onCamera={openCamera}
      inputRef={phoneInputRef}
      query={query}
      onQuery={setQuery}
      onSubmitQuery={() => (phoneResults.length === 1 ? (pickProduct(phoneResults[0]), setQuery("")) : phoneInputRef.current?.blur())}
      results={phoneResults}
      inCheck={new Map(cart.map((line) => [line.product.id, line.quantity]))}
      onPick={(p) => {
        navigator.vibrate?.(15);
        pickProduct(p);
        setQuery("");
      }}
      quick={locationId ? quickItems : []}
      lines={phoneLines}
      lastLineKey={lastLineKey}
      onQuantity={changeLine}
      onTypeQuantity={(key) => {
        const line = cart.find((l) => l.key === key);
        if (!line) return;
        if (isWeighedUnit(line.product.unit)) setWeighing({ product: line.product, lineKey: key, initial: line.quantity });
        else setTypingQuantity(key);
      }}
      onLine={setPhoneLine}
      onOrder={() => setCustomOrderOpen(true)}
      onPark={!customOrder && !chargedButUnrecorded ? parkCheck : undefined}
      onClear={() => setClearAsked(true)}
      parked={parkedHere.length > 0 ? <div className="mb-2 overflow-hidden rounded-2xl border border-border bg-surface">{parkedBlock}</div> : null}
      extras={<div className="[&>*:first-child]:border-t-0">{checkExtras}</div>}
      extrasActive={!!appliedCoupon || !!couponError || !!checkDiscount || !!crmOrder}
      customer={loyaltyCard}
      idle={
        receipt ? (
          <ReceiptPanel amount={receipt.amount} fiscal={receipt.fiscal} onClose={() => setReceipt(null)} onPrint={() => window.print()} />
        ) : flash && lastSale ? (
          <PhoneSaleDone
            total={lastSale.totalAmount}
            change={cashDetails?.change ?? 0}
            points={lastSale.loyalty ? `Баллы: −${formatPoints(lastSale.loyalty.pointsRedeemed)}, +${formatPoints(lastSale.loyalty.pointsEarned)}` : null}
            onPrint={() => window.print()}
            onNext={() => setFlash(null)}
          />
        ) : (
          locationId && (
            <div className="overflow-hidden rounded-2xl border border-border [&>div]:border-b-0">
              <PosCardShare locationId={locationId} reloadKey={lastSale} />
            </div>
          )
        )
      }
      notices={
        user?.sharedTill || missingLocation || error || phoneZoom > 1 ? (
          <>
            {phoneZoom > 1 && (
              <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900">В браузере включена «Версия для ПК». Выключите её в меню браузера.</p>
            )}
            {user?.sharedTill && (
              <button
                type="button"
                onClick={() => setPinLoginOpen(true)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border-2 border-accent bg-surface px-4 py-3 text-left"
              >
                <span className="text-base font-semibold leading-tight text-foreground">Кассир не выбран</span>
                <span className="shrink-0 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground">Ввести PIN</span>
              </button>
            )}
            {missingLocation && (
              <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Вам не назначена точка продаж. Её указывает владелец в Настройках, в карточке сотрудника.</p>
            )}
            {error && (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">
                <span>{error}</span>
                <button type="button" onClick={() => setError(null)} aria-label="Скрыть ошибку" className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center">
                  <X className="h-5 w-5" strokeWidth={1.75} />
                </button>
              </div>
            )}
          </>
        ) : null
      }
      payNotices={
        <>
          {certificateRows}
          {chargedNotice}
        </>
      }
      total={toPay}
      itemCount={itemCount}
      payLabel={certificates.length > 0 ? "К оплате" : "Итого"}
      onPay={startPay}
      payDisabled={cart.length === 0 || isSubmitting || !locationId || chargedButUnrecorded !== null}
      byCertificate={byCertificate}
      busy={isSubmitting}
    />
  );

  return (
    <>
    {phoneTill}
    {cameraOpen && (
      <CameraScan onCode={handleCameraCode} onClose={() => setCameraOpen(false)}>
        <div className="shrink-0 bg-surface px-4 pt-3 text-foreground" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
          <p className={clsx("mb-2 min-h-[1.5rem] truncate text-base font-medium", error ? "text-red-600" : "text-foreground")}>
            {error ?? (lastPhoneLine ? `${lastPhoneLine.name} · ${formatQuantity(lastPhoneLine.quantity)} ${lastPhoneLine.weighed ? "кг" : "шт"}` : "Чек пуст")}
          </p>
          <button type="button" onClick={() => setCameraOpen(false)} className="flex h-14 w-full items-center justify-between rounded-2xl bg-accent px-5 text-lg font-semibold text-accent-foreground">
            <span>Готово</span>
            <span>{cart.length > 0 ? formatMoney(toPay) : ""}</span>
          </button>
        </div>
      </CameraScan>
    )}
    {openedLine && (
      <PhoneLineSheet
        line={openedLine}
        percents={MARKDOWN_PERCENTS}
        onMarkdown={(percent) => {
          toggleMarkdown(openedLine.key, percent);
          setPhoneLine(null);
        }}
        onRemove={() => {
          setPhoneLine(null);
          changeLine(openedLine.key, 0);
        }}
        onClose={() => setPhoneLine(null)}
      />
    )}
    {countedLine && (
      <NumberKeypadModal
        title={countedLine.product.name}
        initial={countedLine.quantity}
        max={999}
        maxDigits={3}
        unit="шт"
        onClose={() => setTypingQuantity(null)}
        onDone={(quantity) => {
          setTypingQuantity(null);
          if (quantity > 0) changeLine(countedLine.key, quantity);
        }}
      />
    )}
    {clearAsked && (
      <Modal title="Очистить чек?" onClose={() => setClearAsked(false)}>
        <div className="flex gap-2">
          <button onClick={() => setClearAsked(false)} className="h-14 flex-1 rounded-2xl border border-border text-base font-semibold text-foreground">
            Оставить
          </button>
          <button
            data-submit
            onClick={() => {
              emptyCheck();
              setClearAsked(false);
            }}
            className="h-14 flex-1 rounded-2xl bg-red-600 text-base font-semibold text-white"
          >
            Очистить
          </button>
        </div>
      </Modal>
    )}
    {phone && moreOpen && <PhoneMoreSheet actions={phoneActions} onClose={() => setMoreOpen(false)} />}
    {!phone && (
    <>
    {/* The width cap is in pixels, not rem: a smaller screen scale (UiScaleControl)
        makes text and buttons smaller, not the till narrower. */}
    <div className={clsx("mx-auto print:hidden", wide ? "max-w-[1800px]" : "max-w-[1280px]")}>
      {user?.sharedTill && (
        <button
          type="button"
          onClick={() => setPinLoginOpen(true)}
          className="mb-3 flex w-full items-center justify-between gap-3 rounded-2xl border-2 border-accent bg-surface px-5 py-4 text-left"
        >
          <span className="text-base font-semibold text-foreground">Кассир не выбран — продавать можно только под своим PIN</span>
          <span className="shrink-0 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground">Ввести PIN</span>
        </button>
      )}
      {/* No «Касса» heading and no strapline. On a 768px-tall monoblock the
          title, its subtitle and their margins cost 72px — half a row of
          products — to tell a cashier, whose screen has nothing else on it,
          which screen they are on. The controls that did earn their place
          move onto the scan row instead. */}
      <div className="mb-3 flex items-center gap-3 max-md:gap-2">
        <div className="relative flex-1 max-md:basis-full">
          <ScanLine
            className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted"
            strokeWidth={1.75}
          />
          <input
            ref={scanRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            // A tap opens the till's own keyboard with the matches under it: the monoblock's system
            // keyboard is switched off. A scanner or a physical keyboard still types straight in.
            onClick={() => setSearchOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || (e.key === "Tab" && query.trim())) {
                e.preventDefault();
                handleScanSubmit();
              }
            }}
            placeholder="Отсканируйте товар или начните вводить название…"
            className="w-full rounded-2xl border border-border bg-surface py-3 pl-12 pr-4 text-lg text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
        </div>

        {/* The till is the only screen a cashier can reach, so checking what
            was already sold has to live here — the Продажи module is closed
            to them by design. */}
        <button
          onClick={() => setHistoryOpen(true)}
          className="flex shrink-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface-muted"
        >
          <History className="h-4 w-4" strokeWidth={1.75} />
          История
        </button>
        {/* Loyalty stage 1: find or register a retail customer by phone and
            record their consent. It does not attach the customer to the
            cart — that comes with the points (stage 3). */}
        {user && LOYALTY_TILL_ROLES.includes(user.role) && (
          <button
            onClick={() => setLoyaltyOpen(true)}
            className="flex shrink-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface-muted"
          >
            <UserRound className="h-4 w-4" strokeWidth={1.75} />
            Клиент
          </button>
        )}
        {!wide && labelsButton}
        {!wide && screenButton}
        <button
          onClick={() => setPinLoginOpen(true)}
          title="Сменить кассира"
          className="flex shrink-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface-muted"
        >
          <Users className="h-4 w-4" strokeWidth={1.75} />
          {user?.sharedTill ? "Введите PIN" : (user?.fullName.split(" ")[0] ?? "Кассир")}
        </button>
        {!wide && reloadButton}
        {!wide && <UiScaleControl />}
        {!wide && <UiPaletteControl />}
        {/* Connecting the terminal used to live only in Настройки, behind
            OWNER/ADMIN — fine for the one-time first setup, but a terminal
            that drops overnight (network blip, a reboot, an expired token)
            leaves a cashier stuck with no owner in the room. The pairing
            itself still has to happen on this exact machine, standing next
            to this exact terminal, so it belongs on the one screen a cashier
            can actually reach — this button, not a role change. */}
        <button
          onClick={() => setTerminalSettingsOpen(true)}
          title="Терминал Kaspi"
          className="flex shrink-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface-muted"
        >
          <CreditCard className="h-4 w-4" strokeWidth={1.75} />
          <span
            className={clsx("h-2 w-2 rounded-full", terminalPaired ? "bg-emerald-500" : "bg-red-400")}
            aria-hidden
          />
        </button>
        {wide && (
          <button
            onClick={() => setMoreOpen(true)}
            className="flex shrink-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface-muted"
          >
            <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />
            Ещё
          </button>
        )}
        {/* Which point this till is selling at is shown to EVERYONE, not just
            to whoever may switch it. Prices differ per point, so a cashier
            who cannot see the point cannot tell the prices are the wrong
            ones — which is exactly how a till ended up quietly selling at
            another shop's prices. */}
        {isOrgWide ? (
          <select
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
            className="shrink-0 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          >
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>
        ) : (
          activeLocationName && (
            <div className="shrink-0 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm">
              <span className="text-muted">Точка: </span>
              <span className="font-medium text-foreground">{activeLocationName}</span>
            </div>
          )
        )}
      </div>

      {missingLocation && (
        <div className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Вам не назначена точка продаж, поэтому касса не знает, по каким ценам продавать. Обратитесь к
          владельцу — точка указывается в Настройках, в карточке сотрудника.
        </div>
      )}

      {/* Deliberately has no timeout. The cashier asks the buyer whether they
          want a slip, and that conversation routinely outlasts any timer — a
          confirmation that disappears mid-question is the one thing this bar
          must not do. It clears when the next order is started, or when the
          cashier presses «Без чека». Printing does not clear it, so a jammed
          or empty printer can simply be printed to again. */}
      {flash && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-100 px-4 py-3 text-base font-semibold text-emerald-900">
          <span>{flash}</span>
          {lastSale && (
            <div className="flex shrink-0 items-center gap-2">
              <button
                onClick={() => window.print()}
                className="flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-sm font-semibold text-emerald-900 transition hover:bg-emerald-50"
              >
                <Printer className="h-4 w-4" strokeWidth={1.75} />
                Печать
              </button>
              <button
                onClick={() => {
                  setFlash(null);
                  focusScan();
                }}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-emerald-900 transition hover:bg-emerald-200"
              >
                Без чека
              </button>
            </div>
          )}
        </div>
      )}
      {receipt && (
        <ReceiptPanel
          amount={receipt.amount}
          fiscal={receipt.fiscal}
          onClose={() => setReceipt(null)}
          onPrint={() => window.print()}
        />
      )}
      {error && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button onClick={() => setError(null)} aria-label="Скрыть ошибку" className="shrink-0">
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {/* 340, not 380: the receipt column is mostly empty most of the time,
          and every pixel it gives back is a pixel of product grid on a
          screen that has none to spare. */}
      {/* On a phone the check sits under the product grid: a bar at the bottom jumps to it. */}
      {cart.length > 0 && !checkInView && (
        <button
          onClick={() => document.getElementById("pos-check")?.scrollIntoView({ behavior: "smooth" })}
          className="fixed inset-x-4 bottom-4 z-30 flex items-center justify-between rounded-2xl bg-accent px-5 py-3.5 text-sm font-medium text-accent-foreground shadow-card lg:hidden"
        >
          <span>Чек · {cart.length} поз.</span>
          <span>{formatMoney(total)}</span>
        </button>
      )}
      {!wide && (
      <div className="grid gap-5 pb-20 lg:grid-cols-[1fr_400px] lg:pb-0">
        <div>
          {catalogue}
        </div>

        <div id="pos-check" ref={checkPanelRef} style={checkMaxHeight ? { maxHeight: checkMaxHeight } : undefined} className="flex h-fit scroll-mt-4 flex-col rounded-2xl border border-border bg-surface shadow-card lg:sticky lg:top-4 lg:overflow-hidden">
          {checkHeader}
          {parkedBlock}
          {locationId && <PosCardShare locationId={locationId} reloadKey={lastSale} />}

          {/* Lines, coupon, orders, discount and the bonus card scroll together INSIDE the check on a
              wide screen; «Итого» and the pay buttons below stay on screen whatever the monoblock's size
              (owner, 03.12.2026: on some monoblocks the pay buttons went below the screen). */}
          <div ref={checkScrollRef} className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
          <div className="max-h-[45vh] overflow-y-auto lg:max-h-none lg:overflow-visible">
            {cart.length === 0 ? (
              <p className="px-5 py-12 text-center text-sm text-muted">Отсканируйте или выберите товар</p>
            ) : (
              checkLines
            )}
          </div>

          {checkExtras}
          {loyaltyBlock}
          </div>

          {payBlock}
        </div>
      </div>
      )}

      {/* «Чек на весь экран»: the lines run across and then down, everything the check needs stands beside them. */}
      {wide && (
        <div className="flex gap-4" style={{ height: checkMaxHeight ?? undefined }} ref={checkPanelRef}>
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
            {checkHeader}
            {parkedBlock}
            <div ref={linesAreaRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-surface-muted p-3">
              {showCatalogue ? (
                catalogue
              ) : cart.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-4">
                  <button
                    onClick={() => setSearchOpen(true)}
                    className="flex items-center gap-3 rounded-2xl bg-accent px-8 py-5 text-xl font-semibold text-accent-foreground transition hover:opacity-90"
                  >
                    <Search className="h-6 w-6" strokeWidth={2} />
                    Найти товар
                  </button>
                  <p className="text-base text-muted">или отсканируйте</p>
                </div>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] content-start gap-2.5">{checkLines}</div>
              )}
            </div>
          </div>
          <div className="flex w-[380px] shrink-0 flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
            {locationId && <PosCardShare locationId={locationId} reloadKey={lastSale} />}
            <div className="min-h-0 flex-1 overflow-y-auto">
              {/* The bonus card first: it is asked for on every check. */}
              {loyaltyBlock}
              <div className="[&>*:first-child]:border-t-0">{checkExtras}</div>
            </div>
            {payBlock}
          </div>
        </div>
      )}
    </div>
    </>
    )}
    {payMode === "certificate" && (
      <Modal
        title="Оплата сертификатом"
        width="max-w-sm"
        onClose={() => {
          setPayMode(null);
          focusScan();
        }}
      >
        <div className="mb-3 flex items-baseline justify-between">
          <span className="text-sm text-muted">Чек</span>
          <span className="text-xl font-semibold text-foreground">{formatMoney(total)}</span>
        </div>
        {burning > 0 && <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">Остаток {formatMoney(burning)} сгорит. Предупредите покупателя.</p>}
        <button
          data-submit
          onClick={() => {
            setPayMode(null);
            handlePay({ method: PaymentMethod.CASH });
          }}
          className="w-full rounded-xl bg-accent px-4 py-3.5 text-base font-semibold text-accent-foreground"
        >
          Провести
        </button>
      </Modal>
    )}
    {certificatesOpen && (
      <GiftCertificatesModal
        locationId={locationId || undefined}
        paper={paperToSell}
        onClose={() => {
          setCertificatesOpen(false);
          setPaperToSell(null);
          focusScan();
        }}
        onNeedPin={user?.sharedTill ? () => setPinLoginOpen(true) : undefined}
        cash={({ total: sum, busy, onClose, onPaid }) => <CashPaymentModal total={sum} isSubmitting={busy} onClose={onClose} onSubmit={onPaid} />}
        card={({ total: sum, busy, onClose, onPaid }) => <CardPaymentModal total={sum} isSubmitting={busy} onClose={onClose} onSubmit={onPaid} />}
      />
    )}
    {!phone && moreOpen && (
      <Modal title="Ещё" onClose={() => setMoreOpen(false)}>
        <div className="grid grid-cols-2 gap-3 [&_button]:justify-center">
          <div className="contents" onClick={() => setMoreOpen(false)}>
            {labelsButton}
            {screenButton}
          </div>
          {reloadButton}
          <button
            onClick={() => {
              setMoreOpen(false);
              setWide(false);
            }}
            className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface-muted"
          >
            <Minimize2 className="h-4 w-4" strokeWidth={1.75} />
            Обычный вид кассы
          </button>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <UiScaleControl />
          <UiPaletteControl />
        </div>
      </Modal>
    )}
    {payMode === "cash" && (
      <CashPaymentModal
        total={toPay}
        isSubmitting={isSubmitting}
        onClose={() => {
          setPayMode(null);
          focusScan();
        }}
        onSubmit={(given) => {
          setPayMode(null);
          handlePay({ method: PaymentMethod.CASH, cashGiven: given });
        }}
      />
    )}
    {payMode === "card" && (
      <CardPaymentModal
        total={toPay}
        isSubmitting={isSubmitting}
        onClose={() => {
          setPayMode(null);
          focusScan();
        }}
        onSubmit={(terminalPayment) => {
          setPayMode(null);
          handlePay({ method: PaymentMethod.CARD, terminalPayment });
        }}
      />
    )}
    {payMode === "mixed" && (
      <MixedPaymentModal
        total={toPay}
        isSubmitting={isSubmitting}
        onClose={() => {
          setPayMode(null);
          focusScan();
        }}
        onSubmit={(card, cashPart, cashGiven, terminalPayment) => {
          setPayMode(null);
          handlePay({
            method: PaymentMethod.MIXED,
            cashGiven,
            split: [
              { method: PaymentMethod.CARD, amount: card },
              { method: PaymentMethod.CASH, amount: cashPart },
            ],
            terminalPayment,
          });
        }}
      />
    )}
    {weighing && (
      <NumberKeypadModal
        title={`Вес — ${weighing.product.name}`}
        initial={weighing.initial}
        max={99.999}
        unit="кг"
        decimal
        decimals={3}
        onClose={() => {
          setWeighing(null);
          focusScan();
        }}
        onDone={(weight) => {
          const kg = Math.round(weight * 1000) / 1000;
          const target = weighing;
          setWeighing(null);
          focusScan();
          if (!(kg > 0)) return;
          if (target.lineKey) changeLine(target.lineKey, kg);
          else addToCart(target.product, kg);
        }}
      />
    )}
    {searchOpen && (
      <TextKeypadModal
        title="Поиск товара"
        lowercase
        placeholder="Начните вводить название…"
        live={(text) => {
          const q = text.trim().toLowerCase();
          const found = q ? products.filter((p) => matchesSearch(p, q)) : [];
          return (
            // Whole names, large: most matches share their first words («Десерт в форме (…)»),
            // so a clipped name cannot be told from its neighbour (owner's photo, 12.12.2026).
            <div className="mb-3 grid h-[clamp(9.5rem,calc(90vh-33.5rem),19rem)] grid-cols-1 content-start auto-rows-max gap-2 overflow-y-auto overscroll-contain pr-1 sm:grid-cols-2 lg:grid-cols-3">
              {q && found.length === 0 && <p className="col-span-full py-3 text-base text-muted">Ничего не найдено</p>}
              {found.slice(0, 40).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    pickProduct(p);
                    setSearchOpen(false);
                    setQuery("");
                    focusScan();
                  }}
                  className="flex min-h-[4.5rem] items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2 text-left transition hover:bg-surface-muted active:scale-[0.98]"
                >
                  <span className="min-w-0 flex-1 break-words text-base font-semibold leading-snug text-foreground">{p.name}</span>
                  <span className="shrink-0 whitespace-nowrap text-base font-bold text-accent">{formatMoney(p.effectivePrice)}</span>
                </button>
              ))}
            </div>
          );
        }}
        autoDone={isCompleteScan}
        onDone={(text) => {
          // A scanner fired while the keypad was open (digits + Enter): ring it up like the scan box does.
          const code = text.replace(/\s+/g, "");
          if (/^\d{8,}$/.test(code) || /^[^\s-]+-\d+$/.test(code) || isCompleteScan(code)) {
            setSearchOpen(false);
            setQuery("");
            handleScanSubmit(code);
            focusScan();
            return;
          }
          // «Готово» leaves the words in the search box, so the grid below shows every match.
          setQuery(text);
          setSearchOpen(false);
          focusScan();
        }}
        onClose={() => {
          setSearchOpen(false);
          focusScan();
        }}
      />
    )}
    {loyaltyOpen && user && (
      <Modal
        title="Клиент по номеру телефона"
        width="max-w-2xl"
        onClose={() => {
          setLoyaltyOpen(false);
          focusScan();
        }}
      >
        <LoyaltyLookupPanel role={user.role} keypad allowRegister={!!loyaltySettings?.tillRegistration} />
      </Modal>
    )}
    {historyOpen && (
      <SaleHistoryModal
        // The point the till is currently selling at. A cashier is pinned to
        // their own by the server either way; this is what makes the owner's
        // figures match the point they picked in the header rather than
        // silently totalling the whole network.
        locationId={locationId || undefined}
        products={products}
        onClose={() => {
          setHistoryOpen(false);
          focusScan();
        }}
        onReprint={(sale) => {
          // Close first, print after: the dialog would otherwise end up on
          // the printed slip.
          setHistoryOpen(false);
          setReprintSale(sale);
        }}
      />
    )}
    {labelsOpen && (
      <LabelPrintPicker
        // Own production only. A bought-in packet already carries the
        // manufacturer's own label; the sticker exists for the cake that has
        // nothing on it.
        products={products.filter((p) => p.type === ProductType.FINISHED_GOOD)}
        onClose={() => {
          setLabelsOpen(false);
          focusScan();
        }}
      />
    )}
    {discountOpen && (
      <CheckDiscountModal
        base={discountBase}
        needsApproval={!isApprover}
        locationId={locationId || undefined}
        onApply={(d) => {
          setCheckDiscount(d);
          setDiscountOpen(false);
        }}
        onClose={() => setDiscountOpen(false)}
      />
    )}
    {pinLoginOpen && <PinLoginModal fromDeviceLogin={!!user?.sharedTill} onClose={() => setPinLoginOpen(false)} />}
    {customOrderOpen && (
      <CustomOrderModal initial={customOrder} onClose={() => setCustomOrderOpen(false)} onDone={putCustomOrder} />
    )}
    {ordersOpen && <TillOrdersModal onClose={() => setOrdersOpen(false)} />}
    {parkedToDrop && (lineRemovalApproval && !isApprover ? (
      <SeniorPinModal
        action="LINE_REMOVAL"
        locationId={locationId || undefined}
        detail={`Отложенный чек ${formatMoney(parkedToDrop.total)} · ${formatQuantity(parkedToDrop.itemCount)} поз.`}
        onApproved={() => dropParked(parkedToDrop)}
        onClose={() => setParkedToDrop(null)}
      />
    ) : (
      <Modal title="Удалить отложенный чек?" onClose={() => setParkedToDrop(null)} width="max-w-sm">
        <p className="mb-5 text-sm text-foreground">
          {formatMoney(parkedToDrop.total)} · {formatQuantity(parkedToDrop.itemCount)} поз.
          {parkedToDrop.member ? ` · ${parkedToDrop.member.name ?? "клиент с картой"}` : ""}
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => setParkedToDrop(null)}
            className="flex-1 rounded-xl border border-border py-3 text-sm font-semibold text-foreground"
          >
            Оставить
          </button>
          <button
            data-submit
            onClick={() => dropParked(parkedToDrop)}
            className="flex-1 rounded-xl bg-red-600 py-3 text-sm font-semibold text-white"
          >
            Удалить
          </button>
        </div>
      </Modal>
    ))}
    {pendingLine && (
      <SeniorPinModal
        action="LINE_REMOVAL"
        locationId={locationId || undefined}
        detail={pendingLine.detail}
        onApproved={() => {
          setLineQuantity(pendingLine.key, pendingLine.quantity);
          setPendingLine(null);
        }}
        onClose={() => setPendingLine(null)}
      />
    )}
    {terminalSettingsOpen && (
      <Modal
        title="Терминал Kaspi"
        onClose={() => {
          setTerminalSettingsOpen(false);
          focusScan();
        }}
        width="max-w-lg"
      >
        <TerminalConnectionForm onStatusChange={setTerminalPaired} />
      </Modal>
    )}
    {screenPicker && (
      <CustomerScreenPickerModal
        screens={screenPicker.screens}
        hostIndex={screenPicker.hostIndex}
        onClose={() => {
          setScreenPicker(null);
          focusScan();
        }}
        onBlocked={() => setError("Браузер заблокировал новое окно. Разрешите всплывающие окна для этого сайта.")}
      />
    )}
    {/* A reprint wins over the sale just rung up, and carries no cash
        details — how much was handed over is not stored, and inventing it
        on a reprint would put a made-up «Сдача» on a real receipt. */}
    {(reprintSale ?? lastSale) && (
      <PrintableReceipt
        sale={(reprintSale ?? lastSale)!}
        cash={reprintSale ? null : cashDetails}
        orgName={user?.organization.name ?? ""}
      />
    )}
    </>
  );
}

// Takes the cash handed over and shows the change before the sale is put
// through, so the cashier never has to reach for a calculator with a queue
// waiting. The quick buttons cover what actually gets handed over: the exact
// amount, and the notes just above it.
function CashPaymentModal({
  total,
  isSubmitting,
  onClose,
  onSubmit,
}: {
  total: number;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (given: number) => void;
}) {
  const [value, setValue] = useState("");
  const given = value ? Number(value) : 0;
  const change = given - total;
  // Handing over less than the price is not a sale this screen can settle —
  // a walk-in sale is paid in full. Exactly the price is fine (no change).
  const valid = given >= total;
  const submit = () => {
    if (valid && !isSubmitting) onSubmit(given);
  };

  return (
    <Modal title="Оплата наличными" onClose={onClose} width="max-w-sm">
      <div className="mb-3 flex items-baseline justify-between">
        <span className="text-sm text-muted">К оплате</span>
        <span className="text-xl font-semibold text-foreground">{formatMoney(total)}</span>
      </div>

      <div className="max-md:grid max-md:grid-cols-2 max-md:gap-2">
      <div className="rounded-xl border border-border bg-surface-muted px-4 py-3 max-md:px-3 max-md:py-2">
        <div className="flex items-baseline justify-between max-md:flex-col">
          <span className="text-sm text-muted">Получено</span>
          {/* Plain text, never an <input>: an input is what makes the
              моноблок's own on-screen keyboard appear. */}
          <span className="text-2xl max-md:whitespace-nowrap max-md:text-xl font-semibold tabular-nums text-foreground">
            {value ? formatMoney(given) : "—"}
          </span>
        </div>
      </div>

      <div
        className={clsx(
          "mt-2 flex items-baseline justify-between rounded-xl px-4 py-3 max-md:mt-0 max-md:flex-col max-md:px-3 max-md:py-2",
          change > 0 ? "bg-emerald-50" : "bg-surface-muted",
        )}
      >
        <span className={clsx("text-sm", change > 0 ? "text-emerald-700" : "text-muted")}>Сдача</span>
        <span
          className={clsx(
            "text-2xl max-md:whitespace-nowrap max-md:text-xl font-semibold tabular-nums",
            change > 0 ? "text-emerald-700" : "text-muted",
          )}
        >
          {valid ? formatMoney(change) : "—"}
        </span>
      </div>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2">
        {quickCashAmounts(total).map((amount) => (
          <button
            key={amount}
            type="button"
            onClick={() => setValue(String(amount))}
            className="rounded-xl border border-border px-2 py-2 text-sm font-medium text-foreground transition hover:bg-surface-muted"
          >
            {amount === total ? "Без сдачи" : amount.toLocaleString("ru-RU")}
          </button>
        ))}
      </div>

      <div className="mt-3">
        <NumberPad value={value} onChange={setValue} onSubmit={submit} />
      </div>

      <div className="mt-3 max-md:sticky max-md:-bottom-4 max-md:-mb-4 max-md:mt-0 max-md:bg-surface max-md:pb-4 max-md:pt-3">
        <button
        type="button"
        onClick={submit}
        disabled={!valid || isSubmitting}
        className="max-md:h-14 max-md:text-base w-full rounded-xl bg-accent px-4 py-3 text-sm font-medium text-accent-foreground transition hover:opacity-90 disabled:opacity-40"
      >
        {isSubmitting ? "…" : "Провести продажу"}
      </button>
      </div>
    </Modal>
  );
}

// A card settles the exact amount, so there is nothing to work out — this
// exists purely so a stray tap on «Карта» cannot complete a sale on its own,
// and so the cashier has somewhere to back out after the terminal declines.
function CardPaymentModal({
  total,
  isSubmitting,
  onClose,
  onSubmit,
}: {
  total: number;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (terminalPayment?: PayArgs["terminalPayment"]) => void;
}) {
  // Read once on open, not on every render: unpairing the terminal midway
  // through a payment must not swap the dialog out from under the cashier.
  const [paired] = useState(isTerminalConfigured);
  const [busy, setBusy] = useState(false);

  const paid = useCallback(
    (tx: KaspiTransaction) =>
      onSubmit({ method: tx.method, transactionId: tx.transactionId, cardMask: tx.cardMask }),
    [onSubmit],
  );

  return (
    // A live payment on the terminal pins the dialog open — closing it would
    // leave the card being charged with nothing watching the result.
    <Modal title="Оплата картой" onClose={busy ? () => {} : onClose} width="max-w-sm">
      <div className="rounded-xl border border-border bg-surface-muted px-4 py-5 text-center">
        <p className="text-sm text-muted">К оплате</p>
        <p className="mt-1 text-3xl font-semibold tabular-nums text-foreground">{formatMoney(total)}</p>
      </div>

      {paired ? (
        <TerminalPaymentPanel
          amount={total}
          onPaid={paid}
          onBusyChange={setBusy}
          onManual={() => onSubmit()}
        />
      ) : (
        // No terminal paired on this machine — the original flow, untouched:
        // the cashier rings the card up on the terminal by hand and says so.
        <>
          <p className="mt-3 text-xs text-muted">
            Проведите оплату на терминале, затем подтвердите. Продажа запишется только после
            подтверждения.
          </p>
          <button
            type="button"
            onClick={() => onSubmit()}
            disabled={isSubmitting}
            className="max-md:h-14 max-md:text-base mt-3 w-full rounded-xl bg-accent px-4 py-3 text-sm font-medium text-accent-foreground transition hover:opacity-90 disabled:opacity-40"
          >
            {isSubmitting ? "…" : "Оплата прошла — провести продажу"}
          </button>
        </>
      )}

      {!busy && (
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          className="mt-2 w-full rounded-xl px-4 py-2.5 text-sm font-medium text-muted transition hover:bg-surface-muted disabled:opacity-40"
        >
          Отмена
        </button>
      )}
    </Modal>
  );
}

// Part on a card, the rest in cash — a real request at the counter, and one
// that has to be recorded as two payments, because the two halves genuinely
// end up in different accounts.
//
// Still only ONE of the two halves is ever typed — the other is the
// remainder, so they can never fail to add up and an unbalanced split is not
// expressible. What changed is WHICH half: either, whichever the cashier taps.
//
// Cash leads and is selected by default, because that is the half the buyer
// states: they say «630 наличкой, остальное картой», since cash is what is
// physically in their hand. Card-first was the original guess and made the
// cashier do the subtraction the till exists to do. Tapping the other row
// switches the keypad to it, seeded with what that row currently shows so
// the numbers never jump under the finger.
//
// «Получено наличными» is a third, separate number: what the buyer actually
// handed over for the cash half, for change.
function MixedPaymentModal({
  total,
  isSubmitting,
  onClose,
  onSubmit,
}: {
  total: number;
  isSubmitting: boolean;
  onClose: () => void;
  // (card part, cash part, cash actually handed over, terminal transaction)
  onSubmit: (
    card: number,
    cash: number,
    cashGiven: number,
    terminalPayment?: PayArgs["terminalPayment"],
  ) => void;
}) {
  // The split is held as ONE number — the cash half — no matter which row is
  // being typed into. The card half is always the remainder, so the two can
  // never fail to add up. Null until the cashier has decided anything.
  const [cashAmount, setCashAmount] = useState<number | null>(null);
  const [splitSide, setSplitSide] = useState<"cash" | "card">("cash");
  // Digits typed since this row was selected. Kept separate from cashAmount
  // so that switching rows does not make the next keypress append to the
  // number already showing there — tapping «Картой» after typing 630 must let
  // 200 mean two hundred, not 170200.
  const [buffer, setBuffer] = useState("");
  const [givenValue, setGivenValue] = useState("");
  // Which number the keypad is driving: the split, or the cash handed over.
  const [field, setField] = useState<"split" | "given">("split");
  const [paired] = useState(isTerminalConfigured);
  // The split is frozen before the card half goes to the terminal: the amount
  // on the terminal's screen and the amount in this dialog must be the same
  // number, and a keypad still live under an open payment could part them.
  const [settling, setSettling] = useState(false);
  const [busy, setBusy] = useState(false);

  function onSplitDigits(next: string) {
    setBuffer(next);
    if (next === "") {
      setCashAmount(null);
      return;
    }
    const typed = Number(next);
    setCashAmount(splitSide === "cash" ? typed : total - typed);
  }

  // Switching rows keeps the amounts on screen exactly as they are — only the
  // keypad moves.
  function selectSide(side: "cash" | "card") {
    setField("split");
    if (side === splitSide) return;
    setSplitSide(side);
    setBuffer("");
  }

  const decided = cashAmount !== null;
  // Out of range means the typed half exceeded the sale, which would make the
  // other half negative. Refused rather than silently rebalanced.
  const overpaid = decided && (cashAmount < 0 || cashAmount > total);
  const cashPart = Math.min(Math.max(cashAmount ?? 0, 0), total);
  const cardPart = total - cashPart;
  // Untouched, the buyer hands over exactly the cash half and there is no
  // change — the common case needs no third number at all.
  const given = givenValue ? Number(givenValue) : cashPart;
  const change = given - cashPart;

  // Both halves must be real money, otherwise this is a single-method sale
  // and belongs on the «Наличные» or «Карта» button.
  const valid = decided && !overpaid && cashPart > 0 && cardPart > 0 && given >= cashPart && !isSubmitting;
  const submit = () => {
    if (valid) onSubmit(cardPart, cashPart, given);
  };
  // Freezes the split, then hands the card half to the terminal.
  const lockSplit = () => {
    if (valid) setSettling(true);
  };
  const paidOnTerminal = useCallback(
    (tx: KaspiTransaction) =>
      onSubmit(cardPart, cashPart, given, {
        method: tx.method,
        transactionId: tx.transactionId,
        cardMask: tx.cardMask,
      }),
    [onSubmit, cardPart, cashPart, given],
  );

  return (
    <Modal title="Картой и наличными" onClose={busy ? () => {} : onClose} width="max-w-sm">
      <div className="mb-3 flex items-baseline justify-between">
        <span className="text-sm text-muted">К оплате</span>
        <span className="text-xl font-semibold text-foreground">{formatMoney(total)}</span>
      </div>

      {/* Both halves are tappable, and whichever is tapped becomes the one
          being typed. Cash sits first because it is the half the buyer
          names. */}
      <div className="max-md:grid max-md:grid-cols-2 max-md:gap-2">
      <button
        type="button"
        onClick={() => selectSide("cash")}
        disabled={settling}
        className={clsx(
          "flex w-full items-baseline justify-between rounded-xl border px-4 py-3 text-left transition max-md:flex-col max-md:px-3 max-md:py-2",
          field === "split" && splitSide === "cash" ? "border-accent bg-surface" : "border-border bg-surface-muted",
        )}
      >
        <span className="text-sm text-muted">Наличными</span>
        <span className="text-2xl max-md:whitespace-nowrap max-md:text-xl font-semibold tabular-nums text-foreground">
          {decided ? formatMoney(cashPart) : "—"}
        </span>
      </button>

      <button
        type="button"
        onClick={() => selectSide("card")}
        disabled={settling}
        className={clsx(
          "mt-2 flex w-full items-baseline justify-between rounded-xl border px-4 py-3 text-left transition max-md:mt-0 max-md:flex-col max-md:px-3 max-md:py-2",
          field === "split" && splitSide === "card" ? "border-accent bg-surface" : "border-border bg-surface-muted",
        )}
      >
        <span className="text-sm text-muted">Картой</span>
        <span className="text-2xl max-md:whitespace-nowrap max-md:text-xl font-semibold tabular-nums text-foreground">
          {decided ? formatMoney(cardPart) : "—"}
        </span>
      </button>
      </div>

      {decided && !overpaid && cashPart > 0 && (
        <div className="max-md:mt-2 max-md:grid max-md:grid-cols-2 max-md:gap-2">
          <button
            type="button"
            onClick={() => setField("given")}
            disabled={settling}
            className={clsx(
              "mt-2 flex w-full items-baseline justify-between rounded-xl border px-4 py-3 text-left transition max-md:mt-0 max-md:flex-col max-md:px-3 max-md:py-2",
              field === "given" ? "border-accent bg-surface" : "border-border bg-surface-muted",
            )}
          >
            <span className="text-sm text-muted">Получено наличными</span>
            <span className="text-2xl max-md:whitespace-nowrap max-md:text-xl font-semibold tabular-nums text-foreground">
              {formatMoney(given)}
            </span>
          </button>
          {change > 0 && (
            <div className="mt-2 flex items-baseline justify-between rounded-xl bg-emerald-50 px-4 py-3 max-md:mt-0 max-md:flex-col max-md:px-3 max-md:py-2">
              <span className="text-sm text-emerald-700">Сдача</span>
              <span className="text-2xl max-md:whitespace-nowrap max-md:text-xl font-semibold tabular-nums text-emerald-700">
                {formatMoney(change)}
              </span>
            </div>
          )}
        </div>
      )}

      {!settling && (
        <>
          <div className="mt-3">
            <NumberPad
              value={field === "split" ? buffer : givenValue}
              onChange={field === "split" ? onSplitDigits : setGivenValue}
              onSubmit={paired ? lockSplit : submit}
            />
          </div>

          <div className="mt-3 max-md:sticky max-md:-bottom-4 max-md:-mb-4 max-md:mt-0 max-md:bg-surface max-md:pb-4 max-md:pt-3">
        <button
            type="button"
            onClick={paired ? lockSplit : submit}
            disabled={!valid}
            className="max-md:h-14 max-md:text-base w-full rounded-xl bg-accent px-4 py-3 text-sm font-medium text-accent-foreground transition hover:opacity-90 disabled:opacity-40"
          >
            {isSubmitting ? "…" : paired ? `Оплатить картой ${formatMoney(cardPart)}` : "Провести продажу"}
          </button>
      </div>
        </>
      )}

      {settling && (
        <>
          <TerminalPaymentPanel
            amount={cardPart}
            onPaid={paidOnTerminal}
            onBusyChange={setBusy}
            onManual={submit}
          />
          {!busy && (
            <button
              type="button"
              onClick={() => setSettling(false)}
              className="mt-2 w-full rounded-xl px-4 py-2.5 text-xs font-medium text-muted transition hover:bg-surface-muted"
            >
              Изменить суммы
            </button>
          )}
        </>
      )}
      {overpaid && (
        <p className="mt-2 text-center text-xs text-red-700">
          Больше суммы чека — {formatMoney(total)}
        </p>
      )}
      {!overpaid && decided && cardPart === 0 && (
        <p className="mt-2 text-center text-xs text-muted">
          Всё наличными — используйте кнопку «Наличные»
        </p>
      )}
      {!overpaid && decided && cashPart === 0 && (
        <p className="mt-2 text-center text-xs text-muted">
          Всё на карте — используйте кнопку «Карта»
        </p>
      )}
    </Modal>
  );
}

// The exact amount, then the next few round notes above it. Anything already
// smaller than the total is useless as a suggestion, and duplicates are
// dropped so «Без сдачи» never appears twice.
// Search on the till: every typed word must appear somewhere in the name (or SKU / barcode), in any
// order, «е» and «ё» alike — «сло» finds «Сытная слойка» and «Сырная слойка», «сыр сло» only the latter.
const searchText = (s: string) => s.toLowerCase().replace(/ё/g, "е");
function matchesSearch(p: ProductDto, query: string): boolean {
  const hay = searchText(`${p.name} ${p.sku ?? ""} ${p.barcode ?? ""}`);
  return searchText(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word));
}

// Matches for the phone's list: a name beginning with the first typed word, then a word inside the name beginning
// with it, then the rest; the catalogue's own order inside each.
function rankedMatches(products: ProductDto[], query: string): ProductDto[] {
  const first = searchText(query).split(/\s+/).filter(Boolean)[0] ?? "";
  const rank = (p: ProductDto) => {
    const name = searchText(p.name.trim());
    if (name.startsWith(first)) return 0;
    return name.split(/[\s«»"'(),./-]+/).some((word) => word.startsWith(first)) ? 1 : 2;
  };
  return products
    .filter((p) => matchesSearch(p, query))
    .map((p) => ({ p, r: rank(p) }))
    .sort((a, b) => a.r - b.r)
    .map(({ p }) => p);
}

function quickCashAmounts(total: number): number[] {
  const notes = [500, 1000, 2000, 5000, 10000, 20000];
  const above = notes.filter((n) => n > total);
  const rounded = Math.ceil(total / 1000) * 1000;
  const suggestions = [total, ...(rounded > total ? [rounded] : []), ...above];
  return suggestions.filter((amount, i) => suggestions.indexOf(amount) === i).slice(0, 4);
}

// Print-only: invisible on screen (`hidden print:block`), rendered instead of
// the interactive till when the browser's print dialog fires — a slip
// shaped like an actual receipt rather than a screenshot of the whole page
// with buttons and a sidebar in it.
function PrintableReceipt({
  sale,
  cash,
  orgName,
}: {
  sale: SaleDetailDto;
  cash: { given: number; change: number } | null;
  // The brand, not the till: a buyer's slip should say «Ar-Amir», the name
  // on the storefront, not the internal location name (which for a rented
  // corner of someone else's supermarket may not even be a shop name at
  // all — see the Мерей/Фазиза case that prompted this).
  orgName: string;
}) {
  return (
    <div className="hidden print:block print:mx-auto print:max-w-xs print:text-black">
      <p className="text-center text-sm font-semibold">{orgName}</p>
      <p className="text-center text-xs">{sale.locationName}</p>
      {sale.number && <p className="text-center text-xs font-semibold">Чек № {sale.number}</p>}
      <p className="text-center text-xs">{new Date(sale.soldAt).toLocaleString("ru-RU")}</p>
      <div className="my-3 border-t border-dashed border-black" />
      <table className="w-full text-xs">
        <tbody>
          {sale.items.map((item) => (
            <Fragment key={item.id}>
              <tr>
                <td colSpan={2} className="pt-2">
                  {item.productName}
                </td>
              </tr>
              <tr>
                <td className="pt-0.5">
                  {formatQuantity(item.quantity)} × {formatMoney(item.unitPrice)}
                  {/* The buyer should see they got the discount, and the
                      slip is the only record they take home. A promotion
                      discount is labelled by its own name, never "уценка" —
                      that word means stale goods, and a coupon is not that. */}
                  {item.fullUnitPrice !== null &&
                    (item.promotionName
                      ? ` (по акции «${item.promotionName}», было ${formatMoney(item.fullUnitPrice)})`
                      : item.loyaltyDiscount
                        ? ` (оплачено баллами ${formatMoney(item.loyaltyDiscount)}, было ${formatMoney(item.fullUnitPrice)})`
                        : ` (уценка, было ${formatMoney(item.fullUnitPrice)})`)}
                </td>
                <td className="pt-0.5 text-right">{formatMoney(item.subtotal)}</td>
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
      <div className="my-3 border-t border-dashed border-black" />
      <div className="flex justify-between text-sm font-semibold">
        <span>Итого</span>
        <span>{formatMoney(sale.totalAmount)}</span>
      </div>
      {/* A split sale prints each tender; anything else prints its one
          method. Reading the label off the shared map rather than a
          CASH-or-else ternary, which printed «Карта» for a transfer and
          would now print it for a mixed sale too.
          `sale.payments ?? []`, not `sale.payments`: this block renders
          right after every sale (the print-only div is hidden by CSS, not
          by React, so it still executes), and if the API server is a build
          behind the web app — which has happened before on this project —
          `payments` would be missing from its response entirely rather than
          an empty array. That crashed the whole till after every single
          sale until this guard, on every browser, because it really was
          the deployed code faulting against a stale server reply. */}
      {(sale.payments ?? []).length > 0 ? (
        <div className="mt-1 text-xs">
          {sale.payments.map((p) => (
            <div key={p.method} className="flex justify-between">
              <span>{PAYMENT_METHOD_LABELS_RU[p.method]}</span>
              <span>{formatMoney(p.amount)}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-1 text-xs">{PAYMENT_METHOD_LABELS_RU[sale.paymentMethod]}</p>
      )}
      {/* `sale.loyalty &&` also covers an older API that sends no such field. */}
      {sale.loyalty && (
        <div className="mt-1 text-xs">
          {sale.loyalty.pointsRedeemed > 0 && (
            <div className="flex justify-between">
              <span>Оплачено баллами</span>
              <span>{formatPoints(sale.loyalty.pointsRedeemed)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span>Начислено баллов</span>
            <span>{formatPoints(sale.loyalty.pointsEarned)}</span>
          </div>
        </div>
      )}
      {cash && cash.change > 0 && (
        <div className="mt-1 text-xs">
          <div className="flex justify-between">
            <span>Получено</span>
            <span>{formatMoney(cash.given)}</span>
          </div>
          <div className="flex justify-between">
            <span>Сдача</span>
            <span>{formatMoney(cash.change)}</span>
          </div>
        </div>
      )}
      {sale.fiscalReceipt?.ticketNumber && (
        <>
          <div className="my-3 border-t border-dashed border-black" />
          <p className="text-center text-xs">Фискальный чек № {sale.fiscalReceipt.ticketNumber}</p>
          {sale.fiscalReceipt.qrCode && (
            <div className="mt-2 flex justify-center">
              <QRCodeSVG value={sale.fiscalReceipt.qrCode} size={96} fgColor="#000000" bgColor="#ffffff" />
            </div>
          )}
        </>
      )}
    </div>
  );
}

// Shown after a fiscalised sale. Stays until the cashier closes it or starts
// the next order — the buyer needs long enough to scan the QR.
function ReceiptPanel({
  amount,
  fiscal,
  onClose,
  onPrint,
}: {
  amount: number;
  fiscal: SaleFiscalReceiptDto;
  onClose: () => void;
  onPrint: () => void;
}) {
  const registered = fiscal.status === FiscalReceiptStatus.REGISTERED;

  return (
    <div className="mb-4 flex items-start gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
      {fiscal.qrCode && (
        // Fixed black-on-white regardless of theme: a QR has to stay
        // high-contrast to be readable by a phone camera, so this is the one
        // place that deliberately does not follow the theme tokens.
        <div className="shrink-0 rounded-lg bg-white p-2">
          <QRCodeSVG value={fiscal.qrCode} size={104} fgColor="#000000" bgColor="#ffffff" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-emerald-800">Продажа проведена — {formatMoney(amount)}</p>
        {fiscal.ticketNumber && (
          <p className="mt-1 font-mono text-lg font-semibold tracking-tight text-emerald-900">
            Чек № {fiscal.ticketNumber}
          </p>
        )}
        {!registered && (
          <p className="mt-1 text-sm text-amber-700">
            Чек не подтверждён кассой. Проверьте раздел «Требует внимания».
          </p>
        )}
        {registered && fiscal.isOffline && (
          <p className="mt-1 text-sm text-amber-700">
            Чек пробит офлайн. Проверка по QR заработает после синхронизации кассы.
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          onClick={onPrint}
          aria-label="Печать чека"
          className="rounded-lg border border-emerald-200 bg-white p-1.5 text-emerald-700 transition hover:bg-emerald-50"
        >
          <Printer className="h-4 w-4" strokeWidth={1.75} />
        </button>
        <button onClick={onClose} aria-label="Закрыть чек" className="text-emerald-700">
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}

function CategoryChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        "rounded-lg px-3.5 py-1.5 text-sm font-medium transition",
        active ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function QtyButton({
  onClick,
  label,
  large,
  children,
}: {
  onClick: () => void;
  label: string;
  large?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className={clsx(
        "flex items-center justify-center border border-border text-foreground transition hover:bg-surface-muted",
        large ? "h-10 w-10 rounded-xl" : "h-7 w-7 rounded-lg",
      )}
    >
      {children}
    </button>
  );
}
