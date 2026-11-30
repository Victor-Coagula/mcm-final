# MCM Taekwondo desde 1989

Site Node.js + Express com notícias, upload de fotos e painel administrativo.

## Estrutura

```text
meu-site/
├── index.html
├── style.css
├── script.js
├── package.json
├── server.js
├── data/
│   ├── posts.json
│   ├── teachers.json
│   └── settings.json
└── public/
    ├── admin.html
    ├── imagens/
    │   ├── logo-mcm-atual.jpeg
    │   ├── mcm-logo.png
    │   └── mcm-topo-original.png
    ├── materiais/
    │   └── portfolio-vf.pdf
    ├── css/
    │   └── admin.css
    ├── js/
    │   └── admin.js
    └── uploads/             # criada automaticamente ao enviar uma foto
```

## Executar

É necessário ter o Node.js instalado.

```bash
npm install
```

- Site: http://localhost:3000
- Painel: http://localhost:3000/admin

Antes de iniciar, configure credenciais fortes e únicas no ambiente (não as salve no repositório). Exemplo no PowerShell:

```powershell
$env:ADMIN_USER = "seu-usuario"
$env:ADMIN_PASSWORD = "sua-senha-forte"
$env:SESSION_SECRET = "uma-chave-aleatoria-longa"
npm start
```

No painel, use as abas **Publicações**, **Professores** e **Link do Google Forms**. O cadastro de professores inclui foto, nome, graduação e descrição. O portfólio em PDF fica disponível na página inicial dentro de um visualizador com moldura de livro.

## Publicar no Render

Crie ou sincronize um Blueprint usando o `render.yaml` na raiz deste repositório. Ele configura o serviço Node.js com disco persistente de 1 GB: notícias, professores, link do Google Forms e fotos enviadas pelo painel ficam em `/var/data` e sobrevivem a reinícios e deploys. O disco requer um serviço pago e pode gerar cobrança adicional no Render.

Configure `ADMIN_USER` e `ADMIN_PASSWORD` como segredos no Render; `SESSION_SECRET` é gerado pelo Blueprint. Na primeira inicialização do disco, os arquivos JSON iniciais do repositório são copiados para o armazenamento persistente.

## Onde editar

- `index.html`: conteúdo e seções da página pública.
- `style.css`: visual e responsividade da página pública.
- `script.js`: notícias, busca e filtro.
- `data/teachers.json`: professores cadastrados.
- `data/settings.json`: link público do Google Forms.
- `public/admin.html`: painel administrativo.
- `public/css/admin.css` e `public/js/admin.js`: visual e comportamento do painel.
- `server.js`: API, login e upload de fotos.
- `data/posts.json`: notícias cadastradas.
