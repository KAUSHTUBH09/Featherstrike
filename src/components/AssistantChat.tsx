import { useEffect, useRef, useState, FormEvent, KeyboardEvent, ReactNode } from 'react';
import {
  AlertCircle,
  MessageSquare,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { UserProfile } from '../lib/types';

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

// Safe JSX-only markdown renderer (no raw HTML injection)
function renderInline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-academy-navy">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-academy-ice px-1 py-0.5 font-mono text-[11px] text-academy-navy"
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
      <ul key={`${keyPrefix}-list`} className="my-1.5 space-y-1 pl-4 list-disc">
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
        <p key={`h${idx}`} className="font-semibold text-academy-navy mt-2 mb-1">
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
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [lastFailedText, setLastFailedText] = useState('');
  const [listening, setListening] = useState(false);
  const [speechSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));

  useEffect(() => {
    let active = true;
    api
      .getAssistantStatus()
      .then((res) => {
        if (active) setMode(res.mode);
      })
      .catch(() => {
        // Leave null until first request
      });
    return () => {
      active = false;
    };
  }, []);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [open, messages, sending, error]);

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 120);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || sending) return;

    setError('');
    setLastFailedText('');
    setInput('');

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: clean,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setSending(true);

    try {
      const payload = nextHistory.slice(-12).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const res = await api.askAssistant(payload);
      if (res.mode) setMode(res.mode);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
        },
      ]);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not get a reply right now. Please try again.';
      setError(msg);
      setLastFailedText(clean);
      setMessages(messages);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const handleToggleVoice = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    try {
      const rec = new Ctor();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleClear = () => {
    setMessages([]);
    setError('');
    setLastFailedText('');
    setInput('');
    inputRef.current?.focus();
  };

  const firstName = profile.name.trim().split(/\s+/)[0] || 'Player';

  return (
    <div className="no-print fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 flex flex-col items-end">
      {open && (
        <section
          aria-label="Featherstrike Coach AI chat"
          className="mb-3 flex h-[min(560px,calc(100vh-6rem))] w-[calc(100vw-2rem)] sm:w-[400px] flex-col overflow-hidden rounded-2xl border border-academy-navy/15 bg-white shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 bg-academy-navy px-4 py-3.5 text-white shrink-0">
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-extrabold italic uppercase leading-none text-academy-lime tracking-wide">
                {mode === 'lookup' ? 'Academy Helper' : 'Coach AI'}
              </h2>
              <p className="text-[11px] text-sky-200 truncate mt-0.5">
                {mode === 'lookup'
                  ? 'Live Academy Lookup · Slots, bookings & rates'
                  : 'Live slots · Bookings · Badminton tips'}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleClear}
                  title="Clear conversation"
                  aria-label="Clear conversation"
                  className="rounded-lg p-2 text-sky-200 transition hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Close chat"
                aria-label="Close chat"
                className="rounded-lg p-2 text-sky-200 transition hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-[#f5faff]"
          >
            {messages.length === 0 ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-sky-200/80 bg-white p-4 space-y-1.5 text-sm text-academy-muted">
                  <p className="font-semibold text-academy-navy">
                    Hi {firstName}! Ask me anything.
                  </p>
                  <p className="leading-relaxed text-[13px]">
                    Check real-time court availability, your booking status, pricing, discounts, coaching plans, or badminton tips.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-academy-muted px-0.5">
                    Try asking
                  </p>
                  <div className="grid gap-1.5">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => sendMessage(prompt)}
                        className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-left text-[13px] font-medium text-academy-navy transition hover:border-academy-blue hover:bg-academy-ice cursor-pointer"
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
                    className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-[13px] ${
                      msg.role === 'user'
                        ? 'bg-academy-blue text-white rounded-br-sm whitespace-pre-wrap leading-relaxed'
                        : 'bg-white border border-sky-200/90 text-academy-navy/90 rounded-bl-sm shadow-xs'
                    }`}
                  >
                    {msg.role === 'user' ? msg.content : renderFormattedText(msg.content)}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm border border-sky-200/90 bg-white px-4 py-2.5 text-[13px] text-academy-muted shadow-xs">
                  Checking live schedule and replying...
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 space-y-2"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                  <span className="leading-relaxed">{error}</span>
                </div>
                {lastFailedText && (
                  <button
                    type="button"
                    onClick={() => sendMessage(lastFailedText)}
                    className="inline-flex items-center gap-1 font-semibold text-red-900 underline underline-offset-2 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Retry message
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Input composer */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-sky-200 bg-white p-3 shrink-0"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                maxLength={1200}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={listening ? 'Listening...' : 'Ask about slots, bookings, plans...'}
                aria-label="Ask Featherstrike Coach AI"
                className="flex-1 resize-none max-h-24 rounded-xl border border-sky-200 bg-[#f8fbff] px-3 py-2.5 text-sm text-academy-navy outline-none transition focus:border-academy-blue focus:bg-white focus:ring-2 focus:ring-academy-blue/15"
              />

              {speechSupported && (
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  aria-label={listening ? 'Stop voice input' : 'Speak your question'}
                  title={listening ? 'Stop listening' : 'Speak your question'}
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition cursor-pointer ${
                    listening
                      ? 'border-red-300 bg-red-50 text-red-700'
                      : 'border-sky-200 bg-white text-academy-navy hover:bg-academy-ice'
                  }`}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
              )}

              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-academy-navy text-academy-lime transition hover:bg-[#0a3b6c] disabled:opacity-45 cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Floating launcher button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? 'Close Coach AI assistant' : 'Open Coach AI assistant'}
        className="inline-flex h-12 items-center gap-2 rounded-full bg-academy-navy px-4 text-sm font-bold text-academy-lime shadow-lg border border-white/15 transition hover:bg-[#0a3b6c] active:scale-[0.98] cursor-pointer whitespace-nowrap"
      >
        {open ? (
          <>
            <X className="h-4 w-4" />
            <span>Close</span>
          </>
        ) : (
          <>
            <MessageSquare className="h-4 w-4" />
            <span>{mode === 'lookup' ? 'Academy Helper' : 'Coach AI'}</span>
          </>
        )}
      </button>
    </div>
  );
}
