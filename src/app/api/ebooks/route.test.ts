import {
  PDFDocument,
  PDFArray,
  PDFRawStream,
  decodePDFRawStream
} from 'pdf-lib';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createGetHandler } from './handler';
import { NextResponse } from 'next/server';
import { S3Client } from '@aws-sdk/client-s3';
import type { Mock } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
  currentUser: vi.fn()
}));

const prismaMock = vi.hoisted(() => ({
  ebook: {
    findUnique: vi.fn()
  },
  user: {
    findUnique: vi.fn()
  },
  orderItem: {
    findFirst: vi.fn()
  }
}));

vi.mock('@/lib/prisma', () => {
  return {
    default: prismaMock
  };
});

vi.mock('@/lib/supabase', () => ({
  ebookBucketName: 'document',
  imgBucketName: 'image',
  s3clientSupabase: {}
}));

const { auth, currentUser } = await import('@clerk/nextjs/server');
const { GetObjectCommand } = await import('@aws-sdk/client-s3');

describe('GET /api/ebooks/[ebookId]', () => {
  const ebookId = 'abc123';
  let GET: (
    req: Request,
    { params }: { params: Promise<{ ebookId: string }> }
  ) => Promise<NextResponse>;
  const mockS3ClientInstance = {
    send: vi.fn()
  };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(currentUser).mockResolvedValue({
      id: 'user_123',
      primaryEmailAddress: { emailAddress: 'buyer@example.com' }
    } as never);

    (auth as unknown as Mock).mockResolvedValue({
      userId: 'user_123'
    });
    prismaMock.ebook.findUnique.mockResolvedValue({
      id: ebookId,
      ebookId: 'ebook-file.pdf',
      price: 25,
      isPublic: true
    });
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'app-user-123'
    });
    prismaMock.orderItem.findFirst.mockResolvedValue({
      id: 'order-item-123'
    });

    GET = createGetHandler(mockS3ClientInstance as unknown as S3Client);
  });

  const createMockRequest = () => {
    return new Request('http://localhost/api/ebooks/abc123', {
      method: 'GET',
      headers: {
        'Content-Type': 'application/pdf'
      }
    });
  };

  it('blocks opening the PDF URL as a browser navigation', async () => {
    const request = createMockRequest();
    vi.spyOn(request.headers, 'get').mockReturnValue('navigate');
    const response = await GET(request, {
      params: Promise.resolve({ ebookId })
    });

    expect(response.status).toBe(403);
    expect(mockS3ClientInstance.send).not.toHaveBeenCalled();
  });

  it('returns a private PDF with the buyer email on every page', async () => {
    const req = createMockRequest();
    const source = await PDFDocument.create();
    source.addPage();
    source.addPage();
    mockS3ClientInstance.send.mockResolvedValue({
      Body: { transformToByteArray: () => source.save() }
    });

    const result = await GET(req, {
      params: Promise.resolve({ ebookId: ebookId })
    });

    expect(mockS3ClientInstance.send).toHaveBeenCalledWith(
      expect.any(GetObjectCommand)
    );

    expect(result.headers.get('Content-Type')).toBe('application/pdf');

    expect(result.headers.get('Cache-Control')).toBe('private, no-store');
    const pdf = await PDFDocument.load(await result.arrayBuffer());
    expect(pdf.getPageCount()).toBe(2);
    const emailHex = Buffer.from('buyer@example.com')
      .toString('hex')
      .toUpperCase();
    for (const page of pdf.getPages()) {
      const content = page.node.Contents();
      expect(content).toBeInstanceOf(PDFArray);
      const streams = (content as PDFArray)
        .asArray()
        .map((ref) => pdf.context.lookup(ref) as PDFRawStream);
      const operators = streams
        .map((stream) =>
          Buffer.from(decodePDFRawStream(stream).decode()).toString()
        )
        .join('\n');
      expect(operators.split(`<${emailHex}> Tj`).length - 1).toBeGreaterThan(6);
    }
  });

  it('should return 401 if the user is not authenticated', async () => {
    (auth as unknown as Mock).mockResolvedValue({
      userId: null
    });
    const req = createMockRequest();

    const result = await GET(req, {
      params: Promise.resolve({ ebookId: ebookId })
    });

    expect(result.status).toBe(401);
    const json = await result.json();
    expect(json).toEqual({ error: 'Unauthorized' });
  });

  it('should return 400 if ebookId is missing', async () => {
    const req = new Request('http://localhost/api/ebooks/', {
      method: 'GET'
    });

    const result = await GET(req, {
      params: Promise.resolve({ ebookId: '' })
    });

    expect(result.status).toBe(400);
    const json = await result.json();
    expect(json).toEqual({ error: 'Missing ebookId' });
  });

  it('should return 500 if S3 throws an error', async () => {
    const req = createMockRequest();

    mockS3ClientInstance.send.mockRejectedValue(new Error('S3 error'));

    const result = await GET(req, {
      params: Promise.resolve({ ebookId: ebookId })
    });

    expect(result.status).toBe(500);
    const json = await result.json();
    expect(json).toEqual({ error: 'Unable to prepare the ebook PDF' });
  });
});
