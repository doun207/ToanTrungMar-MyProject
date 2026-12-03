import React, { Suspense } from 'react';
import { SalesActivityWorkspace } from '@/modules/01-leads/SalesActivityWorkspace';

export default function SalesPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-20 rounded-2xl bg-white border border-slate-200/75 animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {[1, 2, 3, 4].map((k) => (
              <div key={k} className="h-28 rounded-2xl bg-white border border-slate-200/75 animate-pulse" />
            ))}
          </div>
        </div>
      }
    >
      <SalesActivityWorkspace />
    </Suspense>
  );
}
