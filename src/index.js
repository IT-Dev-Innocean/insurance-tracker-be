import express from 'express';
import cors from 'cors';
import {
  getBenefits, getMembers, getMember, getClaims, createClaim, deleteClaim,
  getUsageSummary, getProviders, getDashboard,
} from './routes/handlers.js';

const app = express();
const PORT = process.env.PORT || 3001;

const allowedOrigins = (process.env.CORS_ORIGIN || '*')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (
      !origin ||
      allowedOrigins.includes('*') ||
      allowedOrigins.includes(origin)
    ) {
      callback(null, true);
      return;
    }
    callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  credentials: true,
}));

app.use(express.json());

app.get('/api/health', (_, res) => res.json({
  status: 'ok',
  timestamp: new Date().toISOString(),
  env: process.env.NODE_ENV || 'development',
}));
app.get('/api/dashboard', getDashboard);
app.get('/api/benefits', getBenefits);
app.get('/api/members', getMembers);
app.get('/api/members/:id', getMember);
app.get('/api/claims', getClaims);
app.post('/api/claims', createClaim);
app.delete('/api/claims/:id', deleteClaim);
app.get('/api/usage', getUsageSummary);
app.get('/api/providers', getProviders);

app.use((err, _req, res, _next) => {
  console.error(err);
  if (err.message?.startsWith('CORS blocked')) {
    return res.status(403).json({ error: err.message });
  }
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Sompo Tracker API running on port ${PORT}`);
});
