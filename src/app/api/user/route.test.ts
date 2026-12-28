import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
  clerkClient: vi.fn()
}));

const prismaMock = {
  user: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn()
  }
};

vi.mock('@/lib/prisma', () => ({
  default: prismaMock
}));

const { auth, clerkClient, currentUser } = await import('@clerk/nextjs/server');
const { GET } = await import('./route');

const getClerkUser = vi.fn();

describe('GET /api/user', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(auth).mockResolvedValue({ userId: null } as never);
    vi.mocked(currentUser).mockResolvedValue(null as never);
    vi.mocked(clerkClient).mockResolvedValue({
      users: { getUser: getClerkUser }
    } as never);
  });

  it('rejects unauthenticated requests', async () => {
    const response = await GET();

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Unauthorized' });
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });

  it('returns the existing application user', async () => {
    const existingUser = { id: 'user-id', clerkId: 'clerk-user-id' };
    vi.mocked(auth).mockResolvedValue({ userId: 'clerk-user-id' } as never);
    prismaMock.user.findUnique.mockResolvedValue(existingUser);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(existingUser);
    expect(currentUser).not.toHaveBeenCalled();
    expect(prismaMock.user.create).not.toHaveBeenCalled();
  });

  it('provisions an application user when the Clerk webhook has not arrived yet', async () => {
    const provisionedUser = {
      id: 'user-id',
      clerkId: 'clerk-user-id',
      email: 'new-user@example.com',
      name: 'New User'
    };
    vi.mocked(auth).mockResolvedValue({ userId: 'clerk-user-id' } as never);
    prismaMock.user.findUnique.mockResolvedValue(null);
    vi.mocked(currentUser).mockResolvedValue({
      firstName: 'New',
      lastName: 'User',
      hasImage: true,
      imageUrl: 'https://img.clerk.com/photo',
      primaryEmailAddress: { emailAddress: 'new-user@example.com' },
      emailAddresses: [{ emailAddress: 'new-user@example.com' }],
      unsafeMetadata: {}
    } as never);
    prismaMock.user.create.mockResolvedValue(provisionedUser);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(provisionedUser);
    expect(prismaMock.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        clerkId: 'clerk-user-id',
        email: 'new-user@example.com',
        name: 'New User',
        image: 'https://img.clerk.com/photo'
      })
    });
  });

  it('uses sign-up metadata names and ignores the generated Clerk avatar', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: 'clerk-user-id' } as never);
    prismaMock.user.findUnique.mockResolvedValue(null);
    vi.mocked(currentUser).mockResolvedValue({
      firstName: null,
      lastName: null,
      hasImage: false,
      imageUrl: 'https://img.clerk.com/generated',
      primaryEmailAddress: { emailAddress: 'new-user@example.com' },
      emailAddresses: [{ emailAddress: 'new-user@example.com' }],
      unsafeMetadata: { firstName: 'Email', lastName: 'User' }
    } as never);
    prismaMock.user.create.mockResolvedValue({ id: 'user-id' });

    await GET();

    expect(prismaMock.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ name: 'Email User', image: null })
    });
  });

  it('does not create a database user when Clerk user details are unavailable', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: 'clerk-user-id' } as never);
    prismaMock.user.findUnique.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: 'Unable to provision the authenticated user.'
    });
    expect(prismaMock.user.create).not.toHaveBeenCalled();
  });

  it('returns the same Clerk user created by a concurrent request', async () => {
    const user = { id: 'user-id', clerkId: 'clerk-user-id' };
    vi.mocked(auth).mockResolvedValue({ userId: 'clerk-user-id' } as never);
    vi.mocked(currentUser).mockResolvedValue({
      primaryEmailAddress: { emailAddress: 'new-user@example.com' },
      unsafeMetadata: {}
    } as never);
    prismaMock.user.findUnique
      .mockResolvedValueOnce(null) // by Clerk ID
      .mockResolvedValueOnce(null) // by email
      .mockResolvedValueOnce(user);
    prismaMock.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['email'] }
      })
    );

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(user);
    expect(prismaMock.user.findUnique).toHaveBeenLastCalledWith({
      where: { clerkId: 'clerk-user-id' }
    });
  });

  function signInAsNewAccountWithStoredEmail() {
    vi.mocked(auth).mockResolvedValue({ userId: 'new-clerk-id' } as never);
    vi.mocked(currentUser).mockResolvedValue({
      primaryEmailAddress: { emailAddress: 'existing@example.com' },
      unsafeMetadata: {}
    } as never);
    prismaMock.user.findUnique.mockImplementation(async ({ where }) =>
      where.email ? { id: 'user-id', clerkId: 'old-clerk-id' } : null
    );
  }

  it('does not relink a record whose Clerk account still exists', async () => {
    signInAsNewAccountWithStoredEmail();
    getClerkUser.mockResolvedValue({ id: 'old-clerk-id' });

    const response = await GET();

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: 'ACCOUNT_LINK_CONFLICT'
    });
    expect(getClerkUser).toHaveBeenCalledWith('old-clerk-id');
    expect(prismaMock.user.update).not.toHaveBeenCalled();
    expect(prismaMock.user.create).not.toHaveBeenCalled();
  });

  it('relinks a record whose Clerk account no longer exists', async () => {
    signInAsNewAccountWithStoredEmail();
    getClerkUser.mockRejectedValue({ status: 404 });
    prismaMock.user.update.mockResolvedValue({ id: 'user-id' });

    const response = await GET();

    expect(response.status).toBe(200);
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { email: 'existing@example.com', clerkId: 'old-clerk-id' },
      data: { clerkId: 'new-clerk-id', name: null, image: null }
    });
  });

  it('does not relink when Clerk cannot confirm the account is gone', async () => {
    signInAsNewAccountWithStoredEmail();
    getClerkUser.mockRejectedValue({ status: 500 });

    const response = await GET();

    expect(response.status).toBe(500);
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it('does not expose database errors in the response', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: 'clerk-user-id' } as never);
    prismaMock.user.findUnique.mockRejectedValue(new Error('database details'));

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: 'Unable to load your account. Please try again.'
    });
  });
});
