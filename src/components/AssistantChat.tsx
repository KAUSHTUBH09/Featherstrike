import { useEffect, useRef, useState, FormEvent, KeyboardEvent, ReactNode, useCallback } from 'react';
import {
  AlertCircle,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { UserProfile } from '../lib/types';
import { AssistantOrb3D, AssistantOrbState } from './AssistantOrb3D';

type VoiceId = 'Charon' | 'Fenrir';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface SpeechRecognitionResultLike {
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const STARTER_PROMPTS = [
  'Which court slots are free today?',
  'Show my bookings and status',
  'Compare academy membership plans',
  'What are the weekend discounts?',
];

function stripMarkdownForBrowserSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[\s•*-]+\s*/gm, '')
    .replace(/₹\s*/g, 'rupees ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 800);
}

function pickDeepMaleVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const preferred = [
    /google uk english male/i,
    /microsoft george/i,
    /microsoft mark/i,
    /microsoft david/i,
    /microsoft ryan/i,
    /daniel/i,
    /arthur/i,
    /oliver/i,
    /alex/i,
    /aaron/i,
    /rishi/i,
    /fred/i,
    /male/i,
  ];
  for (const pattern of preferred) {
    const match = voices.find((v) => v.lang.toLowerCase().startsWith('en') && pattern.test(v.name));
    if (match) return match;
  }
  return voices.find((v) => v.lang.toLowerCase().startsWith('en')) || voices[0];
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = window.atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

// Safe JSX-only markdown renderer (zero HTML injection)
function renderInline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-academy-lime"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function renderFormattedText(content: string): ReactNode {
  const lines = content.split('\n');
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-list`} className="my-1.5 space-y-1 pl-4 list-disc marker:text-academy-lime/80">
        {listItems.map((item, i) => (
          <li key={i} className="leading-relaxed">
            {renderInline(item)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`l${idx}`);
      return;
    }

    const bulletMatch = line.match(/^([•*-]|\d+\.)\s+(.+)$/);
    if (bulletMatch) {
      listItems.push(bulletMatch[2]);
      return;
    }

    flushList(`p${idx}`);
    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      blocks.push(
        <p key={`h${idx}`} className="font-semibold text-academy-lime mt-2 mb-1">
          {renderInline(headingMatch[1])}
        </p>
      );
    } else {
      blocks.push(
        <p key={`t${idx}`} className="leading-relaxed my-1">
          {renderInline(line)}
        </p>
      );
    }
  });

  flushList('end');
  return <div className="space-y-0.5">{blocks}</div>;
}

interface AssistantChatProps {
  profile: UserProfile;
}

export function AssistantChat({ profile }: AssistantChatProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'ai' | 'lookup' | null>(null);
  const [ttsEnabled, setTtsEnabled] = useState<boolean>(false);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(true);
  const [voiceId, setVoiceId] = useState<VoiceId>('Charon');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [synthesizingVoice, setSynthesizingVoice] = useState(false);
  const [error, setError] = useState('');
  const [lastFailedText, setLastFailedText] = useState('');
  const [listening, setListening] = useState(false);
  const [speechSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const analyserRafRef = useRef<number>(0);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micRafRef = useRef<number>(0);
  const audioDataRef = useRef<{ level: number; bins: Float32Array }>({
    level: 0,
    bins: new Float32Array(64),
  });

  const resetAudioLevels = useCallback(() => {
    audioDataRef.current.level = 0;
    audioDataRef.current.bins.fill(0);
  }, []);

  const stopMicVisualizer = useCallback(() => {
    if (micRafRef.current) {
      cancelAnimationFrame(micRafRef.current);
      micRafRef.current = 0;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    resetAudioLevels();
  }, [resetAudioLevels]);

  const stopSpeech = useCallback(() => {
    if (analyserRafRef.current) {
      cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = 0;
    }
    if (activeSourceRef.current) {
      try {
        activeSourceRef.current.stop();
      } catch {
        // Already stopped
      }
      activeSourceRef.current.disconnect();
      activeSourceRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMsgId(null);
    setSynthesizingVoice(false);
    resetAudioLevels();
  }, [resetAudioLevels]);

  const getAudioContext = useCallback(() => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new Ctx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {
        // Browser may require gesture
      });
    }
    return audioCtxRef.current;
  }, []);

  const playBrowserDeepFallback = useCallback(
    (msgId: string, text: string, selectedVoice: VoiceId) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setSpeakingMsgId(null);
        return;
      }
      const clean = stripMarkdownForBrowserSpeech(text);
      if (!clean) {
        setSpeakingMsgId(null);
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      const voices = window.speechSynthesis.getVoices();
      const maleVoice = pickDeepMaleVoice(voices);
      if (maleVoice) utterance.voice = maleVoice;
      utterance.pitch = selectedVoice === 'Fenrir' ? 0.6 : 0.72;
      utterance.rate = selectedVoice === 'Fenrir' ? 0.91 : 0.95;
      utterance.volume = 1;

      setSpeakingMsgId(msgId);
      const startTime = performance.now();
      const driveFallbackBins = () => {
        const t = (performance.now() - startTime) / 1000;
        const env = 0.35 + Math.abs(Math.sin(t * 7.5)) * 0.42 + Math.abs(Math.sin(t * 13)) * 0.16;
        audioDataRef.current.level = env;
        for (let i = 0; i < 64; i++) {
          audioDataRef.current.bins[i] = Math.min(
            1,
            env * (0.45 + 0.55 * Math.abs(Math.sin(t * 9.5 + i * 0.36)))
          );
        }
        analyserRafRef.current = requestAnimationFrame(driveFallbackBins);
      };
      analyserRafRef.current = requestAnimationFrame(driveFallbackBins);

      const finish = () => {
        if (analyserRafRef.current) {
          cancelAnimationFrame(analyserRafRef.current);
          analyserRafRef.current = 0;
        }
        setSpeakingMsgId(null);
        resetAudioLevels();
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      window.speechSynthesis.speak(utterance);
    },
    [resetAudioLevels]
  );

  const speakMessage = useCallback(
    async (msgId: string, text: string, overrideVoice?: VoiceId) => {
      const targetVoice = overrideVoice || voiceId;
      stopSpeech();
      setSpeakingMsgId(msgId);

      // Prefer Gemini deep dark male TTS when configured on server
      if (ttsEnabled) {
        setSynthesizingVoice(true);
        try {
          const res = await api.speakAssistant(text, targetVoice);
          const ctx = getAudioContext();
          const audioBuf = await ctx.decodeAudioData(base64ToArrayBuffer(res.audioBase64));

          const source = ctx.createBufferSource();
          source.buffer = audioBuf;

          // Subtle studio low-end baritone warmth EQ
          const bassShelf = ctx.createBiquadFilter();
          bassShelf.type = 'lowshelf';
          bassShelf.frequency.value = 145;
          bassShelf.gain.value = targetVoice === 'Fenrir' ? 4.5 : 3.0;

          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;
          analyser.smoothingTimeConstant = 0.78;

          source.connect(bassShelf);
          bassShelf.connect(analyser);
          analyser.connect(ctx.destination);

          activeSourceRef.current = source;
          setSynthesizingVoice(false);

          const freqData = new Uint8Array(analyser.frequencyBinCount);
          const pumpAnalyser = () => {
            analyser.getByteFrequencyData(freqData);
            let sum = 0;
            for (let i = 0; i < 64; i++) {
              const v = (freqData[i] ?? 0) / 255;
              audioDataRef.current.bins[i] = v;
              sum += v;
            }
            audioDataRef.current.level = Math.min(1, (sum / 64) * 2.1);
            analyserRafRef.current = requestAnimationFrame(pumpAnalyser);
          };
          analyserRafRef.current = requestAnimationFrame(pumpAnalyser);

          source.onended = () => {
            if (analyserRafRef.current) {
              cancelAnimationFrame(analyserRafRef.current);
              analyserRafRef.current = 0;
            }
            activeSourceRef.current = null;
            setSpeakingMsgId(null);
            resetAudioLevels();
          };
          source.start(0);
          return;
        } catch {
          setSynthesizingVoice(false);
          // Gracefully fall back to deep browser voice if TTS endpoint is unavailable
        }
      }

      playBrowserDeepFallback(msgId, text, targetVoice);
    },
    [voiceId, ttsEnabled, stopSpeech, getAudioContext, resetAudioLevels, playBrowserDeepFallback]
  );

  useEffect(() => {
    let active = true;
    api
      .getAssistantStatus()
      .then((res) => {
        if (!active) return;
        setMode(res.mode);
        setTtsEnabled(Boolean(res.ttsEnabled));
      })
      .catch(() => {
        // Leave null until first call
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [open, messages, sending, error]);

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 140);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        stopSpeech();
        stopMicVisualizer();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, stopSpeech, stopMicVisualizer]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      stopMicVisualizer();
      stopSpeech();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {
          // Ignore close errors
        });
      }
    };
  }, [stopMicVisualizer, stopSpeech]);

  const sendMessage = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean || sending) return;

      stopSpeech();
      setError('');
      setLastFailedText('');
      setInput('');

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: clean,
      };
      const prevMessages = messages;
      const nextHistory = [...prevMessages, userMsg];
      setMessages(nextHistory);
      setSending(true);

      try {
        const payload = nextHistory.slice(-12).map((m) => ({
          role: m.role,
          content: m.content,
        }));
        const res = await api.askAssistant(payload);
        if (res.mode) {
          setMode(res.mode);
          if (res.mode === 'ai') setTtsEnabled(true);
        }
        const assistantId = `a-${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          {
            id: assistantId,
            role: 'assistant',
            content: res.reply,
          },
        ]);
        if (autoSpeak) {
          void speakMessage(assistantId, res.reply);
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Could not get a reply right now. Please try again.';
        setError(msg);
        setLastFailedText(clean);
        setMessages(prevMessages);
      } finally {
        setSending(false);
      }
    },
    [sending, messages, autoSpeak, stopSpeech, speakMessage]
  );

  const startMicVisualizer = async () => {
    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const ctx = getAudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const pumpMic = () => {
        if (!micStreamRef.current) return;
        analyser.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < 64; i++) {
          const v = (freqData[i] ?? 0) / 255;
          audioDataRef.current.bins[i] = v;
          sum += v;
        }
        audioDataRef.current.level = Math.min(1, (sum / 64) * 2.8);
        micRafRef.current = requestAnimationFrame(pumpMic);
      };
      micRafRef.current = requestAnimationFrame(pumpMic);
    } catch {
      // SpeechRecognition can still operate without visualizer stream
    }
  };

  const handleToggleVoice = () => {
    if (listening) {
      recognitionRef.current?.stop();
      stopMicVisualizer();
      setListening(false);
      return;
    }

    stopSpeech();
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    try {
      const rec = new Ctor();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        stopMicVisualizer();
        setListening(false);
        if (transcript) {
          void sendMessage(transcript);
        }
      };
      rec.onerror = () => {
        stopMicVisualizer();
        setListening(false);
      };
      rec.onend = () => {
        stopMicVisualizer();
        setListening(false);
      };
      recognitionRef.current = rec;
      setListening(true);
      void startMicVisualizer();
      rec.start();
    } catch {
      stopMicVisualizer();
      setListening(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const handleClear = () => {
    stopSpeech();
    setMessages([]);
    setError('');
    setLastFailedText('');
    setInput('');
    inputRef.current?.focus();
  };

  const handleClose = () => {
    recognitionRef.current?.stop();
    stopMicVisualizer();
    stopSpeech();
    setListening(false);
    setOpen(false);
  };

  const orbState: AssistantOrbState = listening
    ? 'listening'
    : sending || synthesizingVoice
    ? 'thinking'
    : speakingMsgId
    ? 'speaking'
    : 'idle';

  const statusLabel = listening
    ? 'Listening to your voice...'
    : sending
    ? 'Thinking...'
    : synthesizingVoice
    ? 'Preparing deep voice...'
    : speakingMsgId
    ? `Speaking · ${voiceId === 'Fenrir' ? 'Bass' : 'Baritone'}`
    : 'Ready for voice or text';

  const firstName = profile.name.trim().split(/\s+/)[0] || 'Player';

  return (
    <div className="no-print fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 flex flex-col items-end">
      {open && (
        <section
          aria-label="Featherstrike Coach AI voice assistant"
          className="mb-3 flex h-[min(680px,calc(100vh-5rem))] w-[calc(100vw-2rem)] sm:w-[440px] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#041226] shadow-[0_28px_80px_rgba(2,12,28,0.85)]"
        >
          {/* Top 3D Neural Voice Stage (no backdrop-filter over WebGL canvas) */}
          <div className="relative h-[220px] w-full shrink-0 overflow-hidden border-b border-white/10 bg-[radial-gradient(circle_at_50%_46%,#0c2e59_0%,#05162d_56%,#020916_100%)]">
            <AssistantOrb3D
              state={orbState}
              variant="stage"
              audioDataRef={audioDataRef}
              className="absolute inset-0 h-full w-full"
            />

            {/* Top HUD Row */}
            <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0">
                <h2 className="font-display text-xl font-extrabold italic uppercase leading-none text-white tracking-wide">
                  {mode === 'lookup' ? 'Academy Helper' : 'Coach AI'}
                </h2>
                <p className="mt-0.5 text-[11px] font-medium text-sky-200/75 truncate">
                  {mode === 'lookup' ? 'Live lookup · Voice ready' : 'Deep male voice assistant'}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Voice Persona Toggle */}
                <div
                  className="flex items-center rounded-lg border border-white/15 bg-[#030e1f]/90 p-0.5 text-[11px] font-semibold"
                  role="group"
                  aria-label="Voice style"
                >
                  <button
                    type="button"
                    onClick={() => setVoiceId('Charon')}
                    className={`rounded-md px-2 py-1 transition-colors cursor-pointer whitespace-nowrap ${
                      voiceId === 'Charon'
                        ? 'bg-academy-lime text-academy-navy'
                        : 'text-sky-200/75 hover:text-white'
                    }`}
                    title="Deep dark baritone male voice"
                  >
                    Baritone
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoiceId('Fenrir')}
                    className={`rounded-md px-2 py-1 transition-colors cursor-pointer whitespace-nowrap ${
                      voiceId === 'Fenrir'
                        ? 'bg-academy-lime text-academy-navy'
                        : 'text-sky-200/75 hover:text-white'
                    }`}
                    title="Deep commanding bass male voice"
                  >
                    Bass
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (autoSpeak) stopSpeech();
                    setAutoSpeak((v) => !v);
                  }}
                  aria-label={autoSpeak ? 'Mute automatic voice replies' : 'Enable automatic voice replies'}
                  title={autoSpeak ? 'Auto-speak ON' : 'Auto-speak OFF'}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                    autoSpeak
                      ? 'border-academy-lime/50 bg-academy-lime/15 text-academy-lime'
                      : 'border-white/15 bg-[#030e1f]/90 text-sky-200/65 hover:text-white'
                  }`}
                >
                  {autoSpeak ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                </button>

                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClear}
                    aria-label="Clear conversation"
                    title="Clear conversation"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#030e1f]/90 text-sky-200/75 transition-colors hover:text-white cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Close assistant"
                  title="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#030e1f]/90 text-sky-200/75 transition-colors hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Bottom State Readout */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 px-4 py-2.5 bg-gradient-to-t from-[#020916]/90 to-transparent">
              <span className="text-[11px] font-medium text-sky-100/85">
                {statusLabel}
              </span>
              {speakingMsgId && (
                <button
                  type="button"
                  onClick={stopSpeech}
                  className="pointer-events-auto inline-flex items-center gap-1 rounded-md border border-academy-lime/40 bg-[#041428] px-2 py-0.5 text-[11px] font-semibold text-academy-lime hover:bg-academy-lime/15 transition cursor-pointer"
                >
                  <Square className="h-2.5 w-2.5 fill-current" />
                  Stop
                </button>
              )}
            </div>
          </div>

          {/* Conversation Body */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-[#041226]"
          >
            {messages.length === 0 ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-white/12 bg-[#071c36] p-4 space-y-1.5 text-sm">
                  <p className="font-semibold text-white">
                    Good to see you, {firstName}.
                  </p>
                  <p className="text-[13px] leading-relaxed text-sky-200/80">
                    Tap the mic to speak or type below. I check live court slots, bookings, rates,
                    and coaching plans—and answer back in a deep male voice.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="px-0.5 text-[11px] font-medium uppercase tracking-wider text-sky-300/65">
                    Quick questions
                  </p>
                  <div className="grid gap-1.5">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="w-full rounded-xl border border-white/10 bg-[#071c36]/80 px-3.5 py-2.5 text-left text-[13px] font-medium text-sky-100 transition-colors hover:border-academy-lime/55 hover:bg-[#0a274a] hover:text-white cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] ${
                      msg.role === 'user'
                        ? 'bg-academy-lime text-academy-navy font-medium rounded-br-sm whitespace-pre-wrap leading-relaxed'
                        : 'bg-[#081f3d] border border-white/12 text-sky-100/90 rounded-bl-sm'
                    }`}
                  >
                    {msg.role === 'user' ? msg.content : renderFormattedText(msg.content)}
                    {msg.role === 'assistant' && (
                      <div className="mt-2 flex items-center justify-end border-t border-white/8 pt-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            speakingMsgId === msg.id
                              ? stopSpeech()
                              : void speakMessage(msg.id, msg.content)
                          }
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                            speakingMsgId === msg.id
                              ? 'text-academy-lime'
                              : 'text-sky-300/75 hover:text-academy-lime'
                          }`}
                        >
                          {speakingMsgId === msg.id ? (
                            <>
                              <Square className="h-3 w-3 fill-current" />
                              Stop voice
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5" />
                              Play voice
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm border border-white/12 bg-[#081f3d] px-4 py-2.5 text-[13px] text-sky-200/80">
                  Checking live academy schedule...
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-400/35 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-100 space-y-2"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-300" />
                  <span className="leading-relaxed">{error}</span>
                </div>
                {lastFailedText && (
                  <button
                    type="button"
                    onClick={() => void sendMessage(lastFailedText)}
                    className="inline-flex items-center gap-1 font-semibold text-white underline underline-offset-2 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Retry message
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Voice + Text Composer */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-white/12 bg-[#030e1f] p-3 shrink-0"
          >
            <div className="flex items-end gap-2">
              {speechSupported && (
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  aria-label={listening ? 'Stop listening' : 'Speak your question'}
                  title={listening ? 'Stop listening' : 'Tap to speak'}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                    listening
                      ? 'border-cyan-300 bg-cyan-500/20 text-cyan-200'
                      : 'border-academy-lime/40 bg-academy-lime/10 text-academy-lime hover:bg-academy-lime hover:text-academy-navy'
                  }`}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
              )}

              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                maxLength={1200}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={listening ? 'Listening...' : 'Ask by voice or type here...'}
                aria-label="Ask Featherstrike Coach AI"
                className="flex-1 resize-none max-h-24 rounded-xl border border-white/15 bg-[#061830] px-3.5 py-2.5 text-sm text-white placeholder:text-sky-200/45 outline-none transition-colors focus:border-academy-lime"
              />

              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-academy-lime text-academy-navy transition-colors hover:bg-lime-300 disabled:opacity-40 cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Noticeable Floating 3D Orb Launcher (single active WebGL context rule) */}
      {open ? (
        <button
          type="button"
          onClick={handleClose}
          aria-expanded="true"
          aria-label="Close Coach AI assistant"
          className="inline-flex h-11 items-center gap-2 rounded-full border border-white/20 bg-[#051833] px-4 text-xs font-bold text-white shadow-xl transition-colors hover:border-academy-lime hover:text-academy-lime cursor-pointer whitespace-nowrap"
        >
          <X className="h-4 w-4" />
          <span>Close Assistant</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded="false"
          aria-label="Open 3D Voice Coach AI assistant"
          className="group flex items-center gap-2.5 rounded-full border border-academy-lime/45 bg-[#041428] pl-1.5 pr-4 py-1.5 text-left shadow-[0_14px_40px_rgba(2,12,28,0.75)] transition-all hover:border-academy-lime hover:shadow-[0_0_28px_rgba(216,255,62,0.28)] active:scale-[0.98] cursor-pointer"
        >
          <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full bg-[radial-gradient(circle,#0b2e59_0%,#030d1d_100%)]">
            <AssistantOrb3D state="idle" variant="launcher" className="h-full w-full" />
          </div>
          <div className="leading-tight">
            <span className="block font-display text-base font-extrabold italic uppercase tracking-wide text-white group-hover:text-academy-lime transition-colors whitespace-nowrap">
              {mode === 'lookup' ? 'Academy AI' : 'Coach AI'}
            </span>
            <span className="block text-[11px] font-medium text-sky-200/75 whitespace-nowrap">
              Voice assistant
            </span>
          </div>
        </button>
      )}
    </div>
  );
}
