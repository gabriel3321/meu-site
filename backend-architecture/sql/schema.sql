-- ============================================================================
-- RADAR OFERTAS 360 — MODELAGEM DE BANCO DE DADOS RELACIONAL (POSTGRESQL 16+)
-- Compatível com Supabase / AWS RDS / Neon
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Categorias e Subcategorias
CREATE TABLE categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(80) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    icon_name VARCHAR(60) NOT NULL,
    image_url TEXT NOT NULL,
    display_order SMALLINT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE subcategories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    slug VARCHAR(80) NOT NULL,
    name VARCHAR(120) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (category_id, slug)
);

-- 2. Redes de Afiliados / Lojistas Parceiros
CREATE TABLE affiliate_partners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(40) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    base_domain VARCHAR(180) NOT NULL,
    default_tracking_params JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Ofertas & Produtos Curados
CREATE TABLE offers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sku_code VARCHAR(32) NOT NULL UNIQUE,
    title VARCHAR(220) NOT NULL,
    category_id UUID NOT NULL REFERENCES categories(id),
    subcategory_id UUID REFERENCES subcategories(id),
    partner_id UUID REFERENCES affiliate_partners(id),
    old_price NUMERIC(12, 2) CHECK (old_price >= 0),
    current_price NUMERIC(12, 2) NOT NULL CHECK (current_price > 0),
    discount_pct SMALLINT GENERATED ALWAYS AS (
        CASE
            WHEN old_price IS NOT NULL AND old_price > current_price AND old_price > 0
            THEN ROUND(((old_price - current_price) / old_price) * 100)::SMALLINT
            ELSE 0
        END
    ) STORED,
    payment_condition VARCHAR(140) NOT NULL,
    affiliate_url TEXT NOT NULL,
    image_url TEXT NOT NULL,
    valid_until TIMESTAMPTZ,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    is_curated BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'paused', 'expired')),
    clicks_count BIGINT NOT NULL DEFAULT 0,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_offers_status_category ON offers(status, category_id);
CREATE INDEX idx_offers_discount ON offers(discount_pct DESC) WHERE status = 'active';
CREATE INDEX idx_offers_featured ON offers(is_featured, created_at DESC) WHERE status = 'active';

-- 4. Histórico de Preços (Auditoria e Gráfico de Tendência)
CREATE TABLE offer_price_history (
    id BIGSERIAL PRIMARY KEY,
    offer_id UUID NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
    recorded_price NUMERIC(12, 2) NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Banners Promocionais (Carrossel Hero)
CREATE TABLE promo_banners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(32) NOT NULL UNIQUE,
    title VARCHAR(180) NOT NULL,
    subtitle VARCHAR(260),
    cta_text VARCHAR(60) NOT NULL DEFAULT 'Ver Ofertas',
    target_category_slug VARCHAR(80),
    target_url TEXT,
    image_url TEXT NOT NULL,
    sort_order SMALLINT NOT NULL DEFAULT 0,
    starts_at TIMESTAMPTZ,
    ends_at TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Telemetria Anônima de Cliques (Compatível com LGPD - sem PII)
CREATE TABLE outbound_click_events (
    id BIGSERIAL PRIMARY KEY,
    offer_id UUID NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
    session_hash VARCHAR(64) NOT NULL, -- SHA-256 rotacionado diariamente
    utm_source VARCHAR(80),
    utm_medium VARCHAR(80),
    utm_campaign VARCHAR(80),
    device_type VARCHAR(20),
    clicked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_clicks_offer_date ON outbound_click_events(offer_id, clicked_at DESC);

-- 7. Usuários Administradores & Log de Auditoria
CREATE TABLE admin_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(180) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    full_name VARCHAR(140) NOT NULL,
    role VARCHAR(24) NOT NULL DEFAULT 'editor' CHECK (role IN ('superadmin', 'editor', 'viewer')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE admin_audit_logs (
    id BIGSERIAL PRIMARY KEY,
    admin_user_id UUID REFERENCES admin_users(id),
    action VARCHAR(60) NOT NULL,
    entity_type VARCHAR(60) NOT NULL,
    entity_id VARCHAR(64) NOT NULL,
    diff_payload JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
