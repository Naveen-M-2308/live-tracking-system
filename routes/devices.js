const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Device = require('../models/Device');

const memoryDevices = [];
const isDbReady = () => mongoose.connection.readyState === 1;

router.get('/', async (req, res) => {
  try {
    if (!isDbReady()) return res.json(memoryDevices);
    const devices = await Device.find().sort({ updatedAt: -1 });
    res.json(devices);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { deviceId, name, type, lat, lng } = req.body;
    if (!deviceId || !name) {
      return res.status(400).json({ error: 'deviceId and name are required' });
    }
    const initialLat = typeof lat === 'number' ? lat : 28.6139;
    const initialLng = typeof lng === 'number' ? lng : 77.209;
    if (!isDbReady()) {
      const existingMem = memoryDevices.find((d) => d.deviceId === deviceId);
      if (existingMem) return res.status(409).json({ error: 'Device with this ID already exists' });
      const newMem = {
        deviceId,
        name,
        type: type || 'asset',
        status: 'active',
        currentLocation: { lat: initialLat, lng: initialLng, speed: 0, heading: 0, updatedAt: new Date() },
        history: [{ lat: initialLat, lng: initialLng, speed: 0, heading: 0, timestamp: new Date() }],
      };
      memoryDevices.unshift(newMem);
      return res.status(201).json(newMem);
    }
    const existing = await Device.findOne({ deviceId });
    if (existing) {
      return res.status(409).json({ error: 'Device with this ID already exists' });
    }
    const device = new Device({
      deviceId,
      name,
      type: type || 'asset',
      status: 'active',
      currentLocation: {
        lat: initialLat,
        lng: initialLng,
        speed: 0,
        heading: 0,
        updatedAt: new Date(),
      },
      history: [{ lat: initialLat, lng: initialLng, speed: 0, heading: 0, timestamp: new Date() }],
    });
    await device.save();
    const io = req.app.get('io');
    if (io) io.emit('device:created', device);
    res.status(201).json(device);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:deviceId/location', async (req, res) => {
  try {
    const { lat, lng, speed = 0, heading = 0, status = 'active' } = req.body;
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      return res.status(400).json({ error: 'Valid numeric lat and lng are required' });
    }
    const now = new Date();
    const device = await Device.findOneAndUpdate(
      { deviceId: req.params.deviceId },
      {
        $set: { status, currentLocation: { lat, lng, speed, heading, updatedAt: now } },
        $push: { history: { $each: [{ lat, lng, speed, heading, timestamp: now }], $slice: -100 } },
      },
      { new: true }
    );
    if (!device) return res.status(404).json({ error: 'Device not found' });
    const io = req.app.get('io');
    if (io) io.emit('location:updated', device);
    res.json(device);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:deviceId', async (req, res) => {
  try {
    const deleted = await Device.findOneAndDelete({ deviceId: req.params.deviceId });
    if (!deleted) return res.status(404).json({ error: 'Device not found' });
    const io = req.app.get('io');
    if (io) io.emit('device:deleted', { deviceId: req.params.deviceId });
    res.json({ message: 'Device deleted', deviceId: req.params.deviceId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
