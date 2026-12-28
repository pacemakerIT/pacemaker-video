import { auth, currentUser } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { watermarkEbookPdf } from '@/lib/ebook-watermark';
import prisma from '@/lib/prisma';
import { getEbookFileLocation } from '@/lib/ebook-file-location';
import { getEbookAccessForClerkUserId } from '@/lib/entitlements';

export function nodeReadableToWebReadable(
  nodeStream: Readable
): ReadableStream<Uint8Array> {
  const reader = nodeStream[Symbol.asyncIterator]();

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await reader.next();
      if (done) {
        controller.close();
      } else {
        controller.enqueue(new Uint8Array(value));
      }
    },
    cancel() {
      nodeStream.destroy();
    }
  });
}

export function createGetHandler(s3Client: S3Client, idField = 'ebookId') {
  return async function GET(
    req: Request,
    { params }: { params: Promise<{ ebookId: string }> }
  ) {
    const ebookData = await params;
    const ebookId = ebookData.ebookId;
    const session = await auth();

    if (!session.userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!ebookId) {
      return NextResponse.json(
        { error: `Missing ${idField}` },
        { status: 400 }
      );
    }

    if (req.headers.get('sec-fetch-mode') === 'navigate') {
      return NextResponse.json(
        { error: 'Open this ebook from the ebook reader.' },
        { status: 403, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    try {
      const ebook = await prisma.ebook.findUnique({
        where: {
          id: ebookId
        },
        select: {
          id: true,
          price: true,
          ebookId: true,
          bucketUrl: true,
          isPublic: true
        }
      });

      if (!ebook) {
        return NextResponse.json({ error: 'Ebook not found' }, { status: 404 });
      }

      const access = await getEbookAccessForClerkUserId(
        prisma,
        session.userId,
        ebook
      );

      if (!access.visible) {
        return NextResponse.json({ error: 'Ebook not found' }, { status: 404 });
      }

      if (!access.allowed) {
        return NextResponse.json(
          { error: 'Purchase required to view this ebook' },
          { status: 403 }
        );
      }

      const location = getEbookFileLocation(ebook);
      if (!location) {
        return NextResponse.json(
          { error: 'Ebook file not found' },
          { status: 404 }
        );
      }

      const viewer = await currentUser();
      const email = viewer?.primaryEmailAddress?.emailAddress?.trim();
      if (viewer?.id !== session.userId || !email) {
        return NextResponse.json(
          { error: 'Unable to verify the viewer email' },
          { status: 403 }
        );
      }

      const { Body } = await s3Client.send(
        new GetObjectCommand({ Bucket: location.bucket, Key: location.key })
      );
      if (!Body) {
        return NextResponse.json(
          { error: 'Ebook file not found' },
          { status: 404 }
        );
      }

      const pdf = await watermarkEbookPdf(
        await Body.transformToByteArray(),
        email
      );
      return new NextResponse(Uint8Array.from(pdf), {
        headers: {
          'Content-Type': 'application/pdf',
          'Cache-Control': 'private, no-store'
        }
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'NoSuchKey') {
        return NextResponse.json(
          { error: 'Ebook file not found' },
          { status: 404 }
        );
      }

      return NextResponse.json(
        { error: 'Unable to prepare the ebook PDF' },
        { status: 500 }
      );
    }
  };
}
