# Preços e resultado estimado — 30/11/2026

## Decisão aplicada

R$ 250 por empresa/mês ou R$ 2.200 por empresa/ano, conforme decisão do responsável em 30/11/2026. O anual equivale a R$ 183,33/mês, pago de uma vez, com economia de R$ 800 (26,67%) frente a 12 mensalidades. Mesmos recursos, 30 dias sem cartão e cadastro autônomo CPF/CNPJ. Produtos novos são versionados; contratos anteriores preservam seus valores.

## Infraestrutura recomendada

Para o início: uma VPS Hostinger KVM 2 em São Paulo, Ubuntu, Node compatível com node:sqlite, um processo Next.js, proxy HTTPS, SQLite em disco persistente e backup externo diário com restauração testada. Configuração prevista: GRIDSTOCK_STORAGE_MODE=local, sem a sincronização de snapshots com Supabase. É uma opção de implantação futura, não uma migração já realizada.

A escolha se baseia na arquitetura observada: banco SQLite por empresa, cache de conexões, carga de estado operacional, fotos em base64 e serialização de requisições por processo. KVM 2 oferece mais folga que KVM 1. Não há benchmark que comprove um número de clientes suportados. Os cenários financeiros de 10, 25 e 50 clientes NÃO são uma promessa de capacidade. Antes de vender nesses volumes, medir latência p95, fila, CPU, RAM, crescimento de fotos/banco e tempo de backup; migrar o acesso operacional para banco compartilhado transacional antes de escalar em múltiplas instâncias.

KVM 2: R$ 42,99/mês no contrato inicial de 24 meses, total R$ 1.031,76; renovação R$ 77,99/mês pelo mesmo período. 2 vCPU, 8 GB RAM, 100 GB NVMe. Usei renovação na conta. A VPS exige administração, atualizações e monitoramento; o custo de trabalho não vem incluído no preço da máquina. KVM 4 pode ser o próximo degrau (renovação R$ 149,99/mês), condicionado a medição.

## Premissas mensais (cenário de planejamento)

| Item | Valor | Natureza |
|---|---:|---|
| VPS KVM 2 na renovação | R$ 77,99 | Preço público pesquisado |
| Resend Pro: US$ 20, orçamento a R$ 6/US$ | R$ 120,00 | Preço público em dólar; câmbio orçamentário, não cotação atual; inclui folga cambial, revisar spread/tributos |
| Domínio .com.br: R$ 40/ano | R$ 3,33 | Referência pública Registro.br; verificar no registro |
| Backup externo/monitoramento | R$ 30,00 | Reserva estimada, sem fornecedor contratado |
| **Total fixo compartilhado (exato)** | **R$ 231,3233/mês** | Dividido entre clientes pagantes |

Resend Free pode atender o início: 3.000 e-mails/mês e 100/dia; o modelo já reserva o Pro (50.000/mês), mesmo que o uso inicial seja menor. As mensagens são para avisos e transações, não uma licença para e-mails ilimitados por cliente. Trials e cortesia também consomem recursos e não entram no denominador de pagantes.

Por empresa: reserve R$ 20/mês para suporte e operação; isso corresponde, por exemplo, a 20 minutos a R$ 60/h. Taxa de cartão orçada em 4% + R$ 0,60 por cobrança (anual: uma cobrança/ano, equivalente a R$ 0,05/mês). A AbacatePay anuncia “a partir de 3,5% + R$ 0,60”, sob consulta e D+30; confirme a taxa contratada antes de usar a projeção. Pix Automático não é presumido como habilitado. Incluí provisão ilustrativa de 10% da receita para tributos e 3% para perdas/estornos. Os 10% não são enquadramento fiscal: substituir pela alíquota efetiva com o contador.

## Conta por empresa

Mensal: R$ 250 − R$ 10,60 de taxa − R$ 25 de provisão tributária − R$ 7,50 de perdas − R$ 20 de suporte = R$ 186,90 antes dos fixos.

Anual: R$ 183,33 equivalentes/mês − R$ 7,38 de taxa − R$ 18,33 de tributos − R$ 5,50 de perdas − R$ 20 de suporte = R$ 132,12 antes dos fixos. Cálculos usam precisão completa; contribuição anual de R$ 1.585,40.

| Pagantes | Fixo por empresa/mês | Resultado no mensal | Resultado anual equivalente/mês |
|---:|---:|---:|---:|
| 1 | R$ 231,32 | -R$ 44,42 | -R$ 99,21 |
| 5 | R$ 46,26 | R$ 140,64 | R$ 85,85 |
| 10 | R$ 23,13 | R$ 163,77 | R$ 108,98 |
| 25 | R$ 9,25 | R$ 177,65 | R$ 122,86 |
| 50 | R$ 4,63 | R$ 182,27 | R$ 127,49 |

Equilíbrio: 2 mensais ou 2 anuais; carteira 50/50: 2 pagantes. Com 10 (5+5), resultado operacional estimado de R$ 1.363,76/mês. Não é lucro líquido garantido: exclui CAC, desenvolvimento, contabilidade fixa, pró-labore além do suporte e incidentes. Com R$ 300 adicionais de fixos, equilíbrio misto: 4 pagantes. CAC de R$ 200: payback aproximado de 1,07 mês no mensal e 1,51 mês equivalente no anual, antes dos fixos.

Trials e cortesia consomem recursos sem receita. Se mantiver Supabase pago, some seu custo real; R$ 150 extras reduziriam o resultado em R$ 15/empresa a 10 pagantes. Os cenários não comprovam capacidade da VPS.

## Caixa anual não é lucro imediato

Dos R$ 2.200 recebidos, reservar R$ 88,60 de taxa, R$ 220 de tributos, R$ 66 de perdas e R$ 240 de suporte anual. Antes da infraestrutura: R$ 1.585,40. A 10 pagantes, infraestrutura de R$ 277,59/contrato/ano e sobra estimada R$ 1.307,81. Não distribuir o caixa antes de reservar os 12 meses de serviço.

## Fontes e validação

Consultadas em 28/11/2026. Valores podem mudar e devem ser conferidos no checkout/contrato:

- Hostinger: https://www.hostinger.com/br/servidor-vps
- Resend: https://resend.com/pricing?product=transactional
- AbacatePay: https://www.abacatepay.com/duvidas/quanto-custa-a-abacatepay
- Registro.br: https://registro.br/dominio

As simulações são aritméticas com premissas explícitas, não uma auditoria financeira. Validar a oferta comercial com clientes e acompanhar suporte por empresa, conversão do teste, cancelamentos e margem real.
