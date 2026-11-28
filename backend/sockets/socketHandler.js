const User = require('../models/User');
const { verifyToken } = require('../utils/jwt');

/**
 * Configure Socket.IO authentication and room subscriptions.
 */
const registerSocketHandlers = (io) => {
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim();

      if (!token) {
        socket.user = null;
        return next();
      }

      const decoded = verifyToken(token);
      const user = await User.findById(decoded.id).select('_id name role isActive').lean();
      if (user && user.isActive) {
        socket.user = user;
      }
      next();
    } catch {
      socket.user = null;
      next();
    }
  });

  io.on('connection', (socket) => {
    if (socket.user) {
      const userId = socket.user._id.toString();
      socket.join(`user:${userId}`);
      socket.join(`role:${socket.user.role}`);
    }

    socket.on('complaint:subscribe', (complaintId) => {
      if (complaintId && typeof complaintId === 'string') {
        socket.join(`complaint:${complaintId}`);
      }
    });

    socket.on('complaint:unsubscribe', (complaintId) => {
      if (complaintId && typeof complaintId === 'string') {
        socket.leave(`complaint:${complaintId}`);
      }
    });
  });
};

module.exports = { registerSocketHandlers };
