import express from 'express';
import serverless from 'serverless-http';
import { createApiApp } from '../../server.ts';

// Reuse a single Express app instance across warm Netlify Function invocations.
const apiApp = createApiApp();
const netlifyApp = express();

// Normalize all possible Netlify Function proxy URL formats:
// 1. "/.netlify/functions/api/auth/login" -> "/api/auth/login"
// 2. "/api/auth/login"                    -> "/api/auth/login"
// 3. "/auth/login" (prefix stripped)      -> "/api/auth/login"
netlifyApp.use((req, _res, next) => {
  if (req.url.startsWith('/.netlify/functions/api')) {
    const rest = req.url.slice('/.netlify/functions/api'.length);
    req.url = '/api' + (rest === '' || rest.startsWith('/') || rest.startsWith('?') ? rest : `/${rest}`);
  } else if (!req.url.startsWith('/api/') && req.url !== '/api' && !req.url.startsWith('/api?')) {
    req.url = '/api' + (req.url.startsWith('/') ? req.url : `/${req.url}`);
  }
  next();
});

netlifyApp.use(apiApp);

export const handler = serverless(netlifyApp);
