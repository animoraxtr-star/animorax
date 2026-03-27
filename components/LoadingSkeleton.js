export function HeroSkeleton() {
  return (
    <div className="glass-panel subtle-grid animate-pulse overflow-hidden rounded-[2rem] border border-white/10 p-8 md:p-12">
      <div className="h-4 w-32 rounded-full bg-zinc-800" />
      <div className="mt-6 h-12 w-2/3 rounded-full bg-zinc-800" />
      <div className="mt-4 h-4 w-full rounded-full bg-zinc-900" />
      <div className="mt-3 h-4 w-4/5 rounded-full bg-zinc-900" />
      <div className="mt-8 flex gap-4">
        <div className="h-12 w-36 rounded-full bg-zinc-800" />
        <div className="h-12 w-36 rounded-full bg-zinc-900" />
      </div>
    </div>
  );
}

export function RowSkeleton({ count = 5 }) {
  return (
    <div className="space-y-4">
      <div className="h-8 w-60 animate-pulse rounded-full bg-zinc-800" />
      <div className="flex gap-4 overflow-hidden">
        {Array.from({ length: count }).map((_, index) => (
          <div key={index} className="aspect-[2/3] w-[184px] shrink-0 animate-pulse rounded-xl bg-zinc-900 md:w-[224px]" />
        ))}
      </div>
    </div>
  );
}

export function PlayerSkeleton() {
  return <div className="aspect-video animate-pulse rounded-[2rem] bg-zinc-900" />;
}
