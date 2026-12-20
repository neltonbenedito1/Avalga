import type { Lang } from "../i18n";
type Doc = { updated: string; sections: { h: string; p: string[] }[] };
const E = import.meta.env.VITE_CONTACT_EMAIL ?? "info@avalga.co.mz";

export const LEGAL: Record<"privacy" | "terms" | "cookies", Record<Lang, Doc>> = {
  privacy: {
    pt: { updated: "2025-01-01", sections: [
      { h: "1. Quem somos", p: [`A AVALGA (Plano & Construção) é responsável pelo tratamento dos dados pessoais recolhidos neste site. Contacto: ${E}.`] },
      { h: "2. Dados que recolhemos", p: ["Dados de conta (nome, email, telefone, identificador Google), dados de encomenda e pagamento (não guardamos dados de cartão nem credenciais de carteiras móveis; são tratados pelos prestadores de pagamento), mensagens enviadas pelo formulário de contacto e dados técnicos de navegação, quando consentidos."] },
      { h: "3. Finalidades e bases legais", p: ["Executar contratos (encomendas, entrega de ficheiros), responder a pedidos, cumprir obrigações legais e fiscais, garantir a segurança do site e, com consentimento, análise de utilização e marketing."] },
      { h: "4. Partilha e transferências", p: ["Partilhamos dados apenas com prestadores necessários (alojamento, pagamentos, autenticação Google, análise). Pode haver transferências internacionais, protegidas por garantias adequadas."] },
      { h: "5. Conservação", p: ["Conservamos os dados pelo tempo necessário às finalidades e às obrigações legais (por exemplo, registos fiscais)."] },
      { h: "6. Os seus direitos", p: ["Pode aceder, rectificar, apagar, limitar, opor-se e pedir a portabilidade dos seus dados, e retirar o consentimento a qualquer momento, através do contacto acima ou da área de cliente."] },
      { h: "7. Segurança", p: ["Aplicamos medidas técnicas e organizativas adequadas, incluindo cifragem em trânsito, controlo de acessos e separação entre contas de clientes e de administração."] },
      { h: "8. Alterações", p: ["Podemos actualizar esta política. A data da última actualização consta no topo da página."] },
    ] },
    en: { updated: "2025-01-01", sections: [
      { h: "1. Who we are", p: [`AVALGA (Plano & Construção) is the controller of personal data collected on this site. Contact: ${E}.`] },
      { h: "2. Data we collect", p: ["Account data (name, email, phone, Google identifier), order and payment data (we do not store card data or mobile wallet credentials; payment providers process them), messages sent through the contact form and technical browsing data, where consented."] },
      { h: "3. Purposes and legal bases", p: ["Performing contracts (orders, file delivery), answering requests, meeting legal and tax obligations, keeping the site secure and, with consent, usage analytics and marketing."] },
      { h: "4. Sharing and transfers", p: ["We share data only with necessary providers (hosting, payments, Google sign-in, analytics). International transfers may occur, protected by appropriate safeguards."] },
      { h: "5. Retention", p: ["We keep data for as long as needed for the purposes and legal obligations (for example, tax records)."] },
      { h: "6. Your rights", p: ["You may access, rectify, erase, restrict, object to and port your data, and withdraw consent at any time, using the contact above or your customer area."] },
      { h: "7. Security", p: ["We apply appropriate technical and organisational measures, including encryption in transit, access control and separation between customer and administration accounts."] },
      { h: "8. Changes", p: ["We may update this policy. The date of the last update is shown at the top of the page."] },
    ] },
  },
  terms: {
    pt: { updated: "2025-01-01", sections: [
      { h: "1. Aceitação", p: ["Ao usar este site e comprar projectos, aceita estes Termos de Uso."] },
      { h: "2. Produtos digitais", p: ["Os projectos são entregues como ficheiros digitais (PDF, DWG e imagens 3D) após confirmação do pagamento. O que está incluído é descrito em cada produto."] },
      { h: "3. Licença de uso", p: ["A compra concede uma licença pessoal, não exclusiva e intransmissível para construir o projecto uma única vez. É proibido revender, partilhar ou publicar os ficheiros."] },
      { h: "4. Preços e pagamento", p: ["Os preços incluem IVA e são apresentados na moeda seleccionada. O pagamento pode ser integral ou em fases, conforme indicado no produto, através de M-Pesa, e-Mola ou cartão Visa/Mastercard."] },
      { h: "5. Responsabilidade técnica", p: ["Os modelos e pré-projectos são pontos de partida. A adaptação ao terreno, o licenciamento e o cumprimento da regulamentação local são da responsabilidade do adquirente, salvo contratação de serviços adicionais."] },
      { h: "6. Devoluções", p: ["Sendo conteúdos digitais entregues de imediato, não há reembolso após o download, salvo defeito comprovado nos ficheiros ou imposição legal."] },
      { h: "7. Propriedade intelectual", p: ["Todo o conteúdo do site pertence à AVALGA ou aos seus licenciantes e está protegido por direitos de autor."] },
      { h: "8. Lei aplicável", p: ["Estes termos regem-se pela lei da República de Moçambique. Os tribunais competentes são os de Maputo, sem prejuízo de direitos imperativos do consumidor."] },
    ] },
    en: { updated: "2025-01-01", sections: [
      { h: "1. Acceptance", p: ["By using this site and buying projects, you accept these Terms of Use."] },
      { h: "2. Digital products", p: ["Projects are delivered as digital files (PDF, DWG and 3D images) after payment is confirmed. What is included is described on each product."] },
      { h: "3. Licence", p: ["A purchase grants a personal, non-exclusive, non-transferable licence to build the project once. Reselling, sharing or publishing the files is prohibited."] },
      { h: "4. Prices and payment", p: ["Prices include VAT and are shown in the selected currency. Payment may be in full or in stages, as stated on the product, via M-Pesa, e-Mola or Visa/Mastercard."] },
      { h: "5. Technical responsibility", p: ["Models and pre-projects are starting points. Adapting to the plot, permitting and compliance with local regulations are the buyer's responsibility, unless additional services are hired."] },
      { h: "6. Refunds", p: ["As digital content is delivered immediately, there are no refunds after download, except for proven file defects or where required by law."] },
      { h: "7. Intellectual property", p: ["All site content belongs to AVALGA or its licensors and is protected by copyright."] },
      { h: "8. Governing law", p: ["These terms are governed by the laws of the Republic of Mozambique, with courts in Maputo, without prejudice to mandatory consumer rights."] },
    ] },
  },
  cookies: {
    pt: { updated: "2025-01-01", sections: [
      { h: "1. O que são cookies", p: ["Pequenos ficheiros guardados no seu dispositivo que permitem o funcionamento do site e a recordação das suas escolhas."] },
      { h: "2. Necessários", p: ["Sessão de início de sessão, segurança, idioma, moeda e registo do seu consentimento. Não requerem consentimento."] },
      { h: "3. Análise", p: ["Medem visitas e comportamento de navegação para melhorarmos o site. Só são activados com o seu consentimento."] },
      { h: "4. Marketing", p: ["Medem campanhas e personalizam anúncios. Só são activados com o seu consentimento."] },
      { h: "5. Gerir preferências", p: ["Pode alterar ou retirar o consentimento a qualquer momento em «Preferências de cookies», no rodapé. Pode também apagar cookies nas definições do navegador."] },
    ] },
    en: { updated: "2025-01-01", sections: [
      { h: "1. What cookies are", p: ["Small files stored on your device that let the site work and remember your choices."] },
      { h: "2. Necessary", p: ["Sign-in session, security, language, currency and your consent record. They do not require consent."] },
      { h: "3. Analytics", p: ["Measure visits and browsing behaviour so we can improve the site. Only enabled with your consent."] },
      { h: "4. Marketing", p: ["Measure campaigns and personalise ads. Only enabled with your consent."] },
      { h: "5. Managing preferences", p: ["You can change or withdraw consent at any time via “Cookie preferences” in the footer. You can also delete cookies in your browser settings."] },
    ] },
  },
};
