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
