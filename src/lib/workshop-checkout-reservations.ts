import { ItemType, OrderStatus } from '@prisma/client';
import type Stripe from 'stripe';
import prisma from './prisma';

export async function releaseWorkshopCheckout(sessionId: string) {
  await prisma.$executeRaw`
    UPDATE "Order"
    SET "status" = 'CANCELLED', "updatedAt" = CURRENT_TIMESTAMP
    WHERE "stripeCheckoutSessionId" = ${sessionId}
      AND "status" = ${OrderStatus.PENDING}::"OrderStatus"
      AND EXISTS (
        SELECT 1 FROM "OrderItem"
        WHERE "OrderItem"."orderId" = "Order"."id"
          AND "itemType" = ${ItemType.WORKSHOP}::"ItemType"
      )
  `;
}

export const WORKSHOP_CHECKOUT_MINUTES = 31;

export async function releaseExpiredWorkshopCheckouts(
  stripe: Stripe,
  workshopIds: string[]
) {
  const orders = await prisma.order.findMany({
    where: {
      status: OrderStatus.PENDING,
      stripeCheckoutSessionId: { not: null },
      orderedAt: {
        lt: new Date(Date.now() - WORKSHOP_CHECKOUT_MINUTES * 60_000)
      },
      items: {
        some: { itemType: ItemType.WORKSHOP, itemId: { in: workshopIds } }
      }
    },
    select: { stripeCheckoutSessionId: true }
  });

  // Reconcile sessions that expired before the webhook was enabled or whose
  // event was missed. A local timestamp alone cannot prove a seat is vacant.
  await Promise.all(
    orders.map(async ({ stripeCheckoutSessionId }) => {
      if (!stripeCheckoutSessionId) return;
      const session = await stripe.checkout.sessions
        .retrieve(stripeCheckoutSessionId)
        .catch(() => null);
      if (session?.status === 'expired') {
        await releaseWorkshopCheckout(session.id);
      }
    })
  );
}
