import React, { useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';

/**
 * Full-page viewport ambient muted, text-free farm video backdrop.
 * Covers the entire viewport behind Login and Home pages cleanly.
 * Automatically steps aside in Sunlight / Low Light themes and respects prefers-reduced-motion.
 */
export function AmbientBackgroundVideo({
  children,
  className = ''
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
    <div className={`relative isolate ${className}`}>
      {showAmbientVideo && (
        <div
          className="pointer-events-none select-none fixed inset-0 z-0 overflow-hidden motion-reduce:hidden"
          aria-hidden="true"
        >
          <video
            ref={videoRef}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            poster="/media/farmer-seed-to-harvest-poster.jpg"
            className="w-full h-full object-cover opacity-30 blur-[4px] scale-105 saturate-75"
          >
            <source src="/media/farmer-seed-to-harvest-bg.mp4" type="video/mp4" />
          </video>
          <div
            className="absolute inset-0"
            style={{
              background:
                theme === 'night'
                  ? 'linear-gradient(135deg, rgba(13, 20, 15, 0.88) 0%, rgba(18, 30, 23, 0.80) 100%)'
                  : 'linear-gradient(135deg, rgba(245, 242, 232, 0.80) 0%, rgba(235, 244, 232, 0.72) 100%)'
            }}
          />
        </div>
      )}

      <div className="relative z-10">{children}</div>

      {showAmbientVideo && (
        <button
          type="button"
          onClick={toggleBackgroundVideo}
          aria-label={videoPaused ? 'Play background video' : 'Pause background video'}
          className="fixed bottom-20 right-4 z-30 krushi-btn-secondary"
        >
          {videoPaused ? <Play className="w-3.5 h-3.5 text-brand" /> : <Pause className="w-3.5 h-3.5 text-brand" />}
          <span>{videoPaused ? 'Play' : 'Pause'}</span>
        </button>
      )}
    </div>
  );
}
