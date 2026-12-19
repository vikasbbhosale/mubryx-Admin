import { NextRequest, NextResponse } from 'next/server';
import { forwardToBackend } from '@/lib/api';

export async function POST(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const scope = (searchParams.get('scope') || 'services').trim().toLowerCase();
    const entityId = (searchParams.get('entityId') || '').trim();

    const incomingForm = await req.formData();
    const file = incomingForm.get('file');
    if (!file || !(file instanceof Blob)) {
      return NextResponse.json(
        { message: 'Please attach an image file under form field "file".' },
        { status: 400 },
      );
    }

    const forwardForm = new FormData();
    forwardForm.append(
      'file',
      file,
      file instanceof File && file.name ? file.name : 'upload.webp',
    );

    const qs = new URLSearchParams({ scope });
    if (entityId) qs.set('entityId', entityId);

    // Note: Do NOT set Content-Type manually so fetch generates multipart boundary
    const res = await forwardToBackend(`/admin/catalog/media/upload?${qs.toString()}`, {
      method: 'POST',
      body: forwardForm,
    });

    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        {
          message: raw?.message || 'Image upload failed',
          errorCode: raw?.errorCode || raw?.error,
        },
        { status: res.status },
      );
    }

    return NextResponse.json(raw?.data ?? raw, { status: res.status });
  } catch (error: unknown) {
    console.error('Failed to proxy catalog media upload:', error);
    return NextResponse.json(
      { message: error instanceof Error && error.message ? error.message : 'Internal server error uploading image' },
      { status: 500 },
    );
  }
}
