"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Volume2, VolumeX } from "lucide-react";

export default function BGMPlayer({ color }: { color?: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const audio = new Audio("/bgm.mp3");
    audio.loop = true;
    audio.volume = 0.25;
    audioRef.current = audio;
    return () => {
      audio.pause();
      audioRef.current = null;
    };
  }, []);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
    } else {
      audio.play().catch(() => {});
    }
    setPlaying(!playing);
  }, [playing]);

  if (!mounted) return null;

  return (
    <button
      type="button"
      onClick={toggle}
      className="p-1.5 rounded-md transition-opacity duration-150 hover:opacity-100 opacity-85 relative cursor-pointer"
      style={{ color: playing ? "var(--color-accent)" : color }}
      aria-label={playing ? "Pause ambient audio" : "Play ambient audio"}
      title={playing ? "Pause BGM" : "Play BGM"}
    >
      {playing ? <Volume2 size={15} strokeWidth={1.75} /> : <VolumeX size={15} strokeWidth={1.75} />}
    </button>
  );
}
