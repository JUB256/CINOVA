export function PosterSkeleton({ className = '' }: { className?: string }) {
  return (
    <div className={`w-[160px] shrink-0 sm:w-[186px] lg:w-[202px] ${className}`} aria-hidden="true">
      <div className="skeleton aspect-[2/3] w-full rounded-xl" />
      <div className="skeleton mt-3 h-4 w-4/5" />
      <div className="skeleton mt-2 h-3 w-1/2" />
    </div>
  );
}

export function CarouselSkeleton() {
  return (
    <div className="container-cine py-7" aria-hidden="true">
      <div className="skeleton mb-6 h-8 w-52" />
      <div className="flex gap-4 overflow-hidden">
        {Array.from({ length: 6 }).map((_, index) => (
          <PosterSkeleton key={index} />
        ))}
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index}>
          <div className="skeleton aspect-[2/3] w-full rounded-xl" />
          <div className="skeleton mt-3 h-4 w-4/5" />
          <div className="skeleton mt-2 h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function HeroSkeleton() {
  return (
    <div className="relative flex min-h-[640px] items-end overflow-hidden bg-[#0d0d0d] pb-16 pt-28 sm:min-h-[88vh]" aria-hidden="true">
      <div className="container-cine relative z-10">
        <div className="skeleton h-4 w-36" />
        <div className="skeleton mt-5 h-20 w-[82%] max-w-2xl sm:h-28" />
        <div className="skeleton mt-3 h-20 w-[60%] max-w-lg sm:h-28" />
        <div className="skeleton mt-6 h-4 w-72" />
        <div className="skeleton mt-5 h-4 w-full max-w-xl" />
        <div className="skeleton mt-2 h-4 w-5/6 max-w-lg" />
        <div className="mt-8 flex gap-3">
          <div className="skeleton h-12 w-40 rounded-lg" />
          <div className="skeleton h-12 w-36 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="page-enter" aria-hidden="true">
      <div className="relative h-[52vh] min-h-[380px] w-full overflow-hidden bg-[#0d0d0d]">
        <div className="skeleton absolute inset-0 rounded-none opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-transparent" />
      </div>
      <div className="container-cine relative -mt-40 grid gap-8 pb-20 md:grid-cols-[220px_1fr] lg:grid-cols-[260px_1fr] lg:gap-12">
        <div className="skeleton mx-auto aspect-[2/3] w-44 rounded-xl md:mx-0 md:w-full" />
        <div className="pt-28 md:pt-36">
          <div className="skeleton h-12 w-3/4 max-w-lg" />
          <div className="skeleton mt-4 h-4 w-80" />
          <div className="mt-6 flex gap-3">
            <div className="skeleton h-12 w-40 rounded-lg" />
            <div className="skeleton h-12 w-36 rounded-lg" />
          </div>
          <div className="skeleton mt-8 h-4 w-full max-w-2xl" />
          <div className="skeleton mt-2 h-4 w-full max-w-xl" />
          <div className="skeleton mt-2 h-4 w-2/3 max-w-md" />
        </div>
      </div>
    </div>
  );
}
