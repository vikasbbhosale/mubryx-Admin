'use client';

import React from 'react';

/**
 * Admin dashboard operates strictly on manual refresh — no background WebSocket
 * connections or automatic cache wipes while operators review or edit records.
 */
export default function RealtimeProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
