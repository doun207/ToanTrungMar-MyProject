import React, { Suspense } from 'react';
import { SalesDirectorPreviewWorkspace } from '@/modules/01-leads/SalesDirectorPreviewWorkspace';

export default function SalesDirectorPreviewPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 max-w-6xl mx-auto">
          <div className="h-20 rounded-xl bg-white border border-slate-200/80 animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[1, 2, 3].map((k) => (
              <div key={k} className="h-24 rounded-xl bg-white border border-slate-200/80 animate-pulse" />
            ))}
          </div>
        </div>
      }
    >
      <SalesDirectorPreviewWorkspace />
    </Suspense>
  );
}
