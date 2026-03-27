export async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || 'Beklenmeyen bir hata olustu.');
    if (data.code) {
      error.code = data.code;
    }
    if (data.requiresVerification !== undefined) {
      error.requiresVerification = data.requiresVerification;
    }
    throw error;
  }

  return data;
}
