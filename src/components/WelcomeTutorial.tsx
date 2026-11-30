'use client';
import { useEffect, useId, useRef, useState } from 'react';
import type { UserAccount } from '@/lib/db';
import type { CompanyConfig } from '@/lib/companyConfig';

type Props = { user: UserAccount; companyKey: string; config: CompanyConfig };
export default function WelcomeTutorial({ user, companyKey, config }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const [step, setStep] = useState(0);
  const storageKey = `gridstock-welcome-v1:${companyKey}:${user.id}`;
  const technician = user.role === 'tech';
  const admin = !!user.companyAdmin;
  const steps = [
    {
      title: 'Bem-vindo ao GridStock!',
      text: technician
        ? 'Seu material e seus atendimentos em um só lugar. Veja o que está com você e registre o que foi utilizado em cada serviço.'
        : 'Saiba onde está cada material, acompanhe as movimentações e mantenha sua equipe trabalhando com as mesmas informações.',
      tip: 'Este guia leva cerca de um minuto. Você pode sair quando quiser e reabrir em “Primeiros passos”.',
      items: technician ? ['O que está comigo', 'O que usei no serviço', 'O que preciso devolver'] : ['Onde está o material', 'O que entrou e saiu', 'Quem registrou cada ação'],
    },
    {
      title: technician ? '1. Conheça seu estoque' : admin ? '1. Organize sua base' : '1. Encontre o material',
      text: technician
        ? 'Abra “Meu estoque” para consultar os materiais sob sua responsabilidade. Confira o saldo antes de sair para um atendimento.'
        : admin
          ? 'Comece cadastrando um estoque, como a base da empresa. Depois adicione os produtos, seus saldos iniciais e o endereço físico: corredor e prateleira.'
          : 'Consulte o inventário para encontrar um produto, verificar o saldo e saber em qual estoque e endereço físico ele está.',
      tip: technician ? 'Se o material recebido não aparecer, fale com o responsável pelo estoque.' : admin ? 'Comece com poucos produtos reais para conhecer o fluxo, depois complete seu cadastro.' : 'As opções disponíveis dependem das permissões que o administrador concedeu a você.',
      items: technician ? ['Consultar materiais', 'Conferir quantidades', 'Combinar a retirada com a base'] : ['Estoque', 'Produto e quantidade', 'Corredor e prateleira'],
    },
    {
      title: technician ? '2. Registre o trabalho em campo' : '2. Mantenha o saldo atualizado',
      text: technician
        ? 'Ao usar um material, registre a quantidade e o local de aplicação. Se sobrar material, registre a devolução quando ele retornar ao estoque.'
        : config.fieldService
          ? 'Registre cada entrada, transferência ou retirada para um técnico. No atendimento, a equipe registra o uso e a devolução do que sobrou.'
          : 'Registre as entradas de material e, conforme os módulos habilitados, as saídas e transferências entre estoques. Assim, o saldo acompanha a operação.',
      tip: 'Confira produto, quantidade e destino antes de confirmar. Cada registro representa uma movimentação real.',
      items: technician ? ['Informar o uso', 'Identificar o local', 'Devolver o que sobrou'] : ['Escolher a movimentação', 'Conferir os dados', 'Confirmar o registro'],
    },
    {
      title: technician ? '3. Acompanhe sua jornada' : '3. Enxergue o que aconteceu',
      text: technician
        ? 'Use “Minha jornada” e “Minhas movimentações” para acompanhar o trabalho e consultar seus registros. Mantenha as informações atualizadas ao longo do dia.'
        : admin
          ? 'Acompanhe os saldos na visão geral e consulte o histórico para entender cada movimentação. Em usuários e acessos, cadastre sua equipe e defina o que cada pessoa pode fazer.'
          : 'Consulte os saldos e o histórico disponíveis no seu acesso. Use os registros para conferir o que entrou, saiu ou mudou de lugar.',
      tip: 'Pronto! Você pode explorar no seu ritmo. Este guia não cria produtos nem altera seus dados.',
      items: technician ? ['Acompanhar a jornada', 'Consultar registros', 'Manter a base informada'] : ['Conferir saldos', 'Consultar o histórico', admin ? 'Organizar os acessos' : 'Alinhar com a equipe'],
    },
  ];
  function remember() { try { localStorage.setItem(storageKey, 'seen'); } catch { /* Storage may be unavailable; the guide remains optional. */ } }
  function open() {
    setStep(0);
    remember();
    dialog.current?.showModal();
    heading.current?.focus();
  }
  useEffect(() => {
    let seen = false;
    try { seen = localStorage.getItem(storageKey) === 'seen'; } catch { seen = true; }
    if (!seen && document.visibilityState === 'visible' && !document.querySelector('dialog[open], .modal-overlay')) {
      try { localStorage.setItem(storageKey, 'seen'); } catch { return; }
      dialog.current?.showModal();
      heading.current?.focus();
    }
  }, [storageKey]);
  function go(next: number) { setStep(next); heading.current?.focus(); }
  const current = steps[step];
  return <>
    <button type="button" className="button secondary welcome-tutorial-trigger" onClick={open}>Primeiros passos</button>
    <dialog ref={dialog} className="welcome-tutorial" aria-labelledby={titleId}>
      <button type="button" className="modal-close welcome-close" aria-label="Fechar tutorial" onClick={() => dialog.current?.close()}>×</button>
      <span className="welcome-eyebrow">CONHEÇA O GRIDSTOCK · {step + 1} DE {steps.length}</span>
      <div className="welcome-progress" aria-hidden="true">{steps.map((_, index) => <span key={index} className={index <= step ? 'complete' : ''} />)}</div>
      <h2 ref={heading} id={titleId} tabIndex={-1}>{current.title}</h2>
      <p>{current.text}</p>
      <ol className="welcome-steps">{current.items.map((item, index) => <li key={item}><span aria-hidden="true">{index + 1}</span>{item}</li>)}</ol>
      <p className="welcome-tip">{current.tip}</p>
      <div className="welcome-actions">
        <button type="button" className="button secondary" onClick={() => dialog.current?.close()}>{step === 0 ? 'Pular tutorial' : 'Ver depois'}</button>
        <div>{step > 0 && <button type="button" className="button secondary" onClick={() => go(step - 1)}>Voltar</button>}
          <button type="button" className="button" onClick={() => step === steps.length - 1 ? dialog.current?.close() : go(step + 1)}>{step === 0 ? 'Conhecer o sistema' : step === steps.length - 1 ? 'Começar a usar' : 'Próximo'}</button>
        </div>
      </div>
    </dialog>
  </>;
}
