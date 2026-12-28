import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { ItemType, OrderStatus, Prisma } from '@prisma/client';
import type Stripe from 'stripe';
import {
  assertNoCompletedPurchases,
  calculateCheckoutTotals,
  CHECKOUT_CURRENCY,
  CheckoutCartItem,
  CheckoutError,
  getCheckoutCartItems,
  parseCheckoutSelections
} from '@/lib/checkout-items';
import {
  buildCheckoutSuccessUrl,
  getAppBaseUrl,
  getMetadataValue,
  toAbsoluteUrl
} from '@/lib/checkout-utils';
import prisma from '@/lib/prisma';
import { getStripeClient } from '@/lib/stripe';
import {
  parseOptionalPromotionCode,
  validateStripePromotionCode
} from '@/lib/stripe-promotion-codes';
import { WORKSHOP_CAPACITY } from '@/lib/workshop-capacity';
import {
  releaseExpiredWorkshopCheckouts,
  WORKSHOP_CHECKOUT_MINUTES
} from '@/lib/workshop-checkout-reservations';

export const runtime = 'nodejs';

async function assertWorkshopCapacity(
  tx: Prisma.TransactionClient,
  items: CheckoutCartItem[]
) {
  const workshops = items
    .filter((item) => item.itemType === ItemType.WORKSHOP)
    .sort((first, second) => first.itemId.localeCompare(second.itemId));

  for (const workshop of workshops) {
    // Serialize checkout requests for the same workshop. Count after taking
    // the lock so a concurrent checkout's committed reservation is visible.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Workshop"
      WHERE "id" = ${workshop.itemId}::uuid AND "status" = 'Open'
      FOR UPDATE
    `;
    if (!locked.length) {
      throw new CheckoutError(
        `${workshop.title} is closed for registration.`,
        409
      );
    }

    const [counts] = await tx.$queryRaw<{ occupied: number }[]>`
      SELECT (
        (SELECT COUNT(*) FROM "UserWorkshop" WHERE "workshopId" = ${workshop.itemId}::uuid)
        +
        (SELECT COALESCE(SUM(item."quantity"), 0)
         FROM "OrderItem" item JOIN "Order" orders ON orders."id" = item."orderId"
         WHERE item."itemType" = 'WORKSHOP' AND item."itemId" = ${workshop.itemId}
           AND orders."status" = 'PENDING' AND orders."stripeCheckoutSessionId" IS NOT NULL)
      )::int AS occupied
    `;
    if (counts.occupied + workshop.quantity > WORKSHOP_CAPACITY) {
      throw new CheckoutError(`${workshop.title} is sold out.`, 409);
    }
  }
}

function buildCheckoutLineItems(
  items: CheckoutCartItem[]
): Stripe.Checkout.SessionCreateParams.LineItem[] {
  return items.map((item) => ({
    quantity: item.quantity,
    price_data: {
      currency: CHECKOUT_CURRENCY,
      unit_amount: item.unitAmountCents,
      product_data: {
        name: getMetadataValue(item.title),
        metadata: {
          itemId: getMetadataValue(item.itemId),
          itemType: getMetadataValue(item.itemType)
        }
      }
    }
  }));
}

function buildItemSummary(items: CheckoutCartItem[]) {
  return items
    .map((item) => `${item.itemType}:${item.itemId}`)
    .join(',')
    .slice(0, 500);
}

type StripeErrorFields = {
  type?: string;
  code?: string;
  param?: string;
  statusCode?: number;
  requestId?: string;
};

// Stripe errors carry the reason and request id; keep them so a failed
// checkout can be traced in the Vercel and Stripe request logs.
function describeCheckoutFailure(error: unknown) {
  if (!(error instanceof Error)) {
    return { error };
  }

  const { type, code, param, statusCode, requestId } = error as Error &
    StripeErrorFields;

  return {
    name: error.name,
    message: error.message,
    type,
    code,
    param,
    statusCode,
    requestId
  };
}

function errorResponse(error: unknown) {
  if (error instanceof CheckoutError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
  }

  return NextResponse.json(
    { error: 'Failed to create checkout session' },
    { status: 500 }
  );
}

export async function POST(req: Request) {
  let pendingOrderId: string | null = null;

  try {
    const { userId: clerkUserId } = await auth();

    if (!clerkUserId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => {
      throw new CheckoutError('Invalid request body', 400);
    });
    const selections = parseCheckoutSelections(body);
    const promotionCode = parseOptionalPromotionCode(body);

    const currentUser = await prisma.user.findUnique({
      where: { clerkId: clerkUserId },
      select: {
        id: true,
        email: true
      }
    });

    if (!currentUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const preparedCheckout = await prisma.$transaction(async (tx) => {
      const checkoutItems = await getCheckoutCartItems(
        tx,
        currentUser.id,
        selections
      );
      await assertNoCompletedPurchases(tx, currentUser.id, checkoutItems);

      const totals = calculateCheckoutTotals(checkoutItems);
      const completedOrder = await tx.order.findFirst({
        where: {
          userId: currentUser.id,
          status: OrderStatus.COMPLETED
        },
        select: { id: true }
      });

      return {
        checkoutItems,
        hasCompletedOrder: Boolean(completedOrder),
        totals
      };
    });

    const appBaseUrl = getAppBaseUrl(req);
    const stripe = getStripeClient();
    const validatedPromotionCode = promotionCode
      ? await validateStripePromotionCode(stripe, {
          code: promotionCode,
          subtotalAmountCents: preparedCheckout.totals.subtotalAmountCents,
          currency: CHECKOUT_CURRENCY,
          hasCompletedOrder: preparedCheckout.hasCompletedOrder
        })
      : null;

    const createOrder = (tx: Prisma.TransactionClient) =>
      tx.order.create({
        data: {
          userId: currentUser.id,
          currency: CHECKOUT_CURRENCY,
          status: OrderStatus.PENDING,
          totalAmountCents: preparedCheckout.totals.totalAmountCents,
          subtotalAmountCents: preparedCheckout.totals.subtotalAmountCents,
          discountAmountCents: preparedCheckout.totals.discountAmountCents,
          taxAmountCents: preparedCheckout.totals.taxAmountCents,
          items: {
            create: preparedCheckout.checkoutItems.map((item) => ({
              itemId: item.itemId,
              itemType: item.itemType,
              priceAtPurchaseCents: item.unitAmountCents,
              quantity: item.quantity
            }))
          }
        }
      });

    const workshopIds = preparedCheckout.checkoutItems
      .filter((item) => item.itemType === ItemType.WORKSHOP)
      .map((item) => item.itemId);
    const hasWorkshop = workshopIds.length > 0;
    const createSession = (orderId: string) =>
      stripe.checkout.sessions.create({
        mode: 'payment',
        ...(hasWorkshop
          ? {
              expires_at:
                Math.floor(Date.now() / 1000) + WORKSHOP_CHECKOUT_MINUTES * 60
            }
          : {}),
        line_items: buildCheckoutLineItems(preparedCheckout.checkoutItems),
        success_url: buildCheckoutSuccessUrl(
          appBaseUrl,
          '/mypage/payment-success'
        ),
        cancel_url: toAbsoluteUrl(
          appBaseUrl,
          `/payment/cancel?order_id=${orderId}`
        ),
        client_reference_id: orderId,
        customer_email: currentUser.email,
        ...(validatedPromotionCode
          ? { discounts: [{ promotion_code: validatedPromotionCode.id }] }
          : { allow_promotion_codes: true }),
        metadata: {
          orderId: getMetadataValue(orderId),
          userId: getMetadataValue(currentUser.id),
          clerkUserId: getMetadataValue(clerkUserId),
          promotionCode: getMetadataValue(validatedPromotionCode?.code),
          itemSummary: getMetadataValue(
            buildItemSummary(preparedCheckout.checkoutItems)
          )
        }
      });

    async function attachSession(
      db: Pick<Prisma.TransactionClient, 'order'>,
      orderId: string
    ) {
      const session = await createSession(orderId);
      if (!session.url) {
        throw new Error('Stripe did not return a checkout URL');
      }

      await db.order.update({
        where: { id: orderId },
        data: { stripeCheckoutSessionId: session.id }
      });
      return { checkoutUrl: session.url, orderId, sessionId: session.id };
    }

    let checkout;
    if (hasWorkshop) {
      await releaseExpiredWorkshopCheckouts(stripe, workshopIds);
      checkout = await prisma.$transaction(
        async (tx) => {
          await assertWorkshopCapacity(tx, preparedCheckout.checkoutItems);
          const order = await createOrder(tx);
          // Hold the workshop lock until the local order and Stripe session
          // commit together. The buyer only gets the Stripe URL after commit.
          return attachSession(tx, order.id);
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          timeout: 20_000
        }
      );
    } else {
      const order = await prisma.$transaction(createOrder);
      pendingOrderId = order.id;
      checkout = await attachSession(prisma, order.id);
    }

    return NextResponse.json(
      {
        ...checkout,
        totals: preparedCheckout.totals
      },
      { status: 201 }
    );
  } catch (error) {
    if (!(error instanceof CheckoutError)) {
      // eslint-disable-next-line no-console
      console.error('[API ERROR] POST /api/stripe/create-checkout-session:', {
        orderId: pendingOrderId,
        ...describeCheckoutFailure(error)
      });
    }

    if (pendingOrderId && !(error instanceof CheckoutError)) {
      await prisma.order
        .update({
          where: { id: pendingOrderId },
          data: { status: OrderStatus.FAILED }
        })
        .catch(() => undefined);
    }

    return errorResponse(error);
  }
}
