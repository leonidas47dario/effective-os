// Capture: one field, Enter to save, no required fields. Paste a list and
// every line becomes its own inbox item.
import { useState } from 'react';
import { newItem } from '../core/factory';
import { create } from '../client/store';
import { toast } from './hooks';

export function capture(text: string): number {
  const lines = text
    .split('\n')
    .map((l) => l.replace(/^\s*[-*•\d.)]+\s*/, '').trim())
    .filter(Boolean);
  for (const title of lines) create('items', newItem({ title }));
  return lines.length;
}

export function CaptureField({ id = 'capture', placeholder = 'Capture anything on your mind…  (N)', onCapture, autoFocus }: { id?: string; placeholder?: string; onCapture?: (n: number) => void; autoFocus?: boolean }) {
  const [v, setV] = useState('');
  const [flash, setFlash] = useState(false);
  const save = () => {
    const n = capture(v);
    if (!n) return;
    setV('');
    setFlash(true);
    setTimeout(() => setFlash(false), 600);
    onCapture?.(n);
    if (!onCapture) toast(n > 1 ? `${n} items captured` : 'Captured to inbox');
  };
  return (
    <form
      className={`capture ${flash ? 'flash' : ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <span className="capture-plus" aria-hidden>
        +
      </span>
      <input
        id={id}
        value={v}
        autoFocus={autoFocus}
        autoComplete="off"
        enterKeyHint="done"
        aria-label="Capture to inbox"
        placeholder={placeholder}
        onChange={(e) => setV(e.target.value)}
        onPaste={(e) => {
          const text = e.clipboardData.getData('text');
          if (text.includes('\n')) {
            e.preventDefault();
            const n = capture(text);
            toast(`${n} items captured`);
            onCapture?.(n);
          }
        }}
        onKeyDown={(e) => e.key === 'Escape' && (e.currentTarget.blur(), setV(''))}
      />
    </form>
  );
}
