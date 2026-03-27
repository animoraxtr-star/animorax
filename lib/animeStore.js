import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import dbConnect from '@/lib/dbConnect';
import Anime from '@/models/Anime';

const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'anime.json');
const LEGACY_SEASON_ID = 'legacy-season';

function toPlain(value) {
  return JSON.parse(JSON.stringify(value));
}

async function ensureDataFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DATA_FILE);
  } catch (error) {
    await fs.writeFile(DATA_FILE, '[]', 'utf8');
  }
}

async function readLocalAnime() {
  await ensureDataFile();
  const raw = await fs.readFile(DATA_FILE, 'utf8');
  const parsed = JSON.parse(raw || '[]');
  return Array.isArray(parsed) ? parsed : [];
}

async function writeLocalAnime(animeList) {
  await ensureDataFile();
  await fs.writeFile(DATA_FILE, JSON.stringify(animeList, null, 2), 'utf8');
}

async function withFallback(mongoFn, localFn) {
  try {
    await dbConnect();
    return await mongoFn();
  } catch (error) {
    return await localFn(error);
  }
}

function parseStringArray(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }

  if (typeof value === 'string') {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [];
}

function sanitizeFileName(fileName) {
  return path.basename(String(fileName || '').trim());
}

function sanitizeCommentText(text) {
  return String(text || '').trim().slice(0, 500);
}

function normalizeLanguage(value) {
  return String(value || '').trim();
}

function normalizeSeasonTitle(value, order = 1) {
  const title = String(value || '').trim();
  return title || `Sezon ${order}`;
}

function ensureExtension(fileName, extension, message) {
  const safe = sanitizeFileName(fileName);
  if (!safe || !safe.toLowerCase().endsWith(extension)) {
    const error = new Error(message);
    error.statusCode = 400;
    throw error;
  }
  return safe;
}

function parseTrackArray(value, extension, label) {
  const source = Array.isArray(value) ? value : [];
  const uniqueMap = new Map();

  for (const item of source) {
    const language = normalizeLanguage(item?.language || item?.lang || item?.code);
    const file = sanitizeFileName(item?.file || item?.name || item?.filename);

    if (!language || !file) {
      continue;
    }

    if (!file.toLowerCase().endsWith(extension)) {
      const error = new Error(`${label} dosyasi ${extension} uzantisinda olmali.`);
      error.statusCode = 400;
      throw error;
    }

    const key = language.toLowerCase();
    if (!uniqueMap.has(key)) {
      uniqueMap.set(key, { language, file });
    }
  }

  return Array.from(uniqueMap.values());
}

function normalizeRatings(ratings = []) {
  const safeList = Array.isArray(ratings) ? ratings : [];
  return safeList
    .map((item) => ({
      userId: String(item?.userId || '').trim(),
      username: String(item?.username || '').trim(),
      value: Number(item?.value || 0),
      createdAt: item?.createdAt || null,
      updatedAt: item?.updatedAt || null,
    }))
    .filter((item) => item.userId && Number.isFinite(item.value) && item.value >= 1 && item.value <= 10);
}

function normalizeEpisodeShape(episode) {
  return {
    _id: String(episode?._id || crypto.randomUUID()),
    title: String(episode?.title || '').trim() || 'Bolum',
    videoFile: sanitizeFileName(episode?.videoFile || ''),
    subtitleTracks: parseTrackArray(episode?.subtitleTracks || episode?.subtitles || [], '.srt', 'Altyazi'),
    dubTracks: parseTrackArray(episode?.dubTracks || episode?.dubs || [], '.mp3', 'Dublaj'),
    comments: Array.isArray(episode?.comments) ? episode.comments : [],
    createdAt: episode?.createdAt || new Date().toISOString(),
  };
}

function normalizeSeasonsShape(animeInput) {
  const seasons = Array.isArray(animeInput?.seasons) ? animeInput.seasons : [];

  if (!seasons.length) {
    const legacyEpisodes = Array.isArray(animeInput?.episodes) ? animeInput.episodes : [];
    if (!legacyEpisodes.length) {
      return [];
    }

    return [
      {
        _id: LEGACY_SEASON_ID,
        title: 'Sezon 1',
        order: 1,
        episodes: legacyEpisodes.map((episode) => normalizeEpisodeShape(episode)),
        ratings: [],
        createdAt: animeInput?.createdAt || new Date().toISOString(),
      },
    ];
  }

  return seasons
    .map((season, index) => ({
      _id: String(season?._id || crypto.randomUUID()),
      title: normalizeSeasonTitle(season?.title, index + 1),
      order: Number(season?.order || index + 1),
      episodes: (Array.isArray(season?.episodes) ? season.episodes : []).map((episode) => normalizeEpisodeShape(episode)),
      ratings: normalizeRatings(season?.ratings || []),
      createdAt: season?.createdAt || new Date().toISOString(),
    }))
    .sort((a, b) => a.order - b.order);
}

function calculateSeasonAverage(ratings = []) {
  const safe = normalizeRatings(ratings);
  if (!safe.length) {
    return { rating: 0, ratingCount: 0 };
  }

  const total = safe.reduce((sum, item) => sum + item.value, 0);
  return {
    rating: Number((total / safe.length).toFixed(1)),
    ratingCount: safe.length,
  };
}

function calculateAnimeAverage(seasons = [], fallbackRating = 0) {
  let total = 0;
  let count = 0;

  for (const season of seasons) {
    const ratings = normalizeRatings(season?.ratings || []);
    for (const item of ratings) {
      total += item.value;
      count += 1;
    }
  }

  if (!count) {
    return {
      rating: Number(fallbackRating || 0),
      ratingCount: 0,
    };
  }

  return {
    rating: Number((total / count).toFixed(1)),
    ratingCount: count,
  };
}

function collectLanguagesFromSeasons(seasons = []) {
  const subtitleSet = new Set();
  let hasDubTracks = false;

  for (const season of seasons) {
    for (const episode of season.episodes || []) {
      for (const subtitle of episode.subtitleTracks || []) {
        subtitleSet.add(String(subtitle.language || '').trim().toLowerCase());
      }
      if ((episode.dubTracks || []).length) {
        hasDubTracks = true;
      }
    }
  }

  return {
    subtitles: Array.from(subtitleSet).filter(Boolean),
    isDubbed: hasDubTracks,
  };
}

function toClientAnime(animeInput) {
  if (!animeInput) {
    return null;
  }

  const anime = toPlain(animeInput);
  const seasons = normalizeSeasonsShape(anime);
  const seasonsWithStats = seasons.map((season) => ({
    ...season,
    ...calculateSeasonAverage(season.ratings || []),
  }));

  const animeAverage = calculateAnimeAverage(seasonsWithStats, anime.rating || 0);
  const languageStats = collectLanguagesFromSeasons(seasonsWithStats);
  const fallbackSubtitles = parseStringArray(anime.subtitles);

  return {
    ...anime,
    seasons: seasonsWithStats,
    // Legacy uyumluluk: eski UIlar ilk sezonu episodes olarak okuyabilir.
    episodes: seasonsWithStats[0]?.episodes || [],
    subtitles: languageStats.subtitles.length ? languageStats.subtitles : fallbackSubtitles,
    isDubbed: languageStats.isDubbed || Boolean(anime.isDubbed),
    rating: animeAverage.rating,
    ratingCount: animeAverage.ratingCount,
  };
}

function ensureMongoSeasonStructure(animeDoc) {
  if (!animeDoc) {
    return;
  }

  const currentSeasons = Array.isArray(animeDoc.seasons) ? animeDoc.seasons : [];
  if (!currentSeasons.length) {
    const legacyEpisodes = Array.isArray(animeDoc.episodes) ? animeDoc.episodes : [];

    if (legacyEpisodes.length) {
      animeDoc.seasons = [
        {
          title: 'Sezon 1',
          order: 1,
          episodes: legacyEpisodes.map((episode) => ({
            title: String(episode.title || '').trim(),
            videoFile: sanitizeFileName(episode.videoFile || ''),
            subtitleTracks: parseTrackArray(episode.subtitleTracks || episode.subtitles || [], '.srt', 'Altyazi'),
            dubTracks: parseTrackArray(episode.dubTracks || episode.dubs || [], '.mp3', 'Dublaj'),
            comments: Array.isArray(episode.comments) ? episode.comments : [],
          })),
          ratings: [],
        },
      ];
    }

    animeDoc.episodes = [];
  }

  const seasons = Array.isArray(animeDoc.seasons) ? animeDoc.seasons : [];
  seasons.forEach((season, index) => {
    if (!season.title) {
      season.title = `Sezon ${index + 1}`;
    }

    if (!season.order) {
      season.order = index + 1;
    }

    const episodes = Array.isArray(season.episodes) ? season.episodes : [];
    season.episodes = episodes.map((episode) => ({
      ...episode,
      subtitleTracks: parseTrackArray(episode.subtitleTracks || episode.subtitles || [], '.srt', 'Altyazi'),
      dubTracks: parseTrackArray(episode.dubTracks || episode.dubs || [], '.mp3', 'Dublaj'),
      comments: Array.isArray(episode.comments) ? episode.comments : [],
    }));

    season.ratings = normalizeRatings(season.ratings || []);
  });

  animeDoc.markModified('seasons');
}

function applyMongoDerivedFields(animeDoc) {
  const plainAnime = toClientAnime(animeDoc);
  animeDoc.rating = plainAnime?.rating || 0;
  animeDoc.subtitles = plainAnime?.subtitles || [];
  animeDoc.isDubbed = Boolean(plainAnime?.isDubbed);
}

function normalizeSeasonInput(body = {}) {
  const title = String(body.title || '').trim();
  const orderValue = Number(body.order);

  if (!title) {
    const error = new Error('Sezon adi zorunludur.');
    error.statusCode = 400;
    throw error;
  }

  return {
    title,
    order: Number.isFinite(orderValue) && orderValue > 0 ? Math.floor(orderValue) : null,
  };
}

function normalizeEpisodeCreateInput(body = {}) {
  const title = String(body.title || '').trim();
  const videoFile = ensureExtension(body.videoFile, '.mp4', 'Video dosyasi .mp4 olmali.');

  if (!title) {
    const error = new Error('Bolum adi zorunludur.');
    error.statusCode = 400;
    throw error;
  }

  return {
    title,
    videoFile,
    subtitleTracks: parseTrackArray(body.subtitleTracks || body.subtitles || [], '.srt', 'Altyazi'),
    dubTracks: parseTrackArray(body.dubTracks || body.dubs || [], '.mp3', 'Dublaj'),
  };
}

function normalizeEpisodeUpdateInput(body = {}) {
  const payload = {};

  if (body.title !== undefined) {
    const title = String(body.title || '').trim();
    if (!title) {
      const error = new Error('Bolum adi bos olamaz.');
      error.statusCode = 400;
      throw error;
    }
    payload.title = title;
  }

  if (body.videoFile !== undefined) {
    payload.videoFile = ensureExtension(body.videoFile, '.mp4', 'Video dosyasi .mp4 olmali.');
  }

  if (body.subtitleTracks !== undefined || body.subtitles !== undefined) {
    payload.subtitleTracks = parseTrackArray(body.subtitleTracks || body.subtitles || [], '.srt', 'Altyazi');
  }

  if (body.dubTracks !== undefined || body.dubs !== undefined) {
    payload.dubTracks = parseTrackArray(body.dubTracks || body.dubs || [], '.mp3', 'Dublaj');
  }

  return payload;
}

function findSeasonById(seasons = [], seasonId) {
  if (!Array.isArray(seasons) || !seasons.length) {
    return null;
  }

  if (!seasonId) {
    return seasons[0];
  }

  if (String(seasonId) === LEGACY_SEASON_ID) {
    return seasons[0];
  }

  return seasons.find((season) => String(season._id) === String(seasonId)) || null;
}

function findEpisodeById(episodes = [], episodeId) {
  if (!Array.isArray(episodes) || !episodeId) {
    return null;
  }

  return episodes.find((episode) => String(episode._id) === String(episodeId)) || null;
}

function normalizeRatingValue(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 10) {
    const error = new Error('Puan 1 ile 10 arasinda olmalidir.');
    error.statusCode = 400;
    throw error;
  }
  return Number(parsed.toFixed(1));
}

export function normalizeAnimePayload(body = {}) {
  return {
    title: String(body.title || '').trim(),
    description: String(body.description || '').trim(),
    coverImage: String(body.coverImage || '').trim(),
    bannerImage: String(body.bannerImage || '').trim(),
    videoUrl: String(body.videoUrl || '').trim(),
    genres: parseStringArray(body.genres),
    categories: parseStringArray(body.categories),
    subtitles: parseStringArray(body.subtitles),
    isDubbed: Boolean(body.isDubbed),
    views: Number(body.views || 0),
    type: body.type === 'movie' ? 'movie' : 'series',
  };
}

export async function listAnime() {
  return withFallback(
    async () => {
      const anime = await Anime.find({}).sort({ createdAt: -1 }).lean();
      return anime.map((item) => toClientAnime(item));
    },
    async () => {
      const anime = await readLocalAnime();
      return anime
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
        .map((item) => toClientAnime(item));
    },
  );
}

export async function getAnimeById(id) {
  return withFallback(
    async () => {
      const anime = await Anime.findById(id).lean();
      return anime ? toClientAnime(anime) : null;
    },
    async () => {
      const anime = await readLocalAnime();
      const item = anime.find((entry) => entry._id === String(id));
      return item ? toClientAnime(item) : null;
    },
  );
}

export async function createAnime(payload) {
  return withFallback(
    async () => {
      const anime = await Anime.create({
        ...payload,
        seasons: Array.isArray(payload.seasons) ? payload.seasons : [],
        episodes: [],
        rating: 0,
      });
      return toClientAnime(anime);
    },
    async () => {
      const anime = await readLocalAnime();
      const created = {
        _id: crypto.randomUUID(),
        ...payload,
        seasons: Array.isArray(payload.seasons) ? payload.seasons : [],
        episodes: [],
        rating: 0,
        createdAt: new Date().toISOString(),
      };
      anime.unshift(created);
      await writeLocalAnime(anime);
      return toClientAnime(created);
    },
  );
}

export async function updateAnimeById(id, payload) {
  return withFallback(
    async () => {
      const anime = await Anime.findById(id);
      if (!anime) {
        return null;
      }

      Object.assign(anime, payload);
      ensureMongoSeasonStructure(anime);
      applyMongoDerivedFields(anime);
      await anime.save();
      return toClientAnime(anime);
    },
    async () => {
      const animeList = await readLocalAnime();
      const index = animeList.findIndex((item) => String(item._id) === String(id));
      if (index === -1) {
        return null;
      }

      animeList[index] = {
        ...animeList[index],
        ...payload,
      };

      await writeLocalAnime(animeList);
      return toClientAnime(animeList[index]);
    },
  );
}

export async function deleteAnimeById(id) {
  return withFallback(
    async () => {
      const deleted = await Anime.findByIdAndDelete(id).lean();
      return deleted ? toClientAnime(deleted) : null;
    },
    async () => {
      const animeList = await readLocalAnime();
      const index = animeList.findIndex((item) => String(item._id) === String(id));
      if (index === -1) {
        return null;
      }
      const [deleted] = animeList.splice(index, 1);
      await writeLocalAnime(animeList);
      return toClientAnime(deleted);
    },
  );
}

export async function addSeasonToAnime(id, seasonInput = {}) {
  const normalized = normalizeSeasonInput(seasonInput);

  return withFallback(
    async () => {
      const anime = await Anime.findById(id);
      if (!anime) {
        return null;
      }

      ensureMongoSeasonStructure(anime);

      const seasons = Array.isArray(anime.seasons) ? anime.seasons : [];
      const maxOrder = seasons.reduce((max, season) => Math.max(max, Number(season.order || 0)), 0);

      seasons.push({
        title: normalized.title,
        order: normalized.order || maxOrder + 1,
        episodes: [],
        ratings: [],
      });

      anime.seasons = seasons;
      applyMongoDerivedFields(anime);
      await anime.save();
      return toClientAnime(anime);
    },
    async () => {
      const animeList = await readLocalAnime();
      const index = animeList.findIndex((item) => String(item._id) === String(id));
      if (index === -1) {
        return null;
      }

      const current = toClientAnime(animeList[index]);
      const maxOrder = (current.seasons || []).reduce((max, season) => Math.max(max, Number(season.order || 0)), 0);
      const nextSeason = {
        _id: crypto.randomUUID(),
        title: normalized.title,
        order: normalized.order || maxOrder + 1,
        episodes: [],
        ratings: [],
        createdAt: new Date().toISOString(),
      };

      animeList[index] = {
        ...animeList[index],
        seasons: [...(current.seasons || []), nextSeason],
      };

      await writeLocalAnime(animeList);
      return toClientAnime(animeList[index]);
    },
  );
}

export async function updateSeasonInAnime(animeId, seasonId, input = {}) {
  const nextTitle = input.title !== undefined ? String(input.title || '').trim() : null;
  const nextOrder = input.order !== undefined ? Number(input.order) : null;

  if (nextTitle !== null && !nextTitle) {
    const error = new Error('Sezon adi bos olamaz.');
    error.statusCode = 400;
    throw error;
  }

  if (nextOrder !== null && (!Number.isFinite(nextOrder) || nextOrder < 1)) {
    const error = new Error('Sezon sirasi en az 1 olmali.');
    error.statusCode = 400;
    throw error;
  }

  return withFallback(
    async () => {
      const anime = await Anime.findById(animeId);
      if (!anime) {
        return null;
      }

      ensureMongoSeasonStructure(anime);
      const season = findSeasonById(anime.seasons, seasonId);
      if (!season) {
        return null;
      }

      if (nextTitle !== null) {
        season.title = nextTitle;
      }

      if (nextOrder !== null) {
        season.order = Math.floor(nextOrder);
      }

      applyMongoDerivedFields(anime);
      await anime.save();
      return toClientAnime(anime);
    },
    async () => {
      const animeList = await readLocalAnime();
      const animeIndex = animeList.findIndex((item) => String(item._id) === String(animeId));
      if (animeIndex === -1) {
        return null;
      }

      const current = toClientAnime(animeList[animeIndex]);
      const seasonIndex = current.seasons.findIndex((season) => String(season._id) === String(seasonId) || (String(seasonId) === LEGACY_SEASON_ID && season.order === 1));
      if (seasonIndex === -1) {
        return null;
      }

      const nextSeasons = [...current.seasons];
      nextSeasons[seasonIndex] = {
        ...nextSeasons[seasonIndex],
        ...(nextTitle !== null ? { title: nextTitle } : {}),
        ...(nextOrder !== null ? { order: Math.floor(nextOrder) } : {}),
      };

      animeList[animeIndex] = {
        ...animeList[animeIndex],
        seasons: nextSeasons,
      };

      await writeLocalAnime(animeList);
      return toClientAnime(animeList[animeIndex]);
    },
  );
}

export async function deleteSeasonFromAnime(animeId, seasonId) {
  return withFallback(
    async () => {
      const anime = await Anime.findById(animeId);
      if (!anime) {
        return null;
      }

      ensureMongoSeasonStructure(anime);
      const before = anime.seasons.length;
      anime.seasons = anime.seasons.filter((season) => String(season._id) !== String(seasonId));

      if (before === anime.seasons.length) {
        return null;
      }

      applyMongoDerivedFields(anime);
      await anime.save();
      return toClientAnime(anime);
    },
    async () => {
      const animeList = await readLocalAnime();
      const animeIndex = animeList.findIndex((item) => String(item._id) === String(animeId));
      if (animeIndex === -1) {
        return null;
      }

      const current = toClientAnime(animeList[animeIndex]);
      const nextSeasons = current.seasons.filter((season) => String(season._id) !== String(seasonId));
      if (nextSeasons.length === current.seasons.length) {
        return null;
      }

      animeList[animeIndex] = {
        ...animeList[animeIndex],
        seasons: nextSeasons,
      };

      await writeLocalAnime(animeList);
      return toClientAnime(animeList[animeIndex]);
    },
  );
}

export async function addEpisodeToSeason(animeId, seasonId, episodeInput = {}) {
  const normalizedEpisode = normalizeEpisodeCreateInput(episodeInput);

  return withFallback(
    async () => {
      const anime = await Anime.findById(animeId);
      if (!anime) {
        return null;
      }

      ensureMongoSeasonStructure(anime);

      if (!anime.seasons.length) {
        anime.seasons = [{ title: 'Sezon 1', order: 1, episodes: [], ratings: [] }];
      }

      const season = findSeasonById(anime.seasons, seasonId);
      if (!season) {
        return null;
      }

      season.episodes.push({
        title: normalizedEpisode.title,
        videoFile: normalizedEpisode.videoFile,
        subtitleTracks: normalizedEpisode.subtitleTracks,
        dubTracks: normalizedEpisode.dubTracks,
        comments: [],
      });

      applyMongoDerivedFields(anime);
      await anime.save();
      return toClientAnime(anime);
    },
    async () => {
      const animeList = await readLocalAnime();
      const animeIndex = animeList.findIndex((item) => String(item._id) === String(animeId));
      if (animeIndex === -1) {
        return null;
      }

      const current = toClientAnime(animeList[animeIndex]);
      const seasons = [...(current.seasons || [])];

      if (!seasons.length) {
        seasons.push({
          _id: crypto.randomUUID(),
          title: 'Sezon 1',
          order: 1,
          episodes: [],
          ratings: [],
          createdAt: new Date().toISOString(),
        });
      }

      const season = findSeasonById(seasons, seasonId);
      if (!season) {
        return null;
      }

      season.episodes = [
        ...(season.episodes || []),
        {
          _id: crypto.randomUUID(),
          title: normalizedEpisode.title,
          videoFile: normalizedEpisode.videoFile,
          subtitleTracks: normalizedEpisode.subtitleTracks,
          dubTracks: normalizedEpisode.dubTracks,
          comments: [],
          createdAt: new Date().toISOString(),
        },
      ];

      animeList[animeIndex] = {
        ...animeList[animeIndex],
        seasons,
      };

      await writeLocalAnime(animeList);
      return toClientAnime(animeList[animeIndex]);
    },
  );
}

export async function updateEpisodeInSeason(animeId, seasonId, episodeId, episodeInput = {}) {
  const normalizedEpisode = normalizeEpisodeUpdateInput(episodeInput);

  return withFallback(
    async () => {
      const anime = await Anime.findById(animeId);
      if (!anime) {
        return null;
      }

      ensureMongoSeasonStructure(anime);
      const season = findSeasonById(anime.seasons, seasonId);
      if (!season) {
        return null;
      }

      const episode = findEpisodeById(season.episodes, episodeId);
      if (!episode) {
        return null;
      }

      Object.assign(episode, normalizedEpisode);
      applyMongoDerivedFields(anime);
      await anime.save();
      return toClientAnime(anime);
    },
    async () => {
      const animeList = await readLocalAnime();
      const animeIndex = animeList.findIndex((item) => String(item._id) === String(animeId));
      if (animeIndex === -1) {
        return null;
      }

      const current = toClientAnime(animeList[animeIndex]);
      const season = findSeasonById(current.seasons, seasonId);
      if (!season) {
        return null;
      }

      const episode = findEpisodeById(season.episodes, episodeId);
      if (!episode) {
        return null;
      }

      const nextSeasons = current.seasons.map((item) => {
        if (String(item._id) !== String(season._id)) {
          return item;
        }

        return {
          ...item,
          episodes: item.episodes.map((entry) =>
            String(entry._id) === String(episodeId)
              ? {
                  ...entry,
                  ...normalizedEpisode,
                }
              : entry,
          ),
        };
      });

      animeList[animeIndex] = {
        ...animeList[animeIndex],
        seasons: nextSeasons,
      };

      await writeLocalAnime(animeList);
      return toClientAnime(animeList[animeIndex]);
    },
  );
}

export async function deleteEpisodeFromSeason(animeId, seasonId, episodeId) {
  return withFallback(
    async () => {
      const anime = await Anime.findById(animeId);
      if (!anime) {
        return null;
      }

      ensureMongoSeasonStructure(anime);
      const season = findSeasonById(anime.seasons, seasonId);
      if (!season) {
        return null;
      }

      const before = season.episodes.length;
      season.episodes = season.episodes.filter((episode) => String(episode._id) !== String(episodeId));
      if (before === season.episodes.length) {
        return null;
      }

      applyMongoDerivedFields(anime);
      await anime.save();
      return toClientAnime(anime);
    },
    async () => {
      const animeList = await readLocalAnime();
      const animeIndex = animeList.findIndex((item) => String(item._id) === String(animeId));
      if (animeIndex === -1) {
        return null;
      }

      const current = toClientAnime(animeList[animeIndex]);
      const season = findSeasonById(current.seasons, seasonId);
      if (!season) {
        return null;
      }

      const nextSeasons = current.seasons.map((item) => {
        if (String(item._id) !== String(season._id)) {
          return item;
        }

        return {
          ...item,
          episodes: item.episodes.filter((episode) => String(episode._id) !== String(episodeId)),
        };
      });

      animeList[animeIndex] = {
        ...animeList[animeIndex],
        seasons: nextSeasons,
      };

      await writeLocalAnime(animeList);
      return toClientAnime(animeList[animeIndex]);
    },
  );
}

export async function addCommentToEpisode(animeId, seasonId, episodeId, user, textInput) {
  const text = sanitizeCommentText(textInput);
  if (!text) {
    const error = new Error('Yorum bos olamaz.');
    error.statusCode = 400;
    throw error;
  }

  return withFallback(
    async () => {
      const anime = await Anime.findById(animeId);
      if (!anime) {
        return null;
      }

      ensureMongoSeasonStructure(anime);
      const season = findSeasonById(anime.seasons, seasonId);
      if (!season) {
        return null;
      }

      const episode = findEpisodeById(season.episodes, episodeId);
      if (!episode) {
        return null;
      }

      episode.comments.push({
        userId: String(user.id || ''),
        username: String(user.username || 'Kullanici'),
        text,
      });

      await anime.save();
      return toClientAnime(anime);
    },
    async () => {
      const animeList = await readLocalAnime();
      const animeIndex = animeList.findIndex((item) => String(item._id) === String(animeId));
      if (animeIndex === -1) {
        return null;
      }

      const current = toClientAnime(animeList[animeIndex]);
      const season = findSeasonById(current.seasons, seasonId);
      if (!season) {
        return null;
      }

      const episode = findEpisodeById(season.episodes, episodeId);
      if (!episode) {
        return null;
      }

      const nextComment = {
        _id: crypto.randomUUID(),
        userId: String(user.id || ''),
        username: String(user.username || 'Kullanici'),
        text,
        createdAt: new Date().toISOString(),
      };

      const nextSeasons = current.seasons.map((seasonItem) => {
        if (String(seasonItem._id) !== String(season._id)) {
          return seasonItem;
        }

        return {
          ...seasonItem,
          episodes: seasonItem.episodes.map((episodeItem) => {
            if (String(episodeItem._id) !== String(episode._id)) {
              return episodeItem;
            }
            return {
              ...episodeItem,
              comments: [...(episodeItem.comments || []), nextComment],
            };
          }),
        };
      });

      animeList[animeIndex] = {
        ...animeList[animeIndex],
        seasons: nextSeasons,
      };

      await writeLocalAnime(animeList);
      return toClientAnime(animeList[animeIndex]);
    },
  );
}

export async function rateSeason(animeId, seasonId, user, valueInput) {
  const value = normalizeRatingValue(valueInput);
  const userId = String(user?.id || '').trim();

  if (!userId) {
    const error = new Error('Gecerli kullanici bulunamadi.');
    error.statusCode = 401;
    throw error;
  }

  return withFallback(
    async () => {
      const anime = await Anime.findById(animeId);
      if (!anime) {
        return null;
      }

      ensureMongoSeasonStructure(anime);
      const season = findSeasonById(anime.seasons, seasonId);
      if (!season) {
        return null;
      }

      const existing = (season.ratings || []).find((item) => String(item.userId) === userId);
      if (existing) {
        existing.value = value;
        existing.username = String(user.username || existing.username || 'Kullanici');
      } else {
        season.ratings.push({
          userId,
          username: String(user.username || 'Kullanici'),
          value,
        });
      }

      applyMongoDerivedFields(anime);
      await anime.save();
      return toClientAnime(anime);
    },
    async () => {
      const animeList = await readLocalAnime();
      const animeIndex = animeList.findIndex((item) => String(item._id) === String(animeId));
      if (animeIndex === -1) {
        return null;
      }

      const current = toClientAnime(animeList[animeIndex]);
      const season = findSeasonById(current.seasons, seasonId);
      if (!season) {
        return null;
      }

      const nextSeasons = current.seasons.map((seasonItem) => {
        if (String(seasonItem._id) !== String(season._id)) {
          return seasonItem;
        }

        const ratings = Array.isArray(seasonItem.ratings) ? [...seasonItem.ratings] : [];
        const ratingIndex = ratings.findIndex((item) => String(item.userId) === userId);

        if (ratingIndex === -1) {
          ratings.push({
            userId,
            username: String(user.username || 'Kullanici'),
            value,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        } else {
          ratings[ratingIndex] = {
            ...ratings[ratingIndex],
            value,
            username: String(user.username || ratings[ratingIndex].username || 'Kullanici'),
            updatedAt: new Date().toISOString(),
          };
        }

        return {
          ...seasonItem,
          ratings,
        };
      });

      animeList[animeIndex] = {
        ...animeList[animeIndex],
        seasons: nextSeasons,
      };

      await writeLocalAnime(animeList);
      return toClientAnime(animeList[animeIndex]);
    },
  );
}

export async function incrementAnimeViews(id) {
  return withFallback(
    async () => {
      const anime = await Anime.findById(id);
      if (!anime) {
        return null;
      }
      anime.views = Number(anime.views || 0) + 1;
      await anime.save();
      return toClientAnime(anime);
    },
    async () => {
      const animeList = await readLocalAnime();
      const index = animeList.findIndex((item) => String(item._id) === String(id));
      if (index === -1) {
        return null;
      }
      animeList[index].views = Number(animeList[index].views || 0) + 1;
      await writeLocalAnime(animeList);
      return toClientAnime(animeList[index]);
    },
  );
}

// Geriye donuk uyumluluk icin eski fonksiyon adi korunuyor.
export async function addEpisodeToAnime(id, episodeInput) {
  return addEpisodeToSeason(id, episodeInput?.seasonId, episodeInput);
}
