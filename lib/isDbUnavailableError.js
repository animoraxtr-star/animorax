export function isDbUnavailableError(error) {
  const message = String(error?.message || '');

  return (
    error?.name === 'MongooseServerSelectionError' ||
    error?.name === 'MongoServerSelectionError' ||
    /ECONNREFUSED|failed to connect|timed out|MONGODB_URI/i.test(message)
  );
}
