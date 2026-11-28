import { env } from './env.js';
import { createApp } from './app.js';

createApp().listen(env.PORT, () => {
  console.log(`[api] listening on http://localhost:${env.PORT}`);
});
