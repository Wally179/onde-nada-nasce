const express = require('express');
const cors = require('cors');
require('dotenv').config();
const db = require('./db');

const authRoutes = require('./routes/auth');
const savesRoutes = require('./routes/saves');
const freeActionRoutes = require('./routes/freeAction');
const dialogueRoutes = require('./routes/dialogue');
const sceneReviewRoutes = require('./routes/sceneReview');
const memoriesRoutes = require('./routes/memories');
const stopJudgeRoutes = require('./routes/stopJudge');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*' // Agora aponta para a porta 4200 do Angular
}));
app.use(express.json({ limit: '1mb' }));

// Initialize Database
db.initDb();

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/saves', savesRoutes);
app.use('/api/free-action', freeActionRoutes);
app.use('/api/dialogue', dialogueRoutes);
app.use('/api/scene-review', sceneReviewRoutes);
app.use('/api/memories', memoriesRoutes);
app.use('/api/stop-judge', stopJudgeRoutes);

// Health check endpoint for Render
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
