/**
 * RADAR OFERTAS 360 — FRONTEND APPLICATION ENGINE
 * Vitrine de Curadoria & Descoberta de Ofertas (Modo Estático Demo)
 *
 * Recursos implementados:
 * - Carregamento dinâmico via data/catalog.json + persistência local (LocalStorage)
 * - Busca em tempo real normalizada (sem acentos, case-insensitive)
 * - Filtros por 12 categorias oficiais, subcategorias, desconto mínimo e selo curado
 * - Ordenação dinâmica (Relevância, Maior Desconto, Menor Preço, Maior Preço, Recentes)
 * - Paginação fluida (12 itens por página)
 * - Carrossel de 5 banners promocionais com autoplay pausável e navegação por teclado
 * - Modal de detalhes da oferta com redirecionamento transparente e aviso de preço sujeito à loja parceira
 * - Lista de favoritos persistida no navegador
 * - Painel Administrativo Demo com CRUD completo (Produtos & Banners), métricas de cliques e Export/Import JSON
 * - Conformidade LGPD (Consentimento de armazenamento local, Política de Privacidade e Termos de Uso)
 */

(function () {
  'use strict';

  const STORAGE_KEYS = {
    CATALOG: 'radar360_catalog_v1',
    FAVORITES: 'radar360_favorites_v1',
    METRICS: 'radar360_metrics_v1',
    LGPD: 'radar360_lgpd_consent_v1',
    ADMIN_AUTH: 'radar360_admin_session_v1'
  };

  const state = {
    catalog: { meta: {}, categories: [], banners: [], products: [] },
    filters: {
      search: '',
      category: 'all',
      subcategory: 'all',
      minDiscount: 0,
      curatedOnly: false,
      sortBy: 'relevance'
    },
    pagination: {
      page: 1,
      perPage: 12
    },
    carousel: {
      index: 0,
      timer: null
    },
    favorites: new Set(),
    metrics: {
      clicks: {},
      searches: 0
    },
    adminTab: 'products',
    editingProductId: null
  };

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------
  function normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .trim();
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = String(str ?? '');
    return div.innerHTML;
  }

  function formatBRL(value) {
    return Number(value || 0).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    });
  }

  function calcDiscount(oldPrice, price) {
    const o = Number(oldPrice || 0);
    const p = Number(price || 0);
    if (o > p && o > 0) {
      return Math.round(((o - p) / o) * 100);
    }
    return 0;
  }

  function showToast(message) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 3000);
  }

  // ---------------------------------------------------------------------------
  // Persistence & Initialization
  // ---------------------------------------------------------------------------
  async function loadCatalogData() {
    try {
      const cached = localStorage.getItem(STORAGE_KEYS.CATALOG);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && Array.isArray(parsed.products) && parsed.products.length > 0) {
          state.catalog = parsed;
          return;
        }
      }
    } catch (e) {
      console.warn('LocalStorage catalog read fallback:', e);
    }

    const response = await fetch('data/catalog.json', { cache: 'no-store' });
    if (!response.ok) {
      throw new Error('Falha ao carregar data/catalog.json');
    }
    state.catalog = await response.json();
    saveCatalogLocal();
  }

  function saveCatalogLocal() {
    try {
      localStorage.setItem(STORAGE_KEYS.CATALOG, JSON.stringify(state.catalog));
    } catch (e) {
      console.warn('Could not persist catalog to LocalStorage:', e);
    }
  }

  function loadUserPreferences() {
    try {
      const favs = JSON.parse(localStorage.getItem(STORAGE_KEYS.FAVORITES) || '[]');
      state.favorites = new Set(favs);
      const metrics = JSON.parse(localStorage.getItem(STORAGE_KEYS.METRICS) || '{"clicks":{},"searches":0}');
      state.metrics = metrics;
    } catch (e) {
      state.favorites = new Set();
    }
  }

  function saveFavorites() {
    try {
      localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(Array.from(state.favorites)));
    } catch (e) {}
    updateFavoritesBadge();
  }

  function saveMetrics() {
    try {
      localStorage.setItem(STORAGE_KEYS.METRICS, JSON.stringify(state.metrics));
    } catch (e) {}
  }

  function trackOutboundClick(productId) {
    state.metrics.clicks[productId] = (state.metrics.clicks[productId] || 0) + 1;
    saveMetrics();
  }

  // ---------------------------------------------------------------------------
  // Filtering & Sorting Engine
  // ---------------------------------------------------------------------------
  function getFilteredProducts() {
    const q = normalizeText(state.filters.search);
    const cat = state.filters.category;
    const sub = state.filters.subcategory;
    const minDisc = Number(state.filters.minDiscount || 0);
    const curatedOnly = Boolean(state.filters.curatedOnly);

    const catMap = Object.fromEntries(
      state.catalog.categories.map((c) => [c.slug, normalizeText(c.name)])
    );

    let list = state.catalog.products.filter((p) => {
      if (p.active === false) return false;
      if (cat !== 'all' && p.category !== cat) return false;
      if (sub !== 'all' && p.subcategory !== sub) return false;
      if (minDisc > 0 && Number(p.discount || 0) < minDisc) return false;
      if (curatedOnly && !p.curated) return false;
      if (q) {
        const haystack = normalizeText(
          `${p.name} ${p.subcategory} ${catMap[p.category] || ''} ${p.id}`
        );
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    switch (state.filters.sortBy) {
      case 'discount':
        list.sort((a, b) => (b.discount || 0) - (a.discount || 0));
        break;
      case 'price_asc':
        list.sort((a, b) => Number(a.price) - Number(b.price));
        break;
      case 'price_desc':
        list.sort((a, b) => Number(b.price) - Number(a.price));
        break;
      case 'newest':
        list.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
        break;
      default:
        list.sort((a, b) => {
          const scoreA = (a.featured ? 100 : 0) + (a.curated ? 30 : 0) + (a.discount || 0);
          const scoreB = (b.featured ? 100 : 0) + (b.curated ? 30 : 0) + (b.discount || 0);
          return scoreB - scoreA;
        });
    }
    return list;
  }

  // ---------------------------------------------------------------------------
  // Rendering Functions
  // ---------------------------------------------------------------------------
  function renderCategoryNav() {
    const navList = document.getElementById('categoryNavList');
    const filterSelect = document.getElementById('filterCategory');
    if (!navList || !filterSelect) return;

    const allActive = state.filters.category === 'all' ? 'is-active' : '';
    let navHtml = `<li><button type="button" class="cat-chip ${allActive}" data-cat="all">Todos os Departamentos</button></li>`;
    let selectHtml = `<option value="all">Todas as Categorias (12)</option>`;

    state.catalog.categories.forEach((cat) => {
      const isAct = state.filters.category === cat.slug ? 'is-active' : '';
      const isHot = cat.slug === 'superofertas' ? 'cat-chip--hot' : '';
      navHtml += `<li><button type="button" class="cat-chip ${isAct} ${isHot}" data-cat="${escapeHtml(cat.slug)}">${escapeHtml(cat.name)}</button></li>`;
      selectHtml += `<option value="${escapeHtml(cat.slug)}" ${state.filters.category === cat.slug ? 'selected' : ''}>${escapeHtml(cat.name)}</option>`;
    });

    navList.innerHTML = navHtml;
    filterSelect.innerHTML = selectHtml;
  }

  function renderSubcategorySelect() {
    const subSelect = document.getElementById('filterSubcategory');
    if (!subSelect) return;
    const catObj = state.catalog.categories.find((c) => c.slug === state.filters.category);
    let html = `<option value="all">Todas as Subcategorias</option>`;
    if (catObj && Array.isArray(catObj.subcategories)) {
      catObj.subcategories.forEach((sub) => {
        html += `<option value="${escapeHtml(sub)}" ${state.filters.subcategory === sub ? 'selected' : ''}>${escapeHtml(sub)}</option>`;
      });
    }
    subSelect.innerHTML = html;
    subSelect.disabled = !catObj;
  }

  function renderDepartmentsGrid() {
    const grid = document.getElementById('departmentsGrid');
    if (!grid) return;
    grid.innerHTML = state.catalog.categories
      .map((cat) => {
        const count = state.catalog.products.filter(
          (p) => p.active !== false && p.category === cat.slug
        ).length;
        const activeClass = state.filters.category === cat.slug ? 'is-active' : '';
        return `
          <button type="button" class="dept-card ${activeClass}" data-dept="${escapeHtml(cat.slug)}" aria-label="Filtrar por ${escapeHtml(cat.name)}">
            <img class="dept-card__img" src="${escapeHtml(cat.image)}" alt="${escapeHtml(cat.name)}" loading="lazy" width="400" height="300">
            <div class="dept-card__meta">
              <span>${escapeHtml(cat.name)}</span>
              <span style="color:#64748B;font-weight:600;">${count}</span>
            </div>
          </button>
        `;
      })
      .join('');
  }

  function renderCarousel() {
    const track = document.getElementById('heroTrack');
    const dots = document.getElementById('heroDots');
    if (!track || !dots) return;

    const activeBanners = state.catalog.banners.filter((b) => b.active !== false);
    if (!activeBanners.length) return;
    if (state.carousel.index >= activeBanners.length) state.carousel.index = 0;

    track.innerHTML = activeBanners
      .map(
        (b, i) => `
        <div class="hero-slide" data-target-cat="${escapeHtml(b.targetCategory || 'all')}" role="group" aria-roledescription="slide" aria-label="Banner ${i + 1} de ${activeBanners.length}: ${escapeHtml(b.title)}">
          <img src="${escapeHtml(b.image)}" alt="${escapeHtml(b.title)} - ${escapeHtml(b.subtitle)}" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} width="1200" height="400">
        </div>
      `
      )
      .join('');

    dots.innerHTML = activeBanners
      .map(
        (_, i) => `
        <button type="button" class="hero-dot ${i === state.carousel.index ? 'is-active' : ''}" data-slide="${i}" aria-label="Ir para banner ${i + 1}"></button>
      `
      )
      .join('');

    updateCarouselTransform();
  }

  function updateCarouselTransform() {
    const track = document.getElementById('heroTrack');
    if (!track) return;
    track.style.transform = `translateX(-${state.carousel.index * 100}%)`;
    document.querySelectorAll('.hero-dot').forEach((dot, idx) => {
      dot.classList.toggle('is-active', idx === state.carousel.index);
    });
  }

  function startCarouselAutoplay() {
    stopCarouselAutoplay();
    state.carousel.timer = setInterval(() => {
      const count = state.catalog.banners.filter((b) => b.active !== false).length;
      if (count > 1) {
        state.carousel.index = (state.carousel.index + 1) % count;
        updateCarouselTransform();
      }
    }, 5500);
  }

  function stopCarouselAutoplay() {
    if (state.carousel.timer) {
      clearInterval(state.carousel.timer);
      state.carousel.timer = null;
    }
  }

  function buildProductCardHtml(p, catName) {
    const isSaved = state.favorites.has(p.id);
    const hasOld = p.oldPrice && Number(p.oldPrice) > Number(p.price);
    return `
      <article class="offer-card" data-id="${escapeHtml(p.id)}">
        <div class="offer-card__media">
          <div class="offer-card__badges">
            ${p.discount > 0 ? `<span class="badge-discount">-${p.discount}% OFF</span>` : ''}
            ${p.curated ? `<span class="badge-curated">Achadinho Radar</span>` : ''}
          </div>
          <button type="button" class="fav-btn ${isSaved ? 'is-saved' : ''}" data-fav="${escapeHtml(p.id)}" aria-label="${isSaved ? 'Remover dos favoritos' : 'Salvar nos favoritos'}" title="${isSaved ? 'Remover dos favoritos' : 'Salvar nos favoritos'}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="${isSaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
          </button>
          <a href="#produto-${escapeHtml(p.id)}" data-open-detail="${escapeHtml(p.id)}">
            <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" loading="lazy" width="800" height="600">
          </a>
        </div>
        <div class="offer-card__body">
          <div class="offer-card__cat">${escapeHtml(catName)} • ${escapeHtml(p.subcategory)}</div>
          <h3 class="offer-card__title">
            <a href="#produto-${escapeHtml(p.id)}" data-open-detail="${escapeHtml(p.id)}">${escapeHtml(p.name)}</a>
          </h3>
          <div class="offer-card__pricing">
            <div class="offer-card__old-price">${hasOld ? 'De ' + formatBRL(p.oldPrice) : ''}</div>
            <div class="offer-card__price">${formatBRL(p.price)}</div>
            <div class="offer-card__payment">${escapeHtml(p.paymentCondition || 'Consulte condições na loja')}</div>
          </div>
          <div class="offer-card__actions">
            <button type="button" class="btn-offer-cta" data-go-offer="${escapeHtml(p.id)}">
              <span>Ver oferta na loja</span>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
            </button>
            <button type="button" class="btn-details" data-open-detail="${escapeHtml(p.id)}" aria-label="Detalhes de ${escapeHtml(p.name)}">Detalhes</button>
          </div>
        </div>
      </article>
    `;
  }

  function renderCatalog() {
    const grid = document.getElementById('offersGrid');
    const resultsInfo = document.getElementById('resultsCount');
    const pagBar = document.getElementById('paginationBar');
    if (!grid || !resultsInfo || !pagBar) return;

    const catMap = Object.fromEntries(
      state.catalog.categories.map((c) => [c.slug, c.name])
    );

    const filtered = getFilteredProducts();
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.pagination.perPage));
    if (state.pagination.page > totalPages) state.pagination.page = totalPages;

    const start = (state.pagination.page - 1) * state.pagination.perPage;
    const pageItems = filtered.slice(start, start + state.pagination.perPage);

    resultsInfo.textContent = `${total} ${total === 1 ? 'oferta encontrada' : 'ofertas encontradas'}`;

    if (pageItems.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <h3 style="margin:0 0 0.5rem;color:var(--navy-900);">Nenhuma oferta encontrada com esses filtros</h3>
          <p style="margin:0 0 1rem;color:var(--text-secondary);">Tente limpar os filtros ativos ou buscar por outro termo.</p>
          <button type="button" class="btn-offer-cta" id="btnResetFiltersEmpty">Limpar todos os filtros</button>
        </div>
      `;
      pagBar.innerHTML = '';
      return;
    }

    grid.innerHTML = pageItems
      .map((p) => buildProductCardHtml(p, catMap[p.category] || p.category))
      .join('');

    if (totalPages <= 1) {
      pagBar.innerHTML = '';
    } else {
      let pagHtml = `<button type="button" class="page-btn" data-page="${state.pagination.page - 1}" ${state.pagination.page === 1 ? 'disabled' : ''}>Anterior</button>`;
      for (let i = 1; i <= totalPages; i++) {
        pagHtml += `<button type="button" class="page-btn ${i === state.pagination.page ? 'is-active' : ''}" data-page="${i}">${i}</button>`;
      }
      pagHtml += `<button type="button" class="page-btn" data-page="${state.pagination.page + 1}" ${state.pagination.page === totalPages ? 'disabled' : ''}>Próxima</button>`;
      pagBar.innerHTML = pagHtml;
    }
  }

  function updateFavoritesBadge() {
    const badge = document.getElementById('favCounter');
    if (badge) badge.textContent = String(state.favorites.size);
  }

  // ---------------------------------------------------------------------------
  // Modals: Product Details, Outbound Redirect Preview, Favorites, Legal, Admin
  // ---------------------------------------------------------------------------
  function openModal(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;
    el.classList.add('is-open');
    document.body.style.overflow = 'hidden';
  }

  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;
    el.classList.remove('is-open');
    if (!document.querySelector('.modal-backdrop.is-open')) {
      document.body.style.overflow = '';
    }
  }

  function openProductDetailModal(productId, isRedirectFlow = false) {
    const p = state.catalog.products.find((item) => item.id === productId);
    if (!p) return;
    const catObj = state.catalog.categories.find((c) => c.slug === p.category);
    const catName = catObj ? catObj.name : p.category;
    const isSaved = state.favorites.has(p.id);

    if (isRedirectFlow) {
      trackOutboundClick(p.id);
    }

    const body = document.getElementById('offerDetailBody');
    const title = document.getElementById('offerDetailTitle');
    if (!body || !title) return;

    title.textContent = isRedirectFlow
      ? 'Redirecionamento Seguro para Oferta Parceira (Demo)'
      : 'Detalhes da Oferta Verificada';

    body.innerHTML = `
      ${
        isRedirectFlow
          ? `<div style="background:#EFF6FF;border:1px solid #BFDBFE;color:#1E3A8A;padding:0.85rem 1rem;border-radius:12px;margin-bottom:1.15rem;font-size:0.88rem;">
              <strong>Ambiente de Demonstração:</strong> Em produção, este clique contabiliza telemetria anônima e redireciona você diretamente para o checkout seguro do lojista parceiro (<code>${escapeHtml(p.affiliateUrl)}</code>).
            </div>`
          : ''
      }
      <div class="detail-grid">
        <div class="detail-grid__img">
          <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}">
        </div>
        <div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-bottom:0.5rem;">
            <span class="badge-curated">${escapeHtml(catName)}</span>
            ${p.discount > 0 ? `<span class="badge-discount">-${p.discount}% OFF</span>` : ''}
            <span style="font-size:0.75rem;color:#64748B;font-weight:700;padding:0.2rem 0.4rem;">Cód: ${escapeHtml(p.id)}</span>
          </div>
          <h3 style="font-family:var(--font-display);font-size:1.25rem;margin:0 0 0.75rem;color:var(--navy-900);">${escapeHtml(p.name)}</h3>
          <div style="background:var(--surface-light);padding:1rem;border-radius:12px;border:1px solid var(--border-light);">
            ${p.oldPrice > p.price ? `<div style="font-size:0.88rem;color:#64748B;text-decoration:line-through;">Preço anterior: ${formatBRL(p.oldPrice)}</div>` : ''}
            <div style="font-family:var(--font-display);font-size:1.85rem;font-weight:800;color:var(--navy-900);">${formatBRL(p.price)}</div>
            <div style="font-size:0.9rem;font-weight:700;color:var(--success-green);margin-top:0.2rem;">${escapeHtml(p.paymentCondition)}</div>
            <div style="font-size:0.78rem;color:#64748B;margin-top:0.45rem;">Validade estimada da oferta: ${escapeHtml(p.validUntil || 'Enquanto durarem os estoques')}</div>
          </div>
          <div style="display:flex;gap:0.65rem;margin-top:1rem;flex-wrap:wrap;">
            <button type="button" class="btn-offer-cta" style="flex:1;min-width:200px;" data-go-offer="${escapeHtml(p.id)}">
              <span>Ir para a loja parceira (Demo)</span>
            </button>
            <button type="button" class="btn-details" data-fav="${escapeHtml(p.id)}">
              ${isSaved ? 'Remover dos Favoritos' : 'Salvar nos Favoritos'}
            </button>
          </div>
          <div class="disclaimer-box">
            <strong>Transparência Radar Ofertas 360:</strong> Não realizamos venda direta nem processamos pagamentos. Os preços, descontos e disponibilidade são definidos pelos lojistas parceiros e podem sofrer alteração sem aviso prévio.
          </div>
        </div>
      </div>
    `;
    openModal('offerDetailModal');
  }

  function openFavoritesModal() {
    const body = document.getElementById('favoritesModalBody');
    if (!body) return;
    const savedProducts = state.catalog.products.filter((p) => state.favorites.has(p.id));
    if (savedProducts.length === 0) {
      body.innerHTML = `
        <div class="empty-state">
          <h3 style="margin:0 0 0.4rem;color:var(--navy-900);">Sua lista de favoritos está vazia</h3>
          <p style="margin:0;color:var(--text-secondary);">Clique no ícone de coração em qualquer oferta para salvá-la aqui no seu navegador.</p>
        </div>
      `;
    } else {
      body.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:0.75rem;">
          ${savedProducts
            .map(
              (p) => `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:0.75rem;border:1px solid var(--border-light);border-radius:12px;">
              <div style="display:flex;align-items:center;gap:0.85rem;">
                <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" style="width:72px;height:54px;object-fit:cover;border-radius:8px;">
                <div>
                  <div style="font-weight:700;font-size:0.92rem;color:var(--navy-900);">${escapeHtml(p.name)}</div>
                  <div style="font-weight:800;color:var(--success-green);font-size:0.95rem;">${formatBRL(p.price)} <span style="font-size:0.78rem;color:#64748B;font-weight:500;">(${escapeHtml(p.paymentCondition)})</span></div>
                </div>
              </div>
              <div style="display:flex;gap:0.45rem;">
                <button type="button" class="btn-offer-cta" data-go-offer="${escapeHtml(p.id)}">Ver oferta</button>
                <button type="button" class="btn-details" data-fav="${escapeHtml(p.id)}">Remover</button>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      `;
    }
    openModal('favoritesModal');
  }

  // ---------------------------------------------------------------------------
  // Admin Panel (Demo Mode CRUD, Metrics & JSON Backup)
  // ---------------------------------------------------------------------------
  function renderAdminPanel() {
    const container = document.getElementById('adminModalBody');
    if (!container) return;

    const totalProducts = state.catalog.products.length;
    const activeProducts = state.catalog.products.filter((p) => p.active !== false).length;
    const totalClicks = Object.values(state.metrics.clicks).reduce((acc, v) => acc + v, 0);
    const activeBanners = state.catalog.banners.filter((b) => b.active !== false).length;

    const editingProd = state.editingProductId
      ? state.catalog.products.find((p) => p.id === state.editingProductId)
      : null;

    container.innerHTML = `
      <div class="disclaimer-box" style="margin-top:0;margin-bottom:1rem;">
        <strong>Modo Administrativo de Demonstração:</strong> Todas as alterações são salvas instantaneamente no armazenamento local do seu navegador (<code>localStorage</code>) e podem ser exportadas ou restauradas em JSON.
      </div>
      <div class="kpi-row">
        <div class="kpi-card"><div class="kpi-card__val">${activeProducts}/${totalProducts}</div><div class="kpi-card__lbl">Ofertas Ativas</div></div>
        <div class="kpi-card"><div class="kpi-card__val">${activeBanners}</div><div class="kpi-card__lbl">Banners Ativos</div></div>
        <div class="kpi-card"><div class="kpi-card__val">${totalClicks}</div><div class="kpi-card__lbl">Cliques em Ofertas</div></div>
        <div class="kpi-card"><div class="kpi-card__val">${state.metrics.searches || 0}</div><div class="kpi-card__lbl">Buscas Realizadas</div></div>
      </div>
      <div class="admin-tabs">
        <button type="button" class="admin-tab ${state.adminTab === 'products' ? 'is-active' : ''}" data-admin-tab="products">Gerenciar Ofertas</button>
        <button type="button" class="admin-tab ${state.adminTab === 'banners' ? 'is-active' : ''}" data-admin-tab="banners">Banners Promocionais</button>
        <button type="button" class="admin-tab ${state.adminTab === 'backup' ? 'is-active' : ''}" data-admin-tab="backup">Exportar / Restaurar Catálogo</button>
      </div>
      <div id="adminTabContent"></div>
    `;

    const tabContent = document.getElementById('adminTabContent');
    if (state.adminTab === 'products') {
      const catOptions = state.catalog.categories
        .map(
          (c) =>
            `<option value="${escapeHtml(c.slug)}" ${editingProd && editingProd.category === c.slug ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
        )
        .join('');

      tabContent.innerHTML = `
        <form id="adminProductForm" class="admin-form-grid">
          <div class="form-field form-field--full">
            <label for="admName">Título do Produto *</label>
            <input id="admName" name="name" required placeholder="Ex: Cafeteira Expresso Automática 19 Bar" value="${editingProd ? escapeHtml(editingProd.name) : ''}">
          </div>
          <div class="form-field">
            <label for="admCategory">Categoria *</label>
            <select id="admCategory" name="category" required>${catOptions}</select>
          </div>
          <div class="form-field">
            <label for="admSubcategory">Subcategoria *</label>
            <input id="admSubcategory" name="subcategory" required placeholder="Ex: Eletroportáteis" value="${editingProd ? escapeHtml(editingProd.subcategory) : ''}">
          </div>
          <div class="form-field">
            <label for="admOldPrice">Preço Anterior (R$)</label>
            <input id="admOldPrice" name="oldPrice" type="number" step="0.01" min="0" placeholder="599.90" value="${editingProd ? editingProd.oldPrice : ''}">
          </div>
          <div class="form-field">
            <label for="admPrice">Preço Atual / Oferta (R$) *</label>
            <input id="admPrice" name="price" type="number" step="0.01" min="0.01" required placeholder="349.90" value="${editingProd ? editingProd.price : ''}">
          </div>
          <div class="form-field">
            <label for="admPayment">Condição de Pagamento *</label>
            <input id="admPayment" name="paymentCondition" required placeholder="Ex: 7x de R$ 49,98 sem juros" value="${editingProd ? escapeHtml(editingProd.paymentCondition) : 'À vista no Pix ou cartão'}">
          </div>
          <div class="form-field">
            <label for="admUrl">Link de Afiliado / Destino *</label>
            <input id="admUrl" name="affiliateUrl" required placeholder="#oferta-demo-nova" value="${editingProd ? escapeHtml(editingProd.affiliateUrl) : '#oferta-demo-custom'}">
          </div>
          <div class="form-field">
            <label for="admImage">Caminho da Imagem (4:3)</label>
            <input id="admImage" name="image" value="${editingProd ? escapeHtml(editingProd.image) : 'assets/img/products/prod-001.webp'}">
          </div>
          <div class="form-field" style="flex-direction:row;align-items:center;gap:1rem;padding-top:1.2rem;">
            <label style="display:flex;align-items:center;gap:0.35rem;cursor:pointer;">
              <input type="checkbox" name="curated" ${!editingProd || editingProd.curated ? 'checked' : ''} style="width:auto;height:auto;"> Selo Achadinho
            </label>
            <label style="display:flex;align-items:center;gap:0.35rem;cursor:pointer;">
              <input type="checkbox" name="featured" ${editingProd && editingProd.featured ? 'checked' : ''} style="width:auto;height:auto;"> Destaque
            </label>
          </div>
          <div class="form-field form-field--full" style="flex-direction:row;gap:0.65rem;">
            <button type="submit" class="btn-offer-cta">${editingProd ? 'Salvar Alterações' : 'Cadastrar Nova Oferta'}</button>
            ${editingProd ? `<button type="button" class="btn-details" id="btnCancelEditProd">Cancelar Edição</button>` : ''}
          </div>
        </form>

        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Produto</th>
                <th>Categoria</th>
                <th>Preço</th>
                <th>Desc.</th>
                <th>Cliques</th>
                <th>Status</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              ${state.catalog.products
                .map(
                  (p) => `
                <tr>
                  <td><strong>${escapeHtml(p.id)}</strong></td>
                  <td>${escapeHtml(p.name)}</td>
                  <td>${escapeHtml(p.category)}</td>
                  <td>${formatBRL(p.price)}</td>
                  <td>-${p.discount || 0}%</td>
                  <td>${state.metrics.clicks[p.id] || 0}</td>
                  <td>${p.active !== false ? '<span style="color:#15803D;font-weight:700;">Ativo</span>' : '<span style="color:#DC2626;font-weight:700;">Pausado</span>'}</td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="btn-details" style="height:30px;padding:0 0.5rem;font-size:0.75rem;" data-edit-prod="${escapeHtml(p.id)}">Editar</button>
                    <button type="button" class="btn-details" style="height:30px;padding:0 0.5rem;font-size:0.75rem;" data-toggle-prod="${escapeHtml(p.id)}">${p.active !== false ? 'Pausar' : 'Ativar'}</button>
                    <button type="button" class="btn-details" style="height:30px;padding:0 0.5rem;font-size:0.75rem;color:#DC2626;" data-del-prod="${escapeHtml(p.id)}">Excluir</button>
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    } else if (state.adminTab === 'banners') {
      tabContent.innerHTML = `
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Título</th>
                <th>Categoria Alvo</th>
                <th>Status</th>
                <th>Ação</th>
              </tr>
            </thead>
            <tbody>
              ${state.catalog.banners
                .map(
                  (b) => `
                <tr>
                  <td><strong>${escapeHtml(b.id)}</strong></td>
                  <td>${escapeHtml(b.title)}</td>
                  <td>${escapeHtml(b.targetCategory)}</td>
                  <td>${b.active !== false ? 'Ativo' : 'Oculto'}</td>
                  <td>
                    <button type="button" class="btn-details" style="height:30px;font-size:0.76rem;" data-toggle-banner="${escapeHtml(b.id)}">${b.active !== false ? 'Desativar' : 'Ativar'}</button>
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    } else {
      tabContent.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;gap:0.85rem;align-items:center;">
          <button type="button" class="btn-offer-cta" id="btnExportCatalogJson">Baixar catalog.json Atualizado</button>
          <button type="button" class="btn-details" id="btnRestoreDefaultCatalog">Restaurar Catálogo Original (60 itens)</button>
        </div>
        <p style="font-size:0.85rem;color:var(--text-secondary);margin-top:0.85rem;">
          Use o botão de download para exportar o arquivo <code>data/catalog.json</code> com suas edições e publicá-lo diretamente no repositório GitHub Pages.
        </p>
      `;
    }
  }

  // ---------------------------------------------------------------------------
  // Event Binding
  // ---------------------------------------------------------------------------
  function bindEvents() {
    const searchInput = document.getElementById('searchInput');
    const clearSearchBtn = document.getElementById('clearSearchBtn');

    if (searchInput) {
      let debounceTimer = null;
      searchInput.addEventListener('input', (e) => {
        const val = e.target.value;
        if (clearSearchBtn) clearSearchBtn.classList.toggle('is-visible', val.length > 0);
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          state.filters.search = val;
          state.pagination.page = 1;
          if (val.trim().length >= 2) {
            state.metrics.searches = (state.metrics.searches || 0) + 1;
            saveMetrics();
          }
          renderCatalog();
        }, 160);
      });
    }

    if (clearSearchBtn && searchInput) {
      clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        clearSearchBtn.classList.remove('is-visible');
        state.filters.search = '';
        state.pagination.page = 1;
        renderCatalog();
        searchInput.focus();
      });
    }

    document.getElementById('filterCategory')?.addEventListener('change', (e) => {
      setCategoryFilter(e.target.value);
    });

    document.getElementById('filterSubcategory')?.addEventListener('change', (e) => {
      state.filters.subcategory = e.target.value;
      state.pagination.page = 1;
      renderCatalog();
    });

    document.getElementById('filterDiscount')?.addEventListener('change', (e) => {
      state.filters.minDiscount = Number(e.target.value || 0);
      state.pagination.page = 1;
      renderCatalog();
    });

    document.getElementById('sortSelect')?.addEventListener('change', (e) => {
      state.filters.sortBy = e.target.value;
      state.pagination.page = 1;
      renderCatalog();
    });

    document.getElementById('toggleCuratedBtn')?.addEventListener('click', (e) => {
      state.filters.curatedOnly = !state.filters.curatedOnly;
      e.currentTarget.classList.toggle('is-active', state.filters.curatedOnly);
      state.pagination.page = 1;
      renderCatalog();
    });

    // Carousel controls
    document.getElementById('heroPrev')?.addEventListener('click', () => {
      const count = state.catalog.banners.filter((b) => b.active !== false).length;
      state.carousel.index = (state.carousel.index - 1 + count) % count;
      updateCarouselTransform();
      startCarouselAutoplay();
    });

    document.getElementById('heroNext')?.addEventListener('click', () => {
      const count = state.catalog.banners.filter((b) => b.active !== false).length;
      state.carousel.index = (state.carousel.index + 1) % count;
      updateCarouselTransform();
      startCarouselAutoplay();
    });

    const heroCarousel = document.getElementById('heroCarousel');
    if (heroCarousel) {
      heroCarousel.addEventListener('mouseenter', stopCarouselAutoplay);
      heroCarousel.addEventListener('mouseleave', startCarouselAutoplay);
    }

    // Header & Footer buttons
    document.getElementById('openFavoritesBtn')?.addEventListener('click', openFavoritesModal);
    document.getElementById('openAdminBtn')?.addEventListener('click', () => {
      renderAdminPanel();
      openModal('adminModal');
    });
    document.getElementById('footerAdminBtn')?.addEventListener('click', () => {
      renderAdminPanel();
      openModal('adminModal');
    });

    // LGPD Consent
    if (!localStorage.getItem(STORAGE_KEYS.LGPD)) {
      document.getElementById('lgpdBanner')?.classList.add('is-visible');
    }
    document.getElementById('acceptLgpdBtn')?.addEventListener('click', () => {
      localStorage.setItem(STORAGE_KEYS.LGPD, 'accepted');
      document.getElementById('lgpdBanner')?.classList.remove('is-visible');
      showToast('Preferências de privacidade salvas.');
    });

    // Delegated Global Click Events
    document.addEventListener('click', (e) => {
      const catBtn = e.target.closest('[data-cat]');
      if (catBtn) {
        setCategoryFilter(catBtn.getAttribute('data-cat'), true);
        return;
      }

      const deptBtn = e.target.closest('[data-dept]');
      if (deptBtn) {
        setCategoryFilter(deptBtn.getAttribute('data-dept'), true);
        return;
      }

      const slideEl = e.target.closest('.hero-slide');
      if (slideEl) {
        const targetCat = slideEl.getAttribute('data-target-cat') || 'all';
        setCategoryFilter(targetCat, true);
        return;
      }

      const dotBtn = e.target.closest('[data-slide]');
      if (dotBtn) {
        state.carousel.index = Number(dotBtn.getAttribute('data-slide'));
        updateCarouselTransform();
        startCarouselAutoplay();
        return;
      }

      const favBtn = e.target.closest('[data-fav]');
      if (favBtn) {
        e.preventDefault();
        const pid = favBtn.getAttribute('data-fav');
        if (state.favorites.has(pid)) {
          state.favorites.delete(pid);
          showToast('Oferta removida dos favoritos.');
        } else {
          state.favorites.add(pid);
          showToast('Oferta salva nos seus favoritos!');
        }
        saveFavorites();
        renderCatalog();
        if (document.getElementById('favoritesModal')?.classList.contains('is-open')) {
          openFavoritesModal();
        }
        if (document.getElementById('offerDetailModal')?.classList.contains('is-open')) {
          openProductDetailModal(pid, false);
        }
        return;
      }

      const detailTrigger = e.target.closest('[data-open-detail]');
      if (detailTrigger) {
        e.preventDefault();
        openProductDetailModal(detailTrigger.getAttribute('data-open-detail'), false);
        return;
      }

      const goOfferTrigger = e.target.closest('[data-go-offer]');
      if (goOfferTrigger) {
        e.preventDefault();
        openProductDetailModal(goOfferTrigger.getAttribute('data-go-offer'), true);
        return;
      }

      const pageBtn = e.target.closest('[data-page]');
      if (pageBtn && !pageBtn.disabled) {
        state.pagination.page = Number(pageBtn.getAttribute('data-page'));
        renderCatalog();
        document.getElementById('vitrineOfertas')?.scrollIntoView({ behavior: 'smooth' });
        return;
      }

      if (e.target.id === 'btnResetFiltersEmpty' || e.target.id === 'resetFiltersBtn') {
        resetAllFilters();
        return;
      }

      const closeModalBtn = e.target.closest('[data-close-modal]');
      if (closeModalBtn) {
        closeModal(closeModalBtn.getAttribute('data-close-modal'));
        return;
      }

      if (e.target.classList.contains('modal-backdrop')) {
        closeModal(e.target.id);
        return;
      }

      const legalBtn = e.target.closest('[data-open-legal]');
      if (legalBtn) {
        openModal(legalBtn.getAttribute('data-open-legal'));
        return;
      }

      // Admin Tab & CRUD Actions
      const adminTabBtn = e.target.closest('[data-admin-tab]');
      if (adminTabBtn) {
        state.adminTab = adminTabBtn.getAttribute('data-admin-tab');
        state.editingProductId = null;
        renderAdminPanel();
        return;
      }

      const editProdBtn = e.target.closest('[data-edit-prod]');
      if (editProdBtn) {
        state.editingProductId = editProdBtn.getAttribute('data-edit-prod');
        renderAdminPanel();
        document.getElementById('adminModal')?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (e.target.id === 'btnCancelEditProd') {
        state.editingProductId = null;
        renderAdminPanel();
        return;
      }

      const toggleProdBtn = e.target.closest('[data-toggle-prod]');
      if (toggleProdBtn) {
        const pid = toggleProdBtn.getAttribute('data-toggle-prod');
        const p = state.catalog.products.find((item) => item.id === pid);
        if (p) {
          p.active = p.active === false ? true : false;
          saveCatalogLocal();
          renderAdminPanel();
          renderCatalog();
          renderDepartmentsGrid();
          showToast(`Status da oferta ${pid} atualizado.`);
        }
        return;
      }

      const delProdBtn = e.target.closest('[data-del-prod]');
      if (delProdBtn) {
        const pid = delProdBtn.getAttribute('data-del-prod');
        state.catalog.products = state.catalog.products.filter((item) => item.id !== pid);
        saveCatalogLocal();
        renderAdminPanel();
        renderCatalog();
        renderDepartmentsGrid();
        showToast(`Oferta ${pid} excluída do catálogo local.`);
        return;
      }

      const toggleBannerBtn = e.target.closest('[data-toggle-banner]');
      if (toggleBannerBtn) {
        const bid = toggleBannerBtn.getAttribute('data-toggle-banner');
        const b = state.catalog.banners.find((item) => item.id === bid);
        if (b) {
          b.active = b.active === false ? true : false;
          saveCatalogLocal();
          renderAdminPanel();
          renderCarousel();
          showToast(`Banner ${bid} atualizado.`);
        }
        return;
      }

      if (e.target.id === 'btnExportCatalogJson') {
        const blob = new Blob([JSON.stringify(state.catalog, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'catalog.json';
        a.click();
        URL.revokeObjectURL(url);
        showToast('Arquivo catalog.json exportado!');
        return;
      }

      if (e.target.id === 'btnRestoreDefaultCatalog') {
        localStorage.removeItem(STORAGE_KEYS.CATALOG);
        loadCatalogData().then(() => {
          renderCategoryNav();
          renderSubcategorySelect();
          renderDepartmentsGrid();
          renderCarousel();
          renderCatalog();
          renderAdminPanel();
          showToast('Catálogo padrão restaurado com sucesso.');
        });
      }
    });

    // Admin Form Submit
    document.addEventListener('submit', (e) => {
      if (e.target.id === 'adminProductForm') {
        e.preventDefault();
        const fd = new FormData(e.target);
        const oldPrice = Number(fd.get('oldPrice') || 0);
        const price = Number(fd.get('price') || 0);
        const discount = calcDiscount(oldPrice, price);

        if (state.editingProductId) {
          const existing = state.catalog.products.find((p) => p.id === state.editingProductId);
          if (existing) {
            existing.name = String(fd.get('name')).trim();
            existing.category = String(fd.get('category'));
            existing.subcategory = String(fd.get('subcategory')).trim();
            existing.oldPrice = oldPrice;
            existing.price = price;
            existing.discount = discount;
            existing.paymentCondition = String(fd.get('paymentCondition')).trim();
            existing.affiliateUrl = String(fd.get('affiliateUrl')).trim();
            existing.image = String(fd.get('image')).trim() || 'assets/img/products/prod-001.webp';
            existing.curated = fd.get('curated') === 'on';
            existing.featured = fd.get('featured') === 'on';
          }
          state.editingProductId = null;
          showToast('Oferta atualizada com sucesso!');
        } else {
          const nextNum = state.catalog.products.length + 1;
          const newId = `PROD-${String(nextNum).padStart(3, '0')}`;
          state.catalog.products.unshift({
            id: newId,
            name: String(fd.get('name')).trim(),
            category: String(fd.get('category')),
            subcategory: String(fd.get('subcategory')).trim(),
            oldPrice,
            price,
            discount,
            paymentCondition: String(fd.get('paymentCondition')).trim(),
            affiliateUrl: String(fd.get('affiliateUrl')).trim(),
            image: String(fd.get('image')).trim() || 'assets/img/products/prod-001.webp',
            validUntil: '2026-12-31',
            featured: fd.get('featured') === 'on',
            curated: fd.get('curated') === 'on',
            active: true,
            createdAt: new Date().toISOString()
          });
          showToast(`Nova oferta ${newId} cadastrada!`);
        }

        saveCatalogLocal();
        renderAdminPanel();
        renderCatalog();
        renderDepartmentsGrid();
      }
    });

    // Escape key closes open modal
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop.is-open').forEach((m) => closeModal(m.id));
      }
    });
  }

  function setCategoryFilter(catSlug, scrollToVitrine = false) {
    state.filters.category = catSlug || 'all';
    state.filters.subcategory = 'all';
    state.pagination.page = 1;
    renderCategoryNav();
    renderSubcategorySelect();
    renderDepartmentsGrid();
    renderCatalog();
    if (scrollToVitrine) {
      document.getElementById('vitrineOfertas')?.scrollIntoView({ behavior: 'smooth' });
    }
  }

  function resetAllFilters() {
    state.filters = {
      search: '',
      category: 'all',
      subcategory: 'all',
      minDiscount: 0,
      curatedOnly: false,
      sortBy: 'relevance'
    };
    state.pagination.page = 1;
    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.value = '';
    document.getElementById('clearSearchBtn')?.classList.remove('is-visible');
    const discSelect = document.getElementById('filterDiscount');
    if (discSelect) discSelect.value = '0';
    const sortSelect = document.getElementById('sortSelect');
    if (sortSelect) sortSelect.value = 'relevance';
    document.getElementById('toggleCuratedBtn')?.classList.remove('is-active');

    renderCategoryNav();
    renderSubcategorySelect();
    renderDepartmentsGrid();
    renderCatalog();
  }

  // ---------------------------------------------------------------------------
  // Bootstrap
  // ---------------------------------------------------------------------------
  async function init() {
    loadUserPreferences();
    updateFavoritesBadge();
    try {
      await loadCatalogData();
      renderCategoryNav();
      renderSubcategorySelect();
      renderDepartmentsGrid();
      renderCarousel();
      renderCatalog();
      startCarouselAutoplay();
      bindEvents();
    } catch (err) {
      console.error(err);
      const grid = document.getElementById('offersGrid');
      if (grid) {
        grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">Erro ao carregar catálogo de ofertas. Verifique se o servidor HTTP está ativo.</div>`;
      }
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
