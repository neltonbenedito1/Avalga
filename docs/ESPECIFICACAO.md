# AVALGA · Especificação técnica final (v1)

## Decisões fechadas
| Tema | Decisão |
|---|---|
| Produtos | Entregáveis digitais: **PDF + DWG + imagens 3D** (privados no R2, downloads por link assinado e limitado) |
| Pagamento | Configurável **por produto**: integral (`full`) ou por fases, sinal + restante (`deposit`) |
| Moedas | Múltiplas; definidas e activadas no painel (tabela `currencies`); **preço final já com IVA**, definido por moeda |
| Idiomas | Português e Inglês (conteúdo bilingue em produtos, artigos e portfólio) |
| Tema | Automático conforme o dispositivo (`prefers-color-scheme`), sem alternador |
| Conta | Navegação livre; login/registo só ao **guardar no carrinho** ou **iniciar checkout** (Google + email) |
| Publicação | Por produto: `store`, `portfolio` ou `both` |
| Administração | 1 proprietário + funcionários com papéis/permissões; `/admin`; titularidade transferível |
| Base/hospedagem | Cloudflare **D1 + R2 + Workers/Pages**; adaptadores para migrar para Hostinger (Node/VPS) |

## Pagamentos (M-Pesa, e-Mola, Visa/Mastercard)
Abstração `PaymentProvider` (init, webhook, estado, reembolso). Opções, por ordem de recomendação:
1. **Agregador licenciado** (ex.: pawaPay, com M-Pesa e e-Mola; ou PaySuite, com M-Pesa/e-Mola) + **adquirente de cartões** (via agregador que ofereça Visa/Mastercard). Um único contrato cobre os três métodos.
2. **M-Pesa Open API directa** (Vodacom) + agregador para e-Mola e cartões.
Validar com cada fornecedor: cobertura de cartões em MZN, comissões, prazos de liquidação, aprovação de produção. Webhooks assinados e idempotentes; o estado da encomenda só muda por webhook/consulta ao fornecedor.

## Estado do desenvolvimento
- **Marco 1 (feito): site público, página inicial** igual à referência, claro/escuro, PT/EN, responsivo; API Worker base; esquema D1 completo.
- **Marco 2 (feito):** navegação por páginas (React Router); Nossos Projectos (lista e detalhe, só apreciação); Loja (categorias Modelos/Pré-projectos, pesquisa, filtro por quartos, ordenação, moeda, detalhe com o que está incluído e modelo de pagamento); Artigos escritos no site (texto, sem PDF); Contacto (formulário com validação, honeypot e limite por IP); Privacidade, Termos e Cookies em PT/EN; banner de cookies com consentimento por categoria registado na API.
- **Marco 3 (feito):** contas (email + Google, sessões em cookie HttpOnly, palavra-passe PBKDF2, limite de tentativas), login só ao guardar no carrinho/iniciar checkout, carrinho persistente, checkout multi-moeda com M-Pesa/e-Mola/cartão via interface de fornecedor, encomendas por fases, downloads protegidos, área do cliente (dados, encomendas, segurança, eliminação de conta). **Falta ligar o fornecedor real de pagamentos** (ver `docs/PAGAMENTOS.md`).
- **Marco 4 (feito):** `/admin` com primeiro acesso protegido por código, proprietário único e transferível, funcionários com categorias e permissões, produtos/categorias/catálogos/portfólio/artigos, encomendas, clientes, análises, finanças e definições (moedas, IVA). Ver `docs/ADMIN.md`.

## Notas do Marco 2
- Sem dados na API, em desenvolvimento o site usa dados de exemplo (`src/data/seed.ts`); em produção mostra estados vazios (use `VITE_USE_SEED=1` para pré-visualizar com exemplos).
- Na loja o botão é «Pedir informações no WhatsApp»; o carrinho e o checkout chegam no Marco 3 (login só nesse momento).
- Textos legais são modelos de referência, a rever por jurista (lei moçambicana e RGPD). Defina `VITE_CONTACT_EMAIL` no `.env`.
- Cookies: sem analytics/marketing antes do consentimento (ainda não há scripts desses tipos; usar `hasConsent()` ao integrar).
- Imagens de produtos/projectos, redes sociais e mensagens de contacto (tabela `contact_messages`) serão geridos no painel (Fase 2).

## Notas
- Imagens em `public/img` são recortes da referência (placeholders); substituir por originais.
- Logótipo é vectorial provisório recriado da imagem; substituir pelo oficial.
- Títulos usam terracota ligeiramente mais escura (`#9A5A45`) para contraste AA em texto pequeno; botões/linhas usam `#B8755F`.

## Marco 5 (feito)
Notificações (site e administração; emails com fila e reenvio), moeda única com câmbio real, validação de números M-Pesa/e-Mola, filtros por categoria e catálogo na loja e no portfólio, aba «Site» da administração (hero rotativa, textos, redes sociais, políticas, WhatsApp) e menu da administração recolhível. Ver `docs/NOTIFICACOES.md`.
