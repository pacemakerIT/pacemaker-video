import { PDFDocument } from 'pdf-lib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
  currentUser: vi.fn()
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

const { auth, currentUser } = await import('@clerk/nextjs/server');
const { createGetHandler } = await import('./handler');

function context(ebookId = 'ebook-123') {
  return {
    params: Promise.resolve({ ebookId })
  };
}

describe('ebook file handler', () => {
  const s3Client = {
    send: vi.fn()
  };
  const GET = createGetHandler(s3Client as never);

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.mocked(currentUser).mockResolvedValue({
      id: 'clerk_user_123',
      primaryEmailAddress: { emailAddress: 'buyer@example.com' }
    } as never);

    vi.mocked(auth).mockResolvedValue({ userId: 'clerk_user_123' } as never);
    prismaMock.ebook.findUnique.mockResolvedValue({
      id: 'ebook-123',
      ebookId: 'ebook-file.pdf',
      price: 25,
      isPublic: true
    });
    prismaMock.user.findUnique.mockResolvedValue({ id: 'user-123' });
    prismaMock.orderItem.findFirst.mockResolvedValue({
      id: 'order-item-123'
    });
    const pdf = await PDFDocument.create();
    pdf.addPage();
    s3Client.send.mockResolvedValue({
      Body: {
        transformToByteArray: () => pdf.save()
      }
    });
  });

  it('requires authentication', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as never);

    const response = await GET(new Request('http://localhost'), context());

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Unauthorized' });
    expect(s3Client.send).not.toHaveBeenCalled();
  });

  it('blocks paid ebooks without a completed purchase', async () => {
    prismaMock.orderItem.findFirst.mockResolvedValue(null);

    const response = await GET(new Request('http://localhost'), context());

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: 'Purchase required to view this ebook'
    });
    expect(s3Client.send).not.toHaveBeenCalled();
  });

  it('serves purchased ebook PDFs', async () => {
    const response = await GET(new Request('http://localhost'), context());

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('application/pdf');
    expect(s3Client.send).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({
          Bucket: 'ebooks',
          Key: 'ebook-file.pdf'
        })
      })
    );
  });

  it('does not request the source when the viewer email is missing', async () => {
    vi.mocked(currentUser).mockResolvedValue(null);

    const response = await GET(new Request('http://localhost'), context());

    expect(response.status).toBe(403);
    expect(s3Client.send).not.toHaveBeenCalled();
  });

  it('returns an error when the source PDF cannot be watermarked', async () => {
    s3Client.send.mockResolvedValue({
      Body: { transformToByteArray: async () => Buffer.from('invalid PDF') }
    });

    const response = await GET(new Request('http://localhost'), context());

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: 'Unable to prepare the ebook PDF'
    });
  });

  it('hides private ebooks from non-admin users even with a direct file URL', async () => {
    prismaMock.ebook.findUnique.mockResolvedValue({
      id: 'ebook-123',
      ebookId: 'private-ebook-file.pdf',
      price: 0,
      isPublic: false
    });
    prismaMock.user.findUnique.mockResolvedValue({ id: 'user-123' });

    const response = await GET(new Request('http://localhost'), context());

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Ebook not found' });
    expect(s3Client.send).not.toHaveBeenCalled();
  });

  it('allows admins to read private ebook PDFs without a purchase', async () => {
    prismaMock.ebook.findUnique.mockResolvedValue({
      id: 'ebook-123',
      ebookId: 'private-ebook-file.pdf',
      price: 25,
      isPublic: false
    });
    prismaMock.user.findUnique.mockResolvedValue({ roleId: 'ADMIN' });
    prismaMock.orderItem.findFirst.mockResolvedValue(null);

    const response = await GET(new Request('http://localhost'), context());

    expect(response.status).toBe(200);
    expect(s3Client.send).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({
          Bucket: 'ebooks',
          Key: 'private-ebook-file.pdf'
        })
      })
    );
    expect(prismaMock.orderItem.findFirst).not.toHaveBeenCalled();
  });

  describe('file location', () => {
    beforeEach(() => {
      vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co');
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('reads the PDF from the uploaded file URL instead of the ebookId label', async () => {
      prismaMock.ebook.findUnique.mockResolvedValue({
        id: 'ebook-123',
        ebookId: 'ebook-1761400000000',
        bucketUrl:
          'https://project.supabase.co/storage/v1/object/public/ebooks/3f2a.pdf',
        price: 25,
        isPublic: true
      });

      const response = await GET(new Request('http://localhost'), context());

      expect(response.status).toBe(200);
      expect(s3Client.send).toHaveBeenCalledWith(
        expect.objectContaining({
          input: expect.objectContaining({ Bucket: 'ebooks', Key: '3f2a.pdf' })
        })
      );
    });

    it('returns 404 when the PDF is missing from storage', async () => {
      s3Client.send.mockRejectedValue(
        Object.assign(new Error('Object not found'), { name: 'NoSuchKey' })
      );

      const response = await GET(new Request('http://localhost'), context());

      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: 'Ebook file not found' });
    });
  });
});
