export default function AdminPaymentsLoading() {
  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-pulse">
      {/* Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="h-8 w-64 bg-slate-800 rounded-lg mb-2" />
          <div className="h-4 w-80 bg-slate-800/60 rounded" />
        </div>
        <div className="h-9 w-24 bg-slate-800 rounded-lg" />
      </div>

      {/* KPI Cards Skeleton */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
            <div className="h-3.5 w-28 bg-slate-800 rounded" />
            <div className="h-8 w-16 bg-slate-800 rounded" />
          </div>
        ))}
      </div>

      {/* Filter Tabs Skeleton */}
      <div className="flex gap-2">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-8 w-24 bg-slate-800 rounded-lg" />
        ))}
      </div>

      {/* Cards Grid Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden">
            <div className="h-56 bg-slate-800/60" />
            <div className="p-4 space-y-3">
              <div className="h-4 w-40 bg-slate-800 rounded" />
              <div className="h-3 w-28 bg-slate-800/60 rounded" />
              <div className="h-8 w-full bg-slate-800 rounded-lg mt-2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
