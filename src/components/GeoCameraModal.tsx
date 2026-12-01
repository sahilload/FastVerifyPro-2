import React, { useEffect, useRef, useState } from 'react';
import { Camera, Crosshair, Loader2, MapPin, Upload, X } from 'lucide-react';
import { AttachmentCategory, GeoMetadata, UploadedAttachment } from '../types/fiReport';
import {
  burnGeoWatermarkOnCanvas,
  renderSimulatedSiteCanvas,
} from '../utils/imageWatermark';

interface GeoCameraModalProps {
  isOpen: boolean;
  defaultAddress: string;
  onClose: () => void;
  onCaptured: (photo: UploadedAttachment) => void;
}

export const GeoCameraModal: React.FC<GeoCameraModalProps> = ({
  isOpen,
  defaultAddress,
  onClose,
  onCaptured,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackFileRef = useRef<HTMLInputElement | null>(null);

  const [cameraState, setCameraState] = useState<'initializing' | 'live' | 'fallback'>('initializing');
  const [cameraMessage, setCameraMessage] = useState<string>('');
  const [photoCategory, setPhotoCategory] = useState<'RESIDENCE_PHOTO' | 'BUSINESS_PHOTO'>('RESIDENCE_PHOTO');

  const [latitude, setLatitude] = useState<number>(28.732941);
  const [longitude, setLongitude] = useState<number>(77.119912);
  const [address, setAddress] = useState<string>(defaultAddress || 'Sector 18, Rohini, New Delhi, India');
  const [geoLoading, setGeoLoading] = useState<boolean>(false);
  const [geoStatus, setGeoStatus] = useState<string>('Detecting GPS location...');

  const fetchGeolocation = () => {
    if (!('geolocation' in navigator)) {
      setGeoStatus('Browser geolocation unavailable — using editable coordinates.');
      return;
    }
    setGeoLoading(true);
    setGeoStatus('Acquiring GPS lock...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setLatitude(lat);
        setLongitude(lng);
        setGeoStatus(`GPS locked (±${Math.round(pos.coords.accuracy)}m)`);

        if (navigator.onLine) {
          try {
            const resp = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
            );
            if (resp.ok) {
              const json = (await resp.json()) as { display_name?: string };
              if (json.display_name) {
                setAddress(json.display_name);
              }
            }
          } catch {
            // Keep editable address on reverse-geocode network error
          }
        }
        setGeoLoading(false);
      },
      () => {
        setGeoLoading(false);
        setGeoStatus('GPS permission declined or unavailable — edit coordinates/address below.');
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 30000 },
    );
  };

  useEffect(() => {
    if (!isOpen) return;

    if (defaultAddress.trim()) {
      setAddress(defaultAddress.trim());
    }
    fetchGeolocation();

    let cancelled = false;

    async function startCamera() {
      setCameraState('initializing');
      setCameraMessage('');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (!cancelled) {
          setCameraState('fallback');
          setCameraMessage('Camera stream unavailable on this device. Stamp a local image or capture a site verification frame below.');
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraState('live');
      } catch {
        if (!cancelled) {
          setCameraState('fallback');
          setCameraMessage('Live camera permission unavailable. Upload a site photo to burn GPS watermark, or capture the preview frame.');
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [isOpen, defaultAddress]);

  if (!isOpen) return null;

  const buildGeoMeta = (): GeoMetadata => ({
    latitude,
    longitude,
    address: address.trim() || `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
    capturedAt: new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }),
  });

  const emitWatermarkedPhoto = (dataUrl: string, sizeBytes: number, geo: GeoMetadata) => {
    const label = photoCategory === 'RESIDENCE_PHOTO' ? 'Residence_GeoPhoto' : 'Business_GeoPhoto';
    const photo: UploadedAttachment = {
      id: `geo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: `${label}_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.jpg`,
      mimeType: 'image/jpeg',
      sizeBytes,
      dataUrl,
      category: photoCategory as AttachmentCategory,
      geo,
      addedAt: new Date().toISOString(),
    };
    onCaptured(photo);
    onClose();
  };

  const handleCaptureLive = () => {
    const geo = buildGeoMeta();
    const label = photoCategory === 'RESIDENCE_PHOTO' ? 'RESIDENCE EXTERIOR' : 'BUSINESS PREMISES';

    if (cameraState === 'live' && videoRef.current && videoRef.current.videoWidth > 0) {
      const { dataUrl, sizeBytes } = burnGeoWatermarkOnCanvas(
        videoRef.current,
        videoRef.current.videoWidth,
        videoRef.current.videoHeight,
        geo,
        label,
      );
      emitWatermarkedPhoto(dataUrl, sizeBytes, geo);
      return;
    }

    // Fallback site capture canvas with real burned GPS watermark
    const simulated = renderSimulatedSiteCanvas(photoCategory === 'RESIDENCE_PHOTO' ? 'RESIDENCE' : 'BUSINESS');
    const { dataUrl, sizeBytes } = burnGeoWatermarkOnCanvas(
      simulated,
      simulated.width,
      simulated.height,
      geo,
      label,
    );
    emitWatermarkedPhoto(dataUrl, sizeBytes, geo);
  };

  const handleStampUploadedFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const geo = buildGeoMeta();
        const label = photoCategory === 'RESIDENCE_PHOTO' ? 'RESIDENCE PHOTO' : 'BUSINESS PHOTO';
        const { dataUrl, sizeBytes } = burnGeoWatermarkOnCanvas(img, img.width, img.height, geo, label);
        emitWatermarkedPhoto(dataUrl, sizeBytes, geo);
      };
      img.src = String(reader.result ?? '');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="geo-camera-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <h2 id="geo-camera-title" className="text-sm font-semibold text-slate-900">
              Take Geo-Tagged Site Photo
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close geo-tagged camera"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-4">
          {/* Category Segmented Toggle */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-600">Photo Type</span>
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setPhotoCategory('RESIDENCE_PHOTO')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  photoCategory === 'RESIDENCE_PHOTO'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Residence Photo
              </button>
              <button
                type="button"
                onClick={() => setPhotoCategory('BUSINESS_PHOTO')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  photoCategory === 'BUSINESS_PHOTO'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Shop / Office Photo
              </button>
            </div>
          </div>

          {/* Camera Viewport */}
          <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-950 aspect-[4/3]">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-full w-full object-cover ${cameraState === 'live' ? 'block' : 'hidden'}`}
            />

            {cameraState === 'initializing' && (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-300">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs">Opening device camera...</span>
              </div>
            )}

            {cameraState === 'fallback' && (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center text-slate-200">
                <Camera className="h-8 w-8 text-sky-400" aria-hidden="true" />
                <p className="mt-2 text-sm font-medium text-white">Camera Preview Standby</p>
                <p className="mt-1 max-w-sm text-xs text-slate-400">{cameraMessage}</p>
                <input
                  ref={fallbackFileRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleStampUploadedFile(f);
                  }}
                />
                <button
                  type="button"
                  onClick={() => fallbackFileRef.current?.click()}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-white/10 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/20"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Select Image &amp; Burn GPS Watermark
                </button>
              </div>
            )}

            {/* Live Watermark Bar Preview */}
            <div className="absolute inset-x-0 bottom-0 border-t-2 border-sky-400 bg-slate-950/90 px-3 py-2 text-left">
              <div className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                <span className="font-semibold text-sky-400">
                  LAT: {latitude.toFixed(6)}° · LNG: {longitude.toFixed(6)}°
                </span>
                <span className="text-slate-300">{new Date().toLocaleDateString('en-IN')}</span>
              </div>
              <p className="mt-0.5 truncate text-xs font-medium text-white">{address}</p>
            </div>
          </div>

          {/* GPS Controls */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                {geoStatus}
              </span>
              <button
                type="button"
                onClick={fetchGeolocation}
                disabled={geoLoading}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline disabled:opacity-50"
              >
                <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                {geoLoading ? 'Locating...' : 'Refresh GPS'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="geo-lat" className="block text-[11px] font-medium text-slate-600">
                  Latitude
                </label>
                <input
                  id="geo-lat"
                  type="number"
                  step="0.000001"
                  value={latitude}
                  onChange={(e) => setLatitude(Number(e.target.value) || 0)}
                  className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 font-mono text-xs tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="geo-lng" className="block text-[11px] font-medium text-slate-600">
                  Longitude
                </label>
                <input
                  id="geo-lng"
                  type="number"
                  step="0.000001"
                  value={longitude}
                  onChange={(e) => setLongitude(Number(e.target.value) || 0)}
                  className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 font-mono text-xs tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="geo-addr" className="block text-[11px] font-medium text-slate-600">
                Watermark Address Line
              </label>
              <input
                id="geo-addr"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleCaptureLive}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            {cameraState === 'live' ? 'Capture & Burn Watermark' : 'Capture Watermarked Site Photo'}
          </button>
        </div>
      </div>
    </div>
  );
};
