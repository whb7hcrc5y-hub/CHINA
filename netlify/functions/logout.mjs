// POST /api/logout — завершение сессии ученика.
import { clearCookie } from '../lib/session.mjs';

export default async (req) => {
  const secure = new URL(req.url).protocol === 'https:';
  return new Response(null, {
    status: 303,
    headers: { Location: '/login/', 'Set-Cookie': clearCookie(secure), 'Cache-Control': 'no-store' },
  });
};

export const config = { path: '/api/logout' };
