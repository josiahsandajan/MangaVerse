import { createApp } from '../server/app.js';
import { createDatabase } from '../server/db.js';

const app = createApp(createDatabase(), {
  staticDir: null,
  // Vercel supplies the original client IP and HTTPS protocol through its proxy.
  trustProxy: 1,
});

export default app;
