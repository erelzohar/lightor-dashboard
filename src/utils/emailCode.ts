/** LT-746: the code emailed at signup lasts this long (the server's rule). */
export const EMAIL_CODE_TTL_MS = 30 * 60 * 1000;

/** Did the signup code run out? An account with no date is taken as old. */
export const signupCodeExpired = (createdAt: string | Date | undefined, now = Date.now()): boolean => {
  if (!createdAt) return true;
  const at = new Date(createdAt).getTime();
  return !Number.isFinite(at) || now - at > EMAIL_CODE_TTL_MS;
};
