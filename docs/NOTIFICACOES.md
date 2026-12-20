# Notificações, câmbio e conteúdo do site

## Notificações
**Clientes (no site: sino no cabeçalho + email)**
- Sempre (dados da conta): compra finalizada, pagamento confirmado (inclui confirmação manual pela administração), ficheiros disponíveis, reembolso, cancelamento e pagamento não concluído.
- Só com consentimento («Quero receber novidades…» no registo ou em A minha conta): novos artigos, projectos do portfólio e produtos. Cada publicação notifica uma só vez.

**Administração (sino «Notificações» no menu + email opcional)**: nova encomenda, pagamento confirmado, compra finalizada, pagamento falhado, nova mensagem de contacto e novo cliente. Cada utilizador só vê o que as suas permissões permitem. Os emails de alerta vão para os endereços definidos em Definições.

## Envio de emails (Resend)
Os emails entram numa fila (`email_outbox`) e são enviados logo a seguir ao pedido; falhas são repetidas (até 5 vezes) pela tarefa agendada (cada 10 min).
1. Crie conta no fornecedor (Resend) e **verifique o seu domínio** (registos DNS SPF/DKIM) para enviar a partir de `no-reply@o-seu-dominio`. Confirme no site do fornecedor os limites do plano gratuito.
2. Chave de API: `npx wrangler secret put RESEND_API_KEY`
3. No `wrangler.toml`: `EMAIL_PROVIDER = "resend"`, `EMAIL_FROM = "AVALGA <no-reply@o-seu-dominio>"`, `SITE_URL = "https://www.o-seu-dominio"`.
4. Publicar: `npm run deploy`. Sem fornecedor configurado, os emails ficam em fila (expiram ao fim de 7 dias).
- Desenvolvimento: `EMAIL_PROVIDER=console` (em `.dev.vars`) escreve os emails no terminal do `api:dev`, sem os enviar.
- Outro fornecedor (Brevo, Mailgun…): trocar `sendEmail()` em `worker/notify.ts`.
- Os emails de novidades devem permitir cancelar: há ligação para «A minha conta» onde se desactiva a opção.

## Câmbio e moeda única
- **Moeda de exibição**: escolhida em Administração → Definições; é a única moeda mostrada no site e na administração (preços, carrinho, encomendas, finanças, análises). Não há cartões nem relatórios por moeda.
- Cada produto tem **um preço** numa moeda (a da definição do preço); o site converte para a moeda de exibição com taxas reais (ExchangeRate-API, acesso aberto, actualização diária; os termos do acesso aberto pedem atribuição, ver nota abaixo). Sem taxas reais usa a última guardada.
- A encomenda grava o câmbio do momento (`fx_to_mzn`); os relatórios convertem tudo para a moeda de exibição com esse câmbio.
- M-Pesa e e-Mola cobram em MZN: se a moeda de exibição for outra, o valor cobrado é convertido para MZN e guardado em `payments.charged_*`.
- Números móveis validados por operadora: **M-Pesa (Vodacom) +25884, +25885** · **e-Mola (Movitel) +25886, +25887, +25888** (no site e no servidor).

## Filtros da loja e dos projectos
As categorias e catálogos criados na administração aparecem como filtros na Loja e em Nossos Projectos (só os que têm itens activos). Nos projectos do portfólio escolhe-se categoria e catálogo no formulário.

## Aba «Site» (administração)
Hero (várias imagens, rotativa ou principal), imagem «Sobre Nós», textos «Sobre Nós» e «Visão» (PT/EN), redes sociais (sem link = não aparece), políticas de privacidade e termos de uso (editáveis; vazio = texto modelo) e número de WhatsApp. Permissão: `site.manage`.

> Nota: a atribuição à ExchangeRate-API foi removida do rodapé a pedido. Os termos do acesso aberto exigem atribuição; para não depender dela, use um plano pago do serviço ou outra fonte de taxas (alterar `getRates()` em `worker/fx.ts`).
