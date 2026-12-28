import prisma from '@/lib/prisma';
import { NextResponse } from 'next/server';
import { auth, clerkClient, currentUser } from '@clerk/nextjs/server';
import { v4 as uuidv4 } from 'uuid';
import { Prisma } from '@prisma/client';

function getClerkUserName(clerkUser: Awaited<ReturnType<typeof currentUser>>) {
  if (!clerkUser) return null;

  const metadata = clerkUser.unsafeMetadata as {
    firstName?: unknown;
    lastName?: unknown;
  };
  const firstName = clerkUser.firstName || metadata.firstName || '';
  const lastName = clerkUser.lastName || metadata.lastName || '';

  return `${firstName} ${lastName}`.trim() || null;
}

async function clerkAccountExists(clerkId: string) {
  const client = await clerkClient();

  try {
    await client.users.getUser(clerkId);
    return true;
  } catch (error) {
    if ((error as { status?: number }).status === 404) return false;
    // Any other failure leaves it unknown, so do not relink
    throw error;
  }
}

function accountLinkConflict() {
  return NextResponse.json(
    {
      error: 'An account already exists for this email address.',
      code: 'ACCOUNT_LINK_CONFLICT'
    },
    { status: 409 }
  );
}

export async function GET() {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const existingUser = await prisma.user.findUnique({
      where: {
        clerkId: userId
      }
    });

    if (existingUser) {
      return NextResponse.json(existingUser, { status: 200 });
    }

    // Clerk creates the session before its user.created webhook is guaranteed to
    // reach this app. Provision here as well so a newly signed-up user is never
    // treated as signed out while that webhook is still in flight.
    const clerkUser = await currentUser();
    const email =
      clerkUser?.primaryEmailAddress?.emailAddress ??
      clerkUser?.emailAddresses[0]?.emailAddress;

    if (!clerkUser || !email) {
      return NextResponse.json(
        { error: 'Unable to provision the authenticated user.' },
        { status: 409 }
      );
    }

    const emailOwner = await prisma.user.findUnique({ where: { email } });

    // A stored email can be stale: its owner may have changed it in Clerk. Hand
    // the record to another Clerk account only when the one it belongs to no
    // longer exists here (deleted, or created in a different Clerk environment,
    // as local seed accounts are).
    if (emailOwner && (await clerkAccountExists(emailOwner.clerkId))) {
      return accountLinkConflict();
    }

    try {
      const name = getClerkUserName(clerkUser);
      // Ignore Clerk's generated avatar when the user has not uploaded a photo.
      const image = clerkUser.hasImage ? clerkUser.imageUrl : null;
      const user = emailOwner
        ? await prisma.user.update({
            where: { email, clerkId: emailOwner.clerkId },
            data: { clerkId: userId, name, image }
          })
        : await prisma.user.create({
            data: { id: uuidv4(), clerkId: userId, email, name, image }
          });

      return NextResponse.json(user, { status: 200 });
    } catch (error) {
      // P2002: the record was created meanwhile. P2025: it was relinked.
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        (error.code !== 'P2002' && error.code !== 'P2025')
      ) {
        throw error;
      }

      // Another request may have handled this Clerk user between the initial
      // lookup and the write. Return it when that race has completed.
      const concurrentUser = await prisma.user.findUnique({
        where: { clerkId: userId }
      });

      if (concurrentUser) {
        return NextResponse.json(concurrentUser, { status: 200 });
      }

      return accountLinkConflict();
    }
  } catch {
    return NextResponse.json(
      { error: 'Unable to load your account. Please try again.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { name, roleId, nickname } = body;

    const updatedUser = await prisma.user.update({
      where: { clerkId: userId },
      data: {
        ...(name && { name }),
        ...(roleId && { roleId }),
        ...(nickname && { nickname }),
        updatedAt: new Date()
      }
    });

    return NextResponse.json(updatedUser, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      { error: `Failed to update user: ${error}` },
      { status: 500 }
    );
  }
}
