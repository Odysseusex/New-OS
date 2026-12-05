import { Prisma } from "@prisma/client";
import { ProductType, bakerDayOutput } from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { round3 } from "../common/money";
import { MAX_RECIPE_DEPTH, isStockedComponent, loadRecipeIndex } from "../recipes/recipe-tree";

type Db = PrismaService | Prisma.TransactionClient;

// A release planned from the bakers' notes bakes, per product, what is wanted (shipped + left in the fridge)
// minus what the workshop already holds. But a product made from another of our finished goods held as stock —
// a half cut from a whole cake (its техкарта is «1 whole → 2 halves»), a filled croissant from a plain one —
// takes that good OFF the workshop's shelf when its batch is made. Counting only the notes, the whole was made
// for the note that ships it and then eaten by the halves, so the transfer of the whole failed for want of it
// (note №17, 04.12.2026: «Недостаточно «Медовый Карамельный 1» на складе «Производство»»).
//
// Returns how much of each such component the planned output consumes. The caller adds it to that
// component's wanted quantity, so the whole is baked for the note AND for the halves. Chains (a component
// that itself uses one) are followed level by level. `onHand` is filled in for components it did not hold.
export async function componentDemand(
  db: Db,
  organizationId: string,
  locationId: string,
  wanted: Map<string, number>,
  onHand: Map<string, number>,
): Promise<Map<string, number>> {
  let demand = new Map<string, number>();
  for (let level = 0; level <= MAX_RECIPE_DEPTH; level++) {
    const output = new Map<string, number>();
    for (const id of new Set([...wanted.keys(), ...demand.keys()])) {
      const made = bakerDayOutput((wanted.get(id) ?? 0) + (demand.get(id) ?? 0), 0, round3(onHand.get(id) ?? 0)).output;
      if (made > 0) output.set(id, made);
    }
    if (output.size === 0) return new Map();
    const index = await loadRecipeIndex(db, organizationId, [...output.keys()]);
    const next = new Map<string, number>();
    for (const [productId, made] of output) {
      const recipe = index.get(productId);
      if (!recipe || recipe.yieldQuantity <= 0) continue;
      for (const item of recipe.items) {
        const ingredient = item.ingredient;
        if (ingredient.type !== ProductType.FINISHED_GOOD || !isStockedComponent(ingredient)) continue;
        next.set(ingredient.productId, (next.get(ingredient.productId) ?? 0) + (made * item.quantity) / recipe.yieldQuantity);
      }
    }
    for (const [id, q] of next) next.set(id, round3(q));

    const unknown = [...next.keys()].filter((id) => !onHand.has(id));
    if (unknown.length > 0) {
      const levels = await db.stockLevel.findMany({ where: { locationId, productId: { in: unknown } }, select: { productId: true, quantity: true } });
      for (const id of unknown) onHand.set(id, 0);
      for (const l of levels) onHand.set(l.productId, l.quantity.toNumber());
    }

    const same = next.size === demand.size && [...next].every(([id, q]) => demand.get(id) === q);
    demand = next;
    if (same) break;
  }
  return demand;
}
