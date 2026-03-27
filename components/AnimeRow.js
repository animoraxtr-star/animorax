import AnimeCard from '@/components/AnimeCard';

export default function AnimeRow({ title, description, items = [] }) {
  if (!items.length) {
    return null;
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="section-title text-xl font-black uppercase text-white sm:text-2xl">
            {title}
          </h2>
          {description ? <p className="mt-1 max-w-2xl text-sm text-zinc-400">{description}</p> : null}
        </div>
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-3 sm:gap-2.5">
        {items.map((anime) => (
          <AnimeCard key={anime._id} anime={anime} />
        ))}
      </div>
    </section>
  );
}
