# Pagamentos e teste local

## Oferta

Completo mensal: R$ 250/mês. Completo anual: R$ 2.200/ano (R$ 183,33/mês equivalente; economia de R$ 800). Mesmos recursos, até 100 usuários e 100 estoques. Operações maiores têm proposta comercial. Preço inicial é uma hipótese de posicionamento; referência consultada em 28/11/2026: https://www.bling.com.br/planos-e-precos.

O teste dura 30 dias desde a criação da empresa, sem cartão. A abertura da conta é autônoma em /cadastro, com escolha de CPF ou CNPJ, nome, empresa, e-mail, endereço de acesso, senha e aceite de termos. A primeira conta é administradora da empresa. A plataforma também pode criar empresas manualmente. Ao vencer, as APIs operacionais bloqueiam o acesso e o bootstrap remove dados de estoque da resposta. Login por CPF ou CNPJ, logout e pagamentos continuam disponíveis. Somente o administrador da empresa pode contratar e abrir o portal.

Se o cliente assinar durante o teste, a cobrança começa imediatamente. A assinatura não recebe outros 30 dias no provedor. Cancelamento mantém o período pago; estorno/contestação suspende acesso. Falha de renovação não prorroga o acesso. Cortesia é concedida pela plataforma com motivo e prazo opcional e não entra no MRR. Uma recorrência existente deve ser cancelada antes da cortesia.

## Ambiente preparado

O `.env` foi preparado para preencher produção. A cópia privada `.tools/env-before-production-*.env` preserva chave e produtos de teste. Restaure essa cópia para executar os passos locais abaixo. Veja `docs/production-handoff.md`. Segredos não entram no Git. `ABACATEPAY_WEBHOOK_ID` identifica o webhook criado pelo responsável. `ABACATEPAY_MODE=test` separa simulações de produção. Pix Automático só é habilitado por `ABACATEPAY_PIX_AUTOMATIC=true` após liberação na conta.

1. Execute `npm run dev:billing` para iniciar em http://localhost:3000 com SQLite isolado em `data/billing-sandbox/`. Não usa o Supabase nem os dados operacionais existentes.
2. Em outro terminal, execute `npm run billing:tunnel`. O cloudflared portátil já está instalado em `.tools/`. O proxy expõe somente POST `/api/webhooks/abacatepay`.
3. A URL `trycloudflare.com` muda a cada reinício. Atualize `ABACATEPAY_WEBHOOK_URL` no `.env` com a URL HTTPS e o caminho do webhook. Atualize o webhook no dashboard; remova cadastros locais antigos que não serão mais usados.
4. `npm run billing:setup` verifica/cria os produtos do Modo Teste e cadastra um webhook quando não existe para a URL. Não duplica produtos. Não é um instalador de produção.
5. Reinicie o servidor após alterar variáveis. `GRIDSTOCK_PUBLIC_URL=http://localhost:3000` é o endereço de retorno do checkout. A URL do túnel é exclusiva para o webhook e não serve para navegar no sistema.
6. Execute `npm run billing:webhook:test` para verificar rejeição de autenticação inválida e aceitação de evento diagnóstico. Para testar o túnel: `npm run billing:webhook:test -- https://SEU-TUNEL.trycloudflare.com/api/webhooks/abacatepay`.
7. Na empresa de teste, abra Plano e pagamentos, escolha o ciclo e use “Preencher com dados fictícios” no checkout. Confirme “Modo simulação” e clique “Simular Pagamento”. Nenhum dinheiro real é cobrado.

Empresa preparada: `/empresa/teste-abacatepay`, CPF fictício `52998224725`, senha `GridStock-teste-local-2026`. As credenciais do administrador exclusivo do sandbox estão em `.tools/billing-admin.json`. Esses acessos são apenas locais e não são contas de produção.

## Persistência e publicação futura

As migrações de billing, funil e persistência transacional foram aplicadas no Supabase em 30/11/2026. O `.env` local está preenchido para Production; falta importá-lo na Vercel e fazer Redeploy. Consulte [a entrega de produção](production-handoff.md). O teste local usa banco isolado.

Cobranças ficam na tabela dedicada `billing_accounts`, fora dos snapshots legados de `app_meta`. Atualizações usam revisão com compare-and-swap para concorrência. RLS impede acesso de clientes anônimos/autenticados. Não habilitar o fluxo em Vercel sem a migração e a chave do servidor.

Na publicação, configure chave v2 de produção, `ABACATEPAY_MODE=production`, produtos de produção com valores/ciclos corretos e sem trial adicional, secret novo, `GRIDSTOCK_PUBLIC_URL` com a URL HTTPS da aplicação e webhook HTTPS de produção. A conta precisa ter assinaturas habilitadas. Produtos e webhook do Modo Teste não funcionam em produção.

Empresas antigas usam sua data original de criação para calcular o teste: empresas com mais de 30 dias ficarão bloqueadas. Antes de publicar, revise essas empresas e conceda cortesia quando cabível.

## Administração e observabilidade

O painel inicial da plataforma mostra trial, prazo, plano, MRR e cortesia. O financeiro incorpora pagamentos confirmados automaticamente, sem edição manual desses lançamentos. MRR anual é o valor anual dividido por 12; cortesia, canceladas, pausadas e testes são excluídos. O funil mede seções vistas e cliques por sessão/dia apenas com autorização opcional, sem atribuir automaticamente um visitante a uma empresa. E-mails de aviso de trial não foram implementados, conforme solicitado.

O retorno do checkout nunca libera acesso por si só. Webhooks exigem secret e HMAC do corpo bruto, modo correto, correspondência entre empresa, checkout, assinatura e valor, com consulta à API do provedor. Eventos repetidos não duplicam recebimentos. O botão “Já paguei” reconcilia a assinatura; a confirmação financeira continua dependendo do webhook. Se o túnel estiver desligado durante o pagamento, use a reentrega do evento no dashboard da AbacatePay depois de ligá-lo.

Verificações: `npm test`, `npm run test:billing`, `npm run build`. Documentação oficial: https://docs.abacatepay.com/pages/subscriptions/create e https://docs.abacatepay.com/pages/notificacoes/seguranca.

## Cadastro autônomo

A rota /api/auth/register aceita somente os campos públicos definidos, ignora permissões, limites e datas enviados pelo cliente, valida CPF/CNPJ (incluindo o formato alfanumérico), impede duplicidade de documento/e-mail e entrega sessão HttpOnly. O e-mail é registrado como contato; verificação de e-mail e recuperação por e-mail ainda não foram implementadas.

A criação pública na Vercel exige `GRIDSTOCK_STORAGE_MODE=postgres` e a migração `20261130010000_transactional_state.sql`. Cadastro, sessões e inventário usam um estado atômico versionado no Postgres; conflitos entre instâncias retornam 409 sem sobrescrever dados. O SQLite é cache temporário. O modo local continua disponível para testes/VPS. A ativação no domínio público depende da importação das variáveis e do redeploy descritos na entrega de produção.

## Convite durante o teste gratuito

Administradores de empresas em trial recebem um convite para assinar após os primeiros dois dias de teste, com intervalo mínimo de 48 horas entre exibições. O registro fica na conta de cobrança, compartilhado entre dispositivos, administradores e instâncias; atualizar a página não reinicia o intervalo. Contas com assinatura, pagas, em cortesia, revogadas ou com teste vencido não recebem o convite.

O convite só aparece com a página visível, sem outra janela de operação aberta e fora da tela de pagamentos. Pode ser fechado pelo botão, por Escape ou por “Continuar meu teste grátis”. “Ver planos e assinar” abre os planos existentes, sem iniciar cobrança automaticamente. O texto informa que a cobrança começa ao contratar. Não depende de novas variáveis de ambiente ou migração SQL.
