'use client';

import { Suspense } from 'react';
import { AttendanceConsole } from '@/components/b2b/attendance/AttendanceConsole';

export default function AttendancePage() {
  return (
    <Suspense fallback={null}>
      <AttendanceConsole />
    </Suspense>
  );
}
