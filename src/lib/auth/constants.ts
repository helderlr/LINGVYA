export const SESSION_COOKIE_NAME = "lingvya_session";
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 dias
export const PASSWORD_RESET_TTL_MS = 1000 * 60 * 60; // 1 hora

export const LOGIN_RATE_LIMIT = { limit: 10, windowMs: 15 * 60 * 1000 } as const;
export const REGISTER_RATE_LIMIT = { limit: 5, windowMs: 60 * 60 * 1000 } as const;
export const RESET_RATE_LIMIT = { limit: 5, windowMs: 60 * 60 * 1000 } as const;
