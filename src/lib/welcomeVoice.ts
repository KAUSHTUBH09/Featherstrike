import { api } from './api';
import { UserProfile } from './types';

let welcomeCtx: AudioContext | null = null;
let activeWelcomeSource: AudioBufferSourceNode | null = null;

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = window.atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function getOrCreateWelcomeContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!welcomeCtx || welcomeCtx.state === 'closed') {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    welcomeCtx = new Ctx();
  }
  return welcomeCtx;
}

/** Call inside a user click / form submit handler so browsers permit immediate audio playback */
export function unlockWelcomeAudio(): void {
  const ctx = getOrCreateWelcomeContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {
      // Ignore autoplay blocks
    });
  }
}

export function stopWelcomeVoice(): void {
  if (activeWelcomeSource) {
    try {
      activeWelcomeSource.stop();
    } catch {
      // Already finished
    }
    activeWelcomeSource.disconnect();
    activeWelcomeSource = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function pickFluentFemaleVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const preferred = [
    /google uk english female/i,
    /microsoft libby/i,
    /microsoft sonia/i,
    /microsoft aria/i,
    /microsoft jenny/i,
    /microsoft zira/i,
    /samantha/i,
    /karen/i,
    /moira/i,
    /victoria/i,
    /tessa/i,
    /fiona/i,
    /serena/i,
    /veena/i,
    /female/i,
  ];
  for (const pattern of preferred) {
    const found = voices.find((v) => v.lang.toLowerCase().startsWith('en') && pattern.test(v.name));
    if (found) return found;
  }
  return voices.find((v) => v.lang.toLowerCase().startsWith('en')) || voices[0];
}

function playFemaleBrowserFallback(
  text: string,
  onSpeakingChange?: (speaking: boolean) => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onSpeakingChange?.(false);
    return;
  }
  const run = () => {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const female = pickFluentFemaleVoice(voices);
    if (female) utterance.voice = female;
    utterance.pitch = 1.06;
    utterance.rate = 0.96;
    utterance.volume = 1;
    onSpeakingChange?.(true);
    utterance.onend = () => onSpeakingChange?.(false);
    utterance.onerror = () => onSpeakingChange?.(false);
    window.speechSynthesis.speak(utterance);
  };

  if (window.speechSynthesis.getVoices().length === 0) {
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.onvoiceschanged = null;
      run();
    };
    window.setTimeout(() => {
      if (window.speechSynthesis.speaking) return;
      run();
    }, 250);
  } else {
    run();
  }
}

export async function playWelcomeVoice(
  profile: UserProfile,
  isSignup: boolean,
  onSpeakingChange?: (speaking: boolean) => void
): Promise<string> {
  stopWelcomeVoice();
  const firstName = profile.name.trim().split(/\s+/)[0] || '';
  const greetingName = firstName ? `, ${firstName}` : '';
  const fallbackText = isSignup
    ? `Welcome to Featherstrike Badminton Academy${greetingName}. Your membership is now active. Please take a moment to explore our tournament courts, personal coaching programs, and exclusive member offers. We are delighted to have you with us.`
    : `Welcome back to Featherstrike Badminton Academy${greetingName}. Please explore our live court schedules, personal coaching sessions, and latest member offers. Enjoy your time at the academy.`;

  try {
    const res = await api.getWelcomeVoice(isSignup);
    const ctx = getOrCreateWelcomeContext();
    if (!ctx) throw new Error('AudioContext unavailable');
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const decoded = await ctx.decodeAudioData(base64ToArrayBuffer(res.audioBase64));
    const source = ctx.createBufferSource();
    source.buffer = decoded;
    // Slight warm presence boost for studio clarity
    const gain = ctx.createGain();
    gain.gain.value = 1.0;
    source.connect(gain);
    gain.connect(ctx.destination);
    activeWelcomeSource = source;
    onSpeakingChange?.(true);
    source.onended = () => {
      activeWelcomeSource = null;
      onSpeakingChange?.(false);
    };
    source.start(0);
    return res.text || fallbackText;
  } catch {
    playFemaleBrowserFallback(fallbackText, onSpeakingChange);
    return fallbackText;
  }
}
