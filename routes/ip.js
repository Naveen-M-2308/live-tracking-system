const express = require('express');
const router = express.Router();

router.get('/lookup', async (req, res) => {
  try {
    const rawIp = (req.query.ip || '').trim();
    const targetUrl = rawIp
      ? `http://ip-api.com/json/${encodeURIComponent(rawIp)}?fields=status,message,country,regionName,city,lat,lon,timezone,isp,org,query`
      : `http://ip-api.com/json/?fields=status,message,country,regionName,city,lat,lon,timezone,isp,org,query`;

    const response = await fetch(targetUrl);
    if (!response.ok) {
      return res.status(502).json({ error: 'Failed to reach IP geolocation service' });
    }
    const data = await response.json();
    if (data.status !== 'success') {
      return res.status(400).json({ error: data.message || 'Invalid IP address' });
    }
    res.json({
      ip: data.query,
      city: data.city,
      region: data.regionName,
      country: data.country,
      lat: data.lat,
      lng: data.lon,
      isp: data.isp,
      org: data.org,
      timezone: data.timezone,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
