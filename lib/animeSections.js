function sortByNumber(items, key) {
  return [...items].sort((a, b) => (b[key] || 0) - (a[key] || 0));
}

function sortByDate(items) {
  return [...items].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
}

export function buildAnimeSections(animeList = []) {
  return [
    {
      key: 'popular',
      title: 'Populer Animeler',
      description: 'En cok izlenen anime film ve serileri tek kaydirmada kesfet.',
      items: sortByNumber(animeList, 'views').slice(0, 12),
    },
    {
      key: 'top-rated-movies',
      title: 'En Yuksek Puanli Anime Filmleri',
      description: 'Film formatindaki yapimlar arasindan one cikanlar.',
      items: sortByNumber(
        animeList.filter((anime) => anime.type === 'movie'),
        'rating',
      ).slice(0, 12),
    },
    {
      key: 'turkish-dubbed',
      title: 'Turkce Dublajli',
      description: 'Turkce dublaj secenegi sunan yapimlara hizli erisim.',
      items: animeList.filter((anime) => anime.isDubbed).slice(0, 12),
    },
    {
      key: 'recently-added',
      title: 'Son Eklenenler',
      description: 'Kutuphaneye yeni gelen icerikler burada.',
      items: sortByDate(animeList).slice(0, 12),
    },
  ];
}
