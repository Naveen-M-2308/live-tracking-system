import React, { useMemo } from 'react';
import {
  GoogleMap,
  InfoWindow,
  Marker,
  Polyline,
  useJsApiLoader,
} from '@react-google-maps/api';

const MAP_CONTAINER_STYLE = { width: '100%', height: '100%' };
const DEFAULT_CENTER = { lat: 28.6139, lng: 77.209 };

export default function LiveMap({ devices, selectedDevice, onSelectDevice }) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const { isLoaded, loadError } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: apiKey,
  });

  const center = useMemo(() => {
    if (selectedDevice?.currentLocation) {
      return {
        lat: selectedDevice.currentLocation.lat,
        lng: selectedDevice.currentLocation.lng,
      };
    }
    if (devices.length > 0 && devices[0].currentLocation) {
      return {
        lat: devices[0].currentLocation.lat,
        lng: devices[0].currentLocation.lng,
      };
    }
    return DEFAULT_CENTER;
  }, [selectedDevice, devices]);

  const trailPath = useMemo(() => {
    if (!selectedDevice?.history?.length) return [];
    return selectedDevice.history.map((pt) => ({ lat: pt.lat, lng: pt.lng }));
  }, [selectedDevice]);

  if (loadError) {
    return (
      <div className="map-placeholder">
        <h5>Failed to load Google Maps</h5>
        <p>{loadError.message}</p>
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="map-placeholder">
        <p>Loading Google Maps...</p>
      </div>
    );
  }

  return (
    <GoogleMap
      mapContainerStyle={MAP_CONTAINER_STYLE}
      center={center}
      zoom={12}
      options={{ streetViewControl: false, mapTypeControl: true, fullscreenControl: true }}
    >
      {devices.map((device) => {
        const pos = {
          lat: device.currentLocation?.lat ?? DEFAULT_CENTER.lat,
          lng: device.currentLocation?.lng ?? DEFAULT_CENTER.lng,
        };
        const isSelected = selectedDevice?.deviceId === device.deviceId;
        return (
          <Marker
            key={device.deviceId}
            position={pos}
            title={`${device.name} (${device.deviceId})`}
            onClick={() => onSelectDevice(device.deviceId)}
            label={{
              text: device.name.slice(0, 2).toUpperCase(),
              color: '#ffffff',
              fontWeight: 'bold',
              fontSize: '11px',
            }}
          >
            {isSelected && (
              <InfoWindow
                position={pos}
                onCloseClick={() => onSelectDevice(null)}
              >
                <div style={{ color: '#0f172a', minWidth: '160px' }}>
                  <strong>{device.name}</strong>
                  <div style={{ fontSize: '12px', marginTop: '4px' }}>ID: {device.deviceId}</div>
                  <div style={{ fontSize: '12px' }}>
                    Speed: {Math.round(device.currentLocation?.speed || 0)} km/h
                  </div>
                  <div style={{ fontSize: '12px' }}>
                    Lat: {pos.lat.toFixed(5)}, Lng: {pos.lng.toFixed(5)}
                  </div>
                </div>
              </InfoWindow>
            )}
          </Marker>
        );
      })}
      {trailPath.length > 1 && (
        <Polyline
          path={trailPath}
          options={{ strokeColor: '#38bdf8', strokeOpacity: 0.9, strokeWeight: 4 }}
        />
      )}
    </GoogleMap>
  );
}
