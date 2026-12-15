# Arquitetura Técnica, Fluxo de Dados e Guia Operacional — Radar Ofertas 360

## 1. Visão Arquitetural

O **Radar Ofertas 360** foi projetado sob uma arquitetura híbrida evolutiva:

- **Camada 1 — Vitrine Estática de Alta Disponibilidade (Atual / GitHub Pages)**:
  - Zero dependência de servidor backend para leitura, garantindo latência mínima, custo zero de hospedagem e disponibilidade global via CDN.
  - Estado da aplicação gerenciado em memória (`state`) sincronizado com `data/catalog.json` e `localStorage` do navegador.
- **Camada 2 — Evolução Full-Stack & Telemetria (Pronta para Produção)**:
  - Esquema relacional completo em `backend-architecture/sql/schema.sql` (PostgreSQL 16 / Supabase).
  - Especificação de API REST em `backend-architecture/api-spec/openapi.yaml` com endpoint dedicado de redirecionamento `/v1/go/{skuCode}` (HTTP 302) e registro anônimo de cliques sem dados pessoais identificáveis (PII).

## 2. Regras de Curadoria & Qualidade Visual

- **Proporção de Mídia**: Todos os cards de produto utilizam contêiner `aspect-ratio: 4 / 3` com `object-fit: cover`, evitando cortes abruptos ou distorções.
- **Limpeza Visual**: As fotografias de produtos permanecem limpas no centro do enquadramento; informações de preço, parcelamento e desconto são renderizadas exclusivamente em HTML/CSS semântico para acessibilidade e indexação SEO.
- **Transparência Comercial**: Nenhum checkout ocorre dentro do domínio do Radar Ofertas 360. O usuário é sempre informado de que será redirecionado para a loja parceira oficial.

## 3. Fluxo Operacional do Painel Administrativo (Modo Demo)

1. Clique em **Painel Admin** no topo direito da página.
2. Na aba **Gerenciar Ofertas**, preencha os campos obrigatórios (Título, Categoria, Subcategoria, Preço Atual, Condição de Pagamento e URL de destino). O percentual de desconto é calculado automaticamente quando o *Preço Anterior* é maior que o *Preço Atual*.
3. Na aba **Exportar / Restaurar Catálogo**, clique em **Baixar catalog.json Atualizado** para obter o arquivo JSON pronto para substituir `data/catalog.json` no repositório Git.
