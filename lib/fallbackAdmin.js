function normalize(value) {
  return String(value || '').trim();
}

function normalizeEmail(value) {
  return normalize(value).toLowerCase();
}

export function getFallbackAdmin() {
  return {
    id: process.env.FALLBACK_ADMIN_ID || 'offline-admin',
    username: process.env.FALLBACK_ADMIN_USERNAME || 'bnErenim',
    email: normalizeEmail(process.env.FALLBACK_ADMIN_EMAIL || 'erensvn343434@gmail.com'),
    password: process.env.FALLBACK_ADMIN_PASSWORD || 'Iquwyet4',
    role: 'admin',
  };
}

export function isFallbackAdminCredentials(email, password) {
  const fallback = getFallbackAdmin();
  return normalizeEmail(email) === fallback.email && normalize(password) === fallback.password;
}

export function buildFallbackAdminUser() {
  const fallback = getFallbackAdmin();
  return {
    id: fallback.id,
    username: fallback.username,
    email: fallback.email,
    role: fallback.role,
    isVerified: true,
    preferredLanguage: 'tr',
    isWatchedPublic: true,
    createdAt: new Date().toISOString(),
  };
}
