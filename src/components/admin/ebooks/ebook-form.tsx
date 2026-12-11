'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import SectionList from '@/components/admin/common/section-list';
import RecommendedSelect from '@/components/admin/common/recommended-select';
import RecommendedLinkSection from '@/components/admin/common/recommended-link-section';
import BasicSection from '@/components/admin/basic-section';
import EbookDetailSection from './sections/ebook-detail-section';
import VisualSection from '@/components/admin/common/visual-section';
import ActionButtons from '@/components/admin/common/action-buttons';
import { EbookFormErrors } from '@/types/admin/ebook-form-errors';
import {
  createEbook,
  updateEbook
} from '@/components/admin/ebooks/actions/ebook-actions';
import { EbookCategory, TargetAudienceType } from '@prisma/client';
import { itemCategoryLabel } from '@/constants/labels';

const EBOOK_CATEGORY_OPTIONS = (
  [
    EbookCategory.MARKETING,
    EbookCategory.IT,
    EbookCategory.DESIGN,
    EbookCategory.PUBLIC,
    EbookCategory.ACCOUNTING,
    EbookCategory.SERVICE
  ] as const satisfies readonly EbookCategory[]
).map((value) => ({ value, label: itemCategoryLabel.ko[value] }));

const EBOOK_STATUS_OPTIONS = [
  { value: 'public', label: '공개' },
  { value: 'private', label: '비공개' }
];

const EBOOK_RECOMMENDED_OPTIONS = [
  { value: TargetAudienceType.IT, label: 'IT 개발' },
  { value: TargetAudienceType.GOVERNMENT, label: '공무원' },
  { value: TargetAudienceType.FINANCE, label: '재무회계' },
  { value: TargetAudienceType.DESIGN, label: '디자인' },
  { value: TargetAudienceType.RESUME, label: '북미 취업이력서' },
  { value: TargetAudienceType.INTERVIEW, label: '인터뷰 준비' },
  { value: TargetAudienceType.NETWORKING, label: '네트워킹' },
  { value: TargetAudienceType.SERVICE, label: '서비스' }
];

export type EbookData = {
  id?: string;
  category: EbookCategory | '';
  isPublic: string;
  showOnMain: boolean;
  title: string;
  intro: string;
  subTitle: string;
  subDescription: string;
  price: string;
  time?: string;
  thumbnailUrl: string;
  fileUrl: string;
  previewFileUrl: string;
  visualTitle: string;
  visualTitle2: string;
  recommended: TargetAudienceType[];
  sections: {
    title: string;
    content: string;
  }[];
  links: {
    url: string;
    name: string;
    errors?: { url?: string; name?: string };
  }[];
};

type Props = {
  initialData?: EbookData;
  submitLabel?: string;
};

export function normalizeEbookData(data?: Partial<EbookData>): EbookData {
  return {
    category: data?.category ?? '',
    isPublic: data?.isPublic ?? '',
    showOnMain: Boolean(data?.showOnMain),
    title: data?.title ?? '',
    intro: data?.intro ?? '',
    subTitle: data?.subTitle ?? '',
    subDescription: data?.subDescription ?? '',
    price: data?.price ?? '',
    time: data?.time ?? '',
    thumbnailUrl: data?.thumbnailUrl ?? '',
    fileUrl: data?.fileUrl ?? '',
    previewFileUrl: data?.previewFileUrl ?? '',
    visualTitle: data?.visualTitle ?? '',
    visualTitle2: data?.visualTitle2 ?? '',
    recommended: data?.recommended ?? [],
    sections: data?.sections ?? [{ title: '', content: '' }],
    links: data?.links ?? [{ url: '', name: '', errors: {} }]
  };
}

export default function EbookForm({ initialData, submitLabel }: Props) {
  const router = useRouter();
  const [ebookData, setEbookData] = useState<EbookData>(() =>
    normalizeEbookData(initialData)
  );

  const [errors, setErrors] = useState<EbookFormErrors>({});

  useEffect(() => {
    setEbookData(normalizeEbookData(initialData));
    setErrors({});
  }, [initialData]);

  const handleSubmit = () => {
    const newErrors: EbookFormErrors = {};

    if (!ebookData.category) newErrors.category = '카테고리를 선택해주세요.';
    if (!ebookData.isPublic) newErrors.isPublic = '공개 여부를 선택해주세요.';
    if (!ebookData.title.trim()) newErrors.title = '제목을 입력해주세요.';
    if (!ebookData.intro.trim()) newErrors.intro = '소개를 입력해주세요.';
    if (!ebookData.price.trim()) newErrors.price = '가격을 입력해주세요.';

    if (!ebookData.thumbnailUrl)
      newErrors.thumbnail = '썸네일 이미지를 업로드해주세요.';

    if (!ebookData.fileUrl) newErrors.file = '전자책 파일을 업로드해주세요.';

    if (!ebookData.visualTitle.trim())
      newErrors.visualTitle = '비주얼 타이틀을 입력해주세요.';
    if (!ebookData.visualTitle2.trim())
      newErrors.visualTitle2 = '비주얼 타이틀2를 입력해주세요.';

    // links are optional, but if added they must be valid
    const hasInvalidLink = ebookData.links.some(
      (l) =>
        (l.url.trim() && !l.name.trim()) || (!l.url.trim() && l.name.trim())
    );
    if (hasInvalidLink) newErrors.links = '링크와 이름을 모두 입력해주세요.';

    if (ebookData.recommended.length === 0) {
      newErrors.recommended = '추천 이미지를 최소 1개 선택해주세요.';
    }

    // Sections Validation
    const sectionErrors = ebookData.sections.map((section) => {
      const sectionError: { title?: string; content?: string } = {};
      if (!section.title.trim())
        sectionError.title = '섹션 제목을 입력해주세요.';
      if (!section.content.trim())
        sectionError.content = '섹션 내용을 입력해주세요.';
      return Object.keys(sectionError).length > 0 ? sectionError : {};
    });

    if (sectionErrors.some((err) => Object.keys(err).length > 0)) {
      newErrors.sections = sectionErrors;
    }

    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      toast.error('필수 입력 항목을 확인해주세요.');
      return;
    }

    // Call Server Action
    const transition = async () => {
      try {
        if (!ebookData.category) {
          toast.error('카테고리를 선택해주세요.');
          return;
        }

        const payload = {
          ...ebookData,
          category: ebookData.category as EbookCategory
        };

        if (initialData?.id) {
          await updateEbook(initialData.id, payload);
          toast.success('수정 완료!');
        } else {
          await createEbook(payload);
          toast.success('등록 완료!');
        }

        router.push('/admin/ebooks');
      } catch (error) {
        const message =
          error instanceof Error ? error.message : '오류가 발생했습니다.';
        toast.error(message);
      }
    };
    transition();
  };

  const updateEbookData = <K extends keyof EbookData>(
    key: K,
    value: EbookData[K]
  ) => {
    setEbookData((prev) => ({ ...prev, [key]: value }));
    if (errors[key as keyof EbookFormErrors]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  return (
    <div className="w-full mx-auto flex flex-col gap-8 pt-10 pb-16">
      {/* Basic Info */}
      <BasicSection
        formType="ebook"
        category={ebookData.category}
        setCategory={(v) => {
          updateEbookData('category', v as EbookCategory);
          setErrors((prev) => ({ ...prev, category: undefined }));
        }}
        categoryOptions={EBOOK_CATEGORY_OPTIONS}
        statusValue={ebookData.isPublic}
        setStatusValue={(v) => {
          updateEbookData('isPublic', v);
          setErrors((prev) => ({ ...prev, isPublic: undefined }));
        }}
        statusOptions={EBOOK_STATUS_OPTIONS}
        showOnMain={ebookData.showOnMain}
        setShowOnMain={(v) => updateEbookData('showOnMain', v)}
        errors={errors}
      />

      {/* Detail Info */}
      <EbookDetailSection
        title={ebookData.title}
        setTitle={(v) => updateEbookData('title', v)}
        intro={ebookData.intro}
        setIntro={(v) => updateEbookData('intro', v)}
        subTitle={ebookData.subTitle}
        setSubTitle={(v) => updateEbookData('subTitle', v)}
        subDescription={ebookData.subDescription}
        setSubDescription={(v) => updateEbookData('subDescription', v)}
        price={ebookData.price}
        setPrice={(v) => updateEbookData('price', v)}
        time={ebookData.time}
        setTime={(v) => updateEbookData('time', v)}
        thumbnailUrl={ebookData.thumbnailUrl}
        setThumbnailUrl={(v) => {
          updateEbookData('thumbnailUrl', v);
          setErrors((prev) => ({ ...prev, thumbnail: undefined }));
        }}
        fileUrl={ebookData.fileUrl}
        setFileUrl={(v) => {
          updateEbookData('fileUrl', v);
          setErrors((prev) => ({ ...prev, file: undefined }));
        }}
        previewFileUrl={ebookData.previewFileUrl}
        setPreviewFileUrl={(v) => updateEbookData('previewFileUrl', v)}
        errors={errors}
      />

      {/* Visual Title */}
      <VisualSection
        visualTitle={ebookData.visualTitle}
        setVisualTitle={(v: string) => updateEbookData('visualTitle', v)}
        visualTitle2={ebookData.visualTitle2}
        setVisualTitle2={(v: string) => updateEbookData('visualTitle2', v)}
        errors={errors}
      />

      {/* Recommended */}
      <RecommendedSelect
        maxSelect={2}
        value={ebookData.recommended}
        onChange={(v) =>
          updateEbookData('recommended', v as TargetAudienceType[])
        }
        options={EBOOK_RECOMMENDED_OPTIONS}
        error={errors.recommended}
      />

      {/* Sections */}
      <SectionList
        label="섹션 별 내용"
        itemLabel="섹션"
        addLabel="섹션 추가"
        value={ebookData.sections}
        onChange={(v) => updateEbookData('sections', v)}
        errors={errors.sections}
      />

      {/* Recommended Links */}
      <RecommendedLinkSection
        value={ebookData.links}
        onChange={(v) => updateEbookData('links', v)}
        error={errors.links}
      />

      {/* Actions */}
      <ActionButtons
        onSubmit={handleSubmit}
        cancelHref="/admin/ebooks"
        submitLabel={submitLabel ?? '수정'}
        submitBehavior="callback"
      />
    </div>
  );
}
