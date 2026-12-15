import React from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';

export function OptionalFarmMap({ latitude, longitude, label }) {
  if (latitude === null || latitude === undefined || longitude === null || longitude === undefined) {
    return null;
  }
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  return (
    <div className="rounded-2xl overflow-hidden border border-borderLine h-56 w-full">
      <MapContainer center={[lat, lng]} zoom={13} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Marker position={[lat, lng]}>
          <Popup>{label || 'Saved Farm Location'}</Popup>
        </Marker>
      </MapContainer>
    </div>
  );
}
