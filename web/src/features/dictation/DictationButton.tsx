import { Mic, MicOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cx } from '../../lib/cx';
import { toast } from '../../stores/toast';
import {
  dictationSupported,
  insertSpoken,
  isDictatable,
  recognitionCtor,
  type Recognition,
} from './dictation';

type Box = HTMLInputElement | HTMLTextAreaElement;

/**
 * One mic for the whole app: whenever a text box has focus (item names, cells, comments, search,
 * dashboard and automation settings…), a "Dictate" button appears in the corner. Press it (or
 * Alt+M) and speak; the words go into that box at the cursor. Press again to stop.
 */
export function DictationButton() {
  const [target, setTarget] = useState<Box | null>(null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const rec = useRef<Recognition | null>(null);
  const into = useRef<Box | null>(null);
  const supported = dictationSupported();

  // Follow the focused text box.
  useEffect(() => {
    if (!supported) return;
    const onIn = (e: FocusEvent) => {
      if (isDictatable(e.target as Element)) setTarget(e.target as Box);
    };
    const onOut = () =>
      setTimeout(() => {
        const a = document.activeElement;
        setTarget(isDictatable(a) ? a : null);
      }, 0);
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    return () => {
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
    };
  }, [supported]);

  const stop = () => {
    rec.current?.stop();
    rec.current = null;
    setListening(false);
    setInterim('');
  };

  // Moving to another box (or leaving them all) ends dictation.
  useEffect(() => {
    if (listening && target !== into.current) stop();
  }, [target, listening]);

  useEffect(() => () => rec.current?.stop(), []);

  const start = () => {
    const Ctor = recognitionCtor();
    const box = target;
    if (!Ctor || !box) return;
    const r = new Ctor();
    r.lang = navigator.language || 'en-AU';
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let pending = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]!;
        if (res.isFinal) insertSpoken(box, res[0].transcript);
        else pending += res[0].transcript;
      }
      setInterim(pending);
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed')
        toast.error('Voice typing needs the microphone: allow it in your browser’s site settings.');
      else if (e.error === 'network') toast.error('Voice typing needs an internet connection.');
      else if (e.error !== 'no-speech' && e.error !== 'aborted')
        toast.error('Voice typing stopped. Try again.');
    };
    r.onend = () => {
      if (rec.current === r) {
        rec.current = null;
        setListening(false);
        setInterim('');
      }
    };
    into.current = box;
    rec.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      rec.current = null;
    }
  };

  const toggle = () => (listening ? stop() : start());

  // Alt+M toggles it from the keyboard.
  useEffect(() => {
    if (!supported) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyM' && target) {
        e.preventDefault();
        toggle();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  if (!supported || (!target && !listening)) return null;
  return (
    <div
      className="fixed right-4 z-[60] flex max-w-[calc(100vw-2rem)] items-center gap-2"
      style={{ bottom: 'calc(env(keyboard-inset-height, 0px) + 1rem)' }}
    >
      {listening && (
        <span
          aria-live="polite"
          className="max-w-64 truncate rounded-full bg-surface px-3 py-1.5 text-xs text-muted shadow"
        >
          {interim || 'Listening…'}
        </span>
      )}
      <button
        type="button"
        // Keep the text box focused (and its edit open) while pressing the mic.
        onPointerDown={(e) => e.preventDefault()}
        onMouseDown={(e) => e.preventDefault()}
        onClick={toggle}
        aria-pressed={listening}
        aria-label={listening ? 'Stop voice typing' : 'Voice typing (Alt+M)'}
        title={listening ? 'Stop voice typing' : 'Voice typing (Alt+M)'}
        className={cx(
          'flex items-center gap-1.5 rounded-full px-3.5 py-2.5 text-sm font-semibold shadow-lg',
          listening ? 'animate-pulse bg-danger text-on-danger' : 'bg-primary text-on-primary',
        )}
      >
        {listening ? <MicOff size={16} aria-hidden /> : <Mic size={16} aria-hidden />}
        {listening ? 'Stop' : 'Dictate'}
      </button>
    </div>
  );
}
