# 🎒 Mochila – Agenda Escolar (PWA)

App que funciona 100% offline para cadastrar disciplinas, montar a semana, ver o que levar
e receber notificações em horários programados (ex.: 20h → "Amanhã: Matemática, Português. Levar: …").

## Publicar no GitHub Pages pelo celular

1. **Descompacte o .zip** no celular.
   - Android: app *Arquivos* → toque no zip → *Extrair*.
   - iPhone: app *Arquivos* → toque no zip (ele cria uma pasta).
2. Abra **github.com** no navegador e entre na sua conta (ou crie uma, é grátis).
   - Dica: no Chrome/Safari, ative **"Versão para computador"** — os botões ficam todos visíveis.
3. Toque em **+** (canto superior) → **New repository**.
   - Nome: `mochila` · marque **Public** · toque em **Create repository**.
4. Na página do repositório, toque em **uploading an existing file** (ou *Add file → Upload files*).
5. Toque em **choose your files** e **selecione todos os arquivos** da pasta extraída
   (são 12: `index.html`, `app.js`, `core.js`, `db.js`, `sw.js`, `styles.css`,
   `manifest.webmanifest`, os 4 `.png` e este `README.md`).
6. Role até o fim e toque em **Commit changes**.
7. Vá em **Settings** → **Pages** (menu lateral).
   - *Source*: **Deploy from a branch** · *Branch*: **main** · pasta **/(root)** → **Save**.
8. Aguarde 1–2 minutos e recarregue a página de *Pages*: aparece o link
   `https://SEU-USUARIO.github.io/mochila/`.

## Instalar e ativar as notificações

- **Android (Chrome):** abra o link → menu ⋮ → **Instalar app** / *Adicionar à tela inicial*.
- **iPhone (Safari, iOS 16.4+):** abra o link → **Compartilhar** ⬆️ → **Adicionar à Tela de Início**.
  No iPhone as notificações só funcionam abrindo pelo ícone da Tela de Início.
- Abra o app pelo ícone → aba **Lembretes** → **Ativar notificações** → **Testar notificação**.

Depois de aberto uma vez, o app funciona **sem internet**.

## Como os avisos funcionam (importante)

Sem servidor, o navegador tem limites para avisos com o app totalmente fechado:

- App aberto ou em segundo plano → aviso na hora exata.
- App fechado no Android (instalado) → o Chrome verifica periodicamente; pode atrasar.
  Lembretes atrasados (até 3h) aparecem ao abrir o app.
- **Garantido:** aba Lembretes → **📅 Adicionar ao calendário**. Gera eventos semanais com alarme
  no calendário do celular, com aulas e livros de cada dia. Refaça se mudar a semana.

## Atualizar o app depois

Envie os arquivos alterados pelo mesmo *Upload files* (substituem os antigos). Para forçar todos
os celulares a pegarem a versão nova, troque `mochila-v1` por `mochila-v2` no início do `sw.js`.

Os dados ficam só no aparelho. Use **Exportar/Importar** (aba Lembretes) para backup.
