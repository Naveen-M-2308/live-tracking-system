const mongoose = require('mongoose');

const locationPointSchema = new mongoose.Schema(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    speed: { type: Number, default: 0 },
    heading: { type: Number, default: 0 },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const deviceSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['vehicle', 'courier', 'asset', 'person'],
      default: 'asset',
    },
    status: {
      type: String,
      enum: ['active', 'idle', 'offline'],
      default: 'active',
    },
    currentLocation: {
      lat: { type: Number, default: 28.6139 },
      lng: { type: Number, default: 77.209 },
      speed: { type: Number, default: 0 },
      heading: { type: Number, default: 0 },
      updatedAt: { type: Date, default: Date.now },
    },
    history: {
      type: [locationPointSchema],
      default: [],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Device', deviceSchema);
