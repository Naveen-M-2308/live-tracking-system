require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const mongoose = require('mongoose');
const { Server } = require('socket.io');

const deviceRoutes = require('./routes/devices');
const ipRoutes = require('./routes/ip');
const Device = require('./models/Device');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || '*',
    methods: ['GET', 'POST', 'DELETE'],
  },
});

app.set('io', io);
app.use(cors({ origin: process.env.CLIENT_URL || '*' }));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    mongoConnected: mongoose.connection.readyState === 1,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/devices', deviceRoutes);
app.use('/api/ip', ipRoutes);

io.on('connection', (socket) => {
  socket.on('location:update', async (payload) => {
    try {
      const { deviceId, lat, lng, speed = 0, heading = 0, status = 'active' } = payload || {};
      if (!deviceId || typeof lat !== 'number' || typeof lng !== 'number') return;
      const now = new Date();
      const updatedDevice = await Device.findOneAndUpdate(
        { deviceId },
        {
          $set: { status, currentLocation: { lat, lng, speed, heading, updatedAt: now } },
          $push: { history: { $each: [{ lat, lng, speed, heading, timestamp: now }], $slice: -100 } },
        },
        { new: true }
      );
      if (updatedDevice) io.emit('location:updated', updatedDevice);
    } catch (err) {
      console.error('Socket location:update error:', err.message);
    }
  });
});

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/live_tracking_db';
const mongoOptions = { serverSelectionTimeoutMS: 3000 };

if (require.main === module) {
  mongoose
    .connect(MONGO_URI, mongoOptions)
    .then(() => {
      console.log('Connected to MongoDB');
      server.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
    })
    .catch((err) => {
      console.error('MongoDB connection error:', err.message);
      process.exit(1);
    });
} else if (process.env.MONGO_URI) {
  mongoose
    .connect(process.env.MONGO_URI, mongoOptions)
    .catch((err) => console.error('MongoDB connection error:', err.message));
}

module.exports = app;
