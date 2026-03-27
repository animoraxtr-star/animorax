import Link from 'next/link';

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

export default function AnimeCard({ anime }) {
  return (
    <Link
      href={`/anime/${anime._id}`}
      className="netflix-card group relative w-[128px] shrink-0 overflow-hidden rounded-xl border border-white/10 bg-zinc-950 sm:w-[152px] md:w-[184px] lg:w-[224px]"
    >
      <div className="relative aspect-[2/3] overflow-hidden">
        <img
          src={anime.coverImage}
          alt={anime.title}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-110"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
        <div className="absolute inset-0 flex items-center justify-center opacity-0 transition duration-300 group-hover:opacity-100">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-sm">
            <PlayIcon />
          </div>
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 space-y-1 px-2 pb-2">
        <p className="line-clamp-1 text-[10px] font-semibold text-white md:text-xs">{anime.title}</p>
        <div className="flex items-center gap-1.5 text-[8px] uppercase tracking-[0.14em] text-zinc-300 md:text-[9px]">
          <span>{anime.type === 'movie' ? 'Film' : 'Seri'}</span>
          <span className="h-1 w-1 rounded-full bg-zinc-500" />
          <span>{Number(anime.rating || 0).toFixed(1)}</span>
        </div>
      </div>
    </Link>
  );
}
