import jwt from 'jsonwebtoken';

const COOKIE_NAME = 'animorax_token';
const SEVEN_DAYS = 60 * 60 * 24 * 7;

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET tanimli degil.');
  }
  return secret;
}

export function signToken(payload) {
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: '7d',
  });
}

export function verifyToken(token) {
  return jwt.verify(token, getJwtSecret());
}

export function buildAuthCookie(token, maxAge = SEVEN_DAYS) {
  const secure = process.env.NODE_ENV === 'production' ? ' Secure;' : '';
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge};${secure}`;
}

export function clearAuthCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0;`;
}

export function getTokenFromRequest(req) {
  const authHeader = req.headers.authorization;

  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.split(' ')[1];
  }

  return req.cookies?.[COOKIE_NAME] || null;
}

export function getUserFromRequest(req) {
  const token = getTokenFromRequest(req);
  if (!token) {
    return null;
  }

  try {
    return verifyToken(token);
  } catch (error) {
    return null;
  }
}

export function requireAuth(req) {
  const user = getUserFromRequest(req);
  if (!user) {
    const error = new Error('Bu islem icin giris yapmalisin.');
    error.statusCode = 401;
    throw error;
  }
  return user;
}

export function requireAdmin(req) {
  const user = requireAuth(req);
  if (user.role !== 'admin') {
    const error = new Error('Bu islem icin admin yetkisi gerekli.');
    error.statusCode = 403;
    throw error;
  }
  return user;
}
