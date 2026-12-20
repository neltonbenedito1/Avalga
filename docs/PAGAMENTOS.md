# Pagamentos · NetShop (netshop.co.mz)

Gateway activo: **NetShop** (`PAYMENTS_PROVIDER = "netshop"`), cobrindo **M-Pesa, e-Mola e cartões Visa/Mastercard** através de uma só API: https://www.netshop.co.mz/docs. Adaptador: `worker/providers/netshop.ts`.

## Como funciona
1. O cliente finaliza a compra. O site cria a encomenda e pede a cobrança à NetShop (`POST /api/v1/charges`).
   - **M-Pesa / e-Mola**: envia o número (`+258…`); o cliente confirma o PIN no telemóvel. Números aceites: M-Pesa +25884/+25885 · e-Mola +25886/+25887/+25888.
   - **Cartão**: o cliente é redireccionado para a página segura da NetShop e volta ao site depois.
2. A NetShop avisa o site no **callback** (`POST /api/webhooks/netshop/<segredo>`, evento `charge.paid` / `charge.failed`).
3. O site **confirma sempre o estado na API da NetShop** (`GET /charges/{id}`, a fonte de verdade) antes de dar o pagamento como feito; liberta os ficheiros e notifica cliente e administração.
4. **Rede de segurança**: se o callback se perder, o site reconcilia sozinho os pagamentos pendentes (ao abrir a página da encomenda e a cada 10 minutos).

## Credenciais (painel NetShop → Developers)
| O quê | Onde |
|---|---|
| Wallet ID (6 dígitos) | `NETSHOP_WALLET_ID` em `wrangler.toml` |
| API Key `ns_live_…` | `npx wrangler secret put NETSHOP_API_KEY` |
| Segredo do webhook | `npx wrangler secret put NETSHOP_WEBHOOK_SECRET` |

## Configurar o callback
1. Administração → **Pagamentos** → NetShop → **Gerar segredo** → **Copiar** o URL.
2. NetShop → webhooks: colar o URL (eventos `charge.*`) e guardar o segredo do webhook como acima.
3. Se regenerar o segredo do URL, actualize o URL na NetShop. Todas as chamadas ficam na tabela «Últimas chamadas recebidas».

## Regras e limites da NetShop (implementados)
- Valores mínimos: M-Pesa, e-Mola e mKesh **10 MT**; cartão **1 MT** (ZAR: R 10). Abaixo disso o cliente vê uma mensagem clara.
- M-Pesa e e-Mola cobram em **MZN**; cartões em **MZN ou ZAR**. Se a moeda de exibição do site for outra, o valor é convertido para MZN no pagamento (câmbio da encomenda).
- Cada tentativa usa `Idempotency-Key` (sem dupla cobrança em repetições).
- A NetShop é **100 % LIVE, sem ambiente de testes**: teste com o valor mínimo e reembolse. Para desenvolver sem dinheiro real use `PAYMENTS_PROVIDER=mock` em `.dev.vars`.
- Ainda não suportado: mKesh (a pedido), pagamentos recorrentes e links de pagamento.

## Reembolsos
Administração → Encomendas → **Reembolsar**: pede o reembolso total à NetShop (`POST /refunds`), marca a encomenda como reembolsada e revoga os downloads. Se a NetShop tiver os reembolsos automáticos desactivados, reembolse no painel da NetShop e use **Marcar como reembolsada (já devolvido)**. Pagamentos confirmados manualmente (transferência) não passam pelo gateway.

## Testar localmente
- Gateway simulado (`.dev.vars`: `PAYMENTS_PROVIDER=mock`): faça uma compra e use «Simular pagamento confirmado», ou simule o callback:
  `curl -X POST "http://127.0.0.1:8787/api/webhooks/mock" -H "Content-Type: application/json" -d "{\"providerRef\":\"mock_...\",\"status\":\"succeeded\"}"`
- NetShop real no seu computador: a NetShop tem de alcançar o seu callback por HTTPS (use um túnel, ex.: `cloudflared tunnel --url http://localhost:8787`, e ponha o endereço do túnel em «URL público do site»).

## Outros gateways
`worker/providers/_template.ts` é um modelo; registe o novo adaptador em `worker/providers/index.ts` e use o seu id em `PAYMENTS_PROVIDER`.
