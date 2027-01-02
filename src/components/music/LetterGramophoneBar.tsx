'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AttachedMusicTrack } from '@/types/postal';
import { Button } from '@/components/ui/primitives';
import '@/app/styles/desk-clarity.css';

const WAVEFORM_BAR_COUNT = 40;

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function buildWaveformBars(seedText: string): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < WAVEFORM_BAR_COUNT; i++) {
    hash = Math.imul(hash ^ (i + 17), 1664525) + 1013904223;
    const norm = ((hash >>> 0) % 1000) / 1000;
    const envelope = Math.sin(((i + 0.5) / WAVEFORM_BAR_COUNT) * Math.PI);
    const pct = Math.round(24 + (norm * 0.62 + envelope * 0.38) * 72);
    bars.push(Math.max(22, Math.min(96, pct)));
  }
  return bars;
}

export function LetterGramophoneBar({
  track,
  compact = false,
  attached = false,
  paperStock,
  onRemove,
}: {
  track: AttachedMusicTrack;
  compact?: boolean;
  attached?: boolean;
  paperStock?: string;
  onRemove?: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(Math.round((track.durationMs ?? 30000) / 1000));
  const [playError, setPlayError] = useState(false);
  const [artFailed, setArtFailed] = useState(false);

  const bars = useMemo(
    () => buildWaveformBars(`${track.trackId}:${track.title}`),
    [track.trackId, track.title]
  );

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(Math.round((track.durationMs ?? 30000) / 1000));
    setPlayError(false);
    setArtFailed(false);

    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }

    return () => {
      if (audio) {
        audio.pause();
      }
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          navigator.mediaSession.setActionHandler('play', null);
          navigator.mediaSession.setActionHandler('pause', null);
        } catch {}
      }
    };
  }, [track.trackId, track.previewUrl, track.durationMs]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      return;
    }
    setPlayError(false);
    void audio
      .play()
      .then(() => {
        if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
          try {
            navigator.mediaSession.metadata = new MediaMetadata({
              title: track.title,
              artist: track.artist,
              album: 'Dakbaksho Gramophone',
              artwork: [{ src: track.artworkUrl, sizes: '100x100', type: 'image/jpeg' }],
            });
            navigator.mediaSession.setActionHandler('play', () => {
              void audio.play().catch(() => {});
            });
            navigator.mediaSession.setActionHandler('pause', () => {
              audio.pause();
            });
          } catch {}
        }
      })
      .catch(() => {
        setPlaying(false);
        setPlayError(true);
      });
  };

  const handleSeekBar = (barIndex: number) => {
    const audio = audioRef.current;
    if (!audio || duration <= 0) return;
    const nextSec = ((barIndex + 0.5) / bars.length) * duration;
    audio.currentTime = Math.max(0, Math.min(duration, nextSec));
    setCurrentTime(audio.currentTime);
    if (!playing) {
      void audio.play().catch(() => {
        setPlayError(true);
      });
    }
  };

  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const activeCount = Math.round(progressRatio * bars.length);

  return (
    <div
      className={`gramophone-bar${compact ? ' is-compact' : ''}${attached ? ' is-attached' : ''}${attached && paperStock ? ` ${paperStock}` : ''}${playing ? ' is-playing' : ''}`}
      role="region"
      aria-label={`Attached song: ${track.title} by ${track.artist}`}
    >
      <audio
        ref={audioRef}
        src={track.previewUrl}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onError={() => {
          setPlaying(false);
          setPlayError(true);
        }}
      />

      <div className={`gramophone-disc${playing ? ' is-spinning' : ''}`} aria-hidden="true">
        {artFailed ? (
          <span className="gramophone-disc-fallback">♪</span>
        ) : (
          <img
            src={track.artworkUrl}
            alt=""
            width={36}
            height={36}
            onError={() => setArtFailed(true)}
          />
        )}
        <span className="gramophone-disc-hole" />
      </div>

      <div className="gramophone-info">
        <div className="gramophone-title-row">
          <span className="gramophone-title">{track.title}</span>
          <span className="gramophone-artist">{track.artist}</span>
        </div>

        <div className="gramophone-wave-row">
          <div className="gramophone-waveform" role="group" aria-label="Audio waveform">
            {bars.map((heightPct, idx) => {
              const isActive = idx < activeCount;
              return (
                <button
                  key={idx}
                  type="button"
                  className={`gramophone-wave-bar${isActive ? ' is-active' : ''}`}
                  style={{
                    height: `${heightPct}%`,
                    animationDelay: `${(idx % 7) * 90}ms`,
                  }}
                  aria-label={`Seek to ${formatClock(((idx + 0.5) / bars.length) * duration)}`}
                  onClick={() => handleSeekBar(idx)}
                />
              );
            })}
          </div>
          <span className="gramophone-clock">
            {playError ? 'Unavailable' : `${formatClock(currentTime)} / ${formatClock(duration)}`}
          </span>
        </div>
      </div>

      <div className="gramophone-controls">
        <Button
          variant={playing ? 'wax' : 'outline'}
          size="sm"
          className="gramophone-play-btn"
          aria-label={playing ? 'Pause attached song' : 'Play attached song'}
          onClick={togglePlay}
        >
          {playing ? (
            <svg width="11" height="11" viewBox="0 0 11 11" fill="currentColor" aria-hidden="true">
              <rect x="2.25" y="1.75" width="2.25" height="7.5" rx="0.5" />
              <rect x="6.5" y="1.75" width="2.25" height="7.5" rx="0.5" />
            </svg>
          ) : (
            <svg width="11" height="11" viewBox="0 0 11 11" fill="currentColor" aria-hidden="true">
              <path d="M2.5 1.75L9.25 5.5L2.5 9.25V1.75Z" />
            </svg>
          )}
          <span>{playing ? 'Pause' : 'Play'}</span>
        </Button>

        {onRemove && (
          <Button
            variant="danger"
            size="sm"
            className="gramophone-remove-btn"
            aria-label="Remove attached song"
            onClick={onRemove}
          >
            Remove
          </Button>
        )}
      </div>
    </div>
  );
}
