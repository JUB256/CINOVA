import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import Hls from 'hls.js';
import {
  AlertCircle, Captions, Check, Loader2, Maximize, Minimize, Pause, Play, RotateCcw, RotateCw, Settings, Volume1, Volume2, VolumeX,
} from 'lucide-react';
import { useOnClickOutside } from '../lib/hooks';
import { cn, formatTime } from '../lib/utils';
import type { SubtitleTrack } from '../types';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

interface VideoPlayerProps {
  src: string;
  type: 'mp4' | 'hls';
  poster?: string;
  title: string;
  subtitles?: SubtitleTrack[];
  initialTime?: number;
  onProgress?: (seconds: number, duration: number, completed: boolean) => void;
  onEnded?: () => void;
}

export function VideoPlayer({ src, type, poster, title, subtitles = [], initialTime = 0, onProgress, onEnded }: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const menusRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number | null>(null);
  const lastEmitRef = useRef(0);
  const currentRef = useRef(0);
  const durationRef = useRef(0);
  const endedRef = useRef(false);
  const restoredRef = useRef(false);
  const progressCbRef = useRef(onProgress);
  const endedCbRef = useRef(onEnded);
  const volumeBeforeMute = useRef(1);
  progressCbRef.current = onProgress;
  endedCbRef.current = onEnded;

  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(() => {
    const raw = window.localStorage.getItem('cinova_volume');
    const saved = raw === null ? NaN : Number(raw);
    return Number.isFinite(saved) && saved > 0 && saved <= 1 ? saved : 1;
  });
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showControls, setShowControls] = useState(true);
  const [captions, setCaptions] = useState<number | 'off'>('off');
  const [captionsOpen, setCaptionsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [ended, setEnded] = useState(false);
  const [resumedFrom, setResumedFrom] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);

  const isHls = type === 'hls' || /\.m3u8(\?|$)/i.test(src);
  const menuOpen = captionsOpen || settingsOpen;

  useOnClickOutside(menusRef, () => { setCaptionsOpen(false); setSettingsOpen(false); }, menuOpen);

  const emit = useCallback((force = false, completed = false) => {
    const video = videoRef.current;
    if (!video || !progressCbRef.current) return;
    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : durationRef.current;
    const now = video.currentTime;
    if (!force && now - lastEmitRef.current < 5) return;
    if (completed) endedRef.current = true;
    lastEmitRef.current = endedRef.current ? 0 : now;
    progressCbRef.current(endedRef.current && completed ? dur : now, dur, completed);
  }, []);

  // Attach the stream (native MP4, native HLS on Safari, or hls.js elsewhere).
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let hls: Hls | null = null;
    setLoading(true);
    setError(null);
    setPlaying(false);
    setEnded(false);
    setShowControls(true);
    setCurrent(0);
    setDuration(0);
    currentRef.current = 0;
    durationRef.current = 0;
    endedRef.current = false;
    restoredRef.current = false;
    lastEmitRef.current = 0;
    setResumedFrom(0);

    if (isHls) {
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = src;
        video.load();
      } else if (Hls.isSupported()) {
        hls = new Hls({ enableWorker: true, backBufferLength: 60 });
        hls.loadSource(src);
        hls.attachMedia(video);
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal) return;
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls?.recoverMediaError();
            return;
          }
          setError('The stream could not be loaded. Check your connection and try again.');
          setLoading(false);
        });
      } else {
        setError('Your browser cannot play this HLS stream.');
        setLoading(false);
      }
    } else {
      video.src = src;
      video.load();
    }

    return () => {
      if (hls) {
        hls.destroy();
        hls = null;
      }
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [src, isHls, reloadKey]);

  // Keep volume, mute and playback speed in sync with the media element.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = muted;
    window.localStorage.setItem('cinova_volume', String(volume));
  }, [volume, muted]);

  useEffect(() => {
    const video = videoRef.current;
    if (video) video.playbackRate = speed;
  }, [speed, reloadKey]);

  // Subtitle track selection. Tracks are rendered as <track> children below.
  const applyCaptions = useCallback((selection: number | 'off') => {
    const video = videoRef.current;
    if (!video) return;
    const tracks = video.textTracks;
    for (let i = 0; i < tracks.length; i += 1) {
      tracks[i].mode = selection === i ? 'showing' : 'disabled';
    }
  }, []);

  useEffect(() => {
    applyCaptions(captions);
  }, [captions, applyCaptions, reloadKey]);

  // Fullscreen state.
  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // Pause playback and save the position when the tab is hidden or the player unmounts.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        videoRef.current?.pause();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (!endedRef.current) emit(true, false);
    };
  }, [emit]);

  const clearHideTimer = () => {
    if (hideTimer.current) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  };

  const pokeControls = useCallback(() => {
    setShowControls(true);
    clearHideTimer();
    const video = videoRef.current;
    if (video && !video.paused) {
      hideTimer.current = window.setTimeout(() => {
        if (!menusRef.current?.querySelector('[data-menu-open="true"]')) setShowControls(false);
      }, 2800);
    }
  }, []);

  useEffect(() => {
    if (playing && !menuOpen) pokeControls();
    else {
      clearHideTimer();
      setShowControls(true);
    }
    return clearHideTimer;
  }, [playing, menuOpen, pokeControls]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video || error) return;
    if (video.paused || video.ended) {
      if (video.ended || endedRef.current) {
        video.currentTime = 0;
        setCurrent(0);
        currentRef.current = 0;
        endedRef.current = false;
        setEnded(false);
      }
      video.play().catch((err: DOMException) => {
        if (err?.name !== 'AbortError') setLoading(false);
      });
    } else {
      video.pause();
    }
  }, [error]);

  const seekBy = useCallback((delta: number) => {
    const video = videoRef.current;
    if (!video) return;
    const limit = Number.isFinite(video.duration) ? video.duration : 0;
    const next = Math.max(0, Math.min(limit, video.currentTime + delta));
    video.currentTime = next;
    setCurrent(next);
    currentRef.current = next;
    if (endedRef.current && next < limit) {
      endedRef.current = false;
      setEnded(false);
    }
    pokeControls();
  }, [pokeControls]);

  const seekTo = (value: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = value;
    setCurrent(value);
    currentRef.current = value;
    if (endedRef.current && value < durationRef.current) {
      endedRef.current = false;
      setEnded(false);
    }
  };

  const toggleMute = () => {
    if (muted || volume === 0) {
      setMuted(false);
      setVolume(volumeBeforeMute.current || 0.8);
    } else {
      volumeBeforeMute.current = volume;
      setMuted(true);
    }
  };

  const changeVolume = (value: number) => {
    setVolume(Math.max(0, Math.min(1, value)));
    setMuted(value === 0);
    if (value > 0) volumeBeforeMute.current = value;
  };

  const toggleFullscreen = async () => {
    const container = containerRef.current;
    const video = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (container?.requestFullscreen) {
        await container.requestFullscreen();
      } else {
        video?.webkitEnterFullscreen?.();
      }
    } catch {
      // Ignore fullscreen refusal by the browser.
    }
  };

  // Media element event handlers.
  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    const dur = Number.isFinite(video.duration) ? video.duration : 0;
    durationRef.current = dur;
    setDuration(dur);
    if (!restoredRef.current) {
      restoredRef.current = true;
      if (initialTime > 5 && dur > 0 && initialTime < dur - 15) {
        video.currentTime = initialTime;
        setCurrent(initialTime);
        currentRef.current = initialTime;
        setResumedFrom(initialTime);
      }
    }
    applyCaptions(captions);
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
    const now = video.currentTime;
    setCurrent(now);
    currentRef.current = now;
    if (!video.paused && now - lastEmitRef.current >= 5) emit(true, false);
  };

  const handleEnded = () => {
    setPlaying(false);
    setEnded(true);
    setShowControls(true);
    emit(true, true);
    endedCbRef.current?.();
  };

  const handleVideoError = () => {
    const video = videoRef.current;
    if (!video || !video.error) return;
    // HLS fatal errors are reported by hls.js above.
    if (isHls) return;
    const messages: Record<number, string> = {
      2: 'The film stream could not be loaded. Check your connection and try again.',
      3: 'This film could not be decoded by your browser.',
      4: 'This film is not available from its source right now. Try again shortly.',
    };
    setError(messages[video.error.code] || 'Playback failed. Try again.');
    setLoading(false);
    setPlaying(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(target.tagName)) return;
    const key = event.key.toLowerCase();
    if (key === ' ' || key === 'k') { event.preventDefault(); togglePlay(); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); seekBy(10); }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); seekBy(-10); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); changeVolume((muted ? 0 : volume) + 0.05); pokeControls(); }
    else if (event.key === 'ArrowDown') { event.preventDefault(); changeVolume((muted ? 0 : volume) - 0.05); pokeControls(); }
    else if (key === 'm') { toggleMute(); pokeControls(); }
    else if (key === 'f') { toggleFullscreen(); }
    else if (key === 'c' && subtitles.length > 0) {
      setCaptions((value) => (value === 'off' ? 0 : 'off'));
      setCaptionsOpen(false);
    } else if (event.key === 'Escape') { setCaptionsOpen(false); setSettingsOpen(false); }
  };

  const pct = useMemo(() => (duration > 0 ? Math.min(100, Math.max(0, (current / duration) * 100)) : 0), [current, duration]);
  const displayError = !src ? 'No authorised video source is attached to this film yet.' : error;
  const effectiveVolume = muted ? 0 : volume;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseMove={pokeControls}
      onTouchStart={pokeControls}
      onClick={(event) => { if (event.target === containerRef.current || event.target === videoRef.current) containerRef.current?.focus(); }}
      className={cn(
        'group/player relative isolate flex items-center justify-center overflow-hidden bg-black outline-none select-none focus-visible:ring-2 focus-visible:ring-brand',
        fullscreen ? 'h-screen w-screen' : 'aspect-video w-full rounded-none sm:rounded-2xl',
      )}
      aria-label={`Video player: ${title}`}
    >
      <video
        key={`video-${reloadKey}`}
        ref={videoRef}
        poster={poster}
        playsInline
        preload="metadata"
        className="h-full w-full bg-black object-contain"
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
        onLoadedMetadata={handleLoadedMetadata}
        onCanPlay={() => setLoading(false)}
        onPlaying={() => { setLoading(false); setPlaying(true); setError(null); }}
        onPause={() => { setPlaying(false); setShowControls(true); emit(true, false); }}
        onWaiting={() => setLoading(true)}
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
        onError={handleVideoError}
        onProgress={() => undefined}
      >
        {subtitles.map((track, index) => (
          <track key={`${track.url}-${index}`} kind="subtitles" src={track.url} srcLang={track.lang} label={track.label} />
        ))}
      </video>

      {resumedFrom > 0 && !displayError && (
        <div className="pointer-events-none absolute left-3 top-16 z-20 animate-[fade-in_.3s_ease_both] rounded-lg border border-white/12 bg-black/75 px-3 py-2 text-xs font-semibold text-white backdrop-blur-md sm:left-5 sm:top-20">
          Resumed from <span className="text-brand-soft">{formatTime(resumedFrom)}</span>
        </div>
      )}

      {loading && !displayError && !ended && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/25" role="status" aria-label="Loading video">
          <span className="flex h-16 w-16 items-center justify-center rounded-full border border-white/12 bg-black/55 backdrop-blur-md">
            <Loader2 size={30} className="animate-spin text-white" aria-hidden="true" />
          </span>
        </div>
      )}

      {!playing && !loading && !displayError && !ended && (
        <button
          type="button"
          onClick={togglePlay}
          className="absolute left-1/2 top-1/2 z-20 flex h-[72px] w-[72px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-brand/95 text-white shadow-[0_18px_50px_-10px_rgba(229,9,36,0.95)] backdrop-blur-md transition hover:scale-105 hover:bg-brand-soft sm:h-20 sm:w-20"
          aria-label={`Play ${title}`}
        >
          <Play size={30} className="ml-1 fill-current" aria-hidden="true" />
        </button>
      )}

      {ended && !displayError && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-black/72 px-6 text-center backdrop-blur-sm">
          <p className="eyebrow text-brand-soft">The end</p>
          <p className="font-display max-w-xl text-3xl leading-none text-white sm:text-5xl">{title}</p>
          <button type="button" onClick={togglePlay} className="btn btn-primary btn-lg mt-2">
            <RotateCcw size={18} aria-hidden="true" /> Watch again
          </button>
        </div>
      )}

      {displayError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#0b0b0b]/96 px-5 py-10 backdrop-blur-sm" role="alert">
          <div className="max-w-md text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-brand/35 bg-brand/12 text-brand-soft">
              <AlertCircle size={26} aria-hidden="true" />
            </div>
            <h2 className="text-xl font-extrabold text-white">Playback unavailable</h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-400">{displayError}</p>
            {src && (
              <button type="button" onClick={() => setReloadKey((value) => value + 1)} className="btn btn-primary mt-5">
                <RotateCw size={16} aria-hidden="true" /> Try again
              </button>
            )}
          </div>
        </div>
      )}

      <div
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-black/85 via-black/35 to-transparent px-4 pb-12 pt-4 transition-opacity duration-300 sm:px-6 sm:pt-5',
          showControls ? 'opacity-100' : 'opacity-0',
        )}
      >
        <p className="text-[0.66rem] font-extrabold uppercase tracking-[0.2em] text-brand-soft">Now playing</p>
        <p className="mt-0.5 truncate text-sm font-bold text-white sm:text-base">{title}</p>
      </div>

      <div
        className={cn(
          'absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black via-black/80 to-transparent px-3 pb-3 pt-12 transition-all duration-300 sm:px-5 sm:pb-4',
          showControls ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0',
        )}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={Math.min(current, duration || 0)}
          onChange={(event) => seekTo(Number(event.target.value))}
          onPointerUp={() => emit(true, false)}
          onKeyUp={() => emit(true, false)}
          className="player-range mb-2.5 w-full"
          style={{ '--range': `${pct}%` } as CSSProperties}
          aria-label="Playback position"
          aria-valuetext={`${formatTime(current)} of ${formatTime(duration)}`}
          disabled={!duration}
        />

        <div className="flex items-center gap-1 sm:gap-2">
          <button type="button" onClick={togglePlay} className="flex h-10 w-10 items-center justify-center rounded-full text-white transition hover:bg-white/12" aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? <Pause size={22} className="fill-current" aria-hidden="true" /> : <Play size={22} className="ml-0.5 fill-current" aria-hidden="true" />}
          </button>
          <button type="button" onClick={() => seekBy(-10)} className="hidden h-10 w-10 items-center justify-center rounded-full text-white transition hover:bg-white/12 sm:flex" aria-label="Jump back 10 seconds">
            <RotateCcw size={19} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => seekBy(10)} className="hidden h-10 w-10 items-center justify-center rounded-full text-white transition hover:bg-white/12 sm:flex" aria-label="Jump forward 10 seconds">
            <RotateCw size={19} aria-hidden="true" />
          </button>
          <p className="ml-1 text-[0.72rem] font-semibold tabular-nums text-neutral-200 sm:ml-2 sm:text-xs" aria-live="off">
            {formatTime(current)} <span className="text-neutral-500">/</span> {formatTime(duration)}
          </p>

          <div className="ml-auto flex items-center gap-0.5 sm:gap-1" ref={menusRef}>
            <div className="relative">
              <button
                type="button"
                onClick={() => { setCaptionsOpen((value) => !value); setSettingsOpen(false); }}
                className={cn('flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-white/12', captions !== 'off' ? 'text-brand-soft' : 'text-white')}
                aria-label="Subtitles"
                aria-haspopup="menu"
                aria-expanded={captionsOpen}
              >
                <Captions size={21} aria-hidden="true" />
              </button>
              {captionsOpen && (
                <div className="absolute bottom-[calc(100%+10px)] right-0 w-56 overflow-hidden rounded-xl border border-white/12 bg-[#161616]/97 p-1.5 shadow-2xl backdrop-blur-xl" role="menu" aria-label="Subtitles" data-menu-open="true">
                  <p className="px-2.5 pb-1.5 pt-1 text-[0.65rem] font-bold uppercase tracking-wider text-neutral-500">Subtitles</p>
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={captions === 'off'}
                    onClick={() => { setCaptions('off'); setCaptionsOpen(false); }}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-neutral-200 transition hover:bg-white/8"
                  >
                    Off {captions === 'off' && <Check size={14} className="text-brand-soft" aria-hidden="true" />}
                  </button>
                  {subtitles.length === 0 && <p className="px-2.5 py-2 text-xs text-neutral-500">No subtitles for this film.</p>}
                  {subtitles.map((track, index) => (
                    <button
                      key={`${track.lang}-${index}`}
                      type="button"
                      role="menuitemradio"
                      aria-checked={captions === index}
                      onClick={() => { setCaptions(index); setCaptionsOpen(false); }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-neutral-200 transition hover:bg-white/8"
                    >
                      <span className="truncate">{track.label}</span>
                      {captions === index && <Check size={14} className="shrink-0 text-brand-soft" aria-hidden="true" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => { setSettingsOpen((value) => !value); setCaptionsOpen(false); pokeControls(); }}
                className="flex h-10 w-10 items-center justify-center rounded-full text-white transition hover:bg-white/12"
                aria-label="Playback settings"
                aria-haspopup="menu"
                aria-expanded={settingsOpen}
              >
                <Settings size={20} aria-hidden="true" />
              </button>
              {settingsOpen && (
                <div className="absolute bottom-[calc(100%+10px)] right-0 w-44 overflow-hidden rounded-xl border border-white/12 bg-[#161616]/97 p-1.5 shadow-2xl backdrop-blur-xl" role="menu" aria-label="Playback speed" data-menu-open="true">
                  <p className="px-2.5 pb-1.5 pt-1 text-[0.65rem] font-bold uppercase tracking-wider text-neutral-500">Playback speed</p>
                  {SPEEDS.map((value) => (
                    <button
                      key={value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={speed === value}
                      onClick={() => { setSpeed(value); setSettingsOpen(false); }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-neutral-200 transition hover:bg-white/8"
                    >
                      {value === 1 ? 'Normal' : `${value}×`}
                      {speed === value && <Check size={14} className="text-brand-soft" aria-hidden="true" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center">
              <button type="button" onClick={toggleMute} className="flex h-10 w-10 items-center justify-center rounded-full text-white transition hover:bg-white/12" aria-label={effectiveVolume === 0 ? 'Unmute' : 'Mute'}>
                {effectiveVolume === 0 ? <VolumeX size={21} aria-hidden="true" /> : effectiveVolume < 0.5 ? <Volume1 size={21} aria-hidden="true" /> : <Volume2 size={21} aria-hidden="true" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={effectiveVolume}
                onChange={(event) => changeVolume(Number(event.target.value))}
                className="player-range hidden w-20 sm:block"
                style={{ '--range': `${effectiveVolume * 100}%` } as CSSProperties}
                aria-label="Volume"
              />
            </div>

            <button type="button" onClick={toggleFullscreen} className="flex h-10 w-10 items-center justify-center rounded-full text-white transition hover:bg-white/12" aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}>
              {fullscreen ? <Minimize size={21} aria-hidden="true" /> : <Maximize size={21} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
