# Entrega e configuração — 30/11/2026

## Revisão

80 testes aprovados: 59 operacionais/segurança, 15 de cobrança e 6 de cadastro. Build de produção verificado. Consulta real à API de Modo Teste confirmou as assinaturas anteriores de R$149 e R$1200 como ACTIVE, cada uma com um pagamento e um lançamento financeiro. MRR histórico do sandbox: R$249. Esses contratos mantêm seu preço; os novos produtos são R$250 mensal e R$2200 anual. Evidências: verification/billing-audit.json e verification/admin-billing.png. O painel renderizou sem erros JavaScript.

Webhook local: 401 sem autenticação, 401 com assinatura adulterada e 200 para diagnóstico autenticado. Testes cobrem renovação, duplicidade, falha de cobrança, cancelamento, estorno, vencimento, preço contratado e isolamento. Funil corrigido para contar clique em abrir conta separadamente de contato comercial.

Não houve cobrança real, saque nem confirmação de liquidação bancária. Receita registrada é bruta; saldo disponível e liquidação dependem da AbacatePay. Valores de teste não representam dinheiro recebido.

## Limitação de produção

O cadastro público ainda retorna503 na Vercel: snapshots SQLite não garantem provisionamento transacional entre instâncias. Configurar Supabase para billing não corrige a concorrência operacional. Não remover a proteção sem migrar o provisionamento/persistência. Caminho atual suportado: servidor persistente único (VPS), processo único, disco persistente e backups. Nenhuma migração remota nem deploy manual foi feita nesta entrega. Push na main pode acionar deploy automático se o GitHub estiver conectado à hospedagem. Não anunciar vendas públicas na Vercel antes de resolver essa limitação.

## Configuração

1. O .env foi preparado para produção, com campos vazios e novo secret. A configuração de teste anterior está em .tools/env-before-production-*.env, ignorada pelo Git. Demais credenciais foram preservadas. Para retomar teste, restaure a cópia privada e use npm run dev:billing. Não use o banco sandbox com chave real.
2. Preencha ABACATEPAY_API_KEY com chave v2 de produção. O script billing:setup é exclusivo de teste. Crie no painel/API produtos BRL, sem trial no provedor: mensal price25000/cycleMONTHLY; anual price220000/cycleANNUALLY. Preencha ABACATEPAY_PRODUCT_MONTHLY e ABACATEPAY_PRODUCT_ANNUAL.
3. GRIDSTOCK_PUBLIC_URL=https://SEU-PROJETO.vercel.app (somente após corrigir persistência) ou https://app.SEUDOMINIO.com.br (VPS). Substitua pelo endereço real, sem /cadastro nem /empresa. O nome do repositório não determina a URL da hospedagem.
4. ABACATEPAY_WEBHOOK_URL=https://SEU-PROJETO.vercel.app/api/webhooks/abacatepay ou https://app.SEUDOMINIO.com.br/api/webhooks/abacatepay. Coloque o mesmo endereço no campo URL do webhook do provedor. Precisa ser acessível publicamente sem login da hospedagem.
5. Copie ABACATEPAY_WEBHOOK_SECRET do .env para o campo Secret. Cadastre subscription.completed, subscription.renewed, subscription.cancelled, subscription.payment_failed, subscription.plan_changed, checkout.refunded, checkout.disputed e checkout.lost. Salve o ID em ABACATEPAY_WEBHOOK_ID. Pix Automático permanece false até liberação na conta.
6. Se usar Supabase, configure SUPABASE_SECRET_KEY ou SUPABASE_SERVICE_ROLE_KEY no servidor e aplique as migrações 20261128000000_billing.sql e 20261130000000_signup_funnel.sql. Ainda não aplicadas remotamente. Chave secreta nunca recebe prefixo NEXT_PUBLIC.
7. Reinicie após mudar variáveis. Em Vercel, configure Settings → Environment Variables: .env local não é enviado pelo Git. Só habilite após corrigir a persistência. O segredo da aplicação e demais credenciais são privados.
8. Revise empresas antigas: trial usa a data original. Conceda cortesia quando necessário. Não há contratação automática ao expirar o teste. E-mail de verificação, recuperação e avisos ainda não implementados.
9. Em produção preparada, confira uma compra autorizada: webhook HTTP200, assinatura ativa, exatamente um lançamento e MRR correto. Reentrega não duplica receita. Confira separadamente saldo e liquidação na AbacatePay.

Referências oficiais: [eventos](https://docs.abacatepay.com/pages/webhooks/events/subscriptions) e [autenticação](https://docs.abacatepay.com/pages/notificacoes/seguranca).

## Prompt para outra IA

```text
Continue o GridStock (Next.js16.4.5/React/TypeScript/SQLite e sincronização Supabase por snapshots). Leia AGENTS.md, guias relevantes de node_modules/next/dist/docs, docs/billing.md, docs/production-handoff.md e docs/pricing-economics.md. Skill AbacatePay: skills/SKILL.md, conferindo docs oficiais v2. Copy: .agents/skills/saas-copy-10s/SKILL.md.

Implementado: /cadastro autônomo CPF/CNPJ, responsável, empresa, e-mail, senha, slug e aceite. Primeiro usuário administra apenas sua empresa. Sessão HttpOnly, 30dias sem cartão; CTAs levam ao cadastro. WhatsApp apenas comercial/suporte. Criação manual permanece. Trial vencido bloqueia operações, mantendo login/pagamentos. E-mail só contato: verificação/reset/avisos pendentes.

Preços atuais: R$250/mês ou R$2200/ano, R$183,33/mês equivalente e economia R$800 (26,67%). Mesmos recursos, até100usuários/100estoques. Checkout salva valor contratado; contratos pagos anteriores mantêm valor e MRR. Produtos de teste versionados para preços novos; produção precisa produtos próprios.

AbacatePayv2: produtos verificados, checkout recorrente, portal do cliente, webhook secret+HMAC raw body, consulta ao provedor, test/production separados. Ledger idempotente por paymentID; retorno do checkout nunca libera acesso. Cancelamento mantém período pago, estorno/contestação suspende. billing_accounts com compare-and-swap fora dos snapshots. Admin: trial/status/cortesia/MRR, financeiro automático, funil opcional signup/contact.

Código principal: src/lib/billingPlans.ts, billingService.ts, billingStore.ts, abacatepay.ts, billingAccess.ts, apiSecurity.ts, companies.ts, taxId.ts; rotas billing, webhooks/abacatepay, admin/billing, auth/register; AdminBilling/BillingPanel/SignupForm/landing. Migrações billing e signup_funnel não aplicadas remotamente.

LIMITAÇÃO: cadastro retorna503 em Vercel intencionalmente. Snapshots operacionais não são transacionais entre instâncias; migrar provisionamento e persistência antes de remover guard. Servidor persistente único foi validado. Supabase de billing sozinho não resolve. Não publicar chaves, não misturar sandbox e produção. .env preparado para produção; backup de teste privado em .tools/env-before-production-*.env. Nenhum recebimento real foi comprovado.

Verificação: npm test; npm run test:billing; npm run test:signup; npm run build (80testes). Evidências em docs/verification. Sandbox: dev:billing; túnel billing:tunnel mudaURL; billing:setup e billing:webhook:test apenas teste. PDF em docs/presentation/GridStock-guia-e-precos.pdf: oferta/custos atuais e prints históricos identificados. Respeite git status/alterações existentes, teste sua mudança e reporte limitações sem expor segredos. Faça agora a alteração que eu descrever a seguir.
```
