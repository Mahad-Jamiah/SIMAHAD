import serverless from 'serverless-http';
import { createApiApp } from '../../server.ts';

// Reuse a single Express app instance across warm Netlify Function invocations.
const app = createApiApp();

export const handler = serverless(app);
