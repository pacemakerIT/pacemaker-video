import type { S3Client } from '@aws-sdk/client-s3';
import { createGetHandler as createEbookGetHandler } from '../ebooks/handler';

export function createGetHandler(s3Client: S3Client) {
  const getEbook = createEbookGetHandler(s3Client, 'docId');

  return function GET(
    req: Request,
    { params }: { params: Promise<{ docId: string }> }
  ) {
    return getEbook(req, {
      params: params.then(({ docId }) => ({ ebookId: docId }))
    });
  };
}
