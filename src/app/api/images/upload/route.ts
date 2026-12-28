import { NextResponse } from 'next/server';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { v4 as uuidv4 } from 'uuid';
import prisma from '@/lib/prisma';
import {
  ebookBucketName,
  imgBucketName,
  s3clientSupabase
} from '@/lib/supabase';
import { requireAdminUser } from '@/lib/admin-auth';
import {
  IMAGE_UPLOAD_TOO_LARGE_MESSAGE,
  isImageUploadTooLarge
} from '@/lib/image-upload-limits';

export async function POST(req: Request) {
  const adminAccess = await requireAdminUser();
  if (!adminAccess.ok) {
    return NextResponse.json(
      { error: adminAccess.error },
      { status: adminAccess.status }
    );
  }

  try {
    const formData = await req.formData();
    const file = (formData.get('image') || formData.get('file')) as File | null;
    const tableValue = formData.get('table') || formData.get('type');
    const table = typeof tableValue === 'string' ? tableValue : null;
    const column = formData.get('column') as string | null;
    const recordId = formData.get('recordId') as string | null;
    const courseId = formData.get('courseId') as string | null;

    if (!file) {
      return NextResponse.json({ error: 'File Not Found' }, { status: 400 });
    }

    // Ebook documents are uploaded through this route too; the size limit
    // is for images only.
    const isEbookDocument =
      table === 'Ebook' &&
      (column === 'bucketUrl' || column === 'previewBucketUrl');
    if (!isEbookDocument && isImageUploadTooLarge(file)) {
      return NextResponse.json(
        { error: IMAGE_UPLOAD_TOO_LARGE_MESSAGE },
        { status: 413 }
      );
    }

    // /api/images/proxy only serves the image bucket, and /api/document reads
    // ebook PDFs from the ebook bucket.
    const bucketName = isEbookDocument ? ebookBucketName : imgBucketName;
    if (!bucketName) {
      return NextResponse.json(
        { error: 'Storage bucket is not configured' },
        { status: 503 }
      );
    }

    const ext = file.name.split('.').pop() || 'png';
    const uuid = uuidv4();
    const fileName = `${uuid}.${ext}`;

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const putCommand = new PutObjectCommand({
      Bucket: bucketName,
      Key: fileName,
      Body: buffer,
      ContentType: file.type
    });

    // S3에 파일 업로드
    try {
      await s3clientSupabase.send(putCommand);
    } catch (s3Error) {
      // eslint-disable-next-line no-console
      console.error('S3 Upload Error details:', s3Error);
      throw s3Error;
    }

    // Supabase Storage URL 생성
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const imageUrl = `${supabaseUrl}/storage/v1/object/public/${bucketName}/${fileName}`;

    const urlOnlyUploadTypes = new Set([
      'COURSE_THUMBNAIL',
      'WORKSHOP_THUMBNAIL',
      'INSTRUCTOR',
      'MAIN_VISUAL'
    ]);

    if (table && urlOnlyUploadTypes.has(table)) {
      const newImage = await prisma.image.create({
        data: {
          fileName,
          url: imageUrl
        }
      });

      return NextResponse.json(
        {
          message: 'Image uploaded successfully',
          url: imageUrl,
          image: newImage,
          updatedRecord: null
        },
        { status: 201 }
      );
    }

    // 레코드 ID가 있으면 업데이트, 없으면 새로 생성
    let updatedRecord;

    // URL만 반환하면 되는 타입 (DB 레코드 없이 폼 제출 시 함께 저장)
    if (table === 'INSTRUCTOR' || table === 'WORKSHOP_THUMBNAIL') {
      const newImage = await prisma.image.create({
        data: { fileName, url: imageUrl }
      });
      return NextResponse.json(
        {
          message: 'Image uploaded successfully',
          url: imageUrl,
          image: newImage
        },
        { status: 201 }
      );
    }

    if (!column) {
      return NextResponse.json(
        { error: 'Column not specified' },
        { status: 400 }
      );
    }

    switch (table) {
      case 'Video':
        if (recordId && recordId.trim() !== '') {
          // 기존 레코드 업데이트
          updatedRecord = await prisma.video.update({
            where: { id: recordId },
            data: { [column]: imageUrl }
          });
        } else {
          // 새 레코드 생성 - courseId가 필요함
          if (!courseId || courseId.trim() === '') {
            return NextResponse.json(
              { error: 'Missing courseId for new Video creation' },
              { status: 400 }
            );
          }
          updatedRecord = await prisma.video.create({
            data: {
              videoId: `video_${uuid}`,
              title: '새 비디오',
              course: { connect: { id: courseId } },
              [column]: imageUrl
            }
          });
        }
        break;
      case 'Workshop':
        if (recordId && recordId.trim() !== '') {
          // 기존 레코드 업데이트
          updatedRecord = await prisma.workshop.update({
            where: { id: recordId },
            data: { [column]: imageUrl }
          });
        } else {
          // 새 레코드 생성 - 강사는 별도로 WorkshopInstructor를 통해 연결
          updatedRecord = await prisma.workshop.create({
            data: {
              title: '새 워크숍',
              description: '워크숍 설명',
              startDate: new Date(),
              endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
              [column]: imageUrl
            }
          });
        }
        break;
      case 'Ebook':
        if (recordId && recordId.trim() !== '') {
          updatedRecord = await prisma.ebook.update({
            where: { id: recordId },
            data: { [column]: imageUrl }
          });
        } else {
          // recordId 없이 URL만 반환 (ebook 신규 등록 시)
          updatedRecord = null;
        }
        break;
      default:
        return NextResponse.json(
          { error: 'Invalid table name' },
          { status: 400 }
        );
    }

    // Image 테이블에도 기록
    const newImage = await prisma.image.create({
      data: {
        fileName,
        url: imageUrl
      }
    });

    return NextResponse.json(
      {
        message: 'Image uploaded successfully',
        url: imageUrl,
        image: newImage,
        updatedRecord
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: `Server error: ${error instanceof Error ? error.message : 'Unknown error'}`
      },
      { status: 500 }
    );
  }
}
