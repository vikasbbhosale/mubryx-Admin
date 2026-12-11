'use client';

import { Suspense } from 'react';
import { B2bBillingConsole } from '@/components/b2b/billing/B2bBillingConsole';

export default function BusinessBillingPage() {
  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto">
      <Suspense fallback={null}>
        <B2bBillingConsole />
      </Suspense>
    </div>
  );
}
