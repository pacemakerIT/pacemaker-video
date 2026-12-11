import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getEbookAccessForClerkUserId } from '@/lib/entitlements';

async function getAuthenticatedUserAndEbook(ebookId: string) {
  const { userId: clerkUserId } = await auth();
  if (!clerkUserId) {
    return { clerkUserId: null, user: null, ebook: null, allowed: false };
  }

  const ebook = await prisma.ebook.findUnique({
    where: { id: ebookId },
    select: { id: true, price: true, isPublic: true }
  });
  if (!ebook) return { clerkUserId, user: null, ebook: null, allowed: false };

  const user = await prisma.user.findUnique({
    where: { clerkId: clerkUserId },
    select: { id: true, roleId: true }
  });
  if (!user) return { clerkUserId, user: null, ebook, allowed: false };

  const access = await getEbookAccessForClerkUserId(prisma, clerkUserId, ebook);
  return { clerkUserId, user, ebook, allowed: access.allowed };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ ebookId: string }> }
) {
  try {
    const { ebookId } = await params;
    const { user, ebook, allowed } =
      await getAuthenticatedUserAndEbook(ebookId);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!ebook) {
      return NextResponse.json({ error: 'Ebook not found' }, { status: 404 });
    }
    if (!allowed) {
      return NextResponse.json({ error: 'Purchase required' }, { status: 403 });
    }

    const progress = await prisma.ebookReadingProgress.findUnique({
      where: { userId_ebookId: { userId: user.id, ebookId } },
      select: { currentPage: true, totalPages: true }
    });

    return NextResponse.json(progress ?? { currentPage: 0, totalPages: 0 }, {
      status: 200
    });
  } catch {
    return NextResponse.json(
      { error: 'Failed to fetch ebook reading progress' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ ebookId: string }> }
) {
  try {
    const { ebookId } = await params;
    const { user, ebook, allowed } =
      await getAuthenticatedUserAndEbook(ebookId);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!ebook) {
      return NextResponse.json({ error: 'Ebook not found' }, { status: 404 });
    }
    if (!allowed) {
      return NextResponse.json({ error: 'Purchase required' }, { status: 403 });
    }

    const body = (await request.json()) as {
      currentPage?: unknown;
      totalPages?: unknown;
    };
    const currentPage =
      typeof body.currentPage === 'number' ? Math.floor(body.currentPage) : 0;
    const totalPages =
      typeof body.totalPages === 'number' ? Math.floor(body.totalPages) : 0;

    if (totalPages <= 0 || currentPage < 0 || currentPage > totalPages) {
      return NextResponse.json(
        { error: 'Invalid reading progress' },
        { status: 400 }
      );
    }

    const progress = await prisma.ebookReadingProgress.upsert({
      where: { userId_ebookId: { userId: user.id, ebookId } },
      create: { userId: user.id, ebookId, currentPage, totalPages },
      update: { currentPage, totalPages },
      select: { currentPage: true, totalPages: true }
    });

    return NextResponse.json(progress, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: 'Failed to update ebook reading progress' },
      { status: 500 }
    );
  }
}
