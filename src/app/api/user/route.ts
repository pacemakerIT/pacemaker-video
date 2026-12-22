import prisma from '@/lib/prisma';
import { NextResponse } from 'next/server';
import { auth, currentUser } from '@clerk/nextjs/server';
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

    // Ignore Clerk's generated avatar when the user has not uploaded a photo.
    const image = clerkUser.hasImage ? clerkUser.imageUrl : null;

    // Local seed accounts are intentionally stable by email. If the person
    // signs in through a different Clerk environment, reconnect that existing
    // application user instead of trying to insert a duplicate email.
    try {
      const user = await prisma.user.upsert({
        where: { email },
        create: {
          id: uuidv4(),
          clerkId: userId,
          email,
          name: getClerkUserName(clerkUser),
          image
        },
        update: {
          clerkId: userId,
          name: getClerkUserName(clerkUser),
          image
        }
      });

      return NextResponse.json(user, { status: 200 });
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== 'P2002'
      ) {
        throw error;
      }

      // Another request may have created this Clerk user between the initial
      // lookup and the upsert. Return it when that race has completed.
      const concurrentUser = await prisma.user.findUnique({
        where: { clerkId: userId }
      });

      if (concurrentUser) {
        return NextResponse.json(concurrentUser, { status: 200 });
      }

      // A remaining uniqueness conflict means this email belongs to another
      // Clerk account. Do not silently relink that account.
      return NextResponse.json(
        {
          error: 'An account already exists for this email address.',
          code: 'ACCOUNT_LINK_CONFLICT'
        },
        { status: 409 }
      );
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
