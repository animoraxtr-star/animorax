import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatDuration } from '@/lib/formatters';

function IconPlay() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function IconPause() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="M7 5h4v14H7zm6 0h4v14h-4z" />
    </svg>
  );
}

function IconVolume({ muted }) {
  if (muted) {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d="M16.5 12 22 6.5 20.5 5 15 10.5 9.5 5 8 6.5 13.5 12 8 17.5 9.5 19 15 13.5 20.5 19 22 17.5z" />
        <path d="M3 10v4h4l5 5V5L7 10z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="M3 10v4h4l5 5V5L7 10z" />
      <path d="M14 3.2v2.1c2.9.9 5 3.6 5 6.7s-2.1 5.8-5 6.7v2.1c4-.9 7-4.5 7-8.8s-3-7.9-7-8.8z" />
    </svg>
  );
}

function IconSettings() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="m19.1 12.9.9-.7-.9-.7c.1-.4.1-.8.1-1.2s0-.8-.1-1.2l.9-.7-1.8-3.1-1.1.4c-.6-.5-1.3-.9-2.1-1.2L13 2h-2l-.3 1.8c-.8.3-1.5.7-2.1 1.2l-1.1-.4-1.8 3.1.9.7c-.1.4-.1.8-.1 1.2s0 .8.1 1.2l-.9.7 1.8 3.1 1.1-.4c.6.5 1.3.9 2.1 1.2L11 22h2l.3-1.8c.8-.3 1.5-.7 2.1-1.2l1.1.4 1.8-3.1zm-7.1 2.1a3 3 0 1 1 0-6 3 3 0 0 1 0 6z" />
    </svg>
  );
}

function IconFullscreen() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="M7 14H5v5h5v-2H7zm0-4h2V7h3V5H5v5zm10 7h-3v2h5v-5h-2zm0-12v2h-3v2h5V5z" />
    </svg>
  );
}

function toSeconds(value) {
  const [h, m, s] = String(value || '0:0:0').split(':');
  const [sec, ms = '0'] = String(s || '0').split(',');
  return Number(h) * 3600 + Number(m) * 60 + Number(sec) + Number(ms) / 1000;
}

const SUBTITLE_AFTER_SPEECH_HOLD_SECONDS = 0.5;

function parseSrt(content) {
  const blocks = String(content || '')
    .replace(/\r/g, '')
    .split('\n\n')
    .map((block) => block.trim())
    .filter(Boolean);

  const cues = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((line) => line.trim());
    const timelineLine = lines.find((line) => line.includes('-->'));

    if (!timelineLine) {
      continue;
    }

    const [startText, endText] = timelineLine.split('-->').map((value) => value.trim());
    const textLines = lines.slice(lines.indexOf(timelineLine) + 1).filter(Boolean);

    if (!textLines.length) {
      continue;
    }

    cues.push({
      start: toSeconds(startText),
      end: toSeconds(endText),
      text: textLines.join('\n'),
    });
  }

  return cues.map((cue, index) => {
    const nextCue = cues[index + 1];
    const extendedEnd = cue.end + SUBTITLE_AFTER_SPEECH_HOLD_SECONDS;
    const nextCueStart = nextCue ? nextCue.start - 0.03 : Number.POSITIVE_INFINITY;
    const finalEnd = Math.max(cue.start + 0.12, Math.min(extendedEnd, nextCueStart));

    return {
      ...cue,
      end: finalEnd,
    };
  });
}

function normalizeTrackList(list = []) {
  const source = Array.isArray(list) ? list : [];
  const map = new Map();

  for (const item of source) {
    const language = String(item?.language || '').trim();
    const file = String(item?.file || '').trim();
    if (!language || !file) {
      continue;
    }

    const key = language.toLowerCase();
    if (!map.has(key)) {
      map.set(key, { language, file });
    }
  }

  return Array.from(map.values());
}

export default function VideoPlayer({
  src,
  poster,
  title,
  subtitleTracks = [],
  dubTracks = [],
  onComplete = null,
}) {
  const videoRef = useRef(null);
  const dubAudioRef = useRef(null);
  const containerRef = useRef(null);
  const settingsRef = useRef(null);
  const hideTimerRef = useRef(null);
  const isPlayingRef = useRef(false);
  const hoveringControlsRef = useRef(false);
  const completionSentRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(100);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [selectedSubtitle, setSelectedSubtitle] = useState('off');
  const [selectedDub, setSelectedDub] = useState('orijinal');
  const [subtitleCues, setSubtitleCues] = useState([]);
  const [subtitleText, setSubtitleText] = useState('');
  const [subtitleError, setSubtitleError] = useState('');
  const [dubError, setDubError] = useState('');
  const [controlsVisible, setControlsVisible] = useState(true);
  const [hoveringControls, setHoveringControls] = useState(false);
  const [isPointerInPlayer, setIsPointerInPlayer] = useState(false);

  const subtitles = useMemo(() => normalizeTrackList(subtitleTracks), [subtitleTracks]);
  const dubs = useMemo(() => normalizeTrackList(dubTracks), [dubTracks]);

  const subtitleOptions = useMemo(
    () => [{ value: 'off', label: 'Kapali' }, ...subtitles.map((item) => ({ value: item.language, label: item.language }))],
    [subtitles],
  );

  const dubOptions = useMemo(
    () => [{ value: 'orijinal', label: 'Orijinal' }, ...dubs.map((item) => ({ value: item.language, label: item.language }))],
    [dubs],
  );

  const activeDub = useMemo(() => {
    if (selectedDub === 'orijinal') {
      return null;
    }
    return dubs.find((item) => item.language.toLowerCase() === selectedDub.toLowerCase()) || null;
  }, [dubs, selectedDub]);

  const progressLabel = useMemo(
    () => `${formatDuration(currentTime)} / ${formatDuration(duration)}`,
    [currentTime, duration],
  );

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHideControls = useCallback(() => {
    clearHideTimer();

    if (!isPlayingRef.current || hoveringControlsRef.current) {
      return;
    }

    hideTimerRef.current = setTimeout(() => {
      if (!hoveringControlsRef.current && isPlayingRef.current) {
        setControlsVisible(false);
        setShowSettings(false);
      }
    }, 3000);
  }, [clearHideTimer]);

  const registerPlayerActivity = useCallback(() => {
    setControlsVisible(true);
    scheduleHideControls();
  }, [scheduleHideControls]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
    if (!isPlaying) {
      setControlsVisible(true);
      clearHideTimer();
      return;
    }
    scheduleHideControls();
  }, [clearHideTimer, isPlaying, scheduleHideControls]);

  useEffect(() => {
    hoveringControlsRef.current = hoveringControls;
    if (hoveringControls) {
      setControlsVisible(true);
      clearHideTimer();
      return;
    }
    scheduleHideControls();
  }, [clearHideTimer, hoveringControls, scheduleHideControls]);

  useEffect(() => () => clearHideTimer(), [clearHideTimer]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return undefined;
    }

    const onLoaded = () => {
      setDuration(video.duration || 0);
      setProgress(0);
      setCurrentTime(0);
    };

    const onTimeUpdate = () => {
      const now = video.currentTime || 0;
      setCurrentTime(now);
      setProgress(video.duration ? (now / video.duration) * 100 : 0);

      if (subtitleCues.length) {
        const cue = subtitleCues.find((item) => now >= item.start && now <= item.end);
        setSubtitleText(cue ? cue.text : '');
      } else {
        setSubtitleText('');
      }

      const dubAudio = dubAudioRef.current;
      if (activeDub && dubAudio && Math.abs(dubAudio.currentTime - now) > 0.35) {
        dubAudio.currentTime = now;
      }
    };

    const onPause = () => {
      setIsPlaying(false);
      if (dubAudioRef.current) {
        dubAudioRef.current.pause();
      }
    };

    const onPlay = async () => {
      setIsPlaying(true);
      if (activeDub && dubAudioRef.current) {
        try {
          dubAudioRef.current.currentTime = video.currentTime || 0;
          dubAudioRef.current.playbackRate = video.playbackRate;
          await dubAudioRef.current.play();
          setDubError('');
        } catch (error) {
          setDubError('Dublaj sesi oynatilamadi.');
        }
      }
    };

    const onSeeked = () => {
      if (activeDub && dubAudioRef.current) {
        dubAudioRef.current.currentTime = video.currentTime || 0;
      }
    };

    const onRateChange = () => {
      if (dubAudioRef.current) {
        dubAudioRef.current.playbackRate = video.playbackRate;
      }
    };

    video.addEventListener('loadedmetadata', onLoaded);
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('pause', onPause);
    video.addEventListener('play', onPlay);
    video.addEventListener('seeked', onSeeked);
    video.addEventListener('ratechange', onRateChange);

    return () => {
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('ratechange', onRateChange);
    };
  }, [subtitleCues, activeDub]);

  useEffect(() => {
    const onClickOutside = (event) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target)) {
        setShowSettings(false);
      }
    };

    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    setSelectedSubtitle('off');
    setSelectedDub('orijinal');
    setSubtitleText('');
    setSubtitleCues([]);
    setSubtitleError('');
    setDubError('');
    completionSentRef.current = false;
  }, [src]);

  useEffect(() => {
    const video = videoRef.current;
    const dubAudio = dubAudioRef.current;
    if (!video || !dubAudio) {
      return;
    }

    if (activeDub) {
      const encodedFile = encodeURIComponent(activeDub.file);
      dubAudio.src = `/dubs/${encodedFile}`;
      dubAudio.load();
      dubAudio.currentTime = video.currentTime || 0;
      dubAudio.playbackRate = video.playbackRate;

      if (!video.paused) {
        dubAudio
          .play()
          .then(() => setDubError(''))
          .catch(() => setDubError('Dublaj sesi oynatilamadi.'));
      }

      // Dublaj secildiginde orijinal video sesi tamamen kapanir.
      video.muted = true;
    } else {
      dubAudio.pause();
      dubAudio.removeAttribute('src');
      dubAudio.load();
      video.muted = isMuted;
      setDubError('');
    }
  }, [activeDub, isMuted]);

  useEffect(() => {
    const video = videoRef.current;
    const dubAudio = dubAudioRef.current;

    if (!video) {
      return;
    }

    const normalizedVolume = Math.max(0, Math.min(100, volume)) / 100;

    if (activeDub) {
      video.muted = true;
      if (dubAudio) {
        dubAudio.volume = normalizedVolume;
        dubAudio.muted = isMuted;
      }
    } else {
      video.volume = normalizedVolume;
      video.muted = isMuted;
      if (dubAudio) {
        dubAudio.muted = true;
      }
    }
  }, [volume, isMuted, activeDub]);

  useEffect(() => {
    let isCancelled = false;

    async function loadSubtitle() {
      if (selectedSubtitle === 'off') {
        setSubtitleCues([]);
        setSubtitleText('');
        setSubtitleError('');
        return;
      }

      const selected = subtitles.find(
        (item) => item.language.toLowerCase() === selectedSubtitle.toLowerCase(),
      );

      if (!selected) {
        setSubtitleCues([]);
        setSubtitleError('Altyazi kaydi bulunamadi.');
        return;
      }

      try {
        const response = await fetch(`/subtitle/${encodeURIComponent(selected.file)}`);
        if (!response.ok) {
          throw new Error('Altyazi dosyasi bulunamadi.');
        }

        const text = await response.text();
        if (isCancelled) {
          return;
        }

        setSubtitleCues(parseSrt(text));
        setSubtitleError('');
      } catch (error) {
        if (!isCancelled) {
          setSubtitleCues([]);
          setSubtitleError('Altyazi dosyasi yuklenemedi.');
        }
      }
    }

    loadSubtitle();

    return () => {
      isCancelled = true;
    };
  }, [selectedSubtitle, subtitles]);

  const seekBy = (deltaSeconds) => {
    const video = videoRef.current;
    if (!video) {
      return;
    }

    const maxDuration = Number.isFinite(video.duration) ? video.duration : duration;
    const nextTime = Math.max(0, Math.min(maxDuration || 0, (video.currentTime || 0) + deltaSeconds));
    video.currentTime = nextTime;
    setCurrentTime(nextTime);
    setProgress(maxDuration ? (nextTime / maxDuration) * 100 : 0);
    registerPlayerActivity();
  };

  useEffect(() => {
    const onKeyDown = async (event) => {
      const target = event.target;
      const tagName = String(target?.tagName || '').toUpperCase();
      const isTypingArea =
        ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tagName) || Boolean(target?.isContentEditable);

      if (isTypingArea) {
        return;
      }

      const video = videoRef.current;
      if (!video) {
        return;
      }

      if (event.code === 'Space') {
        event.preventDefault();
        if (video.paused) {
          await video.play();
        } else {
          video.pause();
        }
        setControlsVisible(true);
        return;
      }

      if (event.code === 'ArrowRight') {
        event.preventDefault();
        const maxDuration = Number.isFinite(video.duration) ? video.duration : duration;
        const nextTime = Math.max(0, Math.min(maxDuration || 0, (video.currentTime || 0) + 5));
        video.currentTime = nextTime;
        setCurrentTime(nextTime);
        setProgress(maxDuration ? (nextTime / maxDuration) * 100 : 0);
        setControlsVisible(true);
        return;
      }

      if (event.code === 'ArrowLeft') {
        event.preventDefault();
        const maxDuration = Number.isFinite(video.duration) ? video.duration : duration;
        const nextTime = Math.max(0, Math.min(maxDuration || 0, (video.currentTime || 0) - 5));
        video.currentTime = nextTime;
        setCurrentTime(nextTime);
        setProgress(maxDuration ? (nextTime / maxDuration) * 100 : 0);
        setControlsVisible(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [duration]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || typeof onComplete !== 'function') {
      return undefined;
    }

    const onEnded = async () => {
      if (completionSentRef.current) {
        return;
      }

      completionSentRef.current = true;
      try {
        await onComplete();
      } catch (error) {
        completionSentRef.current = false;
      }
    };

    video.addEventListener('ended', onEnded);
    return () => {
      video.removeEventListener('ended', onEnded);
    };
  }, [onComplete]);

  const togglePlay = async () => {
    const video = videoRef.current;
    if (!video) {
      return;
    }

    if (video.paused) {
      await video.play();
      registerPlayerActivity();
      return;
    }

    video.pause();
    registerPlayerActivity();
  };

  const handleSeek = (event) => {
    const video = videoRef.current;
    const nextProgress = Number(event.target.value);
    if (!video || !duration) {
      return;
    }
    video.currentTime = (nextProgress / 100) * duration;
    setProgress(nextProgress);
    registerPlayerActivity();
  };

  const toggleMute = () => {
    setIsMuted((current) => !current);
    registerPlayerActivity();
  };

  const handleVolumeChange = (event) => {
    const nextVolume = Number(event.target.value);
    setVolume(nextVolume);
    if (nextVolume === 0) {
      setIsMuted(true);
    } else if (isMuted) {
      setIsMuted(false);
    }
    registerPlayerActivity();
  };

  const toggleFullscreen = async () => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    if (document.fullscreenElement) {
      await document.exitFullscreen();
      registerPlayerActivity();
      return;
    }

    await container.requestFullscreen();
    registerPlayerActivity();
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={registerPlayerActivity}
      onClick={registerPlayerActivity}
      className="overflow-hidden rounded-[1.2rem] border border-white/10 bg-black shadow-2xl shadow-black/40"
    >
      <div
        onMouseEnter={() => setIsPointerInPlayer(true)}
        onMouseLeave={() => setIsPointerInPlayer(false)}
        className={`relative aspect-video bg-black ${!controlsVisible && isPointerInPlayer ? 'cursor-none' : ''}`}
      >
        <video ref={videoRef} className="h-full w-full" poster={poster} preload="metadata" src={src} />
        <audio ref={dubAudioRef} preload="auto" />

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20" />

        {selectedSubtitle !== 'off' && subtitleText ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-16 z-20 flex justify-center px-3 sm:bottom-20 sm:px-4">
            <p className="max-w-4xl rounded-lg bg-black/80 px-3 py-2 text-center text-sm leading-6 text-white whitespace-pre-line sm:px-4 sm:py-2.5 sm:text-base sm:leading-7">
              {subtitleText}
            </p>
          </div>
        ) : null}

        <div
          onMouseEnter={() => setHoveringControls(true)}
          onMouseLeave={() => setHoveringControls(false)}
          className={`absolute inset-x-0 bottom-0 z-30 p-2 transition-all duration-300 sm:p-4 ${
            controlsVisible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0'
          }`}
        >
          <div className="rounded-xl bg-black/65 px-2 py-2 backdrop-blur-sm sm:px-3">
            <input
              type="range"
              min="0"
              max="100"
              step="0.1"
              value={progress}
              onChange={handleSeek}
              className="player-slider h-1.5 w-full cursor-pointer"
              aria-label="Video ilerleme cubugu"
            />

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-white sm:gap-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-white/10 text-sm transition hover:bg-white/20"
                  aria-label={isPlaying ? 'Duraklat' : 'Oynat'}
                >
                  {isPlaying ? <IconPause /> : <IconPlay />}
                </button>

                <button
                  type="button"
                  onClick={() => seekBy(-5)}
                  className="rounded-full border border-white/25 bg-white/10 px-2 py-1 text-[10px] font-semibold text-white transition hover:bg-white/20 sm:px-2.5"
                  aria-label="5 saniye geri sar"
                >
                  -5
                </button>

                <button
                  type="button"
                  onClick={() => seekBy(5)}
                  className="rounded-full border border-white/25 bg-white/10 px-2 py-1 text-[10px] font-semibold text-white transition hover:bg-white/20 sm:px-2.5"
                  aria-label="5 saniye ileri sar"
                >
                  +5
                </button>

                <button
                  type="button"
                  onClick={toggleMute}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-white/10 text-sm transition hover:bg-white/20"
                  aria-label={isMuted ? 'Sesi ac' : 'Sesi kapat'}
                >
                  <IconVolume muted={isMuted} />
                </button>

                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={volume}
                  onChange={handleVolumeChange}
                  className="player-slider hidden h-1.5 w-24 cursor-pointer sm:block"
                  aria-label="Ses seviyesi"
                />

                <span className="basis-full text-[11px] text-zinc-200 sm:basis-auto sm:text-xs">{progressLabel}</span>
              </div>

              <div ref={settingsRef} className="relative flex items-center gap-2">
                {showSettings ? (
                  <div className="absolute bottom-11 right-0 z-40 w-56 rounded-xl border border-white/15 bg-zinc-900/95 p-3 text-xs text-zinc-200 shadow-2xl sm:w-64">
                    <p className="mb-2 font-semibold text-white">Ayarlar</p>

                    <label className="mb-3 block space-y-1">
                      <span className="text-zinc-300">Altyazi</span>
                      <select
                        value={selectedSubtitle}
                        onChange={(event) => {
                          setSelectedSubtitle(event.target.value);
                          registerPlayerActivity();
                        }}
                        className="w-full rounded-lg border border-white/15 bg-zinc-950 px-2 py-2 text-xs text-white outline-none"
                      >
                        {subtitleOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="text-zinc-300">Dublaj</span>
                      <select
                        value={selectedDub}
                        onChange={(event) => {
                          setSelectedDub(event.target.value);
                          registerPlayerActivity();
                        }}
                        className="w-full rounded-lg border border-white/15 bg-zinc-950 px-2 py-2 text-xs text-white outline-none"
                      >
                        {dubOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={() => {
                    setShowSettings((value) => !value);
                    registerPlayerActivity();
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-white/25 bg-white/10 text-sm transition hover:bg-white/20"
                  aria-label="Ayarlar"
                >
                  <IconSettings />
                </button>

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-white/25 bg-white/10 text-sm transition hover:bg-white/20"
                  aria-label="Tam ekran"
                >
                  <IconFullscreen />
                </button>
              </div>
            </div>

            {subtitleError ? <p className="mt-2 text-[11px] text-amber-200">{subtitleError}</p> : null}
            {dubError ? <p className="mt-2 text-[11px] text-amber-200">{dubError}</p> : null}
          </div>
        </div>
      </div>

      <div className="border-t border-white/10 px-3 py-2 text-[11px] text-zinc-400 sm:px-5 sm:text-xs">
        Simdi oynatiliyor: <span className="font-semibold text-white">{title}</span>
      </div>
    </div>
  );
}
