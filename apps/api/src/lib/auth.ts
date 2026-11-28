import type { RequestHandler } from 'express';
import { HttpError } from './http.js';
import { userClient, type Db } from './supabase.js';

declare global {
  namespace Express {
    interface Locals {
      userId: string;
      db: Db; // RLS-scoped client for this user
    }
  }
}

/**
 * The native shell passes the Supabase session to the WebView (bridge.ts);
 * the web app sends `Authorization: Bearer <access_token>` on every API call.
 */
export const requireUser: RequestHandler = async (req, res, next) => {
  const header = req.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) throw new HttpError(401, 'Sign in first');

  const db = userClient(token);
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'Session expired, sign in again');

  res.locals.userId = data.user.id;
  res.locals.db = db;
  next();
};
