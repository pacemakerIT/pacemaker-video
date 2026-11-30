'use client';
import { useCallback, useEffect, useState } from 'react';
import SectionHeader from '../../common/section-header';
import ExpandableCards from '../../common/expandable-cards';
import DetailHeroSection from '../../common/detail-hero-section';
import DetailReviewsSection from '../../common/detail-reviews-section';
import DetailRelatedContentSection from '../../common/detail-related-content-section';
import DetailRecommendationSection from '../../common/detail-recommendation-section';
import { ItemType, TargetAudienceType } from '@prisma/client';
import { Code, FileText } from 'lucide-react';
import { RelatedContentItem } from '@/types/video-detail';
import { useUser } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import { useCartContext } from '@/app/context/cart-context';
import { useFavoriteContext } from '@/app/context/favorite-context';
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
  canAccessEbook = false
}: EbookDetailContainerProps) {
  const { isSignedIn } = useUser();
  const router = useRouter();
  const { cart, addToCart } = useCartContext();
  const { favorites, addFavorite, removeFavorite } = useFavoriteContext();
  const isInCart = cart.some(
    (item) => item.itemId === id && item.itemType === ItemType.EBOOK
  );
  const isLiked = favorites.some(
    (favorite) => favorite.itemId === id && favorite.itemType === ItemType.EBOOK
  );

  const [isReaderOpen, setIsReaderOpen] = useState(false);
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

  const handleToggleLike = async (nextLiked: boolean) => {
    if (!isSignedIn) {
      showConfirm(
        'Login Required',
        'You need to log in to use the favorite feature. Would you like to log in now?',
        () => {
          router.push('/sign-in');
        }
      );
      return;
    }

    try {
      if (nextLiked) {
        await addFavorite(id, ItemType.EBOOK);
      } else {
        await removeFavorite(id, ItemType.EBOOK);
      }
    } catch {
      showAlert('Error occurred', 'An error occurred. Please try again.');
    }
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
      setIsReaderOpen(true);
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
    <div className="w-full flex flex-col justify-between items-center gap-12 md:gap-20">
      <DetailHeroSection
        backgroundImage={backgroundImage}
        visualTitle={visualTitle}
        visualTitle2={visualTitle2}
        title={courseTitle || title.replace('\n', ' ')}
        instructor={instructor}
        description={description}
        price={price}
        onAddToCart={handleAddToCart}
        onToggleLike={handleToggleLike}
        isLiked={isLiked}
        buttonText={heroButtonText}
        instructorLabel="Instructor"
        priceLabel="Price"
        itemType={ItemType.EBOOK}
      />
      <div className="w-full flex flex-col justify-between items-center max-w-[1200px] px-4 md:px-8 lg:px-0 gap-12 md:gap-20 pb-20 md:pb-40">
        <div className="w-full flex flex-col">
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
