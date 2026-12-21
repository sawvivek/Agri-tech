import React, { useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';

/**
 * Reusable ambient muted farm video backdrop wrapper.
 * Automatically steps aside in Sunlight / Low Light themes and respects prefers-reduced-motion.
 */
export function AmbientBackgroundVideo({
  children,
  className = '',
  label = 'From Seed to Harvest — Farm Background'
}) {
  const { theme } = useTheme();
  const videoRef = useRef(null);
  const [videoPaused, setVideoPaused] = useState(false);

  const showAmbientVideo = theme !== 'sunlight' && theme !== 'low_light';

  const toggleBackgroundVideo = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
      setVideoPaused(false);
    } else {
      vid.pause();
      setVideoPaused(true);
    }
  };

  return (
    <div
      className={`relative rounded-3xl overflow-hidden border border-borderLine/70 p-3 sm:p-5 lg:p-6 my-1 isolate ${className}`}
    >
      {showAmbientVideo && (
        <div
          className="pointer-events-none select-none absolute inset-0 -z-10 overflow-hidden motion-reduce:hidden"
          aria-hidden="true"
        >
          <video
            ref={videoRef}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            poster="/media/farmer-seed-to-harvest-poster.jpg"
            className="w-full h-full object-cover opacity-50"
          >
            <source src="/media/farmer-seed-to-harvest-bg.mp4" type="video/mp4" />
          </video>
          <div
            className="absolute inset-0"
            style={{
              background:
                theme === 'night'
                  ? 'linear-gradient(135deg, rgba(16, 26, 21, 0.78) 0%, rgba(24, 38, 30, 0.68) 100%)'
                  : 'linear-gradient(135deg, rgba(247, 245, 239, 0.74) 0%, rgba(233, 244, 230, 0.58) 100%)'
            }}
          />
        </div>
      )}

      {children}

      {showAmbientVideo && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink">
          <span className="px-2.5 py-1 rounded-full bg-card/85 backdrop-blur border border-borderLine">
            {label}
          </span>
          <button
            type="button"
            onClick={toggleBackgroundVideo}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-card/90 backdrop-blur border border-borderLine font-semibold hover:bg-muted min-h-[32px]"
          >
            {videoPaused ? <Play className="w-3.5 h-3.5 text-brand" /> : <Pause className="w-3.5 h-3.5 text-brand" />}
            <span>{videoPaused ? 'Play video' : 'Pause video'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
