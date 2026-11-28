require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const app = require('./app');
const connectDB = require('./config/db');
const { ensureDefaultCategories } = require('./controllers/categoryController');
const { setSocketIO } = require('./services/notificationService');
const { registerSocketHandlers } = require('./sockets/socketHandler');
const { startEscalationScheduler } = require('./jobs/escalationJob');

const PORT = Number(process.env.PORT) || 5000;

const startServer = async () => {
  try {
    await connectDB();
    await ensureDefaultCategories();

    const server = http.createServer(app);
    const io = new Server(server, {
      cors: {
        origin: process.env.CLIENT_URL || '*',
        methods: ['GET', 'POST', 'PATCH', 'DELETE']
      }
    });

    setSocketIO(io);
    registerSocketHandlers(io);
    startEscalationScheduler();

    server.listen(PORT, () => {
      console.log(`[CivicLens] Server running at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('[CivicLens] Failed to start server:', error.message);
    process.exit(1);
  }
};

startServer();
