'use client';
import { useEffect, useRef, useState } from 'react';
import { DAY_MS, TRIAL_DAYS, type BillingSummary } from '@/lib/billingPlans';

type Props = {
  billing: BillingSummary;
  enabled: boolean;
  api: (method: string, url: string, body?: unknown) => Promise<any>;
  onSubscribe: () => void;
};
export default function TrialSubscriptionPrompt({ billing, enabled, api, onSubscribe }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const continueTrial = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  const eligible = enabled && billing.status === 'trial' && !billing.hasSubscription;

  useEffect(() => {
    if (!eligible) return;
    let stopped = false, pending = false;
    let nextAt = billing.trialEndsAt - TRIAL_DAYS * DAY_MS + 2 * DAY_MS;
    async function check() {
      const now = Date.now();
      if (stopped || pending || now < nextAt || now >= billing.trialEndsAt || document.visibilityState !== 'visible' || document.querySelector('dialog[open], .modal-overlay')) return;
      pending = true;
      try {
        const result = await api('POST', '/api/billing', { action: 'trial-reminder' });
        nextAt = Math.max(Date.now() + 60_000, Number(result.nextAt) || 0);
        if (!stopped && result.show && document.visibilityState === 'visible' && !document.querySelector('dialog[open], .modal-overlay')) setVisible(true);
      } catch {
        // An optional invitation must never interrupt work when the network fails.
        nextAt = Date.now() + 5 * 60_000;
      } finally { pending = false; }
    }
    void check();
    const timer = window.setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => { stopped = true; window.clearInterval(timer); document.removeEventListener('visibilitychange', check); };
  }, [eligible, billing.trialEndsAt, api]);

  useEffect(() => {
    const element = dialog.current;
    if (visible && eligible && Date.now() < billing.trialEndsAt) {
      element?.showModal();
      continueTrial.current?.focus();
    }
    else element?.close();
  }, [visible, eligible, billing.trialEndsAt]);

  return <dialog ref={dialog} className="trial-subscription-prompt" aria-labelledby="trial-prompt-title" aria-describedby="trial-prompt-description" onClose={() => setVisible(false)}>
    <button className="modal-close trial-prompt-close" aria-label="Fechar convite" onClick={() => dialog.current?.close()}>×</button>
    <span className="trial-prompt-eyebrow">SEU ESTOQUE, MAIS ORGANIZADO</span>
    <h2 id="trial-prompt-title">Gostando do GridStock?</h2>
    <p id="trial-prompt-description">Não precisa esperar os 30 dias terminarem. Escolha seu plano e assine agora para continuar com sua operação organizada.</p>
    <p className="trial-prompt-note">A cobrança começa ao contratar. Se preferir, continue aproveitando seu teste grátis até o fim.</p>
    <div className="trial-prompt-actions">
      <button className="button" onClick={() => { dialog.current?.close(); onSubscribe(); }}>Ver planos e assinar</button>
      <button ref={continueTrial} className="button secondary" onClick={() => dialog.current?.close()}>Continuar meu teste grátis</button>
    </div>
  </dialog>;
}
