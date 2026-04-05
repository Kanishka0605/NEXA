"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const BAR_COUNT = 32;

function buildIdleBars(seed: number): number[] {
  return Array.from({ length: BAR_COUNT }, (_, index) => {
    const wave = Math.sin(seed / 20 + index / 3);
    return Math.max(0.08, 0.15 + wave * 0.05);
  });
}

export function useRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>(Array(BAR_COUNT).fill(0.1));
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const analyzerRef = useRef<AnalyserNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const frameRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const cleanupAudioGraph = useCallback(() => {
    if (frameRef.current) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }

    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    analyzerRef.current = null;

    if (audioContextRef.current) {
      void audioContextRef.current.close();
      audioContextRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (isRecording) return;

    let tick = 0;
    const idle = setInterval(() => {
      tick += 1;
      setLevels(buildIdleBars(tick));
    }, 90);

    return () => clearInterval(idle);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      cleanupAudioGraph();
    };
  }, [cleanupAudioGraph]);

  const startRecording = useCallback(async () => {
    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) {
        throw new Error("AudioContext is not supported in this browser.");
      }

      const audioContext = new AudioContextClass();
      audioContextRef.current = audioContext;

      const source = audioContext.createMediaStreamSource(stream);
      const analyzer = audioContext.createAnalyser();
      analyzer.fftSize = 256;
      source.connect(analyzer);
      analyzerRef.current = analyzer;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";

      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      recorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      const frequencies = new Uint8Array(analyzer.frequencyBinCount);

      const draw = () => {
        analyzer.getByteFrequencyData(frequencies);
        const chunkSize = Math.max(1, Math.floor(frequencies.length / BAR_COUNT));

        const next = Array.from({ length: BAR_COUNT }, (_, index) => {
          const start = index * chunkSize;
          const end = Math.min(frequencies.length, start + chunkSize);
          let sum = 0;

          for (let i = start; i < end; i += 1) {
            sum += frequencies[i];
          }

          const avg = sum / Math.max(1, end - start);
          return Math.max(0.06, avg / 255);
        });

        setLevels(next);
        frameRef.current = requestAnimationFrame(draw);
      };

      mediaRecorder.start();
      setElapsedSeconds(0);
      setIsRecording(true);
      draw();

      timerRef.current = setInterval(() => {
        setElapsedSeconds((current) => current + 1);
      }, 1000);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to start recording");
      cleanupAudioGraph();
      setIsRecording(false);
    }
  }, [cleanupAudioGraph]);

  const stopRecording = useCallback(async (): Promise<Blob | null> => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      cleanupAudioGraph();
      setIsRecording(false);
      return null;
    }

    return new Promise<Blob | null>((resolve) => {
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        cleanupAudioGraph();
        setIsRecording(false);
        setElapsedSeconds(0);
        resolve(blob.size > 0 ? blob : null);
      };

      recorder.stop();
    });
  }, [cleanupAudioGraph]);

  const elapsedLabel = useMemo(() => {
    const minutes = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
    const seconds = String(elapsedSeconds % 60).padStart(2, "0");
    return `${minutes}:${seconds}`;
  }, [elapsedSeconds]);

  return {
    isRecording,
    elapsedSeconds,
    elapsedLabel,
    levels,
    error,
    startRecording,
    stopRecording,
  };
}
