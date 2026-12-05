import React, { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import LiveMap from './components/LiveMap';

const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '');

export default function App() {
  const [devices, setDevices] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [simulatingIds, setSimulatingIds] = useState({});
  const [ipInput, setIpInput] = useState('');
  const [ipInfo, setIpInfo] = useState(null);
  const [ipLoading, setIpLoading] = useState(false);
  const [error, setError] = useState('');

  const socketRef = useRef(null);
  const simIntervalsRef = useRef({});

  useEffect(() => {
    fetchDevices();
    if (!import.meta.env.DEV && !import.meta.env.VITE_API_URL) {
      setSocketConnected(true);
      return;
    }
    const socket = io(API_URL, { transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));
    socket.on('device:created', (newDevice) => {
      setDevices((prev) =>
        prev.some((d) => d.deviceId === newDevice.deviceId) ? prev : [newDevice, ...prev]
      );
    });
    socket.on('location:updated', (updatedDevice) => {
      setDevices((prev) =>
        prev.map((d) => (d.deviceId === updatedDevice.deviceId ? updatedDevice : d))
      );
    });
    socket.on('device:deleted', ({ deviceId }) => {
      setDevices((prev) => prev.filter((d) => d.deviceId !== deviceId));
      setSelectedId((prev) => (prev === deviceId ? null : prev));
    });

    return () => {
      Object.values(simIntervalsRef.current).forEach(clearInterval);
      socketRef.current?.disconnect();
    };
  }, []);

  async function fetchDevices() {
    try {
      const res = await fetch(`${API_URL}/api/devices`);
      if (!res.ok) throw new Error('Failed to load devices');
      const data = await res.json();
      setDevices(data);
      if (data.length > 0 && !selectedId) setSelectedId(data[0].deviceId);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleTrackIp(e) {
    e.preventDefault();
    setError('');
    setIpLoading(true);
    try {
      const query = ipInput.trim() ? `?ip=${encodeURIComponent(ipInput.trim())}` : '';
      const res = await fetch(`${API_URL}/api/ip/lookup${query}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to look up IP');
      setIpInfo(data);

      const deviceId = `IP-${data.ip}`;
      const existing = devices.find((d) => d.deviceId === deviceId);
      if (existing) {
        const updateRes = await fetch(`${API_URL}/api/devices/${encodeURIComponent(deviceId)}/location`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat: data.lat, lng: data.lng, speed: 0, heading: 0 }),
        });
        if (updateRes.ok) {
          const updated = await updateRes.json();
          setDevices((prev) => prev.map((d) => (d.deviceId === deviceId ? updated : d)));
        }
      } else {
        const createRes = await fetch(`${API_URL}/api/devices`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceId,
            name: `${data.ip} (${data.city || data.country})`,
            type: 'asset',
            lat: data.lat,
            lng: data.lng,
          }),
        });
        if (createRes.ok) {
          const created = await createRes.json();
          setDevices((prev) =>
            prev.some((d) => d.deviceId === created.deviceId) ? prev : [created, ...prev]
          );
        }
      }
      setSelectedId(deviceId);
    } catch (err) {
      setError(err.message);
    } finally {
      setIpLoading(false);
    }
  }

  async function handleDeleteDevice(deviceId, e) {
    e.stopPropagation();
    stopSimulation(deviceId);
    setDevices((prev) => prev.filter((d) => d.deviceId !== deviceId));
    setSelectedId((prev) => (prev === deviceId ? null : prev));
    try {
      await fetch(`${API_URL}/api/devices/${encodeURIComponent(deviceId)}`, {
        method: 'DELETE',
      });
    } catch (err) {
      setError(err.message);
    }
  }

  function stopSimulation(deviceId) {
    if (simIntervalsRef.current[deviceId]) {
      clearInterval(simIntervalsRef.current[deviceId]);
      delete simIntervalsRef.current[deviceId];
    }
    setSimulatingIds((prev) => {
      const next = { ...prev };
      delete next[deviceId];
      return next;
    });
  }

  function toggleSimulation(device, e) {
    e.stopPropagation();
    const { deviceId } = device;
    if (simIntervalsRef.current[deviceId]) {
      stopSimulation(deviceId);
      return;
    }
    let lat = device.currentLocation?.lat ?? 28.6139;
    let lng = device.currentLocation?.lng ?? 77.209;
    let heading = 45;
    const intervalId = setInterval(() => {
      lat += (Math.random() - 0.45) * 0.0012;
      lng += (Math.random() - 0.45) * 0.0012;
      heading = (heading + Math.floor(Math.random() * 30 - 15) + 360) % 360;
      const speed = Math.floor(25 + Math.random() * 45);
      socketRef.current?.emit('location:update', {
        deviceId,
        lat,
        lng,
        speed,
        heading,
        status: 'active',
      });
    }, 2000);
    simIntervalsRef.current[deviceId] = intervalId;
    setSimulatingIds((prev) => ({ ...prev, [deviceId]: true }));
  }

  const selectedDevice = devices.find((d) => d.deviceId === selectedId) || null;

  return (
    <div className="container-fluid py-3 px-3 px-lg-4">
      <div className="row g-3">
        <div className="col-12 col-lg-4">
          <div className="blue-glow-panel rounded-4 p-3 h-100 d-flex flex-column gap-3">
            <div className="d-flex justify-content-between align-items-center border-bottom border-info border-opacity-25 pb-2">
              <h1 className="h5 mb-0 fw-bold text-info">Live IP Tracker</h1>
              <span
                className={`badge rounded-pill ${
                  socketConnected
                    ? 'bg-success bg-opacity-25 text-success border border-success'
                    : 'bg-danger bg-opacity-25 text-danger border border-danger'
                }`}
              >
                {socketConnected ? 'LIVE' : 'OFFLINE'}
              </span>
            </div>

            <form onSubmit={handleTrackIp} className="d-flex flex-column gap-2">
              <label className="form-label text-info small fw-semibold text-uppercase mb-0">
                Track IP Address
              </label>
              <div className="input-group">
                <input
                  type="text"
                  className="form-control bg-dark text-light border-info border-opacity-50"
                  placeholder="e.g. 8.8.8.8 (blank = your IP)"
                  value={ipInput}
                  onChange={(e) => setIpInput(e.target.value)}
                />
                <button
                  type="submit"
                  className="btn btn-blue-neon fw-semibold"
                  disabled={ipLoading}
                >
                  {ipLoading ? '...' : 'Track'}
                </button>
              </div>
              {error && <div className="text-danger small">{error}</div>}
              {ipInfo && (
                <div className="p-2 rounded-3 bg-dark bg-opacity-50 border border-info border-opacity-25 small">
                  <div className="fw-semibold text-light">
                    {ipInfo.ip} — {ipInfo.city}, {ipInfo.region}, {ipInfo.country}
                  </div>
                  <div className="text-secondary">ISP: {ipInfo.isp}</div>
                  <div className="text-info">
                    Coords: {ipInfo.lat.toFixed(4)}, {ipInfo.lng.toFixed(4)}
                  </div>
                </div>
              )}
            </form>

            <div className="device-scroll d-flex flex-column gap-2">
              {devices.length === 0 ? (
                <div className="text-center text-secondary small py-4">
                  No tracked IPs yet. Enter an IP above to start.
                </div>
              ) : (
                devices.map((device) => {
                  const isSelected = device.deviceId === selectedId;
                  const isSimulating = Boolean(simulatingIds[device.deviceId]);
                  const loc = device.currentLocation;

                  return (
                    <div
                      key={device.deviceId}
                      className={`blue-glow-card rounded-3 p-3 ${isSelected ? 'selected' : ''}`}
                      onClick={() => setSelectedId(device.deviceId)}
                    >
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <span className="fw-semibold text-light">{device.name}</span>
                        <span className="badge bg-info bg-opacity-25 text-info text-uppercase">
                          {device.type}
                        </span>
                      </div>
                      <div className="small text-secondary mb-2">
                        <div>ID: {device.deviceId}</div>
                        {loc && (
                          <div>
                            {loc.lat.toFixed(5)}, {loc.lng.toFixed(5)} •{' '}
                            {Math.round(loc.speed || 0)} km/h
                          </div>
                        )}
                      </div>
                      <div className="d-flex gap-2">
                        <button
                          type="button"
                          className={`btn btn-sm ${
                            isSimulating ? 'btn-success' : 'btn-outline-info'
                          }`}
                          onClick={(e) => toggleSimulation(device, e)}
                        >
                          {isSimulating ? 'Stop Sim' : 'Simulate'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={(e) => handleDeleteDevice(device.deviceId, e)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="col-12 col-lg-8">
          <div className="map-wrapper">
            <LiveMap
              devices={devices}
              selectedDevice={selectedDevice}
              onSelectDevice={setSelectedId}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
