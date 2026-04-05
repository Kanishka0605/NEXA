"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { synthesizeSpeech } from "@/lib/api_tts";

export function useTTS() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);

  useEffect(() => {
    return () => {
      if (sourceRef.current) {
        sourceRef.current.stop();
        sourceRef.current.disconnect();
      }
      if (audioContextRef.current && audioContextRef.current.state !== "closed") {
        void audioContextRef.current.close();
      }
    };
  }, []);

  const playTTS = useCallback(async (text: string, languageCode: string = "en-IN") => {
    if (!text.trim()) return;

    try {
      setIsSynthesizing(true);
      setError(null);
      
      const audioBlob = await synthesizeSpeech(text, languageCode);
      const arrayBuffer = await audioBlob.arrayBuffer();

      // Initialize AudioContext if not already done (must happen after user interaction)
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!audioContextRef.current || audioContextRef.current.state === "closed") {
        audioContextRef.current = new AudioContextClass();
      }

      if (sourceRef.current) {
        sourceRef.current.stop();
        sourceRef.current.disconnect();
      }

      const audioBuffer = await audioContextRef.current.decodeAudioData(arrayBuffer);
      const source = audioContextRef.current.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContextRef.current.destination);

      source.onended = () => setIsPlaying(false);
      sourceRef.current = source;
      
      source.start();
      setIsPlaying(true);
    } catch (err: any) {
      console.error("TTS failed:", err);
      setError(err?.message || "Failed to generate text-to-speech");
      setIsPlaying(false);
    } finally {
      setIsSynthesizing(false);
    }
  }, []);

  const stopTTS = useCallback(() => {
    if (sourceRef.current) {
      sourceRef.current.stop();
      sourceRef.current.disconnect();
      sourceRef.current = null;
      setIsPlaying(false);
    }
  }, []);

  return { playTTS, stopTTS, isPlaying, isSynthesizing, error };
}
