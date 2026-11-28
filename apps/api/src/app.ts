import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { webOrigins } from './env.js';
import { requireUser } from './lib/auth.js';
import './lib/handlers.js';
import { errorHandler } from './lib/http.js';
import { actionsRouter } from './routes/actions.js';
import { agentRouter } from './routes/agent.js';
import { matchRouter } from './routes/match.js';
import { profileRouter } from './routes/profile.js';
import { teamsRouter } from './routes/teams.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1); // behind Cloud Run / Render
  // Answer on both /match and /api/match: packages/shared and the web dev proxy use the /api prefix.
  app.use((req, _res, next) => {
    if (req.url === '/api' || req.url.startsWith('/api/')) req.url = req.url.slice(4) || '/';
    next();
  });
  app.use(helmet());
  app.use(cors({ origin: webOrigins }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true, time: new Date().toISOString() });
  });

  // Everything below needs a signed-in user
  app.use(requireUser);
  app.use('/match', matchRouter);
  app.use('/agent', agentRouter);
  app.use('/actions', actionsRouter);
  app.use(teamsRouter);
  app.use(profileRouter);

  app.use((_req, res) => {
    res.status(404).json({ success: false, error: 'Not found' });
  });
  app.use(errorHandler);
  return app;
}
