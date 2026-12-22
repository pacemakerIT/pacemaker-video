import { beforeEach, describe, expect, it, vi } from 'vitest';

const { upsert, verify } = vi.hoisted(() => ({
  upsert: vi.fn(),
  verify: vi.fn()
}));

vi.mock('next/headers', () => ({
  headers: vi.fn(
    async () =>
      new Headers({
        'svix-id': 'id',
        'svix-timestamp': 'timestamp',
        'svix-signature': 'signature'
      })
  )
}));
vi.mock('svix', () => ({
  Webhook: class {
    verify = verify;
  }
}));
vi.mock('@/lib/db', () => ({ default: { user: { upsert } } }));

import { POST } from './route';

function sendEvent(type: string, image: object) {
  verify.mockReturnValue({
    type,
    data: {
      id: 'clerk-user-id',
      email_addresses: [{ email_address: 'user@example.com' }],
      unsafe_metadata: {},
      public_metadata: {},
      ...image
    }
  });
  return POST(
    new Request('http://localhost/api/webhook/clerk', {
      method: 'POST',
      body: '{}'
    })
  );
}

describe('POST /api/webhook/clerk', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    upsert.mockResolvedValue({});
  });

  it.each(['user.created', 'user.updated'])(
    'stores the uploaded photo on %s',
    async (type) => {
      const image = 'https://img.clerk.com/photo';
      const response = await sendEvent(type, {
        has_image: true,
        image_url: image
      });

      expect(response.status).toBe(200);
      expect(upsert).toHaveBeenCalledWith({
        where: { clerkId: 'clerk-user-id' },
        create: expect.objectContaining({ image }),
        update: expect.objectContaining({ image })
      });
    }
  );

  it('clears the photo when only the generated Clerk avatar remains', async () => {
    await sendEvent('user.updated', {
      has_image: false,
      image_url: 'https://img.clerk.com/generated'
    });

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ image: null }),
        update: expect.objectContaining({ image: null })
      })
    );
  });

  it('does not write users when the signature is invalid', async () => {
    verify.mockImplementationOnce(() => {
      throw new Error('Invalid signature');
    });

    const response = await POST(
      new Request('http://localhost/api/webhook/clerk', {
        method: 'POST',
        body: '{}'
      })
    );

    expect(response.status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });
});
