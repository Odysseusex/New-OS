import { loadRecipeIndex, recipeReaches } from "../recipes/recipe-tree";
import { loadCutLinks } from "../recipes/cut-link";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CATEGORY_WITH_PARENT, categoryLabel } from "../common/category-label";
import { LocationPriceRowDto, LocationPriceSourceDto, PRODUCT_TYPE_LABELS_RU, ProductDto, ProductType, categoryAcceptsType } from "@bakery-os/shared";
import { CreateProductDto } from "./dto/create-product.dto";
import { UpdateProductDto } from "./dto/update-product.dto";
import { audited, auditFields, recordAudit } from "../audit/audit";
import { priceListLocationId } from "../common/price-source";

// Fields the audit log keeps for a product: everything that changes what a
// product costs, sells for, or how it is counted.
const PRODUCT_AUDIT_FIELDS = [
  "name",
  "sku",
  "barcode",
  "ntin",
  "unit",
  "type",
  "categoryId",
  "price",
  "trackInventory",
  "isPosQuickItem",
  "countWeekly",
  "loyaltyExcluded",
  "minQuantity",
  "consignmentSupplierId",
  "consignmentPrice",
  "isActive",
] as const;

// The category comes with its parent so a product can name where it sits as
// «Бакалея › Мука пшеничная» wherever a category name is shown.
// A till tile needs a few dozen KB; the browser resizes before sending.
const PRODUCT_PHOTO_MAX_BYTES = 400 * 1024;

const PRODUCT_INCLUDE = { categoryRef: CATEGORY_WITH_PARENT, consignmentSupplier: true, consignmentLocation: { select: { name: true } }, photo: { select: { updatedAt: true } } };

const SKU_PREFIX_BY_TYPE: Record<ProductType, string> = {
  [ProductType.RAW_MATERIAL]: "ING",
  [ProductType.PACKAGING]: "PKG",
  [ProductType.FINISHED_GOOD]: "PRD",
  [ProductType.SEMI_FINISHED]: "SEM",
};

// A blank code is stored as null, never "" — used for both the barcode and
// the NTIN. Scanners tend to append stray whitespace, and a value differing
// only by a trailing space would silently never match a scan.
// Stray spaces from typing or pasting («Творожно  малиновый »): collapse and trim
// so the same name is always stored the same way.
function tidyName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}

function normalizeBarcode(code?: string | null): string | null {
  const trimmed = code?.trim();
  return trimmed ? trimmed : null;
}

@Injectable()
export class ProductsService {
  constructor(private prisma: PrismaService) {}

  // Atomic per-organization counter (Prisma's `increment` is a single UPDATE
  // under the hood), so concurrent product creation without a manual SKU can
  // never collide — no retry loop needed.
  private async generateSku(organizationId: string, type: ProductType): Promise<string> {
    const org = await this.prisma.organization.update({
      where: { id: organizationId },
      data: { productSkuSequence: { increment: 1 } },
    });
    return `${SKU_PREFIX_BY_TYPE[type]}-${String(org.productSkuSequence).padStart(6, "0")}`;
  }

  // `locationId` only affects `effectivePrice`: with it, a product that has
  // its own price at that point of sale reports that price. Everything else
  // in the DTO, `price` included, is the same either way.
  async findAllForOrganization(
    organizationId: string,
    includeArchived = false,
    locationId?: string,
  ): Promise<ProductDto[]> {
    const [products, overrides] = await Promise.all([
      this.prisma.product.findMany({
        // The retired «Произвольная сумма» row is never listed (removed 24.11.2026).
        where: { organizationId, isOpenPrice: false, isCustomOrder: false, ...(includeArchived ? {} : { isActive: true }) },
        include: PRODUCT_INCLUDE,
        orderBy: { name: "asc" },
      }),
      locationId
        ? priceListLocationId(this.prisma, organizationId, locationId).then((source) =>
            this.prisma.productLocationPrice.findMany({ where: { organizationId, locationId: source } }),
          )
        : Promise.resolve([]),
    ]);

    const priceByProduct = new Map(overrides.map((o) => [o.productId, o.price.toNumber()]));
    // «Нарезается из товара» is read from the техкарта, and only when some product has it at all.
    const cutLinks = products.some((p) => p.makeOnSale) ? await loadCutLinks(this.prisma, organizationId) : new Map();
    // Somebody else's goods tied to another point are not offered at this one (till, pickers).
    return products
      .filter((product) => !locationId || !product.consignmentSupplierId || !product.consignmentLocationId || product.consignmentLocationId === locationId)
      .map((product) => ({
      ...this.toDto(product),
      cutFrom: cutLinks.get(product.id) ?? null,
      effectivePrice: priceByProduct.get(product.id) ?? product.price.toNumber(),
    }));
  }

  // One product's DTO with its «Нарезается из товара» link (a query only for a product that has one).
  private async withCutLink(organizationId: string, dto: ProductDto): Promise<ProductDto> {
    if (!dto.makeOnSale) return dto;
    return { ...dto, cutFrom: (await loadCutLinks(this.prisma, organizationId, [dto.id])).get(dto.id) ?? null };
  }

  // Every sellable product with this point's own price alongside the default,
  // including the ones that have no own price — the screen is for spotting
  // and filling those gaps, so it must show them.
  async locationPrices(organizationId: string, locationId: string): Promise<LocationPriceRowDto[]> {
    const location = await this.prisma.location.findFirst({ where: { id: locationId, organizationId } });
    if (!location) {
      throw new NotFoundException("Точка не найдена");
    }

    const [products, overrides] = await Promise.all([
      this.prisma.product.findMany({
        // Raw materials are never rung up at a till, so a price for them here
        // would be a field nobody can ever use.
        where: { organizationId, isActive: true, type: ProductType.FINISHED_GOOD, isOpenPrice: false, isCustomOrder: false },
        include: PRODUCT_INCLUDE,
        orderBy: { name: "asc" },
      }),
      this.prisma.productLocationPrice.findMany({ where: { organizationId, locationId: location.priceSourceLocationId ?? locationId } }),
    ]);

    const priceByProduct = new Map(overrides.map((o) => [o.productId, o.price.toNumber()]));
    // Goods «под реализацию» sell at the same price everywhere and are not ours
    // to price per point — left off this list, unless one already has a price
    // of its own here (it still applies, so it must stay visible to be cleared).
    return products
      .filter((product) => !product.consignmentSupplierId || priceByProduct.has(product.id))
      .map((product) => ({
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        categoryName: categoryLabel(product.categoryRef),
        basePrice: product.price.toNumber(),
        locationPrice: priceByProduct.get(product.id) ?? null,
      }));
  }

  async setLocationPrice(
    organizationId: string,
    locationId: string,
    productId: string,
    price: number,
    actorId: string | null,
  ): Promise<LocationPriceRowDto> {
    if (price < 0) {
      throw new BadRequestException("Цена не может быть отрицательной");
    }
    const [location, product] = await Promise.all([
      this.prisma.location.findFirst({ where: { id: locationId, organizationId } }),
      this.prisma.product.findFirst({ where: { id: productId, organizationId }, include: PRODUCT_INCLUDE }),
    ]);
    if (!location) throw new NotFoundException("Точка не найдена");
    if (!product) throw new NotFoundException("Товар не найден");
    await this.assertOwnPriceList(organizationId, location.priceSourceLocationId);

    await this.prisma.$transaction(async (tx) => {
      const previous = await tx.productLocationPrice.findUnique({
        where: { productId_locationId: { productId, locationId } },
      });
      await tx.productLocationPrice.upsert({
        where: { productId_locationId: { productId, locationId } },
        create: { organizationId, productId, locationId, price },
        update: { price },
      });
      await recordAudit(tx, {
        organizationId,
        actorId,
        action: "product.locationPrice.set",
        entityType: "Product",
        entityId: productId,
        before: { locationId, price: previous?.price ?? null },
        after: { locationId, price },
      });
    });

    return {
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      categoryName: categoryLabel(product.categoryRef),
      basePrice: product.price.toNumber(),
      locationPrice: price,
    };
  }

  private async assertOwnPriceList(organizationId: string, sourceId: string | null) {
    if (!sourceId) return;
    const source = await this.prisma.location.findFirst({ where: { id: sourceId, organizationId }, select: { name: true } });
    throw new BadRequestException(`Цены этой точки берутся с точки «${source?.name ?? "—"}» — меняйте цены там`);
  }

  // Which point's prices this point charges, and who charges its own.
  async priceSource(organizationId: string, locationId: string): Promise<LocationPriceSourceDto> {
    const location = await this.prisma.location.findFirst({
      where: { id: locationId, organizationId },
      select: { priceSource: { select: { id: true, name: true } }, priceFollowers: { select: { id: true, name: true }, orderBy: { name: "asc" } } },
    });
    if (!location) throw new NotFoundException("Точка не найдена");
    return {
      sourceLocationId: location.priceSource?.id ?? null,
      sourceLocationName: location.priceSource?.name ?? null,
      followers: location.priceFollowers,
    };
  }

  // Link a point to another point's price list (or back to its own). The point's own prices stay
  // stored but unused while it follows another — unlinking brings them back as they were.
  async setPriceSource(organizationId: string, locationId: string, sourceLocationId: string | null, actorId: string | null): Promise<LocationPriceSourceDto> {
    const location = await this.prisma.location.findFirst({
      where: { id: locationId, organizationId },
      select: { id: true, priceSourceLocationId: true, _count: { select: { priceFollowers: true } } },
    });
    if (!location) throw new NotFoundException("Точка не найдена");
    if (sourceLocationId) {
      if (sourceLocationId === locationId) throw new BadRequestException("Точка не может брать цены сама у себя");
      const source = await this.prisma.location.findFirst({ where: { id: sourceLocationId, organizationId }, select: { priceSourceLocationId: true, name: true } });
      if (!source) throw new NotFoundException("Точка не найдена");
      if (source.priceSourceLocationId) throw new BadRequestException(`Точка «${source.name}» сама берёт цены с другой точки — выберите ту`);
      if (location._count.priceFollowers > 0) throw new BadRequestException("С этой точки берут цены другие точки — сначала отвяжите их");
    }
    if ((location.priceSourceLocationId ?? null) !== sourceLocationId) {
      await this.prisma.$transaction(async (tx) => {
        await tx.location.update({ where: { id: locationId }, data: { priceSourceLocationId: sourceLocationId } });
        await recordAudit(tx, {
          organizationId,
          actorId,
          action: "location.priceSource",
          entityType: "Location",
          entityId: locationId,
          before: { priceSourceLocationId: location.priceSourceLocationId },
          after: { priceSourceLocationId: sourceLocationId },
        });
      });
    }
    return this.priceSource(organizationId, locationId);
  }

  // Removing the override is how a point goes back to charging the default —
  // there is no "same as base" price to type, and storing one would silently
  // stop tracking later changes to Product.price.
  async clearLocationPrice(
    organizationId: string,
    locationId: string,
    productId: string,
    actorId: string | null,
  ): Promise<{ cleared: true }> {
    const location = await this.prisma.location.findFirst({ where: { id: locationId, organizationId } });
    if (!location) throw new NotFoundException("Точка не найдена");
    await this.assertOwnPriceList(organizationId, location.priceSourceLocationId);
    await this.prisma.$transaction(async (tx) => {
      const previous = await tx.productLocationPrice.findFirst({ where: { organizationId, locationId, productId } });
      await tx.productLocationPrice.deleteMany({ where: { organizationId, locationId, productId } });
      if (previous) {
        await recordAudit(tx, {
          organizationId,
          actorId,
          action: "product.locationPrice.clear",
          entityType: "Product",
          entityId: productId,
          before: { locationId, price: previous.price },
          after: { locationId, price: null },
        });
      }
    });
    return { cleared: true };
  }

  // The SKU is unique per organization regardless of archiving, so the
  // product holding it may be one the list is not showing. Naming it, and
  // saying where it is, is the difference between an error the user can act
  // on and one that contradicts what is on their screen.
  private skuTakenError(existing: { name: string; isActive: boolean }): ConflictException {
    return new ConflictException(
      existing.isActive
        ? `Артикул занят товаром «${existing.name}»`
        : `Артикул занят товаром «${existing.name}» в архиве. Восстановите его или укажите другой артикул.`,
    );
  }

  async create(organizationId: string, dto: CreateProductDto): Promise<ProductDto> {
    let sku = dto.sku?.trim();
    if (sku) {
      const existing = await this.prisma.product.findUnique({
        where: { organizationId_sku: { organizationId, sku } },
      });
      if (existing) {
        throw this.skuTakenError(existing);
      }
    } else {
      sku = await this.generateSku(organizationId, dto.type);
    }

    if (dto.categoryId) {
      await this.assertCategoryFits(organizationId, dto.categoryId, dto.type, true);
    }
    await this.assertConsignmentValid(organizationId, dto.consignmentSupplierId, dto.consignmentPrice);
    await this.assertConsignmentLocation(organizationId, dto.consignmentSupplierId ? dto.consignmentLocationId : null);
    if (!dto.consignmentSupplierId) dto.consignmentLocationId = null;
    if (dto.type === ProductType.SEMI_FINISHED && dto.consignmentSupplierId) {
      throw new BadRequestException("Полуфабрикат не может быть товаром под реализацию");
    }

    const product = await this.prisma.product.create({
      // An empty barcode from the form is stored as null, never "": a blank
      // string would otherwise match every barcode-less product when the
      // till looks one up by scan.
      data: {
        ...dto,
        name: tidyName(dto.name),
        sku,
        barcode: normalizeBarcode(dto.barcode),
        ntin: normalizeBarcode(dto.ntin),
        organizationId,
        // A semi-finished product has no stock of its own: producing its parent
        // expands it into raw materials.
        ...(dto.type === ProductType.SEMI_FINISHED && dto.trackInventory !== true ? { trackInventory: false } : {}),
      },
      include: PRODUCT_INCLUDE,
    });

    return this.toDto(product);
  }

  private async assertNoSemiStock(productId: string, message: string): Promise<void> {
    const onHand = await this.prisma.stockLevel.aggregate({ _sum: { quantity: true }, where: { productId } });
    if ((onHand._sum.quantity?.toNumber() ?? 0) !== 0) throw new BadRequestException(message);
  }

  // No planned or running batch whose recipe makes or uses this product.
  private async assertNoOpenBatchesFor(organizationId: string, productId: string): Promise<void> {
    const open = await this.prisma.productionBatch.findMany({
      where: { organizationId, status: { in: ["PLANNED", "IN_PROGRESS"] } },
      select: { recipe: { select: { productId: true } } },
    });
    if (open.length === 0) return;
    const index = await loadRecipeIndex(this.prisma, organizationId);
    if (open.some((b) => recipeReaches(index, b.recipe.productId, productId))) {
      throw new BadRequestException("Есть незавершённые производственные задания с этим полуфабрикатом — завершите или отмените их");
    }
  }

  async update(
    organizationId: string,
    productId: string,
    dto: UpdateProductDto,
    actorId: string | null,
  ): Promise<ProductDto> {
    const product = await this.prisma.product.findFirst({ where: { id: productId, organizationId } });
    if (!product) {
      throw new NotFoundException("Товар не найден");
    }

    if (dto.sku && dto.sku !== product.sku) {
      const existing = await this.prisma.product.findUnique({
        where: { organizationId_sku: { organizationId, sku: dto.sku } },
      });
      if (existing) {
        throw this.skuTakenError(existing);
      }
    }

    // The category must fit the type the product WILL have, whichever of the two
    // changed — but an unrelated edit (a rename, a price) never re-judges a
    // category the product already had.
    if (dto.categoryId || (dto.type !== undefined && dto.type !== product.type && product.categoryId)) {
      await this.assertCategoryFits(
        organizationId,
        dto.categoryId || (product.categoryId as string),
        dto.type ?? (product.type as ProductType),
        Boolean(dto.categoryId) && dto.categoryId !== product.categoryId,
      );
    }
    // Checked against what the product will BE, not just what was sent:
    // clearing only one of the two fields would otherwise leave a product
    // that is somebody else's goods at an unknown price, or ours at a price.
    await this.assertConsignmentValid(
      organizationId,
      dto.consignmentSupplierId !== undefined ? dto.consignmentSupplierId : product.consignmentSupplierId,
      dto.consignmentPrice !== undefined ? dto.consignmentPrice : product.consignmentPrice?.toNumber() ?? null,
    );
    const finalSupplier = dto.consignmentSupplierId !== undefined ? dto.consignmentSupplierId : product.consignmentSupplierId;
    // Our own goods have no consignment point: clearing the supplier clears it too.
    const finalConsignmentLocation = finalSupplier
      ? dto.consignmentLocationId !== undefined
        ? dto.consignmentLocationId
        : product.consignmentLocationId
      : null;
    if (dto.consignmentLocationId !== undefined) await this.assertConsignmentLocation(organizationId, finalConsignmentLocation);

    const finalType = dto.type ?? (product.type as ProductType);
    if (dto.type !== undefined && dto.type !== product.type) {
      if (dto.type === ProductType.SEMI_FINISHED) {
        const [sold, moved] = await Promise.all([
          this.prisma.saleItem.count({ where: { productId } }),
          this.prisma.stockMovement.count({ where: { productId } }),
        ]);
        if (sold + moved > 0) {
          throw new BadRequestException("Товар уже продавался или двигался по складу — сделать его полуфабрикатом нельзя");
        }
      }
      if (product.type === ProductType.SEMI_FINISHED) {
        const used = await this.prisma.recipeItem.count({ where: { ingredientProductId: productId } });
        if (used > 0) {
          throw new BadRequestException("Полуфабрикат используется в техкартах — сначала уберите его оттуда");
        }
        await this.assertNoSemiStock(productId, "Остаток полуфабриката не нулевой — спишите его, затем меняйте тип");
      }
    }
    // Stock tracking of a semi-finished product changes how every recipe that uses it
    // is made (stock vs raw materials), so it moves only when nothing is half done.
    const switchesStock =
      finalType === ProductType.SEMI_FINISHED &&
      product.type === ProductType.SEMI_FINISHED &&
      dto.trackInventory !== undefined &&
      dto.trackInventory !== product.trackInventory;
    if (switchesStock) {
      await this.assertNoOpenBatchesFor(organizationId, productId);
      if (!dto.trackInventory) await this.assertNoSemiStock(productId, "Остаток полуфабриката не нулевой — спишите его, затем выключайте учёт склада");
    }
    if (finalType === ProductType.SEMI_FINISHED) {
      const supplier = dto.consignmentSupplierId !== undefined ? dto.consignmentSupplierId : product.consignmentSupplierId;
      if (supplier) throw new BadRequestException("Полуфабрикат не может быть товаром под реализацию");
    }
    // «Нарезается из товара» is for our own stocked finished goods only: anything else drops it.
    const dropsMakeOnSale =
      product.makeOnSale &&
      (finalType !== ProductType.FINISHED_GOOD || Boolean(finalSupplier) || (dto.trackInventory ?? product.trackInventory) === false);

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.product.update({
        where: { id: productId },
        data: {
          // Becoming a semi-finished product starts it without stock; switching its own stock on or off is handled above.
          ...(finalType === ProductType.SEMI_FINISHED && product.type !== ProductType.SEMI_FINISHED ? { trackInventory: false } : {}),
          ...(switchesStock && !dto.trackInventory ? { averageUnitCost: null } : {}),
          // An average belongs to what the product was bought or made as; a new type starts without one.
          ...(finalType !== product.type ? { averageUnitCost: null } : {}),
          ...(dto.name !== undefined ? { name: tidyName(dto.name) } : {}),
          ...(dto.sku !== undefined ? { sku: dto.sku } : {}),
          ...(dto.barcode !== undefined ? { barcode: normalizeBarcode(dto.barcode) } : {}),
          ...(dto.ntin !== undefined ? { ntin: normalizeBarcode(dto.ntin) } : {}),
          ...(dto.unit !== undefined ? { unit: dto.unit } : {}),
          ...(dto.type !== undefined ? { type: dto.type } : {}),
          ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
          ...(dto.price !== undefined ? { price: dto.price } : {}),
          ...(dto.trackInventory !== undefined && !(finalType === ProductType.SEMI_FINISHED && product.type !== ProductType.SEMI_FINISHED) ? { trackInventory: dto.trackInventory } : {}),
          ...(dto.isPosQuickItem !== undefined ? { isPosQuickItem: dto.isPosQuickItem } : {}),
          ...(dto.countWeekly !== undefined ? { countWeekly: dto.countWeekly } : {}),
          ...(dto.loyaltyExcluded !== undefined ? { loyaltyExcluded: dto.loyaltyExcluded } : {}),
          ...(dto.minQuantity !== undefined ? { minQuantity: dto.minQuantity } : {}),
          ...(dto.consignmentSupplierId !== undefined
            ? { consignmentSupplierId: dto.consignmentSupplierId }
            : {}),
          ...(dto.consignmentPrice !== undefined ? { consignmentPrice: dto.consignmentPrice } : {}),
          ...(finalConsignmentLocation !== product.consignmentLocationId ? { consignmentLocationId: finalConsignmentLocation } : {}),
          ...(dropsMakeOnSale ? { makeOnSale: false } : {}),
        },
        include: PRODUCT_INCLUDE,
      });

      // minQuantity is meant to behave as one number per product, not per
      // location — propagate it to every location that already stocks this
      // product so an existing threshold doesn't stay stuck at the old value.
      if (dto.minQuantity !== undefined) {
        await tx.stockLevel.updateMany({
          where: { productId },
          data: { minQuantity: dto.minQuantity },
        });
      }

      await recordAudit(tx, {
        organizationId,
        actorId,
        action: "product.update",
        entityType: "Product",
        entityId: productId,
        before: auditFields(product, PRODUCT_AUDIT_FIELDS),
        after: auditFields(saved, PRODUCT_AUDIT_FIELDS),
      });
      return saved;
    });

    return this.withCutLink(organizationId, this.toDto(updated));
  }

  async archive(organizationId: string, productId: string, actorId: string | null = null): Promise<ProductDto> {
    return this.setActive(organizationId, productId, false, actorId);
  }

  async restore(organizationId: string, productId: string, actorId: string | null = null): Promise<ProductDto> {
    return this.setActive(organizationId, productId, true, actorId);
  }

  async remove(organizationId: string, productId: string, actorId: string | null): Promise<{ deleted: true }> {
    const product = await this.prisma.product.findFirst({ where: { id: productId, organizationId } });
    if (!product) {
      throw new NotFoundException("Товар не найден");
    }

    const [movements, saleItems, recipeItems, recipeOutput, purchaseItems, routeStopItems] = await Promise.all([
      this.prisma.stockMovement.count({ where: { productId } }),
      this.prisma.saleItem.count({ where: { productId } }),
      this.prisma.recipeItem.count({ where: { ingredientProductId: productId } }),
      this.prisma.recipe.count({ where: { productId } }),
      this.prisma.purchaseOrderItem.count({ where: { productId } }),
      this.prisma.routeStopItem.count({ where: { productId } }),
    ]);
    const usageCount = movements + saleItems + recipeItems + recipeOutput + purchaseItems + routeStopItems;
    if (usageCount > 0) {
      throw new BadRequestException(
        "Нельзя удалить товар — он уже используется в документах. Заархивируйте его вместо удаления.",
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.product.delete({ where: { id: productId } });
      await recordAudit(tx, {
        organizationId,
        actorId,
        action: "product.delete",
        entityType: "Product",
        entityId: productId,
        before: auditFields(product, PRODUCT_AUDIT_FIELDS),
      });
    });
    return { deleted: true };
  }

  // Owner-only escape hatch for cleaning up duplicate/test products that
  // already made it into real documents (see `remove` above, which refuses
  // that case). Unlike `remove`, this strips every reference instead of
  // refusing when usageCount > 0:
  //  - StockLevel/StockMovement (productId), and — when this product has its
  //    own recipe — Recipe/RecipeItem/RecipeStage/RecipeStageParameter/
  //    RecipeRevision all cascade at the DB level (see schema.prisma).
  //  - Line items that reference this product from someone else's document
  //    (SaleItem, PurchaseOrderItem, InvoiceItem, RouteStopItem) or recipe
  //    (RecipeItem as ingredient) don't cascade and aren't nullable, so they
  //    are deleted explicitly — only that line disappears, the parent
  //    document/recipe stays intact.
  //  - Production batches that ran this product's own recipe are deleted
  //    outright (they only exist to produce the item being wiped); any stock
  //    movement they caused for *other* products (e.g. ingredient
  //    consumption) is preserved and just detached via batchId = null,
  //    since StockMovement is an append-only ledger for those products.
  async forceRemove(organizationId: string, productId: string, actorId: string | null): Promise<{ deleted: true }> {
    const product = await this.prisma.product.findFirst({ where: { id: productId, organizationId } });
    if (!product) {
      throw new NotFoundException("Товар не найден");
    }

    await this.prisma.$transaction(async (tx) => {
      const ownRecipe = await tx.recipe.findUnique({ where: { productId }, select: { id: true } });
      if (ownRecipe) {
        const batches = await tx.productionBatch.findMany({
          where: { recipeId: ownRecipe.id },
          select: { id: true },
        });
        const batchIds = batches.map((b) => b.id);
        if (batchIds.length > 0) {
          await tx.stockMovement.updateMany({
            where: { batchId: { in: batchIds } },
            data: { batchId: null },
          });
          await tx.productionBatch.deleteMany({ where: { id: { in: batchIds } } });
        }
      }

      await tx.saleItem.deleteMany({ where: { productId } });
      await tx.recipeItem.deleteMany({ where: { ingredientProductId: productId } });
      await tx.purchaseOrderItem.deleteMany({ where: { productId } });
      await tx.invoiceItem.deleteMany({ where: { productId } });
      await tx.routeStopItem.deleteMany({ where: { productId } });

      await tx.product.delete({ where: { id: productId } });

      await recordAudit(tx, {
        organizationId,
        actorId,
        action: "product.forceDelete",
        entityType: "Product",
        entityId: productId,
        before: auditFields(product, PRODUCT_AUDIT_FIELDS),
      });
    });

    return { deleted: true };
  }

  private async setActive(organizationId: string, productId: string, isActive: boolean, actorId: string | null = null): Promise<ProductDto> {
    const product = await this.prisma.product.findFirst({ where: { id: productId, organizationId } });
    if (!product) {
      throw new NotFoundException("Товар не найден");
    }
    const updated = await audited(
      this.prisma,
      { organizationId, actorId, action: isActive ? "product.restore" : "product.archive", entityType: "Product", entityId: productId, before: { isActive: product.isActive } },
      async (tx) => {
        const saved = await tx.product.update({ where: { id: productId }, data: { isActive }, include: PRODUCT_INCLUDE });
        return { result: saved, after: { isActive: saved.isActive } };
      },
    );
    return this.withCutLink(organizationId, this.toDto(updated));
  }

  // A category belongs to one product type; a product may only sit in a category
  // of its own type (or in a legacy one that has no type yet). `assignment` marks
  // a category being newly chosen, which must also not be archived.
  private async assertCategoryFits(
    organizationId: string,
    categoryId: string,
    productType: ProductType,
    assignment: boolean,
  ): Promise<void> {
    const category = await this.prisma.category.findFirst({ where: { id: categoryId, organizationId } });
    if (!category) {
      throw new NotFoundException("Категория не найдена");
    }
    if (assignment && !category.isActive) {
      throw new BadRequestException(`Категория «${category.name}» в архиве — выберите другую`);
    }
    if (!categoryAcceptsType(category.type as ProductType | null, productType)) {
      throw new BadRequestException(
        `Категория «${category.name}» относится к типу «${PRODUCT_TYPE_LABELS_RU[category.type as ProductType]}», а товар — «${PRODUCT_TYPE_LABELS_RU[productType]}». Выберите категорию того же типа.`,
      );
    }
  }

  // «Под реализацию» is the supplier alone (see Product.consignmentSupplierId);
  // a price is optional and used for nothing.
  private async assertConsignmentValid(
    organizationId: string,
    supplierId: string | null | undefined,
    price: number | null | undefined,
  ): Promise<void> {
    // «Под реализацию» is the supplier alone: all the money collected for the
    // goods is owed to them, so there is no price of theirs to agree on. An old
    // price on an existing product is kept as data and used for nothing.
    if (!supplierId) return;
    if (price !== null && price !== undefined && price < 0) {
      throw new BadRequestException("Цена поставщику не может быть отрицательной");
    }
    const supplier = await this.prisma.supplier.findFirst({
      where: { id: supplierId!, organizationId },
    });
    if (!supplier) {
      throw new NotFoundException("Поставщик не найден");
    }
  }

  // The point consignment goods are tied to must be one of our points of sale.
  // One point of sale for EVERY consignment product at once (Финансы → «Товары под реализацию»).
  // null = any point. Archived ones too, so a restored product is not left at an old point.
  async setConsignmentLocationForAll(organizationId: string, locationId: string | null, actorId: string | null): Promise<{ updated: number }> {
    await this.assertConsignmentLocation(organizationId, locationId);
    return this.prisma.$transaction(async (tx) => {
      const all = (
        await tx.product.findMany({
          where: { organizationId, consignmentSupplierId: { not: null } },
          select: { id: true, consignmentLocationId: true },
        })
      ).filter((p) => p.consignmentLocationId !== locationId);
      if (all.length === 0) return { updated: 0 };
      await tx.product.updateMany({ where: { id: { in: all.map((p) => p.id) } }, data: { consignmentLocationId: locationId } });
      await recordAudit(tx, {
        organizationId,
        actorId,
        action: "product.consignmentLocationAll",
        entityType: "Product",
        entityId: locationId ?? "any",
        before: { products: all.map((p) => ({ id: p.id, consignmentLocationId: p.consignmentLocationId })) },
        after: { consignmentLocationId: locationId, count: all.length },
      });
      return { updated: all.length };
    });
  }

  private async assertConsignmentLocation(organizationId: string, locationId: string | null | undefined): Promise<void> {
    if (!locationId) return;
    const location = await this.prisma.location.findFirst({ where: { id: locationId, organizationId }, select: { type: true } });
    if (!location) throw new NotFoundException("Точка не найдена");
    if (location.type !== "STORE") throw new BadRequestException("Товар под реализацию можно закрепить только за точкой продаж");
  }

  // ── Photo for the till tile ──
  async setPhoto(organizationId: string, productId: string, dataUrl: string, actorId: string | null): Promise<ProductDto> {
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl ?? "");
    if (!match) throw new BadRequestException("Фото должно быть картинкой JPEG, PNG или WebP");
    const [, mime, data] = match;
    if (Buffer.byteLength(data, "base64") > PRODUCT_PHOTO_MAX_BYTES) {
      throw new BadRequestException("Фото слишком большое — не больше 400 КБ");
    }
    const product = await this.prisma.product.findFirst({ where: { id: productId, organizationId }, select: { id: true } });
    if (!product) throw new NotFoundException("Товар не найден");
    await this.prisma.$transaction(async (tx) => {
      await tx.productPhoto.upsert({
        where: { productId },
        create: { productId, organizationId, mime, data },
        update: { mime, data },
      });
      await recordAudit(tx, { organizationId, actorId, action: "product.photo", entityType: "Product", entityId: productId, after: { mime } });
    });
    return this.findOneDto(organizationId, productId);
  }

  async removePhoto(organizationId: string, productId: string, actorId: string | null): Promise<ProductDto> {
    const product = await this.prisma.product.findFirst({ where: { id: productId, organizationId }, select: { id: true } });
    if (!product) throw new NotFoundException("Товар не найден");
    await this.prisma.$transaction(async (tx) => {
      const removed = await tx.productPhoto.deleteMany({ where: { productId } });
      if (removed.count > 0) {
        await recordAudit(tx, { organizationId, actorId, action: "product.photoRemove", entityType: "Product", entityId: productId });
      }
    });
    return this.findOneDto(organizationId, productId);
  }

  // The picture itself, for the public image route (no organization: the id is the key).
  async photo(productId: string): Promise<{ mime: string; bytes: Buffer; updatedAt: Date } | null> {
    const row = await this.prisma.productPhoto.findUnique({ where: { productId } });
    return row ? { mime: row.mime, bytes: Buffer.from(row.data, "base64"), updatedAt: row.updatedAt } : null;
  }

  // «Торт на заказ»: the one line a custom cake order is rung up on at the till (owner, 02.12.2026). Made the first
  // time a till asks for it; the price on a check is always the order's, so the card price stays 0.
  async customOrderProduct(organizationId: string): Promise<ProductDto> {
    const existing = await this.prisma.product.findFirst({ where: { organizationId, isCustomOrder: true }, select: { id: true } });
    if (existing) return this.findOneDto(organizationId, existing.id);
    const sku = await this.generateSku(organizationId, ProductType.FINISHED_GOOD);
    const created = await this.prisma.product.create({
      data: {
        organizationId,
        name: "Торт на заказ",
        sku,
        unit: "PCS",
        type: ProductType.FINISHED_GOOD,
        price: 0,
        trackInventory: false,
        isCustomOrder: true,
      },
      select: { id: true },
    });
    return this.findOneDto(organizationId, created.id);
  }

  private async findOneDto(organizationId: string, productId: string): Promise<ProductDto> {
    const product = await this.prisma.product.findFirstOrThrow({ where: { id: productId, organizationId }, include: PRODUCT_INCLUDE });
    return this.withCutLink(organizationId, this.toDto(product));
  }

  private toDto(product: {
    id: string;
    name: string;
    sku: string;
    barcode: string | null;
    ntin: string | null;
    unit: string;
    type: string;
    categoryId: string | null;
    categoryRef: { name: string; parent?: { name: string } | null } | null;
    price: { toNumber: () => number };
    isActive: boolean;
    trackInventory: boolean;
    averageUnitCost?: { toNumber: () => number } | null;
    isOpenPrice: boolean;
    isCustomOrder?: boolean;
    isPosQuickItem: boolean;
    countWeekly?: boolean;
    loyaltyExcluded?: boolean;
    consignmentSupplierId: string | null;
    consignmentSupplier: { name: string } | null;
    consignmentPrice: { toNumber: () => number } | null;
    consignmentLocationId?: string | null;
    consignmentLocation?: { name: string } | null;
    minQuantity: { toNumber: () => number };
    photo?: { updatedAt: Date } | null;
    makeOnSale?: boolean;
  }): ProductDto {
    return {
      id: product.id,
      name: product.name,
      sku: product.sku,
      barcode: product.barcode,
      ntin: product.ntin,
      unit: product.unit as ProductDto["unit"],
      type: product.type as ProductDto["type"],
      categoryId: product.categoryId,
      categoryName: categoryLabel(product.categoryRef),
      price: product.price.toNumber(),
      isActive: product.isActive,
      trackInventory: product.trackInventory,
      averageUnitCost: product.averageUnitCost?.toNumber() ?? null,
      isOpenPrice: product.isOpenPrice,
      isCustomOrder: product.isCustomOrder === true,
      isPosQuickItem: product.isPosQuickItem,
      countWeekly: product.countWeekly === true,
      loyaltyExcluded: product.loyaltyExcluded === true,
      photoVersion: product.photo ? product.photo.updatedAt.getTime() : null,
      consignmentSupplierId: product.consignmentSupplierId,
      consignmentSupplierName: product.consignmentSupplier?.name ?? null,
      consignmentPrice: product.consignmentPrice?.toNumber() ?? null,
      consignmentLocationId: product.consignmentLocationId ?? null,
      consignmentLocationName: product.consignmentLocation?.name ?? null,
      // No location in scope here, so the default price IS the effective one.
      // findAllForOrganization overwrites this when asked about a location.
      effectivePrice: product.price.toNumber(),
      minQuantity: product.minQuantity.toNumber(),
      makeOnSale: product.makeOnSale === true,
      // Filled where the техкарта is read too (the list, withCutLink).
      cutFrom: null,
    };
  }
}
