"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

// Speech is turned into text by the browser. TypeScript doesn't know this part
// of it yet.
type Guess = { transcript: string };
type Heard = ArrayLike<Guess> & { isFinal: boolean };
type Recognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: { results: ArrayLike<Heard> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type SpeechWindow = {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

export const VOICE_LANGUAGES = [
  { code: "en-IN", label: "English" },
  { code: "ml-IN", label: "മലയാളം" },
] as const;

const ERRORS: Record<string, string> = {
  "not-allowed": "Allow the microphone in your browser, then try again.",
  "service-not-allowed": "This browser doesn't allow speech. Use Chrome or Edge.",
  "language-not-supported": "This browser doesn't know this language. Use Chrome.",
  "audio-capture": "No microphone was found.",
  "no-speech": "Nothing was heard. Try again, closer to the microphone.",
  network: "Speech needs an internet connection.",
};

/** Listens to one question. `onHeard` gets every guess, best first. */
export function useVoice(onHeard: (guesses: string[]) => void) {
  const recognition = useRef<Recognition | null>(null);
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState("");

  useEffect(
    () => () => {
      recognition.current?.abort();
      window.speechSynthesis?.cancel();
    },
    [],
  );

  function listen(language: string) {
    const { SpeechRecognition, webkitSpeechRecognition } =
      window as unknown as SpeechWindow;
    const Speech = SpeechRecognition ?? webkitSpeechRecognition;
    if (!Speech) {
      toast.error("This browser can't listen. Use Chrome or Edge.");
      return;
    }
    // Or it would hear its own answer.
    window.speechSynthesis?.cancel();
    const current = new Speech();
    recognition.current = current;
    current.lang = language;
    current.interimResults = true;
    current.maxAlternatives = 4;
    let guesses: string[] = [];
    current.onresult = ({ results }) => {
      const heard = Array.from(results);
      setPartial(heard.map((part) => part[0].transcript).join(""));
      if (!heard.every((part) => part.isFinal)) return;
      const count = Math.max(...heard.map((part) => part.length));
      guesses = Array.from({ length: count }, (_, index) =>
        heard
          .map((part) => (part[index] ?? part[0]).transcript)
          .join("")
          .trim(),
      );
    };
    current.onerror = ({ error }) => {
      if (error !== "aborted") {
        toast.error(ERRORS[error] ?? "Couldn't listen. Try again.");
      }
    };
    current.onend = () => {
      recognition.current = null;
      setListening(false);
      setPartial("");
      const heard = [...new Set(guesses)].filter(Boolean);
      if (heard.length > 0) onHeard(heard);
    };
    try {
      current.start();
      setListening(true);
    } catch {
      toast.error("Couldn't listen. Try again.");
    }
  }

  return { listening, partial, listen, stop: () => recognition.current?.stop() };
}

/** Reads an answer aloud, if this device has an English voice. */
export function speak(text: string) {
  const speech = window.speechSynthesis;
  if (!speech) return;
  speech.cancel();
  const voices = speech.getVoices();
  const voice = voices.find(({ lang }) => lang.toLowerCase().startsWith("en"));
  if (!voice && voices.length > 0) {
    toast.error("This browser has no English voice. Try Microsoft Edge.");
    return;
  }
  const words = new SpeechSynthesisUtterance(text);
  words.lang = "en-IN";
  if (voice) words.voice = voice;
  speech.speak(words);
}

export const stopSpeaking = () => window.speechSynthesis?.cancel();
