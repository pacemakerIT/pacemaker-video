// @vitest-environment node
import { Webhook } from 'svix';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { upsert, requestHeaders } = vi.hoisted(() => ({
  upsert: vi.fn(),
  requestHeaders: { current: new Headers() }
}));

vi.mock('next/headers', () => ({
  headers: async () => requestHeaders.current
}));
vi.mock('@/lib/db', () => ({ default: { user: { upsert } } }));

import { POST } from './route';

const secret = `whsec_${Buffer.from('test-webhook-secret').toString('base64')}`;

// Not the output of JSON.stringify, so re-serializing it would break the signature
const body = `{
  "type": "user.created",
  "data": {
    "id": "user_123",
    "email_addresses": [{ "email_address": "member@example.com" }],
    "unsafe_metadata": { "firstName": "Test", "lastName": "Member" },
    "public_metadata": {}
  }
}`;

function signedRequest(sentBody: string, signedBody = body) {
  const id = 'msg_123';
  const timestamp = new Date();
  requestHeaders.current = new Headers({
    'svix-id': id,
    'svix-timestamp': String(Math.floor(timestamp.getTime() / 1000)),
    'svix-signature': new Webhook(secret).sign(id, timestamp, signedBody)
  });
  return new Request('http://localhost/api/webhook/clerk', {
    method: 'POST',
    body: sentBody
  });
}

describe('POST /api/webhook/clerk', () => {
  beforeEach(() => {
    upsert.mockReset();
    vi.stubEnv('CLERK_WEBHOOK_SECRET', secret);
  });

  it('saves the user from a correctly signed event', async () => {
    const response = await POST(signedRequest(body));

    expect(response.status).toBe(200);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { clerkId: 'user_123' },
        update: {
          email: 'member@example.com',
          image: null,
          name: 'Test Member'
        }
      })
    );
  });

  it.each([
    ['user.created', true, 'https://img.clerk.com/photo'],
    ['user.updated', true, 'https://img.clerk.com/photo'],
    ['user.updated', false, null]
  ])('stores the photo on %s (uploaded: %s)', async (type, hasImage, image) => {
    const event = JSON.parse(body);
    const photoBody = JSON.stringify({
      type,
      data: {
        ...event.data,
        has_image: hasImage,
        image_url: 'https://img.clerk.com/photo'
      }
    });

    const response = await POST(signedRequest(photoBody, photoBody));

    expect(response.status).toBe(200);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ image }),
        update: expect.objectContaining({ image })
      })
    );
  });

  it('rejects a body that does not match the signature', async () => {
    const response = await POST(
      signedRequest(body.replace('member@', 'attacker@'))
    );

    expect(response.status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });
});
