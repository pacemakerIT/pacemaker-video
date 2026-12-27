import { beforeEach, describe, expect, it, vi } from 'vitest';
import { currentUser } from '@clerk/nextjs/server';
import prisma from '@/lib/prisma';
import { POST } from './route';

vi.mock('@clerk/nextjs/server', () => ({ currentUser: vi.fn() }));
vi.mock('@/lib/prisma', () => ({
  default: { user: { updateMany: vi.fn() } }
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/user/photo', () => {
  it('rejects a signed-out request', async () => {
    vi.mocked(currentUser).mockResolvedValue(null);
    expect((await POST()).status).toBe(401);
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    [true, 'https://img.clerk.com/photo'],
    [false, null]
  ])('stores the Clerk photo (uploaded: %s)', async (hasImage, image) => {
    vi.mocked(currentUser).mockResolvedValue({
      id: 'clerk-user-id',
      hasImage,
      imageUrl: 'https://img.clerk.com/photo'
    } as never);
    expect((await POST()).status).toBe(200);
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { clerkId: 'clerk-user-id' },
      data: { image }
    });
  });
});
