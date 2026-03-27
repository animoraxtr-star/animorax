import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const DATA_DIR = path.join(process.cwd(), 'data');
const USERS_FILE = path.join(DATA_DIR, 'local_users.json');

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizeStoredUser(user = {}) {
  return {
    ...user,
    _id: String(user._id || crypto.randomUUID()),
    username: String(user.username || 'Kullanici').trim(),
    email: normalizeEmail(user.email),
    password: String(user.password || ''),
    role: user.role === 'admin' ? 'admin' : 'user',
    authProvider: user.authProvider === 'google' ? 'google' : 'local',
    googleId: String(user.googleId || '').trim(),
    // Eski local kayitlarin kilitlenmemesi icin varsayilan true.
    isVerified: typeof user.isVerified === 'boolean' ? user.isVerified : true,
    isWatchedPublic: typeof user.isWatchedPublic === 'boolean' ? user.isWatchedPublic : true,
    preferredLanguage: String(user.preferredLanguage || 'tr').trim().toLowerCase() === 'en' ? 'en' : 'tr',
    emailVerificationTokenHash: String(user.emailVerificationTokenHash || '').trim(),
    emailVerificationExpiresAt: user.emailVerificationExpiresAt || null,
    createdAt: user.createdAt || new Date().toISOString(),
  };
}

async function ensureUsersFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(USERS_FILE);
  } catch (error) {
    await fs.writeFile(USERS_FILE, '[]', 'utf8');
  }
}

async function readUsers() {
  await ensureUsersFile();
  const raw = await fs.readFile(USERS_FILE, 'utf8');
  const parsed = JSON.parse(raw || '[]');
  const safeUsers = (Array.isArray(parsed) ? parsed : []).map((user) => normalizeStoredUser(user));
  await fs.writeFile(USERS_FILE, JSON.stringify(safeUsers, null, 2), 'utf8');
  return safeUsers;
}

async function writeUsers(users) {
  await ensureUsersFile();
  const safeUsers = users.map((user) => normalizeStoredUser(user));
  await fs.writeFile(USERS_FILE, JSON.stringify(safeUsers, null, 2), 'utf8');
}

function sanitizePublicUser(user) {
  const normalized = normalizeStoredUser(user);
  return {
    _id: normalized._id,
    username: normalized.username,
    email: normalized.email,
    role: normalized.role,
    isVerified: normalized.isVerified,
    isWatchedPublic: normalized.isWatchedPublic,
    preferredLanguage: normalized.preferredLanguage,
    authProvider: normalized.authProvider,
    googleId: normalized.googleId,
    createdAt: normalized.createdAt,
    password: normalized.password,
    emailVerificationTokenHash: normalized.emailVerificationTokenHash,
    emailVerificationExpiresAt: normalized.emailVerificationExpiresAt,
  };
}

function upsertUser(users, nextUser) {
  const normalized = normalizeStoredUser(nextUser);
  const index = users.findIndex((user) => String(user._id) === String(normalized._id));
  if (index === -1) {
    return [...users, normalized];
  }
  const nextUsers = [...users];
  nextUsers[index] = normalized;
  return nextUsers;
}

export async function findLocalUserByEmail(email) {
  const users = await readUsers();
  const normalized = normalizeEmail(email);
  const found = users.find((user) => normalizeEmail(user.email) === normalized);
  return found ? sanitizePublicUser(found) : null;
}

export async function findLocalUserById(id) {
  const users = await readUsers();
  const found = users.find((user) => String(user._id) === String(id));
  return found ? sanitizePublicUser(found) : null;
}

export async function createLocalUser({
  username,
  email,
  passwordHash,
  role = 'user',
  isVerified = false,
  authProvider = 'local',
  googleId = '',
}) {
  const users = await readUsers();
  const normalizedEmail = normalizeEmail(email);

  const existing = users.find((user) => normalizeEmail(user.email) === normalizedEmail);
  if (existing) {
    const error = new Error('Bu e-posta ile kayitli bir kullanici zaten var.');
    error.statusCode = 409;
    throw error;
  }

  const createdUser = normalizeStoredUser({
    _id: crypto.randomUUID(),
    username: String(username || '').trim(),
    email: normalizedEmail,
    password: passwordHash,
    role,
    authProvider,
    googleId,
    isVerified,
    createdAt: new Date().toISOString(),
    emailVerificationTokenHash: '',
    emailVerificationExpiresAt: null,
  });

  users.push(createdUser);
  await writeUsers(users);
  return sanitizePublicUser(createdUser);
}

export async function setLocalVerificationTokenByEmail(email, { tokenHash, expiresAt }) {
  const users = await readUsers();
  const normalizedEmail = normalizeEmail(email);
  const target = users.find((user) => normalizeEmail(user.email) === normalizedEmail);

  if (!target) {
    return null;
  }

  const updated = {
    ...target,
    emailVerificationTokenHash: String(tokenHash || '').trim(),
    emailVerificationExpiresAt: expiresAt || null,
  };

  await writeUsers(upsertUser(users, updated));
  return sanitizePublicUser(updated);
}

export async function verifyLocalUserByTokenHash(tokenHash) {
  const users = await readUsers();
  const now = Date.now();

  const target = users.find((user) => {
    const expiresAt = user.emailVerificationExpiresAt ? new Date(user.emailVerificationExpiresAt).getTime() : 0;
    return String(user.emailVerificationTokenHash || '') === String(tokenHash || '') && expiresAt > now;
  });

  if (!target) {
    return null;
  }

  const updated = {
    ...target,
    isVerified: true,
    emailVerificationTokenHash: '',
    emailVerificationExpiresAt: null,
  };

  await writeUsers(upsertUser(users, updated));
  return sanitizePublicUser(updated);
}

export async function markLocalUserVerifiedByEmail(email) {
  const users = await readUsers();
  const normalizedEmail = normalizeEmail(email);
  const target = users.find((user) => normalizeEmail(user.email) === normalizedEmail);

  if (!target) {
    return null;
  }

  const updated = {
    ...target,
    isVerified: true,
    emailVerificationTokenHash: '',
    emailVerificationExpiresAt: null,
  };

  await writeUsers(upsertUser(users, updated));
  return sanitizePublicUser(updated);
}

export async function setLocalUserPasswordByEmail(email, passwordHash) {
  const users = await readUsers();
  const normalizedEmail = normalizeEmail(email);
  const target = users.find((user) => normalizeEmail(user.email) === normalizedEmail);

  if (!target) {
    return null;
  }

  const updated = {
    ...target,
    password: String(passwordHash || ''),
  };

  await writeUsers(upsertUser(users, updated));
  return sanitizePublicUser(updated);
}

export async function updateLocalUserByEmail(email, updates = {}) {
  const users = await readUsers();
  const normalizedEmail = normalizeEmail(email);
  const target = users.find((user) => normalizeEmail(user.email) === normalizedEmail);

  if (!target) {
    return null;
  }

  const nextUsername = updates.username !== undefined ? String(updates.username || '').trim() : target.username;
  const nextLanguage =
    updates.preferredLanguage !== undefined
      ? (String(updates.preferredLanguage || '').trim().toLowerCase() === 'en' ? 'en' : 'tr')
      : target.preferredLanguage;
  const nextIsWatchedPublic =
    updates.isWatchedPublic !== undefined ? Boolean(updates.isWatchedPublic) : target.isWatchedPublic;

  if (!nextUsername) {
    const error = new Error('Kullanici adi bos olamaz.');
    error.statusCode = 400;
    throw error;
  }

  const updated = {
    ...target,
    username: nextUsername,
    preferredLanguage: nextLanguage,
    isWatchedPublic: nextIsWatchedPublic,
  };

  await writeUsers(upsertUser(users, updated));
  return sanitizePublicUser(updated);
}

export async function upsertLocalGoogleUser({ email, username, googleId }) {
  const users = await readUsers();
  const normalizedEmail = normalizeEmail(email);
  const target = users.find((user) => normalizeEmail(user.email) === normalizedEmail);

  if (target) {
    const updated = {
      ...target,
      username: String(username || target.username || 'Google Kullanici').trim(),
      googleId: String(googleId || target.googleId || '').trim(),
      authProvider: 'google',
      isVerified: true,
      emailVerificationTokenHash: '',
      emailVerificationExpiresAt: null,
    };

    await writeUsers(upsertUser(users, updated));
    return sanitizePublicUser(updated);
  }

  const created = normalizeStoredUser({
    _id: crypto.randomUUID(),
    username: String(username || 'Google Kullanici').trim(),
    email: normalizedEmail,
    password: '',
    role: 'user',
    authProvider: 'google',
    googleId: String(googleId || '').trim(),
    isVerified: true,
    createdAt: new Date().toISOString(),
  });

  users.push(created);
  await writeUsers(users);
  return sanitizePublicUser(created);
}
