'use client';
import { useCallback, useEffect, useState } from 'react';
import SectionHeader from '../../common/section-header';
import ExpandableCards from '../../common/expandable-cards';
import DetailHeroSection from '../../common/detail-hero-section';
import EbookPurchasedHero from './ebook-purchased-hero';
import DetailReviewsSection from '../../common/detail-reviews-section';
import DetailRelatedContentSection from '../../common/detail-related-content-section';
import DetailRecommendationSection from '../../common/detail-recommendation-section';
import { ItemType, TargetAudienceType } from '@prisma/client';
import { BookOpen, BookOpenText, Code, FileText } from 'lucide-react';
import { RelatedContentItem } from '@/types/video-detail';
import { useUser } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import { useCartContext } from '@/app/context/cart-context';
import ConfirmModal from '@/components/common/confirm-modal';
import EbookPdfModal from './ebook-pdf-modal';

export interface TOCItem {
  id: string;
  title: string;
  content: string;
}

interface EbookDetailContainerProps {
  id: string;
  backgroundImage?: string;
  subtitle?: string;
  sectionTitle?: string;
  visualTitle?: string;
  visualTitle2?: string;
  subDescription?: string;
  title?: string;
  courseTitle?: string;
  instructor?: string;
  description?: string;
  price?: string;
  reviewCount?: number;
  rating?: number;
  targetAudienceTypes?: TargetAudienceType[];
  tableOfContents?: TOCItem[];
  relatedItems?: RelatedContentItem[];
  canAccessEbook?: boolean;
  /** True when the admin uploaded a sample PDF for this e-book. */
  hasSample?: boolean;
}

export default function EbookDetailContainer({
  id,
  backgroundImage = '/img/ebook-bg.png',
  subtitle = 'Chosen by Canadian tech companies',
  sectionTitle,
  visualTitle,
  visualTitle2,
  subDescription,
  title = 'Resume strategies\nthat help developers stand out.',
  courseTitle = 'Developer Job Applications & Networking',
  instructor = 'James',
  description = 'Learn how recruiters evaluate developer resumes, based on real hiring examples from Canadian tech companies.',
  price = '999.99',
  reviewCount = 185,
  rating = 5,
  tableOfContents,
  relatedItems = [],
  canAccessEbook = false,
  hasSample = false
}: EbookDetailContainerProps) {
  const { isSignedIn } = useUser();
  const router = useRouter();
  const { cart, addToCart } = useCartContext();
  const isInCart = cart.some(
    (item) => item.itemId === id && item.itemType === ItemType.EBOOK
  );

  const [isReaderOpen, setIsReaderOpen] = useState(false);
  const [isSampleOpen, setIsSampleOpen] = useState(false);
  const canReadSample = hasSample && !canAccessEbook;
  const [readingProgress, setReadingProgress] = useState({
    currentPage: 0,
    totalPages: 0
  });

  useEffect(() => {
    if (!canAccessEbook) return;

    const controller = new AbortController();

    const loadProgress = async () => {
      try {
        const response = await fetch(`/api/ebooks/${id}/progress`, {
          signal: controller.signal
        });
        if (!response.ok) throw new Error('Failed to load reading progress');

        const progress = (await response.json()) as {
          currentPage?: number;
          totalPages?: number;
        };
        const currentPage =
          typeof progress.currentPage === 'number' ? progress.currentPage : 0;
        const totalPages =
          typeof progress.totalPages === 'number' ? progress.totalPages : 0;

        if (currentPage > 0 && totalPages > 0) {
          setReadingProgress({
            currentPage: Math.min(currentPage, totalPages),
            totalPages
          });
          window.localStorage.setItem(
            `ebook-reading-progress:${id}`,
            JSON.stringify({ currentPage, totalPages })
          );
          return;
        }
      } catch {
        if (controller.signal.aborted) return;
      }

      try {
        const stored = window.localStorage.getItem(
          `ebook-reading-progress:${id}`
        );
        if (!stored) return;

        const parsed = JSON.parse(stored) as {
          currentPage?: number;
          totalPages?: number;
        };
        const currentPage =
          typeof parsed.currentPage === 'number' ? parsed.currentPage : 0;
        const totalPages =
          typeof parsed.totalPages === 'number' ? parsed.totalPages : 0;

        if (currentPage > 0 && totalPages > 0) {
          setReadingProgress({
            currentPage: Math.min(currentPage, totalPages),
            totalPages
          });
        }
      } catch {
        // Ignore unavailable or malformed local storage data.
      }
    };

    void loadProgress();
    return () => controller.abort();
  }, [id, canAccessEbook]);

  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
    showCancel: boolean;
  }>({
    isOpen: false,
    title: '',
    description: '',
    onConfirm: () => {},
    showCancel: true
  });

  const showAlert = (title: string, description: string) => {
    setModalConfig({
      isOpen: true,
      title,
      description,
      onConfirm: () => {},
      showCancel: false
    });
  };

  const showConfirm = (
    title: string,
    description: string,
    onConfirm: () => void
  ) => {
    setModalConfig({
      isOpen: true,
      title,
      description,
      onConfirm,
      showCancel: true
    });
  };

  const handleAddToCart = async () => {
    if (!isSignedIn) {
      showConfirm(
        '로그인 필요',
        '로그인이 필요한 서비스입니다. 로그인 하시겠습니까?',
        () => {
          router.push('/sign-in');
        }
      );
      return;
    }

    if (canAccessEbook) {
      showAlert('이미 구매한 콘텐츠', '구매내역에서 바로 확인할 수 있습니다.');
      return;
    }

    if (isInCart) {
      router.push('/mypage/cart');
      return;
    }

    try {
      await addToCart(id, ItemType.EBOOK);

      showConfirm(
        '장바구니 담기 완료',
        '장바구니에 담았습니다. 장바구니로 이동하시겠습니까?',
        () => {
          router.push('/mypage/cart');
        }
      );
    } catch {
      showAlert('오류 발생', '장바구니 담기에 실패했습니다.');
    }
  };

  // 후기 데이터 (실제로는 API에서 가져올 데이터)
  const reviews = [
    {
      id: 1,
      profileImage: '/img/instructor-image.png',
      profileName: 'Jay',
      rating: 5,
      reviewDate: '2024.01.15',
      reviewContent:
        'They helped me establish my motivating factors, transferable skills, and areas of expertise that would allow me to best navigate the highly competitive job market. Thanks to their support, more and more one-on-one sessions, I have found a position that fits my goals and professional abilities.'
    },
    {
      id: 2,
      profileImage: '/img/instructor-image.png',
      profileName: 'Jay',
      rating: 5,
      reviewDate: '2024.01.12',
      reviewContent:
        'They helped me establish my motivating factors, transferable skills, and areas of expertise that would allow me to best navigate the highly competitive job market. Thanks to their support, more and more one-on-one sessions, I have found a position that fits my goals and professional abilities.'
    },
    {
      id: 3,
      profileImage: '/img/instructor-image.png',
      profileName: 'Jay',
      rating: 5,
      reviewDate: '2024.01.10',
      reviewContent:
        'They helped me establish my motivating factors, transferable skills, and areas of expertise that would allow me to best navigate the highly competitive job market. Thanks to their support, more and more one-on-one sessions, I have found a position that fits my goals and professional abilities.'
    },
    {
      id: 4,
      profileImage: '/img/instructor-image.png',
      profileName: 'Jay',
      rating: 5,
      reviewDate: '2024.01.08',
      reviewContent:
        'They helped me establish my motivating factors, transferable skills, and areas of expertise that would allow me to best navigate the highly competitive job market. Thanks to their support, more and more one-on-one sessions, I have found a position that fits my goals and professional abilities.'
    },
    {
      id: 5,
      profileImage: '/img/instructor-image.png',
      profileName: 'Jay',
      rating: 5,
      reviewDate: '2024.01.05',
      reviewContent:
        'They helped me establish my motivating factors, transferable skills, and areas of expertise that would allow me to best navigate the highly competitive job market. Thanks to their support, more and more one-on-one sessions, I have found a position that fits my goals and professional abilities.'
    }
  ];

  const recommendationItems = [
    {
      icon: Code,
      label: 'IT Specialist',
      text: 'For those interested in North American tech careers'
    },
    {
      icon: FileText,
      label: 'Resume Prep',
      text: 'For those who need help with North American resumes'
    }
  ];

  const hasSubDescription = Boolean(subDescription?.trim());

  const heroButtonText = canAccessEbook
    ? 'Purchased'
    : isInCart
      ? 'Go to Cart'
      : 'Add to Cart';

  const cartButtonText = isInCart ? 'Go to Cart' : 'Add to Cart';

  // The sample reader closes first so the cart and sign-in dialogs show on top.
  const handleSampleAddToCart = () => {
    setIsSampleOpen(false);
    void handleAddToCart();
  };

  const handleContinueReading = () => {
    if (canAccessEbook) {
      setIsReaderOpen(true);
      return;
    }

    document
      .getElementById('ebook-content')
      ?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleReaderPageChange = useCallback(
    (currentPage: number, totalPages: number) => {
      setReadingProgress({ currentPage, totalPages });

      try {
        window.localStorage.setItem(
          `ebook-reading-progress:${id}`,
          JSON.stringify({ currentPage, totalPages })
        );
      } catch {
        // The in-memory progress still works if local storage is unavailable.
      }

      if (totalPages > 0 && currentPage >= 0) {
        void fetch(`/api/ebooks/${id}/progress`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentPage, totalPages })
        }).catch(() => {
          // Keep local progress if the server is temporarily unavailable.
        });
      }
    },
    [id]
  );

  const progressPercent = readingProgress.totalPages
    ? Math.round(
        (readingProgress.currentPage / readingProgress.totalPages) * 100
      )
    : 0;

  return (
    <div className="w-full flex flex-col justify-between items-center gap-20">
      {canAccessEbook ? (
        <EbookPurchasedHero
          title={title.replace('\n', ' ')}
          subtitle={subtitle}
          onContinueReading={handleContinueReading}
          progressPercent={progressPercent}
          currentPage={readingProgress.currentPage}
          totalPages={readingProgress.totalPages}
        />
      ) : (
        <DetailHeroSection
          backgroundImage={backgroundImage}
          visualTitle={visualTitle}
          visualTitle2={visualTitle2}
          title={courseTitle || title.replace('\n', ' ')}
          instructor={instructor}
          description={description}
          price={price}
          onAddToCart={handleAddToCart}
          buttonText={heroButtonText}
          instructorLabel="Instructor"
          priceLabel="Price"
          itemType={ItemType.EBOOK}
          secondaryAction={
            canReadSample
              ? {
                  label: 'Read a sample',
                  icon: <BookOpen className="h-5 w-5" aria-hidden />,
                  onClick: () => setIsSampleOpen(true)
                }
              : undefined
          }
        />
      )}
      <div
        id="ebook-content"
        className="w-full flex flex-col justify-between items-center max-w-[1200px] gap-20  pb-40"
      >
        <div className="w-full flex flex-col gap-8">
          <SectionHeader
            subtitle={subtitle || 'Chosen by Leading Canadian Tech Companies'}
            title={sectionTitle ?? title ?? ''}
            className="mb-8 md:mb-12"
          />
          <div className="flex flex-col lg:flex-row lg:justify-between gap-10 lg:gap-16">
            {hasSubDescription && (
              <p className="w-full lg:w-[680px] text-pace-stone-500 leading-relaxed whitespace-pre-line break-words">
                {subDescription}
              </p>
            )}
            <ExpandableCards
              items={
                tableOfContents && Array.isArray(tableOfContents)
                  ? tableOfContents
                  : []
              }
              className={`w-full max-w-none mx-0 ${
                hasSubDescription ? 'lg:w-[480px]' : 'lg:w-full'
              }`}
            />
          </div>
        </div>

        <DetailRecommendationSection
          title="Recommended For"
          items={recommendationItems}
        />
        <DetailRelatedContentSection
          title="Recommended E-books"
          items={relatedItems}
          itemType={ItemType.EBOOK}
        />
        <DetailReviewsSection
          title="Reader Reviews"
          reviews={reviews}
          rating={rating}
          reviewCount={reviewCount}
        />
      </div>
      {canAccessEbook && (
        <EbookPdfModal
          ebookId={id}
          title={title.replace('\n', ' ')}
          isOpen={isReaderOpen}
          onOpenChange={setIsReaderOpen}
          initialPage={readingProgress.currentPage || 1}
          onPageChange={handleReaderPageChange}
        />
      )}
      {canReadSample && (
        <EbookPdfModal
          ebookId={id}
          mode="preview"
          title={title.replace('\n', ' ')}
          isOpen={isSampleOpen}
          onOpenChange={setIsSampleOpen}
          headerAction={
            <button
              type="button"
              onClick={handleSampleAddToCart}
              className="hidden sm:inline-flex items-center rounded-2xl bg-orange px-5 py-2.5 font-[family-name:var(--font-heading)] text-base font-bold text-white shadow-[0_10px_25px_-5px_rgba(255,79,2,0.3)] transition-all hover:bg-orange-hover hover:scale-[1.02]"
            >
              {cartButtonText}
            </button>
          }
          renderEndOfSample={(restart) => (
            <div className="w-full max-w-[440px] border border-gray-100 bg-white p-8 text-center shadow-card">
              <span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-teal/10 text-teal">
                <BookOpenText className="h-7 w-7" aria-hidden />
              </span>
              <h3 className="mb-2 font-[family-name:var(--font-heading)] text-xl font-bold tracking-tight text-navy">
                That&apos;s the end of the sample.
              </h3>
              <p className="mb-7 text-base leading-relaxed text-body">
                Get the full e-book to keep reading.
              </p>
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={handleSampleAddToCart}
                  className="flex w-full items-center justify-center rounded-2xl bg-orange py-4 font-[family-name:var(--font-heading)] text-lg font-bold text-white shadow-[0_4px_12px_rgba(255,79,2,0.3)] transition-all hover:bg-orange-hover hover:scale-[1.02]"
                >
                  {cartButtonText}
                </button>
                <button
                  type="button"
                  onClick={restart}
                  className="flex w-full items-center justify-center rounded-2xl border border-navy/15 bg-white py-4 font-[family-name:var(--font-heading)] text-lg font-bold text-navy transition-all hover:border-teal/30 hover:bg-teal/5 hover:text-teal hover:scale-[1.02]"
                >
                  Read the sample again
                </button>
              </div>
            </div>
          )}
        />
      )}
      <ConfirmModal
        isOpen={modalConfig.isOpen}
        onOpenChange={(open) =>
          setModalConfig((prev) => ({ ...prev, isOpen: open }))
        }
        title={modalConfig.title}
        description={modalConfig.description}
        onConfirm={modalConfig.onConfirm}
        showCancel={modalConfig.showCancel}
      />
    </div>
  );
}
