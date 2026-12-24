'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Popover } from '@/components/ui/Popover';
import { useIsMobile } from '@/lib/hooks/useIsMobile';
import { ChevronDownIcon, CloseIcon, MusicNoteIcon } from '@/components/icons/PostalIcons';
import type { AttachedMusicTrack } from '@/types/postal';

const PREVIEW_BAR_COUNT = 24;

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function buildPreviewBars(seedText: string): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < PREVIEW_BAR_COUNT; i++) {
    hash = Math.imul(hash ^ (i + 13), 1664525) + 1013904223;
    const norm = ((hash >>> 0) % 1000) / 1000;
    const envelope = Math.sin(((i + 0.5) / PREVIEW_BAR_COUNT) * Math.PI);
    const pct = Math.round(24 + (norm * 0.62 + envelope * 0.38) * 70);
    bars.push(Math.max(22, Math.min(94, pct)));
  }
  return bars;
}

export function MusicPickerPopover({
  open,
  onToggle,
  onClose,
  selectedTrack,
  onSelectTrack,
}: {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  selectedTrack: AttachedMusicTrack | null;
  onSelectTrack: (track: AttachedMusicTrack | null) => void;
}) {
  const isMobile = useIsMobile();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AttachedMusicTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [previewTime, setPreviewTime] = useState(0);
  const [previewDuration, setPreviewDuration] = useState(30);

  const stopPreview = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingId(null);
    setPreviewTime(0);
  };

  useEffect(() => {
    if (!open) {
      stopPreview();
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setError(null);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      void fetch(`/api/music/search?q=${encodeURIComponent(trimmed)}`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          const data = (await res.json().catch(() => ({}))) as {
            tracks?: AttachedMusicTrack[];
            error?: string;
          };
          if (!res.ok) {
            setError(data.error || 'Could not search songs right now.');
            setResults([]);
            return;
          }
          setResults(Array.isArray(data.tracks) ? data.tracks : []);
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setError('Could not search songs right now.');
        })
        .finally(() => {
          setLoading(false);
        });
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const handleTogglePreview = (track: AttachedMusicTrack) => {
    if (playingId === track.trackId) {
      stopPreview();
      return;
    }
    if (!audioRef.current) {
      const audio = new Audio();
      audio.preload = 'none';
      audio.onended = () => {
        setPlayingId(null);
        setPreviewTime(0);
      };
      audio.ontimeupdate = () => {
        setPreviewTime(audio.currentTime);
      };
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setPreviewDuration(audio.duration);
        }
      };
      audioRef.current = audio;
    }
    const audio = audioRef.current;
    audio.pause();
    audio.src = track.previewUrl;
    audio.currentTime = 0;
    setPreviewTime(0);
    setPreviewDuration(Math.round((track.durationMs ?? 30000) / 1000));
    setPlayingId(track.trackId);
    void audio.play().catch(() => {
      setPlayingId(null);
    });
  };

  const handleSeekPreview = (barIndex: number) => {
    const audio = audioRef.current;
    if (!audio || previewDuration <= 0) return;
    const nextSec = ((barIndex + 0.5) / PREVIEW_BAR_COUNT) * previewDuration;
    audio.currentTime = Math.max(0, Math.min(previewDuration, nextSec));
    setPreviewTime(audio.currentTime);
  };

  const activeBars =
    previewDuration > 0
      ? Math.round(Math.min(1, Math.max(0, previewTime / previewDuration)) * PREVIEW_BAR_COUNT)
      : 0;

  return (
    <div className="popover-anchor">
      <button
        ref={triggerRef}
        type="button"
        className={`popover-trigger${open ? ' open' : ''}${selectedTrack ? ' has-music' : ''}`}
        aria-expanded={open}
        onClick={onToggle}
      >
        <MusicNoteIcon className="btn-svg-ico btn-ico-sm" />
        <span>{selectedTrack ? 'Music attached' : 'Music'}</span>
        <ChevronDownIcon className="btn-svg-ico btn-ico-xs" />
      </button>

      <Popover
        open={open}
        onClose={() => {
          stopPreview();
          onClose();
        }}
        title="Attach a song (30s preview)"
        align="right"
        triggerRef={triggerRef}
        alwaysPopover
      >
        <div className="music-picker-body">
          {selectedTrack && (
            <div className="music-picker-selected">
              <img
                src={selectedTrack.artworkUrl}
                alt=""
                className="music-picker-art"
                width={32}
                height={32}
              />
              <div className="music-picker-meta">
                <span className="music-picker-title">{selectedTrack.title}</span>
                <span className="music-picker-artist">{selectedTrack.artist}</span>
              </div>
              <button
                type="button"
                className="music-picker-remove"
                aria-label="Remove attached song"
                onClick={() => {
                  stopPreview();
                  onSelectTrack(null);
                }}
              >
                <CloseIcon className="btn-svg-ico btn-ico-xs" />
              </button>
            </div>
          )}

          <input
            type="search"
            className="panel-input music-picker-input"
            placeholder="Search song or artist (e.g. Rabindra Sangeet, Arctic Monkeys)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus={open && !isMobile}
          />

          {loading && <p className="music-picker-status">Searching catalog...</p>}
          {error && (
            <p className="music-picker-status is-error" role="alert">
              {error}
            </p>
          )}
          {!loading && !error && query.trim().length >= 2 && results.length === 0 && (
            <p className="music-picker-status">No matching songs found.</p>
          )}
          {!loading && !error && query.trim().length < 2 && (
            <p className="music-picker-status">
              Type a song or artist to attach a 30-second Gramophone clip to this letter.
            </p>
          )}

          {results.length > 0 && (
            <div className="music-picker-list" role="listbox" aria-label="Song results">
              {results.map((track) => {
                const isSelected = selectedTrack?.trackId === track.trackId;
                const isPlaying = playingId === track.trackId;
                const bars = isPlaying ? buildPreviewBars(`${track.trackId}:${track.title}`) : null;
                return (
                  <div
                    key={track.trackId}
                    className={`music-picker-row-wrap${isSelected ? ' is-selected' : ''}${isPlaying ? ' is-playing' : ''}`}
                  >
                    <div className="music-picker-row">
                      <button
                        type="button"
                        className={`music-preview-btn${isPlaying ? ' is-playing' : ''}`}
                        aria-label={isPlaying ? `Pause ${track.title}` : `Preview ${track.title}`}
                        onClick={() => handleTogglePreview(track)}
                      >
                        {isPlaying ? '❚❚' : '▶'}
                      </button>
                      <img
                        src={track.artworkUrl}
                        alt=""
                        className="music-picker-art"
                        width={34}
                        height={34}
                        loading="lazy"
                      />
                      <button
                        type="button"
                        className="music-select-btn"
                        onClick={() => {
                          stopPreview();
                          onSelectTrack(track);
                          onClose();
                        }}
                      >
                        <span className="music-picker-title">{track.title}</span>
                        <span className="music-picker-artist">{track.artist}</span>
                      </button>
                    </div>
                    {isPlaying && bars && (
                      <div className="music-picker-wave-row">
                        <div className="gramophone-waveform music-picker-waveform" role="group" aria-label="Preview waveform">
                          {bars.map((heightPct, idx) => (
                            <button
                              key={idx}
                              type="button"
                              className={`gramophone-wave-bar${idx < activeBars ? ' is-active' : ''}`}
                              style={{
                                height: `${heightPct}%`,
                                animationDelay: `${(idx % 7) * 90}ms`,
                              }}
                              aria-label={`Seek preview to ${formatClock(((idx + 0.5) / PREVIEW_BAR_COUNT) * previewDuration)}`}
                              onClick={() => handleSeekPreview(idx)}
                            />
                          ))}
                        </div>
                        <span className="gramophone-clock">
                          {formatClock(previewTime)} / {formatClock(previewDuration)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Popover>
    </div>
  );
}
