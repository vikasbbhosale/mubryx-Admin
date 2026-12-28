import { NextRequest, NextResponse } from 'next/server';
import { forwardToBackend } from '@/lib/api';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const queryString = searchParams.toString();
    const endpoint = `/admin/technicians${queryString ? `?${queryString}` : ''}`;

    const res = await forwardToBackend(endpoint, { method: 'GET' });
    const data = await res.json().catch(() => ({ items: [] }));

    if (!res.ok) {
      return NextResponse.json(data, { status: res.status });
    }

    const payload = data?.data || data;
    const items = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.items)
      ? payload.items
      : Array.isArray(data?.items)
      ? data.items
      : [];

    const mapped = items.map((t: any) => ({
      id: t.id,
      fullName: t.fullName || t.user?.name || 'Technician',
      phone: t.user?.phone || t.contact || '',
      contact: t.user?.phone || t.contact || '',
      email: t.user?.email || '',
      user: t.user ? {
        id: t.user.id,
        phone: t.user.phone || t.contact || '',
        name: t.user.name || t.fullName,
        email: t.user.email || null,
        isActive: t.user.isActive ?? true,
        role: t.user.role || 'TECHNICIAN',
      } : {
        id: t.userId || t.id,
        phone: t.contact || '',
        name: t.fullName,
        email: null,
        isActive: true,
        role: 'TECHNICIAN',
      },
      dateOfBirth: t.dateOfBirth || '',
      gender: t.gender || 'MALE',
      profilePhoto:
        t.profilePhoto && !t.profilePhoto.startsWith('mock://')
          ? t.profilePhoto.startsWith('http://') || t.profilePhoto.startsWith('https://')
            ? t.profilePhoto
            : t.profilePhoto.startsWith('/')
              ? `/api/d2c/documents?url=${encodeURIComponent(t.profilePhoto)}`
              : null
          : null,
      currentCity: t.currentCity || '',
      pinCode: t.pinCode || '',
      bio: t.bio || '',
      experienceYears: t.experienceYears || 0,
      onboardingStatus: t.onboardingStatus,
      workforceMode: t.workforceMode || 'TASK_BASED',
      workforceModeChangedAt: t.workforceModeChangedAt || null,
      allowDocumentReupload: Boolean(t.allowDocumentReupload),
      isOnline: Boolean(t.isOnline),
      rating: t.rating ?? 5.0,
      reviewNotes: t.currentState || '',
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      submittedAt: t.submittedAt,

      documents: (t.documents || []).map((d: any) => ({
        id: d.id,
        type: d.type,
        documentNumber: d.objectKey?.split('/').pop() || 'N/A',
        objectKey: d.objectKey,
        fileSize: d.fileSize,
        mimeType: d.mimeType,
        status: d.status || 'PENDING',
        rejectionReason: d.rejectionReason || '',
        previewUrl: d.signedUrl || `/api/documents/${d.id}/view`,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
      })),

      bankDetails: t.bankDetails
        ? {
            id: t.bankDetails.id,
            bankName: t.bankDetails.bankName,
            branchName: t.bankDetails.branchName || null,
            accountNumber: t.bankDetails.accountNumber,
            ifsc: t.bankDetails.ifsc,
            accountHolder: t.bankDetails.accountHolder,
            upiId: t.bankDetails.upiId || null,
            upiVerified: Boolean(t.bankDetails.upiVerified),
            isVerified: Boolean(t.bankDetails.isVerified),
            passbookDocumentId: t.bankDetails.passbookDocumentId || null,
          }
        : null,

      skills: (t.skills || []).map((c: any) => ({
        id: c.id,
        name: c.name,
        description: c.description || '',
      })),

      experiences: (t.experiences || []).map((e: any) => ({
        id: e.id,
        role: e.role,
        companyName: e.companyName,
        startDate: e.startDate,
        endDate: e.endDate,
        responsibilities: e.responsibilities || '',
      })),
    }));

    return NextResponse.json({
      items: mapped,
      metrics: payload?.metrics,
    });
  } catch (error: any) {
    return NextResponse.json(
      { message: error?.message || 'Failed to fetch technicians' },
      { status: 500 },
    );
  }
}
