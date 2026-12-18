import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn()
}));

const prismaMock = {
  ebook: {
    findUnique: vi.fn()
  },
  user: {
    findUnique: vi.fn()
  },
  orderItem: {
    findFirst: vi.fn()
  }
};

vi.mock('@/lib/prisma', () => ({
  default: prismaMock
}));

vi.mock('@/lib/supabase', () => ({
  ebookBucketName: 'ebooks',
  imgBucketName: 'image',
  s3clientSupabase: {}
}));

const supabaseUrl = 'https://project.supabase.co';
vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', supabaseUrl);

const { auth } = await import('@clerk/nextjs/server');
const { createPreviewGetHandler } = await import('./preview-handler');

function context(ebookId = 'ebook-123') {
  return {
    params: Promise.resolve({ ebookId })
  };
}

const sampleUrl = `${supabaseUrl}/storage/v1/object/public/ebooks/sample.pdf`;

describe('ebook sample handler', () => {
  const s3Client = {
    send: vi.fn()
  };
  const GET = createPreviewGetHandler(s3Client as never);

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(auth).mockResolvedValue({ userId: null } as never);
    prismaMock.ebook.findUnique.mockResolvedValue({
      id: 'ebook-123',
      price: 25,
      isPublic: true,
      previewBucketUrl: sampleUrl
    });
    s3Client.send.mockResolvedValue({
      Body: {
        [Symbol.asyncIterator]: async function* () {
          yield Buffer.from('pdf');
        },
        destroy: vi.fn()
      }
    });
  });

  it('streams the sample to signed-out visitors without a purchase', async () => {
    const response = await GET(new Request('http://localhost'), context());

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('application/pdf');
    expect(response.headers.get('Content-Disposition')).toBe('inline');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(s3Client.send).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({ Bucket: 'ebooks', Key: 'sample.pdf' })
      })
    );
    expect(prismaMock.orderItem.findFirst).not.toHaveBeenCalled();
  });

  it('never reads the full file, even when no sample was uploaded', async () => {
    prismaMock.ebook.findUnique.mockResolvedValue({
      id: 'ebook-123',
      price: 25,
      isPublic: true,
      previewBucketUrl: null
    });

    const response = await GET(new Request('http://localhost'), context());

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Sample not found' });
    expect(s3Client.send).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown ebook', async () => {
    prismaMock.ebook.findUnique.mockResolvedValue(null);

    const response = await GET(new Request('http://localhost'), context());

    expect(response.status).toBe(404);
    expect(s3Client.send).not.toHaveBeenCalled();
  });

  it('hides the sample of a private ebook from non-admin users', async () => {
    prismaMock.ebook.findUnique.mockResolvedValue({
      id: 'ebook-123',
      price: 25,
      isPublic: false,
      previewBucketUrl: sampleUrl
    });
    vi.mocked(auth).mockResolvedValue({ userId: 'clerk_user_123' } as never);
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-123',
      roleId: 'USER'
    });

    const response = await GET(new Request('http://localhost'), context());

    expect(response.status).toBe(404);
    expect(s3Client.send).not.toHaveBeenCalled();
  });

  it('lets admins check the sample of a private ebook', async () => {
    prismaMock.ebook.findUnique.mockResolvedValue({
      id: 'ebook-123',
      price: 25,
      isPublic: false,
      previewBucketUrl: sampleUrl
    });
    vi.mocked(auth).mockResolvedValue({ userId: 'clerk_admin' } as never);
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'admin-1',
      roleId: 'ADMIN'
    });

    const response = await GET(new Request('http://localhost'), context());

    expect(response.status).toBe(200);
  });

  it('returns 404 when the sample object is missing from storage', async () => {
    const error = new Error('missing');
    error.name = 'NoSuchKey';
    s3Client.send.mockRejectedValue(error);

    const response = await GET(new Request('http://localhost'), context());

    expect(response.status).toBe(404);
  });
});
