# Radar Ofertas 360 — Plataforma Web de Curadoria & Descoberta de Ofertas

> **"Por que perder horas pesquisando preços? O Radar pesquisa ofertas para você!"**

O **Radar Ofertas 360** é uma plataforma web moderna de vitrine, descoberta e redirecionamento inteligente para promoções, achadinhos e superofertas em 12 departamentos essenciais.

Esta entrega contempla a **aplicação estática completa (GitHub Pages Ready)** em modo demonstração — sem venda direta e sem coleta invasiva de dados — acompanhada de toda a **arquitetura de referência para backend, banco de dados PostgreSQL e API RESTful**.

---

## Principais Funcionalidades

1. **Vitrine Responsiva & Identidade Visual Oficial**:
   - Paleta corporativa em **Azul Marinho (`#0B1F3A`)**, **Amarelo Solar (`#FFF04A`)**, **Vermelho Oferta (`#E62E2D`)**, **Branco (`#FFFFFF`)** e **Cinza Claro (`#F8FAFC`)**.
   - Tipografia de alto contraste com *Plus Jakarta Sans* (títulos) e *Inter* (interface e preços).
   - Imagens de produtos rigorosamente padronizadas em proporção **4:3 (`800x600px` WebP)**, sem sobreposição de texto promocional poluindo a fotografia do item.
2. **Catálogo Completo (60 Ofertas • 12 Categorias • 5 Banners)**:
   - **12 Departamentos**: *Superofertas, Automotivos, Eletrodomésticos, Casa e Cozinha, Eletrônicos, Informática, Moda e Calçados, Beleza e Saúde, Ferramentas, Esportes e Lazer, Pet Shop* e *Outros Achadinhos*.
   - **Carrossel Hero Interativo** com 5 banners promocionais, navegação por setas/indicadores e redirecionamento direto para o departamento correspondente.
3. **Motor de Busca, Filtros e Ordenação em Tempo Real**:
   - Busca normalizada (ignora acentos e maiúsculas/minúsculas).
   - Filtro combinado por Categoria, Subcategoria dinâmica, Percentual Mínimo de Desconto e Selo *Achadinho Radar*.
   - Ordenação por Relevância, Maior Desconto, Menor Preço, Maior Preço e Mais Recentes, com paginação fluida.
4. **Painel Administrativo Demo (CRUD Completo)**:
   - Acessível pelo botão **Painel Admin** no cabeçalho ou rodapé.
   - Permite cadastrar, editar, pausar/ativar e excluir ofertas, gerenciar banners, visualizar KPIs de cliques e exportar o arquivo `data/catalog.json` atualizado.
5. **Conformidade LGPD & Transparência**:
   - Aviso claro de vitrine de demonstração sem venda direta.
   - Banner de consentimento para armazenamento local (`localStorage`), Política de Privacidade e Termos de Uso.

---

## Estrutura de Pastas do Projeto

```text
radar-ofertas-360/
├── index.html                          # Aplicação principal (Vitrine, Modais, Admin Demo)
├── .nojekyll                           # Garante publicação direta no GitHub Pages
├── assets/
│   ├── css/
│   │   └── styles.css                  # Design System, Tokens e Layout Responsivo
│   ├── js/
│   │   └── app.js                      # Motor de busca, filtros, paginação, favoritos e Admin CRUD
│   └── img/
│       ├── brand/                      # logo.svg e favicon.svg oficiais
│       ├── banners/                    # 5 banners promocionais WebP (1200x400)
│       ├── categories/                 # 12 capas de departamentos WebP (400x300)
│       └── products/                   # 60 imagens de produtos WebP 4:3 (800x600)
├── data/
│   └── catalog.json                    # Base estruturada com categorias, banners e 60 ofertas
├── backend-architecture/
│   ├── sql/schema.sql                  # Modelagem relacional PostgreSQL/Supabase
│   └── api-spec/openapi.yaml           # Contrato RESTful OpenAPI 3.1
├── docs/
│   └── ARCHITECTURE-AND-DEPLOY.md      # Documentação técnica, fluxo de dados e guia de publicação
└── .github/workflows/
    └── deploy-pages.yml                # Pipeline CI/CD automatizado para GitHub Pages
```

---

## Como Executar Localmente ou Publicar no GitHub Pages

### Execução Local
Como o projeto carrega `data/catalog.json` via `fetch()`, utilize qualquer servidor HTTP estático:

```bash
cd radar-ofertas-360
python3 -m http.server 8080
# Acesse http://localhost:8080 no navegador
```

### Publicação no GitHub Pages
1. Crie um repositório no GitHub e envie todos os arquivos da pasta `radar-ofertas-360/`.
2. Acesse **Settings → Pages** e selecione **GitHub Actions** (ou branch `main` / pasta `/root`).
3. O workflow `.github/workflows/deploy-pages.yml` validará automaticamente o JSON e todas as 77 imagens WebP antes de publicar o site.
