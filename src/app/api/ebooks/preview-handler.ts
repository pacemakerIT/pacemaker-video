import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Readable } from 'stream';
import prisma from '@/lib/prisma';
import { getEbookPreviewFileLocation } from '@/lib/ebook-file-location';
import { getEbookAccessForClerkUserId } from '@/lib/entitlements';
import { nodeReadableToWebReadable } from './handler';

const NOT_FOUND = { error: 'Sample not found' };

// Serves the sample PDF an admin uploaded for an e-book. Anyone can read it,
// signed in or not, as long as the e-book itself is visible to them. Only the
// sample object is ever read here, never the full file.
export function createPreviewGetHandler(s3Client: S3Client) {
  return async function GET(
    req: Request,
    { params }: { params: Promise<{ ebookId: string }> }
  ) {
    const { ebookId } = await params;

    if (!ebookId) {
      return NextResponse.json({ error: 'Missing ebookId' }, { status: 400 });
    }

    try {
      const ebook = await prisma.ebook.findUnique({
        where: { id: ebookId },
        select: {
          id: true,
          price: true,
          isPublic: true,
          previewBucketUrl: true
        }
      });

      if (!ebook) {
        return NextResponse.json(NOT_FOUND, { status: 404 });
      }

      if (!ebook.isPublic) {
        // Admins can still check the sample of a private e-book.
        const { userId } = await auth();
        const access = await getEbookAccessForClerkUserId(
          prisma,
          userId,
          ebook
        );
        if (!access.visible) {
          return NextResponse.json(NOT_FOUND, { status: 404 });
        }
      }

      const location = getEbookPreviewFileLocation(ebook);
      if (!location) {
        return NextResponse.json(NOT_FOUND, { status: 404 });
      }

      const response = await s3Client.send(
        new GetObjectCommand({ Bucket: location.bucket, Key: location.key })
      );

      return new NextResponse(
        nodeReadableToWebReadable(response.Body as Readable),
        {
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': 'inline',
            'Cache-Control': 'no-store'
          }
        }
      );
    } catch (error) {
      if (error instanceof Error && error.name === 'NoSuchKey') {
        return NextResponse.json(NOT_FOUND, { status: 404 });
      }

      // eslint-disable-next-line no-console
      console.error('Failed to load ebook sample', error);
      return NextResponse.json(
        { error: 'Failed to load sample' },
        { status: 500 }
      );
    }
  };
}
