export default function Loading() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="space-y-2">
          <div className="h-7 w-44 bg-gray-200 rounded-lg" />
          <div className="h-3.5 w-64 bg-gray-200/80 rounded-lg" />
        </div>
        <div className="h-10 w-36 bg-gray-200 rounded-xl" />
      </div>

      {/* 4 Primary Stat Cards Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="bg-card border border-border rounded-2xl h-[130px] p-5"
          >
            <div className="flex justify-between items-start">
              <div className="w-11 h-11 bg-gray-200 rounded-xl mb-3" />
              <div className="w-16 h-7 bg-gray-100 rounded-md" />
            </div>
            <div className="w-24 h-3.5 bg-gray-200 rounded-md mb-2" />
            <div className="w-20 h-7 bg-gray-200 rounded-md" />
          </div>
        ))}
      </div>

      {/* Toolbar & Table Skeleton */}
      <div className="bg-card rounded-xl sm:rounded-2xl border border-border overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-border flex justify-between gap-3 bg-gray-50/40">
          <div className="h-9 w-64 bg-gray-200 rounded-xl" />
          <div className="h-9 w-28 bg-gray-200 rounded-xl" />
        </div>
        <div className="p-4 sm:p-5 space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-12 w-full bg-gray-100 rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
