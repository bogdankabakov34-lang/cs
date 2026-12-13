import { useState } from 'react';
import { Button, ProgressBar } from '@mcp3d/ui';
import { t, type Lang } from '../i18n.js';

const stepKeys = [
  { title: 'ob1Title', text: 'ob1Text', icon: '◼' },
  { title: 'ob2Title', text: 'ob2Text', icon: '✥' },
  { title: 'ob3Title', text: 'ob3Text', icon: '🎨' },
  { title: 'ob4Title', text: 'ob4Text', icon: '🎞' },
  { title: 'ob5Title', text: 'ob5Text', icon: '🔌' },
] as const;

export default function Onboarding({ lang, onDone }: { lang: Lang; onDone: () => void }) {
  const [step, setStep] = useState(0);
  const current = stepKeys[step];
  const last = step === stepKeys.length - 1;
  return (
    <div className="mcp-overlay" role="presentation">
      <div className="mcp-modal" role="dialog" aria-modal="true" aria-label={t(lang, 'welcome')}>
        <div className="mcp-modal-head">
          <h2>{t(lang, 'welcome')}</h2>
          <Button variant="ghost" onClick={onDone}>{t(lang, 'onboardingSkip')}</Button>
        </div>
        <div className="mcp-modal-body">
          <ProgressBar value={(step + 1) / stepKeys.length} />
          <div className="flex items-start gap-3 mt-4">
            <div style={{ fontSize: 30 }} aria-hidden>{current.icon}</div>
            <div>
              <p className="mcp-hint mb-1">{t(lang, 'onboardingStep')} {step + 1} / {stepKeys.length}</p>
              <h3 className="text-[15px] font-semibold mb-1">{t(lang, current.title)}</h3>
              <p className="text-[13px]" style={{ color: 'var(--muted)', lineHeight: 1.6 }}>{t(lang, current.text)}</p>
            </div>
          </div>
        </div>
        <div className="mcp-modal-foot">
          <Button disabled={step === 0} onClick={() => setStep(s => Math.max(0, s - 1))}>{t(lang, 'onboardingBack')}</Button>
          {last
            ? <Button variant="primary" onClick={onDone}>{t(lang, 'onboardingDone')}</Button>
            : <Button variant="primary" onClick={() => setStep(s => s + 1)}>{t(lang, 'onboardingNext')}</Button>}
        </div>
      </div>
    </div>
  );
}
