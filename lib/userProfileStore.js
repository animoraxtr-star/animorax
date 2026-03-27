import fs from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import dbConnect from '@/lib/dbConnect';
import {
  findLocalUserByEmail,
  findLocalUserById,
  setLocalUserPasswordByEmail,
  updateLocalUserByEmail,
} from '@/lib/localAuthStore';
import User from '@/models/User';

const DATA_DIR = path.join(process.cwd(), 'data');
const PROFILE_FILE = path.join(DATA_DIR, 'user_profiles.json');

function normalizeText(value) {
  return String(value || '').trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function normalizePreferredLanguage(value) {
  return String(value || '').trim().toLowerCase() === 'en' ? 'en' : 'tr';
}

function safeDate(value) {
  return value ? new Date(value).toISOString() : new Date().toISOString();
}

function sanitizeWatchedAnime(list = []) {
  return (Array.isArray(list) ? list : [])
    .map((item) => ({
      animeId: String(item?.animeId || '').trim(),
      title: String(item?.title || '').trim(),
      coverImage: String(item?.coverImage || '').trim(),
      seasonId: String(item?.seasonId || '').trim(),
      seasonTitle: String(item?.seasonTitle || '').trim(),
      episodeId: String(item?.episodeId || '').trim(),
      episodeTitle: String(item?.episodeTitle || '').trim(),
      lastWatchedAt: safeDate(item?.lastWatchedAt),
    }))
    .filter((item) => item.animeId && item.title)
    .sort((a, b) => new Date(b.lastWatchedAt).getTime() - new Date(a.lastWatchedAt).getTime());
}

function sanitizeProfileFromUser(user) {
  return {
    id: String(user._id),
    username: user.username,
    email: user.email,
    role: user.role || 'user',
    createdAt: safeDate(user.createdAt),
    bio: user.bio || '',
    favoriteGenre: user.favoriteGenre || '',
    isWatchedPublic: typeof user.isWatchedPublic === 'boolean' ? user.isWatchedPublic : true,
    preferredLanguage: normalizePreferredLanguage(user.preferredLanguage || 'tr'),
    watchedAnime: sanitizeWatchedAnime(user.watchedAnime || []),
  };
}

function fallbackBaseProfile(sessionUser) {
  return {
    id: String(sessionUser.id || sessionUser.email || 'offline-user'),
    username: sessionUser.username || 'Kullanici',
    email: normalizeEmail(sessionUser.email || ''),
    role: sessionUser.role || 'user',
    createdAt: safeDate(sessionUser.createdAt),
    bio: '',
    favoriteGenre: '',
    isWatchedPublic: true,
    preferredLanguage: 'tr',
    watchedAnime: [],
  };
}

function normalizeFallbackProfile(profile = {}, base = {}) {
  return {
    id: String(profile.id || base.id || profile.email || 'offline-user'),
    username: normalizeText(profile.username || base.username || 'Kullanici'),
    email: normalizeEmail(profile.email || base.email || ''),
    role: profile.role === 'admin' || base.role === 'admin' ? 'admin' : 'user',
    createdAt: safeDate(profile.createdAt || base.createdAt),
    bio: normalizeText(profile.bio || base.bio || '').slice(0, 240),
    favoriteGenre: normalizeText(profile.favoriteGenre || base.favoriteGenre || '').slice(0, 80),
    isWatchedPublic:
      typeof profile.isWatchedPublic === 'boolean'
        ? profile.isWatchedPublic
        : typeof base.isWatchedPublic === 'boolean'
          ? base.isWatchedPublic
          : true,
    preferredLanguage: normalizePreferredLanguage(profile.preferredLanguage || base.preferredLanguage || 'tr'),
    watchedAnime: sanitizeWatchedAnime(profile.watchedAnime || base.watchedAnime || []),
  };
}

function isOwnerProfile(viewerUser, profile) {
  if (!viewerUser || !profile) {
    return false;
  }

  if (String(viewerUser.id || '') && String(viewerUser.id) === String(profile.id)) {
    return true;
  }

  return normalizeEmail(viewerUser.email) && normalizeEmail(viewerUser.email) === normalizeEmail(profile.email);
}

function toPublicProfile(profile, viewerUser) {
  const owner = isOwnerProfile(viewerUser, profile);
  const canViewWatched = owner || Boolean(profile.isWatchedPublic);

  return {
    id: profile.id,
    username: profile.username,
    email: owner ? profile.email : '',
    role: profile.role,
    createdAt: profile.createdAt,
    bio: profile.bio,
    favoriteGenre: profile.favoriteGenre,
    preferredLanguage: profile.preferredLanguage,
    isWatchedPublic: profile.isWatchedPublic,
    watchedAnime: canViewWatched ? profile.watchedAnime : [],
    watchedHidden: !canViewWatched,
    isOwner: owner,
  };
}

async function ensureProfileFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(PROFILE_FILE);
  } catch (error) {
    await fs.writeFile(PROFILE_FILE, '{}', 'utf8');
  }
}

async function readProfiles() {
  await ensureProfileFile();

  try {
    const raw = await fs.readFile(PROFILE_FILE, 'utf8');
    const parsed = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (error) {
    await fs.writeFile(PROFILE_FILE, '{}', 'utf8');
    return {};
  }
}

async function writeProfiles(data) {
  await ensureProfileFile();
  await fs.writeFile(PROFILE_FILE, JSON.stringify(data, null, 2), 'utf8');
}

async function getOrCreateFallbackProfile(sessionUser) {
  const email = normalizeEmail(sessionUser.email);
  const localUser = email ? await findLocalUserByEmail(email) : null;

  const base = fallbackBaseProfile({
    ...sessionUser,
    ...(localUser
      ? {
          id: localUser._id,
          username: localUser.username,
          role: localUser.role,
          createdAt: localUser.createdAt,
          isWatchedPublic: localUser.isWatchedPublic,
          preferredLanguage: localUser.preferredLanguage,
        }
      : {}),
  });

  const profiles = await readProfiles();
  const existing = email ? profiles[email] || {} : {};
  const preferredId = localUser?._id ? String(localUser._id) : existing.id || base.id;
  const merged = normalizeFallbackProfile(
    {
      ...existing,
      id: preferredId,
      username: existing.username || base.username,
      email: email || existing.email || base.email,
      role: existing.role || base.role,
      createdAt: existing.createdAt || base.createdAt,
      isWatchedPublic:
        typeof existing.isWatchedPublic === 'boolean'
          ? existing.isWatchedPublic
          : typeof localUser?.isWatchedPublic === 'boolean'
            ? localUser.isWatchedPublic
            : base.isWatchedPublic,
      preferredLanguage: existing.preferredLanguage || localUser?.preferredLanguage || base.preferredLanguage,
    },
    base,
  );

  if (email) {
    profiles[email] = merged;
    await writeProfiles(profiles);
  }

  return merged;
}

async function findFallbackProfileById(profileId) {
  const targetId = String(profileId || '').trim();
  if (!targetId) {
    return null;
  }

  const profiles = await readProfiles();
  const profileEntries = Object.values(profiles || {});

  const found = profileEntries.find((entry) => String(entry?.id || '') === targetId);
  if (found) {
    return normalizeFallbackProfile(found);
  }

  const localUser = await findLocalUserById(targetId);
  if (!localUser) {
    return null;
  }

  const email = normalizeEmail(localUser.email);
  const merged = normalizeFallbackProfile(
    {
      ...(profiles[email] || {}),
      id: targetId,
      username: localUser.username,
      email,
      role: localUser.role,
      createdAt: localUser.createdAt,
      isWatchedPublic: localUser.isWatchedPublic,
      preferredLanguage: localUser.preferredLanguage,
    },
    fallbackBaseProfile({
      id: targetId,
      username: localUser.username,
      email,
      role: localUser.role,
      createdAt: localUser.createdAt,
    }),
  );

  profiles[email] = merged;
  await writeProfiles(profiles);
  return merged;
}

export async function getUserProfile(sessionUser) {
  try {
    await dbConnect();

    const byId = await User.findById(sessionUser.id).lean();
    if (byId) {
      return sanitizeProfileFromUser(byId);
    }

    const byEmail = await User.findOne({ email: normalizeEmail(sessionUser.email) }).lean();
    if (byEmail) {
      return sanitizeProfileFromUser(byEmail);
    }
  } catch (error) {
    // Mongo kapaliysa local fallback calisir.
  }

  return getOrCreateFallbackProfile(sessionUser);
}

export async function getPublicUserProfile(profileUserId, viewerUser = null) {
  const targetId = String(profileUserId || '').trim();
  if (!targetId) {
    const error = new Error('Profil kimligi gecersiz.');
    error.statusCode = 400;
    throw error;
  }

  try {
    await dbConnect();
    const user = await User.findById(targetId).lean();
    if (user) {
      const profile = sanitizeProfileFromUser(user);
      return toPublicProfile(profile, viewerUser);
    }
  } catch (error) {
    // Mongo kapaliysa local fallback calisir.
  }

  const fallbackProfile = await findFallbackProfileById(targetId);
  if (!fallbackProfile) {
    return null;
  }

  return toPublicProfile(fallbackProfile, viewerUser);
}

export async function updateUserProfileSettings(sessionUser, input = {}) {
  const nextUsername = normalizeText(input.username);
  const nextBio = normalizeText(input.bio).slice(0, 240);
  const nextFavoriteGenre = normalizeText(input.favoriteGenre).slice(0, 80);

  if (!nextUsername) {
    const error = new Error('Kullanici adi bos olamaz.');
    error.statusCode = 400;
    throw error;
  }

  const nextPreferredLanguage =
    input.preferredLanguage !== undefined ? normalizePreferredLanguage(input.preferredLanguage) : null;
  const nextIsWatchedPublic =
    input.isWatchedPublic !== undefined ? Boolean(input.isWatchedPublic) : null;

  try {
    await dbConnect();
    const user = (await User.findById(sessionUser.id)) || (await User.findOne({ email: normalizeEmail(sessionUser.email) }));

    if (user) {
      user.username = nextUsername;
      user.bio = nextBio;
      user.favoriteGenre = nextFavoriteGenre;
      if (nextPreferredLanguage !== null) {
        user.preferredLanguage = nextPreferredLanguage;
      }
      if (nextIsWatchedPublic !== null) {
        user.isWatchedPublic = nextIsWatchedPublic;
      }

      await user.save();
      return sanitizeProfileFromUser(user);
    }
  } catch (error) {
    // Mongo kapaliysa local fallback calisir.
  }

  const currentProfile = await getOrCreateFallbackProfile(sessionUser);
  const email = normalizeEmail(currentProfile.email || sessionUser.email);

  if (!email) {
    const error = new Error('Profil kaydi icin e-posta bulunamadi.');
    error.statusCode = 400;
    throw error;
  }

  const profiles = await readProfiles();
  const updatedProfile = normalizeFallbackProfile(
    {
      ...currentProfile,
      username: nextUsername,
      bio: nextBio,
      favoriteGenre: nextFavoriteGenre,
      isWatchedPublic: nextIsWatchedPublic !== null ? nextIsWatchedPublic : currentProfile.isWatchedPublic,
      preferredLanguage: nextPreferredLanguage || currentProfile.preferredLanguage,
      email,
    },
    currentProfile,
  );

  profiles[email] = updatedProfile;
  await writeProfiles(profiles);

  try {
    await updateLocalUserByEmail(email, {
      username: updatedProfile.username,
      isWatchedPublic: updatedProfile.isWatchedPublic,
      preferredLanguage: updatedProfile.preferredLanguage,
    });
  } catch (error) {
    // local user yoksa gec.
  }

  return updatedProfile;
}

export async function changeUserPassword(sessionUser, input = {}) {
  const currentPassword = String(input.currentPassword || '');
  const nextPassword = String(input.newPassword || '');

  if (!currentPassword || !nextPassword) {
    const error = new Error('Mevcut sifre ve yeni sifre zorunludur.');
    error.statusCode = 400;
    throw error;
  }

  if (nextPassword.length < 6) {
    const error = new Error('Yeni sifre en az 6 karakter olmali.');
    error.statusCode = 400;
    throw error;
  }

  if (currentPassword === nextPassword) {
    const error = new Error('Yeni sifre mevcut sifreyle ayni olamaz.');
    error.statusCode = 400;
    throw error;
  }

  try {
    await dbConnect();

    const user = (await User.findById(sessionUser.id)) || (await User.findOne({ email: normalizeEmail(sessionUser.email) }));

    if (user) {
      if (!user.password) {
        const error = new Error('Bu hesap icin sifre degistirme desteklenmiyor.');
        error.statusCode = 400;
        throw error;
      }

      const isValid = await bcrypt.compare(currentPassword, user.password);
      if (!isValid) {
        const error = new Error('Mevcut sifre hatali.');
        error.statusCode = 400;
        throw error;
      }

      user.password = await bcrypt.hash(nextPassword, 12);
      await user.save();
      return;
    }
  } catch (error) {
    if (error?.statusCode) {
      throw error;
    }
    // Mongo kapaliysa local fallback calisir.
  }

  const email = normalizeEmail(sessionUser.email);
  const localUser = email ? await findLocalUserByEmail(email) : null;

  if (!localUser?.password) {
    const error = new Error('Bu hesap icin sifre degistirme desteklenmiyor.');
    error.statusCode = 400;
    throw error;
  }

  const isValid = await bcrypt.compare(currentPassword, localUser.password);
  if (!isValid) {
    const error = new Error('Mevcut sifre hatali.');
    error.statusCode = 400;
    throw error;
  }

  const hashedPassword = await bcrypt.hash(nextPassword, 12);
  await setLocalUserPasswordByEmail(email, hashedPassword);
}

export async function recordWatchHistory(sessionUser, anime, season, episode) {
  const watchEntry = {
    animeId: String(anime._id || anime.id),
    title: anime.title,
    coverImage: anime.coverImage || '',
    seasonId: season?._id ? String(season._id) : '',
    seasonTitle: season?.title || '',
    episodeId: episode?._id ? String(episode._id) : '',
    episodeTitle: episode?.title || '',
    lastWatchedAt: new Date().toISOString(),
  };

  try {
    await dbConnect();
    const user = await User.findById(sessionUser.id);
    if (user) {
      const current = Array.isArray(user.watchedAnime) ? user.watchedAnime : [];
      const filtered = current.filter((item) => String(item.animeId) !== watchEntry.animeId);
      user.watchedAnime = [watchEntry, ...filtered].slice(0, 50);
      await user.save();
      return;
    }
  } catch (error) {
    // Mongo kapaliysa local fallback calisir.
  }

  const profile = await getOrCreateFallbackProfile(sessionUser);
  const email = normalizeEmail(profile.email || sessionUser.email);
  if (!email) {
    return;
  }

  const profiles = await readProfiles();
  const current = Array.isArray(profile.watchedAnime) ? profile.watchedAnime : [];
  const filtered = current.filter((item) => String(item.animeId) !== watchEntry.animeId);

  profiles[email] = normalizeFallbackProfile(
    {
      ...profile,
      watchedAnime: [watchEntry, ...filtered].slice(0, 50),
      email,
    },
    profile,
  );

  await writeProfiles(profiles);
}
