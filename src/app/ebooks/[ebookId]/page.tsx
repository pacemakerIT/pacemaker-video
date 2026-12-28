import EbookDetailContainer, {
  TOCItem
} from '@/components/features/ebook/ebook-detail-container';
import prisma from '@/lib/prisma';
import { auth } from '@clerk/nextjs/server';
import { getEbookAccessForClerkUserId } from '@/lib/entitlements';
import { getEbookPreviewFileLocation } from '@/lib/ebook-file-location';
import { notFound } from 'next/navigation';
import { RelatedContentItem } from '@/types/video-detail';
import type { Metadata } from 'next';

interface EbookPageProps {
  params: Promise<{
    ebookId: string;
  }>;
}

const getPublicEbook = (ebookId: string) =>
  prisma.ebook.findFirst({
    where: { id: ebookId, isPublic: true },
    select: {
      id: true,
      title: true,
      description: true,
      price: true,
      subTitle: true,
      targetAudienceTypes: true,
      tableOfContents: true,
      category: true,
      visualTitle1: true,
      visualTitle2: true,
      subDescription: true,
      previewBucketUrl: true
    }
  });

export async function generateMetadata({
  params
}: EbookPageProps): Promise<Metadata> {
  const { ebookId } = await params;
  const ebook = await getPublicEbook(ebookId);

  return {
    title: ebook?.title || 'Career Resource',
    description: ebook?.description || ebook?.subTitle || undefined
  };
}

export default async function EbookDetailPage({ params }: EbookPageProps) {
  const { ebookId } = await params;

  const ebook = await getPublicEbook(ebookId);

  if (!ebook) {
    notFound();
  }

  const { userId: clerkUserId } = await auth();
  const { allowed: canAccessEbook } = await getEbookAccessForClerkUserId(
    prisma,
    clerkUserId,
    { id: ebook.id, price: ebook.price, isPublic: true }
  );

  // Only whether a sample exists goes to the client, never its URL.
  const hasSample = getEbookPreviewFileLocation(ebook) !== null;

  const relatedSelect = {
    id: true,
    title: true,
    price: true,
    category: true,
    thumbnail: true,
    subTitle: true
  } as const;

  const relatedDocs = await prisma.ebook.findMany({
    where: {
      isPublic: true,
      category: ebook.category,
      NOT: { id: ebookId }
    },
    select: relatedSelect,
    take: 3
  });

  if (relatedDocs.length < 3) {
    const excludeIds = [ebookId, ...relatedDocs.map((doc) => doc.id)];
    const fillDocs = await prisma.ebook.findMany({
      where: {
        isPublic: true,
        id: { notIn: excludeIds }
      },
      select: relatedSelect,
      take: 3 - relatedDocs.length
    });
    relatedDocs.push(...fillDocs);
  }

  const relatedItems: RelatedContentItem[] = relatedDocs.map((doc) => ({
    id: doc.id,
    itemId: doc.id,
    title: doc.title ?? '',
    price: doc.price ?? 0,
    category: doc.category ?? '',
    type: 'ebook',
    thumbnail: doc.thumbnail ?? null,
    tagline: doc.subTitle ?? undefined
  }));

  return (
    <div className="min-h-screen bg-white">
      <EbookDetailContainer
        id={ebook.id}
        title={ebook.title || undefined}
        description={ebook.description || undefined}
        price={ebook.price?.toString()}
        subtitle={ebook.subTitle || undefined}
        sectionTitle={ebook.visualTitle1 || undefined}
        visualTitle={ebook.visualTitle1 || undefined}
        visualTitle2={ebook.visualTitle2 || undefined}
        subDescription={ebook.subDescription || undefined}
        targetAudienceTypes={ebook.targetAudienceTypes}
        tableOfContents={(ebook.tableOfContents as unknown as TOCItem[]) || []}
        relatedItems={relatedItems}
        canAccessEbook={canAccessEbook}
        hasSample={hasSample}
      />
    </div>
  );
}
