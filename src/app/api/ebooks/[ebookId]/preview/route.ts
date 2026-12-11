import { s3clientSupabase } from '@/lib/supabase';
import { createPreviewGetHandler } from '../../preview-handler';

export const GET = createPreviewGetHandler(s3clientSupabase);
