# Pagamentos · PAY (pay.co.mz)

Gateway activo: **PAY** (`PAYMENTS_PROVIDER = "pay"`), cobrindo **M-Pesa, e-Mola e cartões Visa/Mastercard** através de uma só API: https://pay.co.mz/docs. Adaptador: `worker/providers/pay.ts`. (O adaptador da NetShop continua disponível em `worker/providers/netshop.ts`; para voltar a ele, `PAYMENTS_PROVIDER = "netshop"`.)

## Como funciona
1. O cliente finaliza a compra. O site cria a encomenda e pede a cobrança à PAY (`POST /api/public/v1/charges`).
   - **M-Pesa / e-Mola**: envia o número (`258…`); o cliente confirma o PIN no telemóvel. Números aceites: M-Pesa 25884/25885 · e-Mola 25886/25887/25888.
   - **Cartão**: o cliente é redireccionado para o `checkout_url` da PAY e volta ao site depois.
2. A PAY avisa o site no **callback** (`POST /api/webhooks/pay/<segredo>`, eventos `payment.succeeded` / `payment.failed`), assinado com HMAC-SHA256 (`X-Pay-Signature: t=<segundos>,v1=<hex>`, calculado sobre `t.corpo`; tolerância de 300 s).
3. O site **confirma sempre o estado na API** (`GET /charges?reference=PAY-…`) antes de dar o pagamento como feito; liberta os ficheiros e notifica cliente e administração.
4. **Rede de segurança**: se o callback se perder, o site reconcilia sozinho os pagamentos pendentes (ao abrir a página da encomenda e a cada 10 minutos).

## Credenciais (pay.co.mz → Developer)
| O quê | Onde |
|---|---|
| Merchant ID (10 dígitos) | `PAY_MERCHANT_ID`: variável no painel da Cloudflare (ou em `wrangler.toml`) |
| Wallet IDs (5 dígitos), **uma carteira por método** | variáveis `PAY_WALLET_MPESA`, `PAY_WALLET_EMOLA`, `PAY_WALLET_MKESH`, `PAY_WALLET_CARD` no painel da Cloudflare (`PAY_WALLET_ID` serve de carteira por defeito) |
| API Key `sk_live_…` | `npx wrangler secret put PAY_API_KEY` (ou segredo no painel) |
| Segredo do webhook | `npx wrangler secret put PAY_WEBHOOK_SECRET` |

## Configurar o callback
1. Administração → **Pagamentos** → PAY → **Gerar segredo** → **Copiar** o URL.
2. PAY → Developer → Webhooks: colar o URL (eventos `payment.succeeded` e `payment.failed`), clicar em «Ver segredo» → «Copiar» e guardá-lo em `PAY_WEBHOOK_SECRET`.
3. Se regenerar o segredo do URL, actualize o URL na PAY. Todas as chamadas ficam na tabela «Últimas chamadas recebidas».

## Regras e limites da PAY (implementados)
- Valores mínimos: M-Pesa **10 MT**, e-Mola **5 MT**, mKesh **10 MT**, cartão **50 MT**. Abaixo disso o cliente vê uma mensagem clara.
- Todos os métodos cobram em **MZN**. Se a moeda de exibição do site for outra, o valor é convertido para MZN no pagamento (câmbio da encomenda).
- Cada tentativa usa `Idempotency-Key` (sem dupla cobrança em repetições).
- A PAY é **100 % LIVE, sem sandbox**: teste com o valor mínimo. Para desenvolver sem dinheiro real use `PAYMENTS_PROVIDER=mock` em `.dev.vars`.
- Taxa da PAY: 10 % sobre os recebimentos (definida pela PAY).
- mKesh suportado (números 82/83), valor mínimo 10 MT. Ainda não suportado: PayFast (a pedido), pagamentos recorrentes e links de pagamento.

## Reembolsos
A API da PAY **não documenta reembolsos**. Em Administração → Encomendas, «Reembolsar» devolve um aviso: faça o reembolso no painel da PAY e use **Marcar como reembolsada (já devolvido)**, que regista a devolução e revoga os downloads. Pagamentos confirmados manualmente (transferência) não passam pelo gateway.

## Testar localmente
- Gateway simulado (`.dev.vars`: `PAYMENTS_PROVIDER=mock`): faça uma compra e use «Simular pagamento confirmado», ou simule o callback:
  `curl -X POST "http://127.0.0.1:8787/api/webhooks/mock" -H "Content-Type: application/json" -d "{\"providerRef\":\"mock_...\",\"status\":\"succeeded\"}"`
- PAY real no seu computador: a PAY tem de alcançar o seu callback por HTTPS (use um túnel, ex.: `cloudflared tunnel --url http://localhost:8787`, e ponha o endereço do túnel em «URL público do site»).

## Outros gateways
`worker/providers/_template.ts` é um modelo; registe o novo adaptador em `worker/providers/index.ts` e use o seu id em `PAYMENTS_PROVIDER`.
