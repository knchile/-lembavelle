"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Pause, Play, RotateCcw, RotateCw, SkipBack, SkipForward } from "lucide-react";
import { BookCover } from "@/components/books/book-cover";
import { formatDuration } from "@/lib/audio-format";
import { cn } from "@/lib/utils";

type Track = { id: string; title: string; durationSeconds: number | null };
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

/** Audiobook player: chapters, speed, skip, and it picks up where you stopped on this device. */
export function AudioPlayer({ bookId, title, author, coverUrl, tracks }: { bookId: string; title: string; author: string; coverUrl: string | null; tracks: Track[] }) {
  const audio = useRef<HTMLAudioElement>(null);
  const resumeAt = useRef(0);
  const wantsPlay = useRef(false);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(tracks[0]?.durationSeconds ?? 0);
  const [speed, setSpeed] = useState(1);
  const storageKey = `lv-audio-${bookId}`;
  const track = tracks[index];

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as { id: string; time: number; speed?: number } | null;
      if (!saved) return;
      if (saved.speed && SPEEDS.includes(saved.speed)) setSpeed(saved.speed);
      const i = tracks.findIndex((t) => t.id === saved.id);
      if (i < 0) return;
      resumeAt.current = saved.time;
      setTime(saved.time);
      setIndex(i);
      setLength(tracks[i].durationSeconds ?? 0);
    } catch {
      // No saved place (or storage is blocked): start from the beginning.
    }
  }, [storageKey, tracks]);

  const save = useCallback(
    (at: number, rate: number) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify({ id: track.id, time: at, speed: rate }));
      } catch {
        // Storage blocked: listening still works, it just won't resume.
      }
    },
    [storageKey, track.id],
  );

  const play = useCallback(() => {
    wantsPlay.current = true;
    setError(false);
    audio.current?.play().catch((e: Error) => {
      if (e.name !== "AbortError") wantsPlay.current = false;
    });
  }, []);
  const pause = useCallback(() => {
    wantsPlay.current = false;
    audio.current?.pause();
  }, []);

  const goTo = useCallback(
    (i: number, autoplay = true) => {
      if (i < 0 || i >= tracks.length) return;
      resumeAt.current = 0;
      wantsPlay.current = autoplay;
      setError(false);
      setTime(0);
      setLength(tracks[i].durationSeconds ?? 0);
      setIndex(i);
      if (i === index && audio.current) {
        audio.current.currentTime = 0;
        if (autoplay) play();
      }
    },
    [index, play, tracks],
  );

  const skip = useCallback((by: number) => {
    const a = audio.current;
    if (a) a.currentTime = Math.max(0, Math.min((a.duration || Infinity) - 0.5, a.currentTime + by));
  }, []);

  // Lock-screen and headset controls.
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: author,
      album: title,
      artwork: coverUrl ? [{ src: new URL(coverUrl, window.location.href).href }] : [],
    });
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", play],
      ["pause", pause],
      ["seekbackward", () => skip(-15)],
      ["seekforward", () => skip(30)],
      ["previoustrack", () => goTo(index - 1)],
      ["nexttrack", () => goTo(index + 1)],
    ];
    for (const [name, fn] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(name, fn);
      } catch {
        // Action not supported by this browser.
      }
    }
  }, [track, title, author, coverUrl, index, goTo, skip, play, pause]);

  const round = "flex items-center justify-center rounded-full transition-colors hover:bg-ivory/10 disabled:opacity-30";
  return (
    <div className="min-h-dvh bg-forest text-ivory">
      <audio
        ref={audio}
        src={`/api/audio/${track.id}`}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const a = e.currentTarget;
          a.playbackRate = speed;
          if (Number.isFinite(a.duration)) setLength(a.duration);
          if (resumeAt.current > 0) a.currentTime = resumeAt.current;
          resumeAt.current = 0;
          if (wantsPlay.current) play();
        }}
        onPlay={() => setPlaying(true)}
        onPause={(e) => {
          setPlaying(false);
          save(e.currentTarget.currentTime, speed);
        }}
        onWaiting={() => setLoading(true)}
        onPlaying={() => setLoading(false)}
        onCanPlay={() => setLoading(false)}
        onError={() => {
          setLoading(false);
          setPlaying(false);
          setError(true);
        }}
        onTimeUpdate={(e) => {
          const at = e.currentTarget.currentTime;
          if (resumeAt.current > 0) return;
          if (Math.floor(at / 5) !== Math.floor(time / 5)) save(at, speed);
          setTime(at);
        }}
        onEnded={() => (index < tracks.length - 1 ? goTo(index + 1) : setPlaying(false))}
      />
      <div className="mx-auto max-w-5xl px-5 pb-16 pt-5">
        <Link href="/library" className="inline-flex items-center gap-2 py-2 text-sm text-ivory/80 hover:text-ivory">
          <ArrowLeft size={16} /> My library
        </Link>
        <div className="mt-6 grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-16">
          <div className="text-center">
            <div className="mx-auto w-48 md:w-64">
              <BookCover title={title} author={author} coverUrl={coverUrl} priority sizes="256px" />
            </div>
            <p className="mt-8 font-display text-2xl leading-snug">{track.title}</p>
            <p className="mt-1 text-sm text-ivory/70">
              {title} · {author}
            </p>
            <input
              type="range"
              aria-label="Position in chapter"
              aria-valuetext={`${formatDuration(time)} of ${formatDuration(length)}`}
              min={0}
              max={Math.max(1, Math.floor(length))}
              value={Math.min(Math.floor(time), Math.max(1, Math.floor(length)))}
              onChange={(e) => {
                const at = Number(e.target.value);
                setTime(at);
                if (audio.current && audio.current.readyState > 0) audio.current.currentTime = at;
                else resumeAt.current = at;
              }}
              className="mt-6 h-6 w-full cursor-pointer accent-ivory"
            />
            <div className="flex justify-between text-xs tabular-nums text-ivory/70">
              <span>{formatDuration(time)}</span>
              <span>{formatDuration(length)}</span>
            </div>
            <div className="mt-4 flex items-center justify-center gap-2 sm:gap-4">
              <button type="button" className={cn(round, "size-11")} aria-label="Previous chapter" disabled={index === 0} onClick={() => goTo(index - 1)}>
                <SkipBack size={20} />
              </button>
              <button type="button" className={cn(round, "relative size-12")} aria-label="Back 15 seconds" onClick={() => skip(-15)}>
                <RotateCcw size={32} strokeWidth={1.4} />
                <span className="absolute text-[10px] font-semibold">15</span>
              </button>
              <button
                type="button"
                className="flex size-16 items-center justify-center rounded-full bg-ivory text-forest transition-colors hover:bg-white"
                aria-label={playing ? "Pause" : "Play"}
                onClick={() => (playing ? pause() : play())}
              >
                {loading && playing ? <Loader2 size={26} className="animate-spin" /> : playing ? <Pause size={26} /> : <Play size={26} className="ml-1" />}
              </button>
              <button type="button" className={cn(round, "relative size-12")} aria-label="Forward 30 seconds" onClick={() => skip(30)}>
                <RotateCw size={32} strokeWidth={1.4} />
                <span className="absolute text-[10px] font-semibold">30</span>
              </button>
              <button type="button" className={cn(round, "size-11")} aria-label="Next chapter" disabled={index === tracks.length - 1} onClick={() => goTo(index + 1)}>
                <SkipForward size={20} />
              </button>
            </div>
            <div className="mt-6 flex justify-center gap-1" role="group" aria-label="Speed">
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={s === speed}
                  className={cn("h-10 min-w-12 rounded-full px-2 text-sm", s === speed ? "bg-ivory text-forest" : "text-ivory/80 hover:bg-ivory/10")}
                  onClick={() => {
                    setSpeed(s);
                    if (audio.current) audio.current.playbackRate = s;
                    save(time, s);
                  }}
                >
                  {s}×
                </button>
              ))}
            </div>
            {error && (
              <p role="alert" className="mt-5 text-sm">
                This chapter didn&apos;t load. Check your connection, then{" "}
                <button
                  type="button"
                  className="underline"
                  onClick={() => {
                    resumeAt.current = time;
                    audio.current?.load();
                    play();
                  }}
                >
                  try again
                </button>
                .
              </p>
            )}
          </div>
          <div>
            <h2 className="mb-3 font-display text-2xl">Chapters</h2>
            <ol className="border-t border-ivory/15">
              {tracks.map((t, i) => (
                <li key={t.id} className="border-b border-ivory/15">
                  <button
                    type="button"
                    aria-current={i === index ? "true" : undefined}
                    onClick={() => goTo(i)}
                    className={cn("flex w-full items-baseline justify-between gap-4 px-2 py-3.5 text-left text-sm hover:bg-ivory/5", i === index && "bg-ivory/10 font-medium")}
                  >
                    <span>{t.title}</span>
                    {t.durationSeconds !== null && <span className="shrink-0 text-xs tabular-nums text-ivory/70">{formatDuration(t.durationSeconds)}</span>}
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
