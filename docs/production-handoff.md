# Produção na Vercel — 30/11/2026

## Estado da entrega

O `.env` local está preenchido e validado para importação em **Production** na Vercel. Chave AbacatePay de produção aceita, produtos ativos conferidos, webhook v2 criado e migrações de banco aplicadas. O arquivo não vai para o Git. Credenciais administrativas existentes foram preservadas. Token de administração do Supabase, segredo sem uso e senha de técnico de demonstração foram retirados do arquivo de importação; cópia anterior privada em `.tools/env-before-production-20261130.env`.

A publicação existente ainda responde **503 no webhook**, pois ainda não recebeu essas variáveis. Importar o arquivo e fazer **Redeploy** após o push. Não confundir configuração validada com um recebimento real confirmado.

## Vercel

1. Settings → Environment Variables → importar o `.env` da raiz, ambiente **Production**. Substituir variáveis antigas de mesmo nome. Usar `GRIDSTOCK_STORAGE_MODE=postgres`, `GRIDSTOCK_INITIAL_MODE=empty` e `ABACATEPAY_MODE=production`.
2. Remover eventuais `GRIDSTOCK_DB` com caminho local, `GRIDSTOCK_STORAGE_MODE=local`, `SUPABASE_SECRET_KEY` antiga e URLs de túnel. `VERCEL` é definida pela hospedagem, não pelo arquivo.
3. Fazer Redeploy da `main` atual. Usar runtime Node compatível com `node:sqlite` (o projeto foi validado em Node 22.22.1).
4. Executar `npm run billing:check`. A primeira etapa verifica chave, produtos, webhook e tabelas. A segunda exige HTTP 200 no diagnóstico autenticado publicado, sem gerar cobrança.
5. Conferir cadastro, login e abertura da empresa no domínio público. A migração operacional ocorre na primeira requisição da nova versão. Não manter versões antigas recebendo escritas nem executar scripts antigos de sincronização contra o banco após a migração.
6. Fazer uma compra real autorizada para confirmar o ciclo externo completo: webhook recebido, assinatura ativa, um lançamento financeiro, período pago e MRR. Liquidação/saldo disponível são conferidos na AbacatePay.

Não importar este `.env` de produção em Preview/Development para testes de pagamento. Usar chave e produtos sandbox separados nesses ambientes.

## Formulário do webhook

**Já cadastrado pela API. Não criar uma segunda cópia.** No painel, conferir:

| Campo | Valor |
| --- | --- |
| Versão | Webhook v2 |
| Nome | GridStock |
| URL | https://gridstock-dun.vercel.app/api/webhooks/abacatepay |
| Secret | Valor de `ABACATEPAY_WEBHOOK_SECRET` no `.env`, sem aspas |
| ID cadastrado | `webh_prod_pAjk4EzYLDPSRrkAMBhfyCQc` |

Selecionar estes oito eventos:

- `subscription.completed`
- `subscription.renewed`
- `subscription.cancelled`
- `subscription.payment_failed`
- `subscription.plan_changed`
- `checkout.refunded`
- `checkout.disputed`
- `checkout.lost`

A URL não precisa incluir o secret na query string; o provedor o entrega conforme sua configuração. O endpoint valida secret e HMAC sobre o corpo bruto. Referências oficiais: [segurança](https://docs.abacatepay.com/pages/notificacoes/seguranca), [assinaturas](https://docs.abacatepay.com/pages/webhooks/events/subscriptions).

## Produtos e comportamento

- Mensal: `prod_THHfLgDxw2t0rxFkNDx5tRDJ`, BRL 25000 centavos, `MONTHLY`, sem trial no provedor.
- Anual: `prod_GCyduHHSwP5AdTBGHyJDbg0E`, BRL 220000 centavos, `ANNUALLY`, sem trial no provedor.
- Cartão recorrente; Pix Automático permanece desabilitado. O checkout diagnóstico real foi criado como PENDING por R$ 250 e excluído sem envio de dados de cliente ou cobrança.
- O teste gratuito de 30 dias pertence ao GridStock. Ao vencer, operações são bloqueadas; login e regularização continuam disponíveis. Não existe contratação automática ao fim do teste.
- Renovação confirmada estende o período; duplicidade de evento não duplica receita. Falha de cobrança não estende acesso. Cancelamento mantém o período já pago. Estorno/contestação suspende o acesso.
- E-mails automáticos de aviso, recuperação e verificação continuam não implementados.
- Anual apresentado como oferta com desconto real frente a 12 mensalidades: R$ 3.000 comparativos, R$ 2.200/ano, economia de R$ 800 (26,7%). Sem prazo promocional inventado.

## Persistência migrada

Aplicadas no Supabase:

- `20261128000000_billing.sql`
- `20261130000000_signup_funnel.sql`
- `20261130010000_transactional_state.sql`

Em `postgres`, `gridstock_state` é a fonte de verdade operacional. Cadastro, usuários, permissões, sessões, registro de empresas e inventário são confirmados juntos, por uma atualização atômica com revisão. SQLite é apenas cache de execução, descartável. A cada requisição carrega-se uma versão confirmada. Conflitos retornam 409 sem cookie/sucesso e falhas de banco retornam 503. Leituras de páginas de empresa consultam o Postgres sem alterar o cache compartilhado. A cobrança continua em `billing_accounts`, com revisão própria.

A primeira leitura migra os dados legados em uma transação; tabelas anteriores ficam preservadas. Não voltar para a sincronização antiga depois do corte: ela deixa de representar o estado atualizado. A implementação usa um agregado JSON global, garantindo atomicidade, mas ainda exige leitura/escrita do agregado completo. É adequada como transição de consistência; não há benchmark de capacidade. Monitorar tamanho, latência e conflitos; particionar por empresa e normalizar as operações antes de volumes altos.

## Validação realizada

- `npm test`: 59 testes.
- `npm run test:billing`: 15 testes (pagamento, vencimento, renovação, cancelamento, estorno, duplicidade e isolamento).
- `npm run test:signup`: 6 testes.
- `npm run test:storage`: 6 testes (commit, conflito, indisponibilidade, rollback de cadastro, restauração de permissões legadas e bloqueio de gravação legada).
- `npm run test:access-api`: 1 teste integrado de permissões e revogação na API Next.
- Build de produção aprovado.
- Postgres real em tabelas temporárias isoladas: duas revisões iguais resultaram em um commit aceito e um rejeitado; acesso anônimo negado.
- Duas instâncias Next em modo Vercel e bancos locais distintos: cadastro simultâneo 201/409, duplicidade rejeitada, sessão/admin recuperados nas duas instâncias e página da empresa HTTP 200. Duas entradas concorrentes de 3 unidades mantiveram saldo 6 após repetir o conflito. Webhook rejeitou autenticação ausente/adulterada com 401 e aceitou diagnóstico assinado com 200. Tabelas temporárias removidas ao terminar; dados da empresa de produção preservados.
- LP desktop e celular: sem overflow horizontal nem erros JavaScript; layout inspecionado.

Nenhum pagamento real, renovação futura real ou liquidação bancária foi realizado. Essas etapas externas dependem de uma compra autorizada após importar as variáveis e publicar a nova versão.
