import { NextResponse } from 'next/server';
import { currentUser } from '@clerk/nextjs/server';
import prisma from '@/lib/prisma';

// Copy the photo Clerk holds into our database, so reviews and the admin user
// list can show it. Nothing from the request is trusted.
export async function POST() {
  const clerkUser = await currentUser();
  if (!clerkUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  await prisma.user.updateMany({
    where: { clerkId: clerkUser.id },
    data: { image: clerkUser.hasImage ? clerkUser.imageUrl : null }
  });

  return NextResponse.json({});
}
