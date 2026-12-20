# Nexus — WhatsApp Business Cloud API

Integração oficial, sem biblioteca que simula WhatsApp Web. O envio permanece **desligado por padrão**. A integração manual já existente não é removida. O módulo não cria pagamentos, não altera saldo/estoque e não registra um recebimento a partir de mensagem do cliente.

## 1. Instalar sem afetar os dados

1. Faça e confira um backup do banco de produção. Para teste ponta a ponta, use banco separado e número de teste da Meta.
2. No MySQL Workbench, na conexão TiDB correta, confirme com `SELECT DATABASE();` que o banco selecionado é `nexus` (ou o mesmo valor de DB_NAME no Render). Abra e execute `database/09_whatsapp_cloud.sql`. Não execute no banco errado. O script só cria quatro tabelas novas; não contém DELETE, DROP ou alterações das tabelas financeiras.
3. O usuário de conexão do backend precisa de SELECT/INSERT/UPDATE/DELETE nas novas tabelas. Não use root na aplicação.
4. Revise e integre a nova versão pelo GitHub; aguarde o deploy no Render. Sem as variáveis e as tabelas, a automação não funciona; o envio manual continua disponível. Não altere a configuração de Brevo, TiDB ou login.

## 2. Criar a integração na Meta

- Acesse https://developers.facebook.com/apps/ — crie ou selecione um aplicativo de negócios e adicione o caso de uso WhatsApp Business Platform / Cloud API.
- Siga **API Setup** para associar a conta comercial e número. Use inicialmente o número de teste oferecido pela Meta e adicione seu próprio número como destinatário de teste; a disponibilidade depende da conta.
- Copie o **Phone number ID** (não é o número de telefone), a versão Graph API mostrada no painel (formato vNN.0) e o token de acesso. Para produção, configure credencial de usuário de sistema de acordo com o gerenciador da Meta, com acesso ao recurso WhatsApp e permissões necessárias, como whatsapp_business_messaging. Um token temporário de teste expira. Atenda aos requisitos de cadastro, verificação e cobrança apresentados pela Meta.
- Não migre o número principal ou desconecte o WhatsApp Business que já usa sem antes confirmar com a Meta a compatibilidade de coexistência e as consequências para conversas/conta.

Links oficiais:
- https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/
- https://business.whatsapp.com/policy
- https://business.whatsapp.com/products/platform-pricing

## 3. Modelos de mensagem

Crie os modelos em pt_BR no WhatsApp Manager, categoria utilidade (sujeita à aprovação/classificação da Meta). Use os quatro parâmetros de corpo posicionais na ordem a seguir. Nenhum botão/header variável é necessário. Os modelos podem exigir exemplos para análise; nunca use dados reais de clientes nos exemplos. Configure apenas os modelos aprovados que deseja utilizar.

**nexus_venda** — resumo da venda (não é nota fiscal):

> Olá {{1}}, registramos a venda nº {{2}}. Valor total: {{3}}. Saldo em aberto: {{4}}. Para esclarecer dúvidas, fale conosco. Para não receber mais mensagens, responda PARAR.

**nexus_pagamento** — confirmação de recebimento:

> Olá {{1}}, registramos um recebimento da venda nº {{2}}. Valor recebido: {{3}}. Saldo restante: {{4}}. Se houver divergência, fale conosco. Para não receber mais mensagens, responda PARAR.

**nexus_lembrete** — aviso referente a uma venda específica:

> Olá {{1}}, este é um lembrete referente à venda nº {{2}}. Valor em aberto: {{3}}. Vencimento: {{4}}. Se já pagou, fale conosco para conferirmos. Para não receber mais mensagens, responda PARAR.

A API sempre envia modelos (inclusive dentro da janela de atendimento). A interface não permite modificar livremente o texto de mensagens automáticas. Custos e aprovação são definidos pela Meta.

## 4. Variáveis privadas no Render

Nexus > Environment > Add Environment Variable. Não compartilhe valores secretos em prints, código, commits, mensagens ou frontend. Gere dois segredos independentes executando **duas vezes** este comando no seu terminal PowerShell/VS Code:
```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

| KEY | VALUE |
| --- | --- |
| WA_ENABLED | false (só mude para true quando pronto para testar) |
| WA_GRAPH_VERSION | versão suportada indicada pela Meta, formato vNN.0 |
| WA_PHONE_NUMBER_ID | ID do número fornecido pela Meta |
| WA_ACCESS_TOKEN | token de acesso da Meta |
| WA_APP_SECRET | App Secret da aplicação Meta |
| WA_VERIFY_TOKEN | primeiro segredo aleatório, usado no webhook |
| WA_JOB_TOKEN | segundo segredo aleatório, exclusivo do agendador |
| WA_TEMPLATE_VENDA | nexus_venda (ou nome aprovado; deixe vazio para desabilitar) |
| WA_TEMPLATE_PAGAMENTO | nexus_pagamento (ou nome aprovado; deixe vazio para desabilitar) |
| WA_TEMPLATE_LEMBRETE | nexus_lembrete (ou nome aprovado; deixe vazio para desabilitar) |
| WA_MAX_DIA | 25 (limite de tentativas por dia, pode ser entre 1 e 100) |

Configure em Environment e faça redeploy. Requer Node com fetch nativo (como o Node atual do Nexus). As credenciais são usadas somente no backend. O painel não retorna os segredos.

## 5. Webhook

No app Meta, em configuração do WhatsApp/Webhooks, indique:

- Callback URL: `https://nexus-nc2e.onrender.com/integracoes/whatsapp/webhook`
- Verify token: o mesmo valor privado de WA_VERIFY_TOKEN.
- Assine o campo `messages` da conta WhatsApp Business vinculada; a Meta usa esse campo para mensagens recebidas e estados de envio.
- Se a interface exigir inscrição do aplicativo na WABA, faça essa inscrição conforme a documentação oficial.

O backend verifica HMAC SHA-256 sobre o corpo original, valida o ID do número, deduplica eventos recebidos e não reduz o estado de leitura/entrega por eventos tardios. Não baixa documentos ou imagens. Mensagens textuais ficam acessíveis somente a administradores autenticados; a rotina elimina entradas com mais de 30 dias quando executada. O painel mostra as últimas 100 entradas/saídas. Para responder, utilize o canal de atendimento do número; o Nexus registra mensagens de entrada, mas não implementa chat bidirecional com envio livre nesta versão.

## 6. Agendamento automático

A integração utiliza o agendador do GitHub Actions, porque o Render gratuito adormece sem tráfego. Em Settings > Secrets and variables > Actions > New repository secret, crie `WA_JOB_TOKEN` com o mesmo valor do Render. Em Actions, ative o workflow **Nexus WhatsApp programado** após integrar o arquivo na branch main. Ele roda aproximadamente a cada hora entre 09h17 e 19h17 (Brasília); não imprime mensagens, telefones ou segredos. Use Run workflow para uma execução de teste durante o horário permitido.

GitHub Actions pode atrasar execuções; em repositório público, a agenda pode ser desativada após 60 dias sem atividade. Monitore a última execução no painel e o histórico Actions. O plano gratuito do Render também pode sofrer cold start e indisponibilidade. Para compromisso de horário ou alta disponibilidade, use um agendador e hospedagem de produção apropriados. Não é necessário manter um navegador aberto; não é um envio em tempo real.

## 7. Ative somente depois de testar

No Nexus, abra WhatsApp > WhatsApp automático. A configuração deve constar como disponível. Para seu teste, use ambiente isolado e número que você controla. Selecione o cliente, confira o telefone e registre que houve consentimento expresso. Marque a confirmação de automação e clique em Ativar automação. Teste um registro novo feito **depois** da ativação e do consentimento (aguarde um segundo para não ficar na mesma granularidade de timestamp), execute o workflow e verifique o histórico e o webhook na Meta.

- Resumo: uma tentativa por venda ativa, nova, com cliente autorizado.
- Pagamento: uma tentativa por recebimento novo e não estornado. Uma venda com entrada pode gerar tanto resumo quanto confirmação se ambos os modelos estiverem ativos.
- Lembrete: 3 dias antes do vencimento, no dia e 3 dias depois; somente fiado ativo com saldo positivo. No máximo um lembrete diário por cliente. Inclui dívidas anteriores se autorizadas e dentro de uma dessas datas.
- Vendas/pagamentos são elegíveis por até 48h, a partir da ativação e consentimento. Eventos anteriores à ativação/consentimento não são disparados retrospectivamente. Passada a janela, não há recuperação automática.
- Máximo de 10 tentativas por execução e teto diário configurado de 25 por padrão; se houver atraso/volume alto, alguns lembretes podem perder a janela.
- O telefone atual deve coincidir com o número consentido. Revogue autorização anterior se o cadastro mudar. Uma resposta PARAR (ou outro comando explícito como SAIR/STOP) desautoriza o número. Registre de novo o consentimento apenas se o cliente pedir.
- O status **Aceito** não é prova de entrega. Enviado/Entregue/Lido dependem da chegada de webhooks autênticos. Em caso de falha ou resultado incerto, não há reenvio automático deliberadamente; confira na Meta antes de reenviar manualmente.
- Os valores são recalculados no banco antes de cada chamada, porém não é possível tornar o envio externo e uma alteração financeira concorrente uma única transação. Em caso de pagamento/estorno registrado simultaneamente ao envio, trate a divergência no atendimento.

## 8. Parada e rollback

No painel, clique em Pausar novos envios. A pausa é verificada antes de cada chamada; uma mensagem que já está em trânsito pode ser entregue. Emergência: mude WA_ENABLED para false, desative o workflow em Actions e faça redeploy. Não apague as tabelas para evitar perder o consentimento e as chaves de deduplicação.

Se quiser reverter o código, faça revert da alteração no GitHub e mantenha as tabelas. Revogue/rotacione tokens expostos ou não utilizados. Antes de trocar de número remetente, pause e revise a autorização dos contatos.

## 9. Testes de desenvolvimento

```powershell
cd backend
node --test tests/*.test.js
cd ../frontend
node --test tests/*.test.mjs
npm ci
npm run build
```

Os testes unitários usam dados fictícios e transportes simulados, sem enviar mensagens reais. Faça homologação com TiDB e Meta antes da produção; variáveis, modelos, credenciais, banco e agendador precisam ser configurados no seu ambiente.
