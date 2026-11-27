/* ===== UI compartilhada — porta os componentes e os layouts do React =====

   Este arquivo é o "framework" do template: helpers de texto, os componentes de
   base (badge, avatar, abas, modal, gaveta, filtros, tabela, gráfico), os
   componentes do vertical (card de veículo, galeria, ficha, simulador de
   financiamento, memória do cálculo, avaliação de troca, funil kanban, agenda
   de test-drive, faixas de comissão) e as três cascas — pública, showroom e
   branca (autenticação).

   Cada página declara `window.renderPage()` e um `data-shell` no <body>. Este
   arquivo monta a casca, chama o render e reage às mutações do store.

   GOTCHA DO HANDLER DELEGADO
   --------------------------
   `#page` sobrevive ao re-render. Religar `addEventListener` a cada render faz o
   mesmo clique ser processado duas vezes — foi assim que um acordeão passou a
   abrir e fechar no mesmo toque depois de trocar o idioma. Por isso TODO
   listener global mora em `bindGlobalHandlers()`, protegido pela flag `bound`:
   liga uma vez, na primeira montagem, e nunca mais. Vale em dobro para o
   simulador de financiamento, que recalcula a cada digitada — ele atualiza só
   os nós derivados (`#sim-panel`, `#sim-compare`, `#sim-memo`), sem tocar nos
   campos, então o cursor e o arraste do range continuam de pé. */
(function (global) {
  // ---- Helpers de texto ---------------------------------------------------

  const t = (key, opts) => I18n.t(key, opts);
  const tArr = (key) => I18n.tArr(key);
  const lang = () => I18n.getLang();

  function esc(value) {
    if (value == null) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const icon = (name, opts) => Icons.icon(name, opts);

  // Formatação já amarrada ao idioma ativo.
  const fmtCurrency = (v) => Format.formatCurrency(v, lang());
  const fmtCurrencyCompact = (v) => Format.formatCurrencyCompact(v, lang());
  const fmtDate = (v) => Format.formatDate(v, lang());
  const fmtDateTime = (v) => Format.formatDateTime(v, lang());
  const fmtNumber = (v) => Format.formatNumber(v, lang());
  const fmtPercent = (v) => Format.formatPercent(v, lang());

  /** Percentual com duas casas e vírgula, como o React imprime taxa e CET. */
  const fmtRate = (v) => (v * 100).toFixed(2).replace('.', ',') + '%';

  const BASE_TITLE = 'Garagem — Concessionária';

  function setTitle(title) {
    document.title = title ? title + ' · ' + BASE_TITLE : BASE_TITLE;
  }

  /** Lê um parâmetro da querystring (as rotas com :slug viram ?slug=). */
  function param(name) {
    return new URLSearchParams(location.search).get(name) || '';
  }

  /** Reescreve a querystring sem recarregar (equivale ao setSearchParams). */
  function setParam(name, value) {
    const url = new URL(location.href);
    if (value) url.searchParams.set(name, value);
    else url.searchParams.delete(name);
    history.replaceState(null, '', url.toString());
  }

  const st = () => DL.get();
  const rules = () => DL.get().rules;
  const now = () => DL.now();

  // ---- Badges e pílulas ---------------------------------------------------

  const SOFT = {
    brand: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400',
    success: 'bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-500',
    warning: 'bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-500',
    error: 'bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-500',
    gray: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  };
  const SOLID = {
    brand: 'bg-brand-500 text-white',
    success: 'bg-success-500 text-white',
    warning: 'bg-warning-500 text-white',
    error: 'bg-error-500 text-white',
    gray: 'bg-gray-500 text-white',
  };
  const DOT = {
    brand: 'bg-brand-500',
    success: 'bg-success-500',
    warning: 'bg-warning-500',
    error: 'bg-error-500',
    gray: 'bg-gray-400',
  };

  function badge(label, color, opts) {
    opts = opts || {};
    const c = color || 'brand';
    const styles = opts.variant === 'solid' ? SOLID[c] : SOFT[c];
    return (
      '<span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ' + styles + '">' +
      (opts.dot ? '<span class="h-1.5 w-1.5 rounded-full ' + (opts.variant === 'solid' ? 'bg-white' : DOT[c]) + '"></span>' : '') +
      (opts.icon ? icon(opts.icon, { size: 12, strokeWidth: 2.2 }) : '') +
      esc(label) +
      '</span>'
    );
  }

  const STOCK_COLOR = { disponivel: 'success', reservado: 'warning', vendido: 'gray', preparacao: 'brand' };
  const DEAL_COLOR = { contato: 'gray', proposta: 'brand', negociacao: 'warning', aprovada: 'success', perdida: 'error' };
  const DRIVE_COLOR = { agendado: 'brand', realizado: 'success', cancelado: 'gray', faltou: 'error' };
  const CONDITION_COLOR = { excelente: 'success', bom: 'brand', regular: 'warning', ruim: 'error' };

  const stockPill = (state) => badge(t('status.stock.' + state), STOCK_COLOR[state], { dot: true });
  const dealStagePill = (stage) => badge(t('status.deal.' + stage), DEAL_COLOR[stage], { dot: true });
  const driveStatusPill = (status) => badge(t('status.drive.' + status), DRIVE_COLOR[status], { dot: true });
  const conditionPill = (condition) => badge(t('status.condition.' + condition), CONDITION_COLOR[condition]);

  // Combustível com ícone — o dado mais consultado depois do preço.
  const FUEL_ICON = { flex: 'fuel', gasolina: 'fuel', diesel: 'truck', hibrido: 'refresh-cw', eletrico: 'zap' };
  const FUEL_TONE = {
    flex: 'bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-500',
    gasolina: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
    diesel: 'bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-500',
    hibrido: 'bg-blue-light-50 text-blue-light-700 dark:bg-blue-light-500/15 dark:text-blue-light-500',
    eletrico: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400',
  };

  function fuelBadge(fuel, size) {
    return (
      '<span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ' + FUEL_TONE[fuel] + '">' +
      icon(FUEL_ICON[fuel], { size: size || 12, strokeWidth: 2.2 }) +
      esc(t('spec.fuel.' + fuel)) +
      '</span>'
    );
  }

  // ---- Componentes de base ------------------------------------------------

  const AVATAR_SIZE = {
    xs: 'h-7 w-7 text-[10px]',
    sm: 'h-9 w-9 text-xs',
    md: 'h-11 w-11 text-sm',
    lg: 'h-14 w-14 text-base',
    xl: 'h-16 w-16 text-lg',
  };

  function initials(name) {
    if (!name) return '?';
    return name.trim().split(/\s+/).slice(0, 2).map((p) => (p[0] || '').toUpperCase()).join('');
  }

  function avatar(src, name, size) {
    const s = AVATAR_SIZE[size || 'md'];
    if (src) {
      return '<img src="' + esc(src) + '" alt="' + esc(name || '') + '" loading="lazy" class="shrink-0 rounded-full object-cover ' + s + '"/>';
    }
    return '<span class="flex shrink-0 items-center justify-center rounded-full bg-brand-500 font-bold text-white ' + s + '">' + esc(initials(name)) + '</span>';
  }

  const KPI_BG = {
    brand: 'bg-brand-50 dark:bg-brand-500/15',
    success: 'bg-success-50 dark:bg-success-500/15',
    warning: 'bg-warning-50 dark:bg-warning-500/15',
    error: 'bg-error-50 dark:bg-error-500/15',
    info: 'bg-blue-light-50 dark:bg-blue-light-500/15',
  };
  const KPI_FG = {
    brand: 'text-brand-500',
    success: 'text-success-600',
    warning: 'text-warning-600',
    error: 'text-error-500',
    info: 'text-blue-light-500',
  };

  /** kpiCard({ title, value, hint, icon, accent, trend, trendValue }) */
  function kpiCard(o) {
    const accent = o.accent || 'brand';
    return (
      '<div class="surface-card rounded-2xl border p-5 shadow-theme-sm">' +
      '<div class="flex items-start justify-between gap-3">' +
      '<span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ' + KPI_BG[accent] + '">' +
      icon(o.icon, { size: 20, className: KPI_FG[accent] }) +
      '</span>' +
      (o.trend
        ? '<span class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ' +
          (o.trend === 'up'
            ? 'bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500'
            : 'bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-500') +
          '">' + icon(o.trend === 'up' ? 'arrow-up' : 'arrow-down', { size: 12, strokeWidth: 2.5 }) + esc(o.trendValue || '') + '</span>'
        : '') +
      '</div>' +
      '<p class="mt-4 text-sm text-muted">' + esc(o.title) + '</p>' +
      '<p class="mt-1 text-2xl font-bold text-heading">' + esc(o.value) + '</p>' +
      (o.hint ? '<p class="mt-1 text-xs text-muted">' + esc(o.hint) + '</p>' : '') +
      '</div>'
    );
  }

  /** emptyState({ icon, title, description, action }) — `action` é HTML pronto. */
  function emptyState(o) {
    return (
      '<div class="flex flex-col items-center justify-center py-16 text-center">' +
      '<span class="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-500 dark:bg-brand-500/15">' +
      icon(o.icon || 'package', { size: 28 }) +
      '</span>' +
      '<h3 class="mt-5 text-lg font-semibold text-heading">' + esc(o.title) + '</h3>' +
      (o.description ? '<p class="mt-2 max-w-sm text-sm text-muted">' + esc(o.description) + '</p>' : '') +
      (o.action ? '<div class="mt-6">' + o.action + '</div>' : '') +
      '</div>'
    );
  }

  function breadcrumb(items) {
    return (
      '<nav aria-label="Breadcrumb"><ol class="flex flex-wrap items-center gap-1.5 text-sm">' +
      items
        .map(function (item, i) {
          const last = i === items.length - 1;
          const inner = (item.icon ? icon(item.icon, { size: 15 }) : '') + esc(item.label);
          const cell =
            item.href && !last
              ? '<a href="' + esc(item.href) + '" class="inline-flex items-center gap-1.5 text-muted transition hover:text-brand-600 dark:hover:text-brand-400">' + inner + '</a>'
              : '<span' + (last ? ' aria-current="page"' : '') + ' class="inline-flex items-center gap-1.5 ' + (last ? 'font-medium text-heading' : 'text-muted') + '">' + inner + '</span>';
          return (
            '<li class="flex items-center gap-1.5">' + cell +
            (last ? '' : icon('chevron-right', { size: 14, className: 'text-gray-400' })) +
            '</li>'
          );
        })
        .join('') +
      '</ol></nav>'
    );
  }

  /** pageHeader({ title, subtitle, crumbs, action }) */
  function pageHeader(o) {
    return (
      '<div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div class="min-w-0">' +
      (o.crumbs && o.crumbs.length ? '<div class="mb-2">' + breadcrumb(o.crumbs) + '</div>' : '') +
      '<h1 class="text-2xl font-bold text-heading">' + esc(o.title) + '</h1>' +
      (o.subtitle ? '<p class="mt-1 text-sm text-muted">' + esc(o.subtitle) + '</p>' : '') +
      '</div>' +
      (o.action ? '<div class="shrink-0">' + o.action + '</div>' : '') +
      '</div>'
    );
  }

  /** switchToggle(checked, attrs, size) — `attrs` entra cru no <button>. */
  function switchToggle(checked, attrs, size) {
    const sizeClass = size === 'sm' ? 'h-5 w-9' : 'h-6 w-11';
    const thumbSize = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
    const activeTranslate = size === 'sm' ? 'translate-x-4' : 'translate-x-5';
    return (
      '<button type="button" role="switch" aria-checked="' + (checked ? 'true' : 'false') + '" ' + (attrs || '') +
      ' class="relative inline-flex shrink-0 items-center rounded-full transition ' + sizeClass + ' ' +
      (checked ? 'bg-brand-500' : 'bg-gray-200 dark:bg-gray-700') + '">' +
      '<span class="inline-block transform rounded-full bg-white shadow-theme-xs transition ' + thumbSize + ' ' +
      (checked ? activeTranslate : 'translate-x-1') + '"></span></button>'
    );
  }

  /** filterSelect({ id, label, value, options:[{value,label}] }) */
  function filterSelect(o) {
    return (
      '<label class="flex items-center gap-2 text-sm text-muted">' +
      (o.label ? '<span class="whitespace-nowrap">' + esc(o.label) + '</span>' : '') +
      '<select id="' + esc(o.id) + '" class="focus-ring rounded-lg border border-themed bg-transparent px-3 py-2 text-sm text-body">' +
      o.options
        .map((opt) => '<option value="' + esc(opt.value) + '"' + (String(opt.value) === String(o.value) ? ' selected' : '') + '>' + esc(opt.label) + '</option>')
        .join('') +
      '</select></label>'
    );
  }

  /** filterBar({ searchId, search, searchPlaceholder, controls, action }) */
  function filterBar(o) {
    return (
      '<div class="surface-card mb-5 flex flex-col gap-3 rounded-xl border p-4 lg:flex-row lg:items-center">' +
      (o.searchId
        ? '<div class="relative w-full lg:max-w-xs">' +
          '<span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">' + icon('search', { size: 16 }) + '</span>' +
          '<input id="' + esc(o.searchId) + '" type="search" value="' + esc(o.search || '') + '" placeholder="' + esc(o.searchPlaceholder || '') +
          '" class="focus-ring w-full rounded-lg border border-themed bg-transparent py-2 pr-3 pl-9 text-sm text-body"/></div>'
        : '') +
      (o.controls ? '<div class="flex flex-wrap items-center gap-3">' + o.controls + '</div>' : '') +
      (o.action ? '<div class="lg:ml-auto">' + o.action + '</div>' : '') +
      '</div>'
    );
  }

  /** tabs(items:[{label,icon}], active, attrName) — só a barra; o painel é do chamador. */
  function tabs(items, active, attrName) {
    const attr = attrName || 'data-tab';
    return (
      '<div class="no-scrollbar flex gap-1 overflow-x-auto border-b border-themed" role="tablist">' +
      items
        .map(function (item, i) {
          const isActive = i === active;
          return (
            '<button type="button" role="tab" aria-selected="' + (isActive ? 'true' : 'false') + '" ' + attr + '="' + i + '"' +
            ' class="-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition ' +
            (isActive
              ? 'border-brand-500 text-brand-600 dark:text-brand-400'
              : 'border-transparent text-muted hover:border-gray-300 hover:text-body dark:hover:border-gray-700') +
            '">' + (item.icon ? icon(item.icon, { size: 16 }) : '') + esc(item.label) + '</button>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  const MODAL_SIZE = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-2xl', xl: 'max-w-4xl' };

  /** modal(id, { title, subtitle, size, body, footer }) — devolve o HTML pronto. */
  function modal(id, o) {
    o = o || {};
    return (
      '<div id="' + esc(id) + '" class="fixed inset-0 z-[80] flex items-center justify-center bg-gray-900/60 p-4 backdrop-blur-sm" data-modal-backdrop="' + esc(id) + '">' +
      '<div class="surface-card relative max-h-[90vh] w-full overflow-y-auto rounded-2xl border shadow-theme-xl ' + MODAL_SIZE[o.size || 'md'] + '">' +
      '<header class="flex items-center justify-between gap-3 border-b border-themed px-5 py-4"><div class="min-w-0">' +
      (o.title ? '<h3 class="truncate text-base font-semibold text-heading">' + esc(o.title) + '</h3>' : '') +
      (o.subtitle ? '<p class="mt-0.5 text-xs text-muted">' + esc(o.subtitle) + '</p>' : '') +
      '</div><button type="button" aria-label="' + esc(t('common.close')) + '" data-modal-close="' + esc(id) + '" class="shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">' +
      icon('x', { size: 20 }) + '</button></header>' +
      '<div class="px-5 py-5">' + (o.body || '') + '</div>' +
      (o.footer ? '<footer class="flex items-center justify-end gap-2 border-t border-themed px-5 py-3">' + o.footer + '</footer>' : '') +
      '</div></div>'
    );
  }

  /** drawer(id, { title, subtitle, width, body, footer }) — gaveta lateral. */
  function drawer(id, o) {
    o = o || {};
    return (
      '<div id="' + esc(id) + '" class="fixed inset-0 z-[70]">' +
      '<div class="absolute inset-0 bg-gray-900/50" data-drawer-backdrop="' + esc(id) + '"></div>' +
      '<aside role="dialog" aria-label="' + esc(o.title || '') + '" class="surface-card absolute right-0 top-0 flex h-full w-full ' +
      (o.width || 'max-w-md') + ' flex-col border-l shadow-theme-xl">' +
      '<div class="flex items-start justify-between border-b border-themed px-5 py-4"><div class="min-w-0">' +
      (o.title ? '<h2 class="text-lg font-semibold text-heading">' + esc(o.title) + '</h2>' : '') +
      (o.subtitle ? '<p class="mt-0.5 text-xs text-muted">' + esc(o.subtitle) + '</p>' : '') +
      '</div><button type="button" data-drawer-close="' + esc(id) + '" aria-label="' + esc(t('common.close')) +
      '" class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:text-heading">' + icon('x', { size: 20 }) + '</button></div>' +
      '<div class="flex-1 overflow-y-auto px-5 py-4">' + (o.body || '') + '</div>' +
      (o.footer ? '<div class="border-t border-themed px-5 py-4">' + o.footer + '</div>' : '') +
      '</aside></div>'
    );
  }

  /** pagination(page, totalPages, attr) — `attr` recebe o número da página. */
  function pagination(page, totalPages, attr) {
    if (totalPages <= 1) return '';
    const name = attr || 'data-page';
    const pages = [];
    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || (i >= page - 1 && i <= page + 1)) pages.push(i);
      else if (pages[pages.length - 1] !== '...') pages.push('...');
    }
    const btn =
      'flex h-10 min-w-10 items-center justify-center rounded-lg border border-themed px-3 text-sm font-medium transition disabled:opacity-40';

    return (
      '<nav class="flex items-center justify-center gap-2" aria-label="Pagination">' +
      '<button type="button" ' + name + '="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') +
      ' aria-label="' + esc(t('common.previous')) + '" class="' + btn + ' text-muted hover:text-heading">' + icon('chevron-left', { size: 16 }) + '</button>' +
      pages
        .map((p) =>
          p === '...'
            ? '<span class="px-1 text-muted">…</span>'
            : '<button type="button" ' + name + '="' + p + '" class="' + btn + ' ' +
              (p === page ? 'border-brand-500 bg-brand-500 text-white' : 'text-body hover:text-heading') + '">' + p + '</button>'
        )
        .join('') +
      '<button type="button" ' + name + '="' + (page + 1) + '"' + (page >= totalPages ? ' disabled' : '') +
      ' aria-label="' + esc(t('common.next')) + '" class="' + btn + ' text-muted hover:text-heading">' + icon('chevron-right', { size: 16 }) + '</button>' +
      '</nav>'
    );
  }

  /**
   * dataTable({ columns:[{header, cell(row)}], rows, page, pageSize, pageAttr })
   * Porta o DataTable do React: cabeçalho, corpo e o rodapé "1–12 / N".
   */
  function dataTable(o) {
    const pageSize = o.pageSize || 10;
    const page = Math.max(1, o.page || 1);
    const total = o.rows.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const current = Math.min(page, totalPages);
    const slice = o.rows.slice((current - 1) * pageSize, current * pageSize);
    const attr = o.pageAttr || 'data-table-page';

    return (
      '<div class="surface-card overflow-hidden rounded-xl border">' +
      '<div class="overflow-x-auto"><table class="w-full text-left text-sm"><thead><tr class="border-b border-themed">' +
      o.columns.map((c) => '<th class="px-5 py-3 font-medium text-muted">' + esc(c.header) + '</th>').join('') +
      '</tr></thead><tbody>' +
      (slice.length
        ? slice
            .map(
              (row) =>
                '<tr class="border-b border-themed last:border-0 hover:bg-gray-50 dark:hover:bg-white/5">' +
                o.columns.map((c) => '<td class="px-5 py-3 text-body">' + c.cell(row) + '</td>').join('') +
                '</tr>'
            )
            .join('')
        : '<tr><td colspan="' + o.columns.length + '" class="px-5 py-10 text-center text-muted">' + esc(t('common.noResults')) + '</td></tr>') +
      '</tbody></table></div>' +
      '<div class="flex flex-wrap items-center justify-between gap-3 border-t border-themed p-4 text-sm text-muted">' +
      '<span>' + (total ? (current - 1) * pageSize + 1 : 0) + '–' + Math.min(current * pageSize, total) + ' / ' + total + '</span>' +
      '<div class="flex items-center gap-1">' +
      '<button type="button" ' + attr + '="' + (current - 1) + '"' + (current <= 1 ? ' disabled' : '') +
      ' class="focus-ring rounded-lg border border-themed px-3 py-1.5 disabled:opacity-40">' + esc(t('common.previous')) + '</button>' +
      '<button type="button" ' + attr + '="' + (current + 1) + '"' + (current >= totalPages ? ' disabled' : '') +
      ' class="focus-ring rounded-lg border border-themed px-3 py-1.5 disabled:opacity-40">' + esc(t('common.next')) + '</button>' +
      '</div></div></div>'
    );
  }

  /** authShell(title, subtitle, inner, footer) — a casca das telas de login. */
  function authShell(title, subtitle, inner, footer) {
    return (
      '<div class="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-brand-50 via-white to-brand-100 px-4 py-10 dark:from-gray-900 dark:via-gray-dark dark:to-gray-900">' +
      '<div class="pointer-events-none absolute inset-0 overflow-hidden">' +
      '<div class="absolute -top-32 -right-32 h-96 w-96 rounded-full bg-brand-200/40 blur-3xl dark:bg-brand-500/10"></div>' +
      '<div class="absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-warning-100/60 blur-3xl dark:bg-brand-700/10"></div></div>' +
      '<div class="relative w-full max-w-md">' +
      '<div class="mb-6 flex flex-col items-center">' +
      '<a href="index.html" class="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-500 text-white shadow-theme-md">' + icon('car', { size: 26 }) + '</a>' +
      '<h1 class="mt-5 text-title-sm font-bold text-heading">' + esc(title) + '</h1>' +
      '<p class="mt-2 text-center text-sm text-muted">' + esc(subtitle) + '</p></div>' +
      '<div class="surface-card rounded-2xl border p-6 shadow-theme-md md:p-8">' + inner + '</div>' +
      (footer ? '<p class="mt-6 text-center text-sm text-muted">' + footer + '</p>' : '') +
      '<p class="mt-6 text-center text-xs text-muted"><a href="index.html" class="hover:text-brand-500">← ' + esc(t('brand')) + '</a></p>' +
      '</div></div>'
    );
  }

  // ---- Gráfico (ApexCharts por CDN, script clássico) ----------------------

  /* Registro por id: o nó do gráfico é recriado a cada render, então guardar a
     instância pelo elemento não bastaria — a antiga ficaria viva com os
     listeners de resize dela. */
  const charts = {};

  /** chart(el, { type, series, height, options }) — recria em cada render. */
  function chart(el, o) {
    if (!el || !global.ApexCharts) return null;
    const dark = State.get().darkMode;
    const fg = dark ? '#98a2b3' : '#667085';
    const grid = dark ? '#1f2937' : '#e4e7ec';
    const opts = o.options || {};

    /* `...opts` PRIMEIRO: se ele viesse por último sobrescreveria o `chart`, o
       `grid` e o `tooltip` já mesclados, trazendo de volta a barra de
       ferramentas e o foreColor padrão do Apex. */
    const merged = Object.assign({}, opts, {
      chart: Object.assign(
        {
          type: o.type,
          height: o.height || 300,
          fontFamily: 'Outfit, sans-serif',
          foreColor: fg,
          toolbar: { show: false },
          zoom: { enabled: false },
        },
        opts.chart
      ),
      series: o.series,
      colors: opts.colors || ['#0aa295', '#465fff', '#f79009', '#f04438', '#7a5af8'],
      grid: Object.assign({ borderColor: grid, strokeDashArray: 4 }, opts.grid),
      tooltip: Object.assign({ theme: dark ? 'dark' : 'light' }, opts.tooltip),
      legend: Object.assign({ labels: { colors: fg } }, opts.legend),
      dataLabels: Object.assign({ enabled: false }, opts.dataLabels),
      stroke: Object.assign({ curve: 'smooth', width: 2 }, opts.stroke),
    });

    const key = el.id || 'chart';
    if (charts[key]) {
      try {
        charts[key].destroy();
      } catch (_) {}
    }
    const instance = new global.ApexCharts(el, merged);
    instance.render();
    charts[key] = instance;
    return instance;
  }

  // ---- Componentes do vertical --------------------------------------------

  /**
   * Card da vitrine. A parcela "a partir de" NÃO é um campo gravado: sai do
   * mesmo `pmt()` do simulador, com a entrada mínima da loja e o prazo máximo.
   */
  function vehicleCard(vehicle, opts) {
    opts = opts || {};
    const s = st();
    const label = Query.vehicleLabel(s.models, s.brands, vehicle);
    const down = Query.minDown(vehicle.price, s.rules);
    const installment = Query.pmt(vehicle.price - down, s.rules.defaultMonthlyRate, 48);
    const href = 'veiculo.html?slug=' + encodeURIComponent(vehicle.slug);

    return (
      '<article class="surface-card group flex flex-col overflow-hidden rounded-2xl border transition hover:shadow-theme-md">' +
      '<a href="' + href + '" class="relative block overflow-hidden">' +
      '<img src="' + esc(Data.dlImage(vehicle.photoSeeds[0] || vehicle.slug, 640, 420)) + '" alt="' + esc(label) +
      '" loading="lazy" class="w-full object-cover transition duration-500 group-hover:scale-105 ' +
      (opts.compact ? 'aspect-[16/10]' : 'aspect-[3/2]') + '"/>' +
      (opts.showState ? '<span class="absolute left-3 top-3">' + stockPill(vehicle.state) + '</span>' : '') +
      '<span class="absolute right-3 top-3">' + fuelBadge(vehicle.fuel) + '</span></a>' +
      '<div class="flex flex-1 flex-col p-4">' +
      '<h3 class="line-clamp-1 font-semibold text-heading">' +
      '<a href="' + href + '" class="transition group-hover:text-brand-600 dark:group-hover:text-brand-400">' + esc(label) + '</a></h3>' +
      '<p class="mt-0.5 line-clamp-1 text-xs text-muted">' +
      esc(Query.yearLabel(vehicle) + ' · ' + fmtNumber(vehicle.km) + ' km · ' + vehicle.color) + '</p>' +
      '<div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">' +
      '<span class="inline-flex items-center gap-1">' + icon('settings', { size: 13 }) + esc(t('spec.transmission.' + vehicle.transmission)) + '</span>' +
      '<span class="inline-flex items-center gap-1">' + icon('gauge', { size: 13 }) + esc(fmtNumber(vehicle.km) + ' km') + '</span>' +
      '</div>' +
      '<div class="mt-auto pt-4">' +
      '<p class="text-lg font-bold text-heading">' + esc(fmtCurrency(vehicle.price)) + '</p>' +
      '<p class="text-xs text-muted">' + esc(t('vehicle.fromInstallment', { value: fmtCurrency(installment) + t('common.perMonth') })) + '</p>' +
      '</div></div></article>'
    );
  }

  /** Galeria do veículo: foto grande, setas e miniaturas. */
  let galleryIndex = 0;
  function setGalleryIndex(i) {
    galleryIndex = i;
  }
  function vehicleGallery(seeds, alt) {
    const list = seeds && seeds.length ? seeds : ['veiculo-sem-foto'];
    const current = Math.min(Math.max(0, galleryIndex), list.length - 1);
    return (
      '<div id="vehicle-gallery">' +
      '<div class="relative overflow-hidden rounded-2xl border border-themed">' +
      '<img src="' + esc(Data.dlImage(list[current], 1200, 800)) + '" alt="' + esc(alt) + '" class="aspect-[3/2] w-full object-cover"/>' +
      (list.length > 1
        ? '<button type="button" data-gallery="prev" aria-label="' + esc(t('common.previous')) +
          '" class="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-gray-700 backdrop-blur transition hover:bg-white dark:bg-gray-900/80 dark:text-gray-100">' +
          icon('chevron-left', { size: 18 }) + '</button>' +
          '<button type="button" data-gallery="next" aria-label="' + esc(t('common.next')) +
          '" class="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-gray-700 backdrop-blur transition hover:bg-white dark:bg-gray-900/80 dark:text-gray-100">' +
          icon('chevron-right', { size: 18 }) + '</button>' +
          '<span class="absolute bottom-3 right-3 rounded-full bg-gray-900/70 px-2.5 py-1 text-xs font-medium text-white">' + (current + 1) + '/' + list.length + '</span>'
        : '') +
      '</div>' +
      (list.length > 1
        ? '<div class="no-scrollbar mt-3 flex gap-3 overflow-x-auto">' +
          list
            .map(
              (seed, i) =>
                '<button type="button" data-gallery-index="' + i + '" aria-label="' + esc(t('vehicle.gallery') + ' ' + (i + 1)) +
                '" class="shrink-0 overflow-hidden rounded-xl border-2 transition ' +
                (i === current ? 'border-brand-500' : 'border-transparent opacity-70 hover:opacity-100') + '">' +
                '<img src="' + esc(Data.dlImage(seed, 200, 150)) + '" alt="" loading="lazy" class="h-16 w-24 object-cover"/></button>'
            )
            .join('') +
          '</div>'
        : '') +
      '</div>'
    );
  }

  /** Ficha técnica em grade — cada linha vem do veículo, nada é escrito à mão. */
  function specGrid(vehicle) {
    const s = st();
    const model = Query.modelById(s.models, vehicle.modelId);
    const rows = [
      { icon: 'calendar', label: t('vehicle.year'), value: Query.yearLabel(vehicle) },
      { icon: 'gauge', label: t('vehicle.km'), value: fmtNumber(vehicle.km) + ' km' },
      { icon: 'settings', label: t('vehicle.transmission'), value: t('spec.transmission.' + vehicle.transmission) },
      { icon: 'fuel', label: t('vehicle.fuel'), value: t('spec.fuel.' + vehicle.fuel) },
      { icon: 'palette', label: t('vehicle.color'), value: vehicle.color },
      { icon: 'grid', label: t('vehicle.doors'), value: String(vehicle.doors) },
      { icon: 'car', label: t('vehicle.category'), value: model ? t('spec.category.' + model.category) : '—' },
      { icon: 'barcode', label: t('vehicle.plateEnd'), value: vehicle.plateEnd },
    ];

    return (
      '<dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">' +
      rows
        .map(
          (row) =>
            '<div class="rounded-xl border border-themed p-3.5">' +
            '<dt class="flex items-center gap-1.5 text-xs text-muted">' + icon(row.icon, { size: 14 }) + esc(row.label) + '</dt>' +
            '<dd class="mt-1 text-sm font-semibold text-heading">' + esc(row.value) + '</dd></div>'
        )
        .join('') +
      '</dl>'
    );
  }

  // ---- Memória do cálculo -------------------------------------------------

  /**
   * A memória do cálculo, linha a linha, na ordem em que a conta acontece.
   * Cada linha traz o rótulo, a fórmula já com os números substituídos e o
   * resultado — é isso que separa uma simulação de um número solto na tela.
   */
  function financeMemo(simulation, bare) {
    const render = function (value, kind) {
      if (kind === 'money') return fmtCurrency(value);
      if (kind === 'rate') return fmtRate(value);
      return value.toLocaleString(lang(), { maximumFractionDigits: 6 });
    };

    return (
      '<div class="' + (bare ? '' : 'surface-card rounded-2xl border p-5 md:p-6') + '">' +
      (bare
        ? ''
        : '<div class="mb-4"><h3 class="flex items-center gap-2 font-semibold text-heading">' +
          icon('calculator', { size: 18, className: 'text-brand-500' }) + esc(t('finance.memoTitle')) + '</h3>' +
          '<p class="mt-1 text-xs text-muted">' + esc(t('finance.memoSubtitle')) + '</p></div>') +
      '<ol class="divide-y divide-themed overflow-hidden rounded-xl border border-themed">' +
      simulation.steps
        .map(
          (step, i) =>
            '<li class="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">' +
            '<span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-brand-50 text-[11px] font-bold text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">' + (i + 1) + '</span>' +
            '<div class="min-w-0 flex-1"><p class="text-sm font-medium text-heading">' + esc(t('finance.memo.' + step.key)) + '</p>' +
            '<p class="mt-0.5 break-words font-mono text-xs text-muted">' + esc(step.formula) + '</p></div>' +
            '<span class="shrink-0 text-sm font-semibold sm:text-right ' +
            (step.key === 'cet' || step.key === 'installment' ? 'text-brand-600 dark:text-brand-400' : 'text-heading') + '">' +
            esc(render(step.value, step.kind)) + '</span></li>'
        )
        .join('') +
      '</ol>' +
      '<p class="mt-3 text-xs text-muted">' + esc(t('finance.cetHint')) + '</p>' +
      '</div>'
    );
  }

  // ---- Simulador de financiamento -----------------------------------------
  //
  // Recalcula a cada digitada, mas SÓ reescreve os nós derivados. Os campos —
  // o number, o range da entrada e o range da taxa — ficam de pé, então o
  // cursor não pula e o arraste do slider não é interrompido no meio.

  const TERMS = [24, 36, 48, 60];

  const sim = {
    price: null,
    down: 0,
    months: 48,
    rate: null,
    tradeIn: 0,
    showMemo: true,
    showCompare: false,
  };

  function simFloor() {
    return Query.minDown(sim.price, rules());
  }

  function simEffectiveDown() {
    return Math.max(simFloor(), Math.min(sim.down, sim.price));
  }

  function simulateNow(months) {
    return Query.simulate(
      {
        price: sim.price,
        down: simEffectiveDown(),
        months: months === undefined ? sim.months : months,
        rate: sim.rate,
        tradeIn: sim.tradeIn,
      },
      rules()
    );
  }

  function simPanel() {
    const s = simulateNow();
    const row = (label, value, cls) =>
      '<div class="flex items-center justify-between gap-3 border-t border-themed pt-2.5">' +
      '<dt class="text-muted">' + esc(label) + '</dt>' +
      '<dd class="' + (cls || 'font-medium text-heading') + '">' + esc(value) + '</dd></div>';

    return (
      '<p class="text-xs uppercase tracking-wider text-muted">' + esc(t('finance.installment')) + '</p>' +
      '<p class="mt-1 text-title-sm font-bold text-brand-600 dark:text-brand-400">' + esc(fmtCurrency(s.installment)) +
      '<span class="text-base font-medium text-muted">' + esc(t('common.perMonth')) + '</span></p>' +
      '<dl class="mt-5 space-y-2.5 text-sm">' +
      row(t('finance.financed'), fmtCurrency(s.financed)) +
      row(t('finance.total'), fmtCurrency(s.total)) +
      row(t('finance.interest'), fmtCurrency(s.interest)) +
      row(t('finance.cet'), fmtRate(s.cet), 'font-bold text-heading') +
      '</dl>'
    );
  }

  function simHints() {
    const belowFloor = sim.down < simFloor();
    return (
      (belowFloor
        ? '<p class="mt-1.5 flex items-start gap-1.5 text-xs text-warning-600 dark:text-warning-500">' +
          icon('alert-triangle', { size: 14, className: 'mt-0.5' }) +
          esc(t('finance.minDownHint', { pct: fmtPercent(1 - rules().minDownPct) })) + '</p>'
        : '') +
      (sim.tradeIn > 0
        ? '<p class="mt-1.5 flex items-start gap-1.5 text-xs text-success-600 dark:text-success-500">' +
          icon('check-circle', { size: 14, className: 'mt-0.5' }) +
          esc(t('finance.tradeInApplied', { value: fmtCurrency(sim.tradeIn) })) + '</p>'
        : '')
    );
  }

  function simCompare() {
    if (!sim.showCompare) return '';
    const comparison = TERMS.map((n) => ({ months: n, sim: simulateNow(n) }));
    const cheapest = comparison.reduce((best, row) => (row.sim.total < best.sim.total ? row : best), comparison[0]);

    return (
      '<div class="surface-card rounded-2xl border p-5 md:p-6">' +
      '<h3 class="font-semibold text-heading">' + esc(t('finance.compare.title')) + '</h3>' +
      '<p class="mt-1 text-xs text-muted">' + esc(t('finance.compare.subtitle')) + '</p>' +
      '<div class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">' +
      comparison
        .map(
          (row) =>
            '<button type="button" data-sim-term="' + row.months + '" class="rounded-xl border p-4 text-left transition ' +
            (sim.months === row.months ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10' : 'border-themed hover:border-brand-300') + '">' +
            '<p class="text-xs font-medium text-muted">' + esc(t('finance.monthsUnit', { months: row.months })) + '</p>' +
            '<p class="mt-1 text-lg font-bold text-heading">' + esc(fmtCurrency(row.sim.installment)) + '</p>' +
            '<p class="mt-1 text-xs text-muted">' + esc(t('finance.total') + ': ' + fmtCurrency(row.sim.total)) + '</p>' +
            '<p class="text-xs text-muted">' + esc(t('finance.cet') + ': ' + fmtRate(row.sim.cet)) + '</p>' +
            (row.months === cheapest.months
              ? '<span class="mt-2 inline-flex items-center gap-1 rounded-full bg-success-50 px-2 py-0.5 text-[11px] font-semibold text-success-700 dark:bg-success-500/15 dark:text-success-500">' +
                icon('check', { size: 11, strokeWidth: 2.5 }) + esc(t('finance.compare.cheapest')) + '</span>'
              : '') +
            '</button>'
        )
        .join('') +
      '</div></div>'
    );
  }

  function simMemo() {
    return sim.showMemo ? financeMemo(simulateNow()) : '';
  }

  const TERM_ACTIVE = 'border-brand-500 bg-brand-500 text-white';
  const TERM_IDLE = 'border-themed text-body hover:text-heading';

  /**
   * financeSimulator(price, { tradeIn, showMemo, showCompare })
   * Simulador ao vivo. Mexer na entrada, no prazo ou na taxa recalcula na hora,
   * e a entrada nunca desce da mínima do estoque — a tela diz por quê.
   */
  function financeSimulator(price, opts) {
    opts = opts || {};
    const r = rules();
    // O preço muda quando o visitante troca de veículo: a entrada volta ao piso.
    if (sim.price !== price) {
      sim.price = price;
      sim.down = Query.minDown(price, r);
    }
    if (sim.rate === null) sim.rate = r.defaultMonthlyRate;
    sim.tradeIn = opts.tradeIn || 0;
    sim.showMemo = opts.showMemo !== false;
    sim.showCompare = !!opts.showCompare;

    const floor = simFloor();
    const control = 'focus-ring w-full rounded-lg border border-themed bg-transparent px-3 py-2.5 text-sm font-medium text-body';

    return (
      '<div class="space-y-5" id="sim-root">' +
      '<div class="surface-card rounded-2xl border p-5 md:p-6">' +
      '<div class="grid gap-5 lg:grid-cols-[1fr_1fr]">' +
      '<div class="space-y-4">' +

      // entrada
      '<div><label class="mb-1.5 flex items-center justify-between text-sm font-medium text-heading" for="sim-down">' +
      esc(t('finance.down')) +
      '<span class="text-xs font-normal text-muted">' + esc(t('finance.minDown', { value: fmtCurrency(floor) })) + '</span></label>' +
      '<input id="sim-down" type="number" min="' + floor + '" max="' + sim.price + '" step="500" value="' + sim.down +
      '" data-sim-down class="' + control + '"/>' +
      '<input id="sim-down-range" type="range" min="' + floor + '" max="' + sim.price + '" step="500" value="' + simEffectiveDown() +
      '" data-sim-down class="mt-2 w-full" aria-label="' + esc(t('finance.down')) + '"/>' +
      '<div id="sim-hints">' + simHints() + '</div></div>' +

      // prazo
      '<div><span class="mb-1.5 block text-sm font-medium text-heading">' + esc(t('finance.months')) + '</span>' +
      '<div class="flex flex-wrap gap-2">' +
      TERMS.map(
        (n) =>
          '<button type="button" data-sim-months="' + n + '" class="focus-ring rounded-lg border px-4 py-2 text-sm font-medium transition ' +
          (sim.months === n ? TERM_ACTIVE : TERM_IDLE) + '">' + esc(t('finance.monthsUnit', { months: n })) + '</button>'
      ).join('') +
      '</div></div>' +

      // taxa
      '<div><label class="mb-1.5 block text-sm font-medium text-heading" for="sim-rate">' + esc(t('finance.rate')) + '</label>' +
      '<div class="flex items-center gap-3">' +
      '<input id="sim-rate" type="range" min="0.005" max="0.035" step="0.0005" value="' + sim.rate + '" data-sim-rate class="w-full"/>' +
      '<span id="sim-rate-label" class="w-20 shrink-0 text-right text-sm font-semibold text-heading">' + esc(fmtRate(sim.rate)) + '</span>' +
      '</div></div>' +

      '</div>' +
      '<div id="sim-panel" class="rounded-2xl bg-brand-50 p-5 dark:bg-brand-500/10">' + simPanel() + '</div>' +
      '</div></div>' +
      '<div id="sim-compare">' + simCompare() + '</div>' +
      '<div id="sim-memo">' + simMemo() + '</div>' +
      '</div>'
    );
  }

  /* Assinatura do último desenho. Um <input> dispara `input` a cada tecla E
     `change` ao perder o foco, com o MESMO valor — redesenhar de novo nesse
     `change` destruiria o card que está sob o ponteiro entre o mousedown e o
     mouseup, e o Chrome engoliria o clique. Sem número novo, sem redesenho. */
  let simSignature = '';

  /** Reescreve só os nós derivados do simulador — os campos ficam de pé. */
  function updateSimulator(syncDown) {
    const panel = document.getElementById('sim-panel');
    if (!panel) return;

    const signature = [sim.price, sim.down, simEffectiveDown(), sim.months, sim.rate, sim.tradeIn, sim.showMemo, sim.showCompare, lang()].join('|');
    if (signature !== simSignature) {
      simSignature = signature;
      panel.innerHTML = simPanel();

      const hints = document.getElementById('sim-hints');
      if (hints) hints.innerHTML = simHints();

      const compare = document.getElementById('sim-compare');
      if (compare) compare.innerHTML = simCompare();

      const memo = document.getElementById('sim-memo');
      if (memo) memo.innerHTML = simMemo();

      document.querySelectorAll('[data-sim-months]').forEach(function (btn) {
        const active = Number(btn.getAttribute('data-sim-months')) === sim.months;
        btn.className = 'focus-ring rounded-lg border px-4 py-2 text-sm font-medium transition ' + (active ? TERM_ACTIVE : TERM_IDLE);
      });

      const rateLabel = document.getElementById('sim-rate-label');
      if (rateLabel) rateLabel.textContent = fmtRate(sim.rate);
    }

    // Só o campo que NÃO foi digitado é sincronizado, para o cursor não pular.
    if (syncDown) {
      const number = document.getElementById('sim-down');
      const range = document.getElementById('sim-down-range');
      if (syncDown !== 'number' && number) number.value = String(sim.down);
      if (syncDown !== 'range' && range) range.value = String(simEffectiveDown());
    }
  }

  // ---- Avaliação de troca -------------------------------------------------

  /**
   * Cada ajuste da avaliação em UMA linha, com o valor em reais — positivo ou
   * negativo. Sem essa abertura o cliente só veria o número final.
   */
  function appraisalBreakdown(appraisal, bare) {
    const label = function (adj) {
      if (adj.key.indexOf('condition.') === 0) {
        return t('appraisal.adj.conditionLabel', { detail: t('status.condition.' + adj.key.slice('condition.'.length)) });
      }
      return t('appraisal.adj.' + adj.key, { detail: adj.detail });
    };

    const body =
      '<ul class="divide-y divide-themed overflow-hidden rounded-xl border border-themed">' +
      '<li class="flex items-center justify-between gap-4 bg-gray-50 px-4 py-3 dark:bg-white/5">' +
      '<span class="text-sm font-medium text-heading">' + esc(t('appraisal.reference')) + '</span>' +
      '<span class="text-sm font-semibold text-heading">' + esc(fmtCurrency(appraisal.reference)) + '</span></li>' +
      appraisal.adjustments
        .map(
          (adj) =>
            '<li class="flex items-center justify-between gap-4 px-4 py-3">' +
            '<span class="min-w-0 text-sm text-body">' + esc(label(adj)) + '</span>' +
            '<span class="shrink-0 text-sm font-semibold ' +
            (adj.amount < 0
              ? 'text-error-600 dark:text-error-500'
              : adj.amount > 0
                ? 'text-success-600 dark:text-success-500'
                : 'text-muted') +
            '">' + (adj.amount > 0 ? '+' : '') + esc(fmtCurrency(adj.amount)) + '</span></li>'
        )
        .join('') +
      '<li class="flex items-center justify-between gap-4 bg-brand-50 px-4 py-3 dark:bg-brand-500/10">' +
      '<span class="text-sm font-semibold text-heading">' + esc(t('appraisal.result')) + '</span>' +
      '<span class="text-base font-bold text-brand-600 dark:text-brand-400">' + esc(fmtCurrency(appraisal.value)) + '</span></li>' +
      '</ul>' +
      '<p class="mt-3 flex items-center gap-1.5 text-xs text-muted">' + icon('info', { size: 14 }) +
      esc(t('appraisal.range', { low: fmtCurrency(appraisal.low), high: fmtCurrency(appraisal.high) })) + '</p>';

    if (bare) return '<div>' + body + '</div>';

    return (
      '<div class="surface-card rounded-2xl border p-5 md:p-6">' +
      '<h3 class="mb-4 flex items-center gap-2 font-semibold text-heading">' +
      icon('calculator', { size: 18, className: 'text-brand-500' }) + esc(t('appraisal.breakdown')) + '</h3>' +
      body + '</div>'
    );
  }

  const CONDITIONS = ['excelente', 'bom', 'regular', 'ruim'];

  const trade = { modelId: null, year: null, km: 60000, condition: 'bom', options: ['Ar-condicionado', 'Central multimídia'] };

  function tradeAppraisal() {
    return Query.appraise(
      { modelId: trade.modelId, year: trade.year, km: trade.km, condition: trade.condition, options: trade.options },
      st().models,
      rules(),
      now()
    );
  }

  function tradeChips() {
    return (
      '<div><span class="mb-1.5 block text-sm font-medium text-heading">' + esc(t('appraisal.condition')) + '</span>' +
      '<div class="flex flex-wrap gap-2">' +
      CONDITIONS.map(
        (c) =>
          '<button type="button" data-ti-condition="' + c + '" class="focus-ring rounded-lg border px-3.5 py-2 text-sm font-medium transition ' +
          (trade.condition === c ? 'border-brand-500 bg-brand-500 text-white' : 'border-themed text-body hover:text-heading') + '">' +
          esc(t('status.condition.' + c)) + '</button>'
      ).join('') +
      '</div></div>' +
      '<div><span class="mb-1.5 block text-sm font-medium text-heading">' + esc(t('appraisal.options')) + '</span>' +
      '<div class="flex flex-wrap gap-2">' +
      Data.OPTION_CATALOG.map(function (opt) {
        const active = trade.options.indexOf(opt) !== -1;
        return (
          '<button type="button" data-ti-option="' + esc(opt) + '" class="focus-ring inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ' +
          (active
            ? 'border-brand-500 bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400'
            : 'border-themed text-muted hover:text-body') + '">' +
          (active ? icon('check', { size: 12, strokeWidth: 2.5 }) : '') + esc(opt) + '</button>'
        );
      }).join('') +
      '</div></div>'
    );
  }

  /**
   * tradeInForm({ submitLabel, withSubmit })
   * Formulário de troca. A faixa sai na hora e os ajustes aparecem abertos —
   * nada de "entraremos em contato com uma proposta".
   */
  function tradeInForm(opts) {
    opts = opts || {};
    const s = st();
    const currentYear = new Date(now()).getFullYear();
    if (trade.modelId === null) trade.modelId = s.models[0] ? s.models[0].id : 1;
    if (trade.year === null) trade.year = currentYear - 5;

    const control = 'focus-ring w-full rounded-lg border border-themed bg-transparent px-3 py-2.5 text-sm text-body';
    const years = [];
    for (let y = currentYear; y >= currentYear - 20; y--) years.push(y);

    return (
      '<div class="grid gap-5 lg:grid-cols-[1fr_1fr]" id="ti-root">' +
      '<div class="surface-card rounded-2xl border p-5 md:p-6"><div class="space-y-4">' +
      '<div><label class="mb-1.5 block text-sm font-medium text-heading" for="ti-model">' + esc(t('appraisal.model')) + '</label>' +
      '<select id="ti-model" data-ti-model class="' + control + '">' +
      s.models
        .map(function (model) {
          const brand = Query.brandById(s.brands, model.brandId);
          return '<option value="' + model.id + '"' + (trade.modelId === model.id ? ' selected' : '') + '>' +
            esc((brand ? brand.name + ' ' : '') + model.name) + '</option>';
        })
        .join('') +
      '</select></div>' +
      '<div class="grid gap-4 sm:grid-cols-2">' +
      '<div><label class="mb-1.5 block text-sm font-medium text-heading" for="ti-year">' + esc(t('appraisal.year')) + '</label>' +
      '<select id="ti-year" data-ti-year class="' + control + '">' +
      years.map((y) => '<option value="' + y + '"' + (trade.year === y ? ' selected' : '') + '>' + y + '</option>').join('') +
      '</select></div>' +
      '<div><label class="mb-1.5 block text-sm font-medium text-heading" for="ti-km">' + esc(t('appraisal.km')) + '</label>' +
      '<input id="ti-km" type="number" min="0" step="1000" value="' + trade.km + '" data-ti-km class="' + control + '"/></div>' +
      '</div>' +
      '<div id="ti-chips" class="space-y-4">' + tradeChips() + '</div>' +
      (opts.withSubmit
        ? '<button type="button" data-ti-submit class="focus-ring flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-500 text-sm font-medium text-white transition hover:bg-brand-600">' +
          icon('calculator', { size: 16 }) + esc(opts.submitLabel || t('appraisal.cta')) + '</button>'
        : '') +
      '</div></div>' +
      '<div id="ti-out">' + appraisalBreakdown(tradeAppraisal()) + '</div>' +
      '</div>'
    );
  }

  /* Mesma trava do simulador: `input` e `change` chegam com o mesmo valor, e um
     redesenho a mais engoliria o clique seguinte. */
  let tradeSignature = '';

  function updateAppraisal(withChips) {
    const out = document.getElementById('ti-out');
    if (!out) return;
    const signature = [trade.modelId, trade.year, trade.km, trade.condition, trade.options.join(','), lang()].join('|');
    if (signature === tradeSignature) return;
    tradeSignature = signature;

    out.innerHTML = appraisalBreakdown(tradeAppraisal());
    if (withChips) {
      const chips = document.getElementById('ti-chips');
      if (chips) chips.innerHTML = tradeChips();
    }
  }

  // ---- Funil kanban -------------------------------------------------------

  const STAGE_TONE = {
    contato: 'bg-gray-400',
    proposta: 'bg-brand-500',
    negociacao: 'bg-warning-500',
    aprovada: 'bg-success-500',
    perdida: 'bg-error-500',
  };

  let draggingDeal = null;

  /**
   * Funil arrastável. A coluna `aprovada` não é só um rótulo: soltar um card
   * nela reserva o veículo e ele sai da vitrine; tirar de lá devolve o carro,
   * sem zerar os dias em estoque.
   */
  function dealBoard() {
    const s = st();

    const card = function (deal) {
      const vehicle = Query.vehicleById(s.vehicles, deal.vehicleId);
      const customer = Query.customerById(s.customers, deal.customerId);
      const seller = Query.sellerById(s.sellers, deal.sellerId);
      return (
        '<li draggable="true" data-deal="' + deal.id + '" class="surface-card cursor-grab rounded-xl border p-3 transition hover:shadow-theme-sm active:cursor-grabbing">' +
        '<a href="app-proposta.html?id=' + deal.id + '" class="block">' +
        '<p class="line-clamp-2 text-sm font-medium text-heading">' + esc(vehicle ? Query.vehicleLabel(s.models, s.brands, vehicle) : '—') + '</p>' +
        '<p class="mt-1 text-sm font-bold text-brand-600 dark:text-brand-400">' + esc(fmtCurrency(Query.dealPrice(deal, vehicle))) + '</p>' +
        (deal.discount > 0
          ? '<p class="text-[11px] text-muted">' + esc(t('deal.discount') + ': ' + fmtCurrency(deal.discount)) + '</p>'
          : '') +
        '</a>' +
        '<div class="mt-3 flex items-center gap-2 border-t border-themed pt-2.5">' +
        avatar(seller && seller.avatar, seller && seller.name, 'xs') +
        '<span class="min-w-0 flex-1 truncate text-[11px] text-muted">' + esc(customer ? customer.name : '—') + '</span>' +
        (deal.tradeInId ? icon('refresh-cw', { size: 12, className: 'text-brand-500' }) : '') +
        (deal.finance ? icon('credit-card', { size: 12, className: 'text-muted' }) : '') +
        '</div></li>'
      );
    };

    return (
      '<div id="deal-board">' +
      '<p class="mb-3 flex items-center gap-1.5 text-xs text-muted">' + icon('info', { size: 14 }) + esc(t('deals.approvedNote')) + '</p>' +
      '<div class="no-scrollbar flex gap-4 overflow-x-auto pb-2">' +
      Query.STAGES.map(function (stage) {
        const rows = Query.dealsOfStage(s.deals, stage);
        const total = rows.reduce((sum, d) => sum + Query.dealPrice(d, Query.vehicleById(s.vehicles, d.vehicleId)), 0);
        return (
          '<section data-stage="' + stage + '" class="surface-card flex w-72 shrink-0 flex-col rounded-2xl border p-3 transition">' +
          '<header class="mb-3 flex items-center gap-2">' +
          '<span class="h-2.5 w-2.5 rounded-full ' + STAGE_TONE[stage] + '"></span>' +
          '<h3 class="text-sm font-semibold text-heading">' + esc(t('status.deal.' + stage)) + '</h3>' +
          '<span class="ml-auto rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600 dark:bg-gray-800 dark:text-gray-300">' + rows.length + '</span>' +
          '</header>' +
          '<p class="mb-3 text-[11px] text-muted">' + esc(t('deals.stageValue') + ': ' + fmtCurrency(total)) + '</p>' +
          '<ul class="flex max-h-[62vh] flex-col gap-2 overflow-y-auto pr-0.5">' +
          (rows.length
            ? rows.map(card).join('')
            : '<li class="rounded-xl border border-dashed border-themed px-3 py-6 text-center text-xs text-muted">' + esc(t('deals.emptyColumn')) + '</li>') +
          '</ul></section>'
        );
      }).join('') +
      '</div></div>'
    );
  }

  // ---- Agenda de test-drive -----------------------------------------------

  const DAYS_AHEAD = 10;

  const drive = {
    step: 0,
    vehicleId: null,
    sellerId: null,
    dayOffset: 1,
    slot: '10:00',
    name: '',
    email: '',
    phone: '',
    cnhUntil: '',
    conflict: null,
    cnhRefused: false,
    booked: null,
  };

  function driveSlotState(from) {
    return Query.driveConflict(
      {
        vehicleId: drive.vehicleId,
        sellerId: drive.sellerId,
        customerId: 0,
        date: Data.dayKey(drive.dayOffset),
        from: from,
        to: Data.plusHour(from),
      },
      st().drives
    );
  }

  function driveStepsBar() {
    return (
      '<ol class="grid gap-3 sm:grid-cols-3">' +
      [t('drive.step1'), t('drive.step2'), t('drive.step3')]
        .map(
          (label, i) =>
            '<li class="flex items-center gap-3 rounded-xl border p-3.5 ' +
            (drive.step === i ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10' : 'border-themed') + '">' +
            '<span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold ' +
            (drive.step >= i ? 'bg-brand-500 text-white' : 'bg-gray-100 text-gray-500 dark:bg-gray-800') + '">' + (i + 1) + '</span>' +
            '<span class="text-sm font-medium text-heading">' + esc(label) + '</span></li>'
        )
        .join('') +
      '</ol>'
    );
  }

  /**
   * Agendamento em três passos. O horário só é aceito quando está livre para o
   * VEÍCULO e para o VENDEDOR — e a recusa diz qual dos dois bateu, separado da
   * recusa por CNH.
   */
  function driveScheduler(initialVehicleId) {
    const s = st();
    const showcase = Query.availableStock(s.vehicles).filter((v) => v.state === 'disponivel');

    if (drive.vehicleId === null) {
      drive.vehicleId = initialVehicleId || (showcase[0] ? showcase[0].id : 0);
      drive.step = initialVehicleId ? 1 : 0;
    }
    if (drive.sellerId === null) drive.sellerId = s.sellers[0] ? s.sellers[0].id : 0;

    if (drive.booked) {
      const booked = drive.booked;
      const bookedVehicle = Query.vehicleById(s.vehicles, booked.vehicleId);
      const bookedSeller = Query.sellerById(s.sellers, booked.sellerId);
      const bookedCustomer = Query.customerById(s.customers, booked.customerId);
      const row = (label, value) =>
        '<div class="flex items-center justify-between gap-3 border-t border-themed pt-2.5">' +
        '<dt class="text-muted">' + esc(label) + '</dt><dd class="font-medium text-heading">' + esc(value) + '</dd></div>';

      return (
        '<div id="drive-root"><div class="surface-card rounded-2xl border p-6 text-center md:p-8">' +
        '<span class="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-success-50 text-success-600 dark:bg-success-500/15">' +
        icon('check-circle', { size: 30 }) + '</span>' +
        '<h3 class="mt-5 text-lg font-semibold text-heading">' +
        esc(t('drive.success', { date: fmtDate(booked.date + 'T12:00:00'), time: booked.from })) + '</h3>' +
        '<dl class="mx-auto mt-6 max-w-sm space-y-2.5 text-left text-sm">' +
        row(t('common.vehicle'), bookedVehicle ? Query.vehicleLabel(s.models, s.brands, bookedVehicle) : '—') +
        row(t('common.seller'), bookedSeller ? bookedSeller.name : '—') +
        row(t('common.customer'), bookedCustomer ? bookedCustomer.name : '—') +
        '</dl></div></div>'
      );
    }

    const control = 'focus-ring w-full rounded-lg border border-themed bg-transparent px-3 py-2.5 text-sm text-body';
    let body = '';

    if (drive.step === 0) {
      body =
        '<div><h3 class="font-semibold text-heading">' + esc(t('drive.chooseVehicle')) + '</h3>' +
        '<div class="mt-4 grid max-h-96 gap-3 overflow-y-auto sm:grid-cols-2">' +
        showcase
          .slice(0, 24)
          .map(
            (v) =>
              '<button type="button" data-drive-vehicle="' + v.id + '" class="flex items-center gap-3 rounded-xl border p-3 text-left transition ' +
              (drive.vehicleId === v.id ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10' : 'border-themed hover:border-brand-300') + '">' +
              '<img src="' + esc(Data.dlImage(v.photoSeeds[0] || v.slug, 160, 120)) + '" alt="" loading="lazy" class="h-12 w-16 shrink-0 rounded-lg object-cover"/>' +
              '<span class="min-w-0"><span class="block truncate text-sm font-medium text-heading">' +
              esc(Query.vehicleLabel(s.models, s.brands, v)) + '</span>' +
              '<span class="block text-xs text-muted">' + v.modelYear + '</span></span></button>'
          )
          .join('') +
        '</div>' +
        '<button type="button" data-drive-step="1" class="focus-ring mt-5 flex h-11 items-center gap-2 rounded-lg bg-brand-500 px-5 text-sm font-medium text-white transition hover:bg-brand-600">' +
        esc(t('drive.nextStep')) + icon('arrow-right', { size: 16 }) + '</button></div>';
    } else if (drive.step === 1) {
      const liveClash = driveSlotState(drive.slot);
      const allBusy = Data.SLOTS.every(function (from) {
        const clash = driveSlotState(from);
        return Boolean(clash.vehicle || clash.seller);
      });

      body =
        '<div class="space-y-5">' +
        '<div><label class="mb-1.5 block text-sm font-medium text-heading" for="dr-seller">' + esc(t('drive.chooseSeller')) + '</label>' +
        '<select id="dr-seller" data-drive-seller class="' + control + '">' +
        s.sellers.map((x) => '<option value="' + x.id + '"' + (drive.sellerId === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') +
        '</select></div>' +

        '<div><span class="mb-1.5 block text-sm font-medium text-heading">' + esc(t('drive.chooseDay')) + '</span>' +
        '<div class="no-scrollbar flex gap-2 overflow-x-auto pb-1">' +
        Array.from({ length: DAYS_AHEAD }, (_, i) => i)
          .map(
            (offset) =>
              '<button type="button" data-drive-day="' + offset + '" class="shrink-0 rounded-xl border px-3.5 py-2.5 text-center transition ' +
              (drive.dayOffset === offset ? 'border-brand-500 bg-brand-500 text-white' : 'border-themed text-body') + '">' +
              '<span class="block text-xs opacity-80">' + esc(offset === 0 ? t('common.today') : offset === 1 ? t('common.tomorrow') : '') + '</span>' +
              '<span class="block text-sm font-semibold">' + esc(fmtDate(Data.dayKey(offset) + 'T12:00:00')) + '</span></button>'
          )
          .join('') +
        '</div></div>' +

        '<div><span class="mb-1.5 block text-sm font-medium text-heading">' + esc(t('drive.chooseSlot')) + '</span>' +
        '<div class="flex flex-wrap gap-2">' +
        Data.SLOTS.map(function (from) {
          const clash = driveSlotState(from);
          const busy = Boolean(clash.vehicle || clash.seller);
          return (
            '<button type="button" data-drive-slot="' + from + '"' + (busy ? ' disabled title="' + esc(t('drive.slotTaken')) + '"' : '') +
            ' class="focus-ring rounded-lg border px-3.5 py-2 text-sm font-medium transition ' +
            (busy
              ? 'cursor-not-allowed border-themed text-muted line-through opacity-50'
              : drive.slot === from
                ? 'border-brand-500 bg-brand-500 text-white'
                : 'border-themed text-body hover:text-heading') +
            '">' + from + '</button>'
          );
        }).join('') +
        '</div>' +
        (allBusy ? '<p class="mt-2 text-xs text-error-600 dark:text-error-500">' + esc(t('drive.noSlots')) + '</p>' : '') +
        '</div>' +

        // Aviso ao vivo: os dois choques aparecem separados.
        (liveClash.vehicle || liveClash.seller
          ? '<div class="rounded-xl border border-warning-200 bg-warning-50 p-3.5 text-sm dark:border-warning-500/30 dark:bg-warning-500/10">' +
            (liveClash.vehicle
              ? '<p class="flex items-start gap-2 text-warning-700 dark:text-warning-500">' + icon('car', { size: 15, className: 'mt-0.5' }) +
                esc(t('drive.conflictVehicle', { time: liveClash.vehicle.from + '–' + liveClash.vehicle.to })) + '</p>'
              : '') +
            (liveClash.seller
              ? '<p class="mt-1.5 flex items-start gap-2 text-warning-700 dark:text-warning-500">' + icon('user', { size: 15, className: 'mt-0.5' }) +
                esc(t('drive.conflictSeller', {
                  name: (Query.sellerById(s.sellers, liveClash.seller.sellerId) || {}).name || '—',
                })) + '</p>'
              : '') +
            '</div>'
          : '<p class="flex items-center gap-2 text-sm text-success-600 dark:text-success-500">' + icon('check-circle', { size: 15 }) +
            esc(t('drive.bothFree')) + '</p>') +

        '<div class="flex flex-wrap gap-3">' +
        '<button type="button" data-drive-step="0" class="focus-ring flex h-11 items-center rounded-lg border border-themed px-5 text-sm font-medium text-body">' +
        esc(t('drive.back')) + '</button>' +
        '<button type="button" data-drive-step="2" class="focus-ring flex h-11 items-center gap-2 rounded-lg bg-brand-500 px-5 text-sm font-medium text-white transition hover:bg-brand-600">' +
        esc(t('drive.nextStep')) + icon('arrow-right', { size: 16 }) + '</button>' +
        '</div></div>';
    } else {
      const vehicle = Query.vehicleById(s.vehicles, drive.vehicleId);
      const seller = Query.sellerById(s.sellers, drive.sellerId);
      const field = (id, label, type, value, hint) =>
        '<div><label class="mb-1.5 block text-sm font-medium text-heading" for="' + id + '">' + esc(label) + '</label>' +
        '<input id="' + id + '" type="' + type + '" value="' + esc(value) + '" class="' + control + '"/>' +
        (hint ? '<p class="mt-1 text-xs text-muted">' + esc(hint) + '</p>' : '') + '</div>';

      body =
        '<div class="space-y-4">' +
        '<div class="rounded-xl border border-themed p-3.5 text-sm">' +
        '<p class="font-medium text-heading">' + esc(vehicle ? Query.vehicleLabel(s.models, s.brands, vehicle) : '—') + '</p>' +
        '<p class="text-xs text-muted">' +
        esc(fmtDate(Data.dayKey(drive.dayOffset) + 'T12:00:00') + ' · ' + drive.slot + '–' + Data.plusHour(drive.slot) + ' · ' + (seller ? seller.name : '—')) +
        '</p></div>' +
        '<div class="grid gap-4 sm:grid-cols-2">' +
        field('dr-name', t('drive.yourName'), 'text', drive.name) +
        field('dr-phone', t('drive.yourPhone'), 'text', drive.phone) +
        field('dr-email', t('drive.yourEmail'), 'email', drive.email) +
        field('dr-cnh', t('drive.cnh'), 'date', drive.cnhUntil, t('drive.cnhHint')) +
        '</div>' +
        ((drive.conflict && (drive.conflict.vehicle || drive.conflict.seller)) || drive.cnhRefused
          ? '<div class="rounded-xl border border-error-200 bg-error-50 p-4 text-sm dark:border-error-500/30 dark:bg-error-500/10">' +
            '<p class="font-semibold text-error-700 dark:text-error-500">' + esc(t('drive.refusedTitle')) + '</p>' +
            '<ul class="mt-2 space-y-1.5 text-error-600 dark:text-error-500">' +
            (drive.conflict && drive.conflict.vehicle
              ? '<li class="flex items-start gap-2">' + icon('car', { size: 15, className: 'mt-0.5' }) +
                esc(t('drive.conflictVehicle', { time: drive.conflict.vehicle.from + '–' + drive.conflict.vehicle.to })) + '</li>'
              : '') +
            (drive.conflict && drive.conflict.seller
              ? '<li class="flex items-start gap-2">' + icon('user', { size: 15, className: 'mt-0.5' }) +
                esc(t('drive.conflictSeller', {
                  name: (Query.sellerById(s.sellers, drive.conflict.seller.sellerId) || {}).name || '—',
                })) + '</li>'
              : '') +
            (drive.cnhRefused
              ? '<li class="flex items-start gap-2">' + icon('ban', { size: 15, className: 'mt-0.5' }) + esc(t('drive.conflictCnh')) + '</li>'
              : '') +
            '</ul></div>'
          : '') +
        '<div class="flex flex-wrap gap-3">' +
        '<button type="button" data-drive-step="1" class="focus-ring flex h-11 items-center rounded-lg border border-themed px-5 text-sm font-medium text-body">' +
        esc(t('drive.back')) + '</button>' +
        '<button type="button" data-drive-submit class="focus-ring flex h-11 items-center gap-2 rounded-lg bg-brand-500 px-5 text-sm font-medium text-white transition hover:bg-brand-600">' +
        icon('calendar', { size: 16 }) + esc(t('drive.confirm')) + '</button>' +
        '</div></div>';
    }

    return (
      '<div id="drive-root" class="space-y-5">' + driveStepsBar() +
      '<div class="surface-card rounded-2xl border p-5 md:p-6">' + body + '</div></div>'
    );
  }

  /** Redesenha só a agenda — os campos do passo 3 vêm do estado, não do DOM. */
  function updateDriveScheduler() {
    const root = document.getElementById('drive-root');
    if (!root) return;
    const holder = document.createElement('div');
    holder.innerHTML = driveScheduler();
    root.replaceWith(holder.firstElementChild);
  }

  /** Guarda o que o visitante digitou antes de qualquer redesenho da agenda. */
  function captureDriveFields() {
    const read = (id) => {
      const el = document.getElementById(id);
      return el ? el.value : null;
    };
    const name = read('dr-name');
    if (name !== null) drive.name = name;
    const email = read('dr-email');
    if (email !== null) drive.email = email;
    const phone = read('dr-phone');
    if (phone !== null) drive.phone = phone;
    const cnh = read('dr-cnh');
    if (cnh !== null) drive.cnhUntil = cnh;
  }

  // ---- Faixas de comissão -------------------------------------------------

  /** Exemplo de margem usado em cada faixa, para a conta não ficar abstrata. */
  const EXAMPLE_OFFSET = 2500;

  function commissionTable() {
    const r = rules();
    return (
      '<div class="surface-card rounded-2xl border p-5 md:p-6">' +
      '<h3 class="flex items-center gap-2 font-semibold text-heading">' +
      icon('percent', { size: 18, className: 'text-brand-500' }) + esc(t('sellers.tiersTitle')) + '</h3>' +
      '<p class="mt-1 text-xs text-muted">' + esc(t('sellers.tiersSubtitle')) + '</p>' +
      '<div class="mt-4 overflow-x-auto"><table class="w-full text-left text-sm"><thead>' +
      '<tr class="border-b border-themed text-xs text-muted">' +
      '<th class="py-2 pr-4 font-medium">' + esc(t('sellers.tierFrom')) + '</th>' +
      '<th class="py-2 pr-4 font-medium">' + esc(t('sellers.tierPct')) + '</th>' +
      '<th class="py-2 font-medium">' + esc(t('common.details')) + '</th></tr></thead><tbody>' +
      r.commissionTiers
        .map(function (tier) {
          const example = tier[0] + EXAMPLE_OFFSET;
          return (
            '<tr class="border-b border-themed last:border-0">' +
            '<td class="py-2.5 pr-4 font-medium text-heading">' + esc(fmtCurrency(tier[0])) + '</td>' +
            '<td class="py-2.5 pr-4 text-body">' + esc(fmtPercent(tier[1])) + '</td>' +
            '<td class="py-2.5 text-xs text-muted">' +
            esc(t('sellers.tierExample', { margin: fmtCurrency(example), value: fmtCurrency(Query.commission(example, r)) })) +
            '</td></tr>'
          );
        })
        .join('') +
      '</tbody></table></div></div>'
    );
  }

  // ---- Cascas -------------------------------------------------------------

  const PUBLIC_LINKS = [
    { href: 'index.html', key: 'nav.home', match: ['index.html', ''] },
    { href: 'estoque.html', key: 'nav.stock', match: ['estoque.html', 'veiculo.html'] },
    { href: 'financiamento.html', key: 'nav.finance', match: ['financiamento.html'] },
    { href: 'test-drive.html', key: 'nav.testDrive', match: ['test-drive.html'] },
    { href: 'vender-meu-carro.html', key: 'nav.sellCar', match: ['vender-meu-carro.html'] },
  ];

  function currentFile() {
    const file = location.pathname.split('/').pop();
    return file || 'index.html';
  }

  function langDropdown(id) {
    const current = I18n.LANGUAGES.find((l) => l.code === lang()) || I18n.LANGUAGES[0];
    return (
      '<div class="relative" data-menu-root>' +
      '<button type="button" data-menu-toggle="' + id + '" aria-label="Language" title="' + esc(current.label) +
      '" class="flex h-10 w-10 items-center justify-center rounded-full border border-themed text-base hover:bg-gray-50 dark:hover:bg-gray-800">' +
      '<span aria-hidden="true">' + current.flag + '</span></button>' +
      '<div id="' + id + '" class="surface-card absolute right-0 z-50 mt-3 hidden w-44 rounded-xl border py-1 shadow-theme-lg">' +
      I18n.LANGUAGES.map(
        (l) =>
          '<button type="button" data-lang="' + l.code + '" class="flex w-full items-center gap-2 px-4 py-2 text-sm hover:bg-gray-50 dark:hover:bg-gray-800 ' +
          (l.code === current.code ? 'font-medium text-brand-600' : 'text-body') + '">' +
          '<span aria-hidden="true">' + l.flag + '</span>' + esc(l.label) +
          (l.code === current.code ? icon('check', { size: 14, className: 'ml-auto' }) : '') + '</button>'
      ).join('') +
      '</div></div>'
    );
  }

  function renderPublicNavbar() {
    const s = st();
    const availableCount = Query.availableStock(s.vehicles).length;
    const file = currentFile();
    const dark = State.get().darkMode;
    const authed = Auth.isAuthenticated();

    const nav = PUBLIC_LINKS.map(function (l) {
      const active = l.match.indexOf(file) !== -1;
      return (
        '<a href="' + l.href + '" class="rounded-lg px-3 py-2 text-sm font-medium transition ' +
        (active ? 'text-brand-600 dark:text-brand-400' : 'text-body hover:text-heading') + '">' +
        esc(t(l.key)) +
        (l.href === 'estoque.html' && availableCount > 0
          ? '<span class="ml-1.5 rounded-full bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">' + availableCount + '</span>'
          : '') +
        '</a>'
      );
    }).join('');

    const actions = authed
      ? '<a href="app.html" class="hidden h-10 items-center rounded-lg bg-brand-500 px-4 text-sm font-medium text-white transition hover:bg-brand-600 sm:flex">' + esc(t('nav.dashboard')) + '</a>'
      : '<a href="login.html" class="hidden h-10 items-center rounded-lg border border-themed px-4 text-sm font-medium text-body transition hover:bg-gray-50 dark:hover:bg-gray-800 sm:flex">' + esc(t('nav.login')) + '</a>' +
        '<a href="registro.html" class="hidden h-10 items-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white transition hover:bg-brand-600 sm:flex">' +
        icon('user', { size: 16 }) + esc(t('nav.register')) + '</a>';

    const mobileActions = authed
      ? '<a href="app.html" class="flex h-11 items-center justify-center rounded-lg bg-brand-500 text-sm font-medium text-white">' + esc(t('nav.dashboard')) + '</a>'
      : '<a href="login.html" class="flex h-11 items-center justify-center rounded-lg border border-themed text-sm font-medium text-body">' + esc(t('nav.login')) + '</a>' +
        '<a href="registro.html" class="flex h-11 items-center justify-center rounded-lg bg-brand-500 text-sm font-medium text-white">' + esc(t('nav.register')) + '</a>';

    return (
      '<header id="public-navbar" class="sticky top-0 z-40 border-b border-transparent bg-transparent transition-colors">' +
      '<div class="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">' +
      '<a href="index.html" class="flex shrink-0 items-center gap-2.5">' +
      '<span class="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white shadow-theme-md">' + icon('car', { size: 18 }) + '</span>' +
      '<span class="text-lg font-bold text-heading">' + esc(t('brand')) + '</span></a>' +
      '<nav class="ml-6 hidden items-center gap-1 lg:flex">' + nav + '</nav>' +
      '<div class="ml-auto flex items-center gap-1 sm:gap-2">' +
      '<button type="button" data-toggle-dark aria-label="' + esc(t('common.theme')) + '" class="flex h-10 w-10 items-center justify-center rounded-full border border-themed text-body transition hover:bg-gray-50 dark:hover:bg-gray-800">' +
      icon(dark ? 'sun' : 'moon', { size: 18 }) + '</button>' +
      langDropdown('lang-menu-public') + actions +
      '<button type="button" data-toggle-mobile-nav aria-label="Menu" class="flex h-10 w-10 items-center justify-center rounded-lg text-body lg:hidden">' +
      icon('menu', { size: 22 }) + '</button>' +
      '</div></div>' +
      '<div id="mobile-nav" class="surface-card hidden border-t border-themed lg:hidden">' +
      '<nav class="flex flex-col gap-1 px-4 py-4 sm:px-6">' +
      PUBLIC_LINKS.map(
        (l) => '<a href="' + l.href + '" class="rounded-lg px-3 py-2.5 text-sm font-medium text-body hover:bg-gray-50 dark:hover:bg-gray-800">' + esc(t(l.key)) + '</a>'
      ).join('') +
      '<div class="mt-2 flex flex-col gap-2 border-t border-themed pt-3">' + mobileActions + '</div>' +
      '</nav></div></header>'
    );
  }

  const FOOTER_CATEGORIES = ['hatch', 'sedan', 'suv', 'picape'];

  function renderPublicFooter() {
    const year = new Date().getFullYear();
    const link = (href, label) => '<a href="' + href + '" class="text-muted transition hover:text-brand-600">' + esc(label) + '</a>';

    return (
      '<footer class="surface-card border-t border-themed">' +
      '<div class="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">' +
      '<div class="flex flex-col items-start justify-between gap-8 lg:flex-row"><div class="max-w-sm">' +
      '<a href="index.html" class="flex items-center gap-2.5">' +
      '<span class="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white">' + icon('car', { size: 18 }) + '</span>' +
      '<span class="text-lg font-bold text-heading">' + esc(t('brand')) + '</span></a>' +
      '<p class="mt-4 text-sm text-muted">' + esc(t('footer.tagline')) + '</p>' +
      '<p class="mt-4 text-xs text-muted">' + esc(Data.STORE.address) + '</p>' +
      '<p class="text-xs text-muted">' + esc(Data.STORE.phone + ' · ' + Data.STORE.hours) + '</p></div>' +
      '<div class="flex flex-wrap gap-x-10 gap-y-2 text-sm">' +
      link('estoque.html', t('nav.stock')) +
      FOOTER_CATEGORIES.map((c) => link('estoque.html?segmento=' + c, t('spec.category.' + c))).join('') +
      link('financiamento.html', t('nav.finance')) +
      link('test-drive.html', t('nav.testDrive')) +
      link('vender-meu-carro.html', t('nav.sellCar')) +
      '</div></div>' +
      '<div class="mt-10 flex flex-col items-center justify-between gap-4 border-t border-themed pt-6 sm:flex-row">' +
      '<p class="text-xs text-muted">© ' + year + ' ' + esc(t('brand')) + '. ' + esc(t('footer.rights')) + '</p>' +
      '<div class="flex flex-wrap items-center justify-center gap-4 text-xs text-muted">' +
      '<a href="vender-meu-carro.html" class="hover:text-brand-500">' + esc(t('footer.notice')) + '</a>' +
      '<a href="#" class="hover:text-brand-500">' + esc(t('footer.privacy')) + '</a>' +
      '<a href="#" class="hover:text-brand-500">' + esc(t('footer.terms')) + '</a>' +
      '</div></div></div></footer>'
    );
  }

  const APP_SECTIONS = [
    {
      titleKey: 'appNav.salesSection',
      items: [
        { href: 'app.html', labelKey: 'appNav.dashboard', icon: 'dashboard' },
        { href: 'app-propostas.html', labelKey: 'appNav.deals', icon: 'handshake', match: ['app-propostas.html', 'app-proposta.html'] },
        { href: 'app-test-drives.html', labelKey: 'appNav.drives', icon: 'steering' },
      ],
    },
    {
      titleKey: 'appNav.stockSection',
      items: [
        { href: 'app-estoque.html', labelKey: 'appNav.stock', icon: 'car', match: ['app-estoque.html', 'app-veiculo.html'] },
        { href: 'app-avaliacoes.html', labelKey: 'appNav.appraisals', icon: 'calculator' },
      ],
    },
    {
      titleKey: 'appNav.peopleSection',
      items: [
        { href: 'app-clientes.html', labelKey: 'appNav.customers', icon: 'users' },
        { href: 'app-vendedores.html', labelKey: 'appNav.sellers', icon: 'user-check' },
      ],
    },
    {
      titleKey: 'appNav.accountSection',
      items: [{ href: 'app-configuracoes.html', labelKey: 'appNav.settings', icon: 'settings' }],
    },
  ];

  function renderSidebar() {
    const ui = State.get();
    const s = st();
    const slow = Query.slowMovers(s.vehicles, now(), s.rules).length;
    const file = currentFile();
    const collapsed = ui.sidebarCollapsed;

    const navClass = (active) =>
      'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ' +
      (collapsed ? 'justify-center ' : '') +
      (active ? 'is-sidebar-active' : 'is-sidebar-inactive');

    return (
      '<aside id="app-sidebar" style="width:' + (collapsed ? '90px' : '280px') + '"' +
      ' class="surface-sidebar fixed left-0 top-0 z-50 flex h-screen flex-col overflow-y-hidden border-r px-4 transition-[transform,width] duration-300 lg:static lg:translate-x-0 ' +
      (ui.sidebarMobileOpen ? 'translate-x-0' : '-translate-x-full') + '">' +
      '<div class="flex items-center pb-6 pt-7 ' + (collapsed ? 'justify-center' : 'justify-between') + '">' +
      '<a href="app.html" class="flex items-center gap-2.5">' +
      '<span class="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-500 text-white shadow-theme-sm">' + icon('car', { size: 18 }) + '</span>' +
      (collapsed ? '' : '<span data-brand-text class="text-lg font-semibold">' + esc(t('brand')) + '</span>') + '</a>' +
      (collapsed
        ? ''
        : '<button type="button" data-toggle-sidebar title="' + esc(t('appNav.collapse')) +
          '" class="is-sidebar-inactive hidden h-8 w-8 items-center justify-center rounded-lg border border-themed lg:flex">' +
          icon('chevron-right', { size: 14, className: 'rotate-180' }) + '</button>') +
      '</div>' +
      '<div class="no-scrollbar flex flex-col gap-5 overflow-y-auto pb-4">' +
      APP_SECTIONS.map(
        (section) =>
          '<nav>' +
          (collapsed ? '' : '<h3 class="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider">' + esc(t(section.titleKey)) + '</h3>') +
          '<ul class="flex flex-col gap-1">' +
          section.items
            .map(function (item) {
              const active = (item.match || [item.href]).indexOf(file) !== -1;
              return (
                '<li><a href="' + item.href + '" class="' + navClass(active) + '"' +
                (collapsed ? ' title="' + esc(t(item.labelKey)) + '"' : '') + '>' +
                icon(item.icon, { size: 20 }) +
                (collapsed ? '' : '<span class="min-w-0 flex-1 truncate">' + esc(t(item.labelKey)) + '</span>') +
                (!collapsed && item.href === 'app-estoque.html' && slow > 0
                  ? '<span class="rounded-full bg-warning-500 px-2 py-0.5 text-[11px] font-semibold text-white">' + slow + '</span>'
                  : '') +
                '</a></li>'
              );
            })
            .join('') +
          '</ul></nav>'
      ).join('') +
      '</div>' +
      '<div class="mt-auto space-y-3 border-t border-themed py-4">' +
      (collapsed
        ? ''
        : '<div class="rounded-xl bg-brand-50 p-4 dark:bg-brand-500/10">' +
          '<p class="text-xs font-medium text-muted">' + esc(t('appNav.slowTitle')) + '</p>' +
          '<p class="mt-0.5 text-sm font-semibold text-heading">' + esc(t('appNav.slowDesc', { count: slow })) + '</p>' +
          '<a href="app-estoque.html?giro=lento" class="mt-3 flex h-9 w-full items-center justify-center rounded-lg bg-brand-500 text-xs font-medium text-white transition hover:bg-brand-600">' +
          esc(t('appNav.openSlow')) + '</a></div>') +
      '<button type="button" data-logout class="' + navClass(false) + ' w-full"' + (collapsed ? ' title="' + esc(t('appNav.logout')) + '"' : '') + '>' +
      icon('logout', { size: 20 }) + (collapsed ? '' : '<span>' + esc(t('appNav.logout')) + '</span>') + '</button>' +
      '</div></aside>'
    );
  }

  function renderTopbar() {
    const user = Auth.getUser();
    const dark = State.get().darkMode;
    const s = st();

    const notifications = [];
    Query.drivesOfDay(s.drives, Data.TODAY_KEY)
      .slice(0, 2)
      .forEach(function (d) {
        const vehicle = Query.vehicleById(s.vehicles, d.vehicleId);
        if (!vehicle) return;
        notifications.push({
          text: t('notifications.driveToday', { name: Query.vehicleLabel(s.models, s.brands, vehicle) }),
          time: d.from + '–' + d.to,
        });
      });
    s.deals
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 2)
      .forEach(function (deal) {
        const vehicle = Query.vehicleById(s.vehicles, deal.vehicleId);
        if (!vehicle) return;
        notifications.push({
          text: t('notifications.newDeal', { name: Query.vehicleLabel(s.models, s.brands, vehicle) }),
          time: fmtDate(deal.createdAt),
        });
      });
    Query.slowMovers(s.vehicles, now(), s.rules)
      .slice(0, 1)
      .forEach(function (row) {
        notifications.push({
          text: t('notifications.slowStock', { name: Query.vehicleLabel(s.models, s.brands, row.vehicle) }),
          time: t('common.daysCount', { count: row.days }),
        });
      });

    return (
      '<header class="surface-header sticky top-0 z-30 flex w-full border-b">' +
      '<div class="flex flex-grow items-center justify-between gap-4 px-4 py-3 md:px-6 2xl:px-10">' +
      '<div class="flex items-center gap-3">' +
      '<button type="button" data-toggle-sidebar-any aria-label="Toggle sidebar" class="flex h-10 w-10 items-center justify-center rounded-lg border border-themed text-muted hover:bg-gray-50 dark:hover:bg-gray-800">' +
      icon('menu', { size: 20 }) + '</button>' +
      '<a href="app-estoque.html?novo=1" class="hidden h-10 items-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white transition hover:bg-brand-600 sm:flex">' +
      icon('plus', { size: 18 }) + esc(t('appNav.newVehicle')) + '</a></div>' +
      '<div class="flex items-center gap-2">' +
      langDropdown('lang-menu-app') +
      '<button type="button" data-toggle-dark aria-label="' + esc(t('common.theme')) + '" class="flex h-10 w-10 items-center justify-center rounded-full border border-themed text-muted hover:bg-gray-50 dark:hover:bg-gray-800">' +
      icon(dark ? 'sun' : 'moon', { size: 18 }) + '</button>' +
      '<div class="relative" data-menu-root>' +
      '<button type="button" data-menu-toggle="notif-menu" aria-label="' + esc(t('appNav.notifications')) +
      '" class="relative flex h-10 w-10 items-center justify-center rounded-full border border-themed text-muted hover:bg-gray-50 dark:hover:bg-gray-800">' +
      icon('bell', { size: 18 }) +
      (notifications.length
        ? '<span class="absolute right-1.5 top-1.5 flex h-2 w-2">' +
          '<span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-error-400 opacity-75"></span>' +
          '<span class="relative inline-flex h-2 w-2 rounded-full bg-error-500"></span></span>'
        : '') +
      '</button>' +
      '<div id="notif-menu" class="surface-card absolute right-0 z-50 mt-3 hidden w-80 max-w-[calc(100vw-2rem)] rounded-xl border shadow-theme-lg">' +
      '<div class="flex items-center justify-between border-b border-themed px-4 py-3">' +
      '<p class="text-sm font-semibold text-heading">' + esc(t('appNav.notifications')) + '</p></div>' +
      '<ul class="max-h-72 divide-y divide-themed overflow-y-auto">' +
      (notifications.length
        ? notifications
            .map(
              (n) =>
                '<li class="flex gap-3 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-800">' +
                '<span class="mt-1 flex h-2 w-2 shrink-0 rounded-full bg-brand-500"></span>' +
                '<div class="min-w-0 flex-1"><p class="text-sm font-medium text-heading">' + esc(n.text) + '</p>' +
                '<p class="text-xs text-muted">' + esc(n.time) + '</p></div></li>'
            )
            .join('')
        : '<li class="px-4 py-6 text-center text-sm text-muted">' + esc(t('common.noResults')) + '</li>') +
      '</ul></div></div>' +
      '<div class="relative" data-menu-root>' +
      '<button type="button" data-menu-toggle="user-menu" class="ml-1 flex items-center gap-3">' +
      '<span class="hidden text-right lg:block">' +
      '<span class="block text-sm font-medium text-heading">' + esc(user ? user.name : '—') + '</span>' +
      '<span class="block text-xs text-muted">' + esc(user ? user.role : '—') + '</span></span>' +
      '<span class="flex h-10 w-10 items-center justify-center rounded-full bg-brand-500 font-semibold text-white">' + esc(user ? initials(user.name) : '?') + '</span>' +
      icon('chevron-down', { size: 16, className: 'text-muted' }) + '</button>' +
      '<div id="user-menu" class="surface-card absolute right-0 z-50 mt-3 hidden w-56 rounded-xl border shadow-theme-lg">' +
      '<div class="border-b border-themed px-4 py-3">' +
      '<p class="truncate text-sm font-medium text-heading">' + esc(user ? user.name : '—') + '</p>' +
      '<p class="truncate text-xs text-muted">' + esc(user ? user.email : '') + '</p></div>' +
      '<ul class="py-1">' +
      '<li><a href="app-configuracoes.html" class="flex items-center gap-2 px-4 py-2 text-sm text-body hover:bg-gray-50 dark:hover:bg-gray-800">' +
      icon('settings', { size: 16 }) + esc(t('appNav.settings')) + '</a></li>' +
      '<li><a href="index.html" class="flex items-center gap-2 px-4 py-2 text-sm text-body hover:bg-gray-50 dark:hover:bg-gray-800">' +
      icon('globe', { size: 16 }) + esc(t('appNav.viewSite')) + '</a></li></ul>' +
      '<div class="border-t border-themed py-1">' +
      '<button type="button" data-logout class="flex w-full items-center gap-2 px-4 py-2 text-sm text-error-600 hover:bg-error-50 dark:hover:bg-error-500/10">' +
      icon('logout', { size: 16 }) + esc(t('appNav.logout')) + '</button></div>' +
      '</div></div></div></div></header>'
    );
  }

  function renderAppFooter() {
    const year = new Date().getFullYear();
    return (
      '<footer class="surface-header border-t px-4 py-4 md:px-6 2xl:px-10">' +
      '<div class="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">' +
      '<p class="text-xs text-muted">© ' + year + ' ' + esc(t('brand')) + '. ' + esc(t('footer.rights')) + '</p>' +
      '<div class="flex flex-wrap items-center gap-4 text-xs text-muted">' +
      '<a href="vender-meu-carro.html" class="hover:text-brand-500">' + esc(t('footer.notice')) + '</a>' +
      '<a href="#" class="hover:text-brand-500">' + esc(t('footer.help')) + '</a>' +
      '<a href="#" class="hover:text-brand-500">' + esc(t('footer.privacy')) + '</a>' +
      '</div></div></footer>'
    );
  }

  // ---- Toasts e banner de cookies -----------------------------------------

  const TOAST_STYLE = {
    success: { border: 'border-success-200 dark:border-success-500/30', icon: 'check', color: 'text-success-500' },
    error: { border: 'border-error-200 dark:border-error-500/30', icon: 'x', color: 'text-error-500' },
    warning: { border: 'border-warning-200 dark:border-warning-500/30', icon: 'bell', color: 'text-warning-500' },
    info: { border: 'border-blue-light-200 dark:border-blue-light-500/30', icon: 'bell', color: 'text-blue-light-500' },
  };

  function renderToasts() {
    const box = document.getElementById('toast-stack');
    if (!box) return;
    box.innerHTML = State.get()
      .toasts.map(function (toast) {
        const s = TOAST_STYLE[toast.type] || TOAST_STYLE.info;
        return (
          '<div class="pointer-events-auto flex w-80 max-w-[calc(100vw-2rem)] items-start gap-3 rounded-lg border bg-white p-4 shadow-theme-md dark:bg-gray-dark ' + s.border + '">' +
          icon(s.icon, { size: 20, className: s.color }) +
          '<div class="min-w-0 flex-1"><p class="text-sm font-medium text-heading">' + esc(toast.message) + '</p></div>' +
          '<button type="button" data-dismiss-toast="' + toast.id + '" class="shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">' +
          icon('x', { size: 16 }) + '</button></div>'
        );
      })
      .join('');
  }

  /** Banner de cookies em z-[60]: acima do conteúdo, abaixo de modal e toasts. */
  function renderCookieBanner() {
    const box = document.getElementById('cookie-banner');
    if (!box) return;
    if (!State.get().showCookieBanner) {
      box.innerHTML = '';
      box.classList.add('hidden');
      return;
    }
    box.classList.remove('hidden');
    box.innerHTML =
      '<div class="surface-card mx-auto flex max-w-3xl flex-col gap-4 rounded-2xl border p-5 shadow-theme-xl sm:flex-row sm:items-center">' +
      '<span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-500 dark:bg-brand-500/15">' + icon('cookie', { size: 22 }) + '</span>' +
      '<div class="min-w-0 flex-1">' +
      '<p class="text-sm font-semibold text-heading">' + esc(t('cookie.title')) + '</p>' +
      '<p class="mt-0.5 text-xs text-muted">' + esc(t('cookie.desc')) +
      ' <a href="#" class="font-medium text-brand-500 hover:text-brand-600">' + esc(t('cookie.policy')) + '</a></p></div>' +
      '<div class="flex shrink-0 items-center gap-2">' +
      '<button type="button" data-cookie="decline" class="focus-ring rounded-lg border border-themed px-4 py-2 text-sm font-medium text-body transition hover:bg-gray-50 dark:hover:bg-gray-800">' + esc(t('cookie.decline')) + '</button>' +
      '<button type="button" data-cookie="accept" class="focus-ring rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600">' + esc(t('cookie.accept')) + '</button>' +
      '</div></div>';
  }

  // ---- Montagem das cascas -------------------------------------------------

  function buildPublicShell() {
    document.body.innerHTML =
      '<div class="flex min-h-screen flex-col overflow-x-hidden" style="background-color:var(--tx-body-bg)">' +
      '<div id="navbar-slot"></div>' +
      '<main class="flex-1"><div id="page"></div></main>' +
      '<div id="footer-slot"></div></div>' +
      '<div id="toast-stack" class="pointer-events-none fixed top-4 right-4 z-[100] flex flex-col gap-2"></div>' +
      '<div id="cookie-banner" class="fixed inset-x-0 bottom-0 z-[60] hidden p-4"></div>';
    document.getElementById('navbar-slot').innerHTML = renderPublicNavbar();
    document.getElementById('footer-slot').innerHTML = renderPublicFooter();
    bindNavbarScroll();
  }

  function buildAppShell() {
    document.body.innerHTML =
      '<div class="flex h-screen overflow-hidden" style="background-color:var(--tx-body-bg)">' +
      '<div id="sidebar-slot"></div>' +
      '<div id="sidebar-backdrop" class="fixed inset-0 z-40 hidden bg-gray-900/50 lg:hidden"></div>' +
      '<div id="app-scroll" class="relative flex flex-1 flex-col overflow-y-auto overflow-x-hidden">' +
      '<div id="topbar-slot"></div>' +
      '<main class="flex-1"><div class="mx-auto max-w-screen-2xl p-4 md:p-6 2xl:p-10"><div id="page"></div></div></main>' +
      '<div id="footer-slot"></div></div></div>' +
      '<div id="toast-stack" class="pointer-events-none fixed top-4 right-4 z-[100] flex flex-col gap-2"></div>' +
      '<div id="cookie-banner" class="fixed inset-x-0 bottom-0 z-[60] hidden p-4"></div>';
    document.getElementById('sidebar-slot').innerHTML = renderSidebar();
    document.getElementById('topbar-slot').innerHTML = renderTopbar();
    document.getElementById('footer-slot').innerHTML = renderAppFooter();
  }

  function buildBlankShell() {
    document.body.innerHTML =
      '<div class="min-h-screen overflow-x-hidden" style="background-color:var(--tx-body-bg)"><div id="page"></div></div>' +
      '<div id="toast-stack" class="pointer-events-none fixed top-4 right-4 z-[100] flex flex-col gap-2"></div>';
  }

  function updateShell() {
    const slotNav = document.getElementById('navbar-slot');
    if (slotNav) {
      slotNav.innerHTML = renderPublicNavbar();
      bindNavbarScroll();
    }
    const slotFooter = document.getElementById('footer-slot');
    if (slotFooter) slotFooter.innerHTML = shell === 'app' ? renderAppFooter() : renderPublicFooter();
    const slotSidebar = document.getElementById('sidebar-slot');
    if (slotSidebar) slotSidebar.innerHTML = renderSidebar();
    const slotTop = document.getElementById('topbar-slot');
    if (slotTop) slotTop.innerHTML = renderTopbar();
    const backdrop = document.getElementById('sidebar-backdrop');
    if (backdrop) backdrop.classList.toggle('hidden', !State.get().sidebarMobileOpen);
  }

  let scrolled = false;
  function bindNavbarScroll() {
    const header = document.getElementById('public-navbar');
    if (!header) return;
    const apply = function () {
      const isDown = (window.scrollY || 0) > 8;
      if (isDown === scrolled && header.dataset.bound === '1') return;
      scrolled = isDown;
      header.className =
        'sticky top-0 z-40 border-b transition-colors ' +
        (isDown ? 'surface-header border-themed backdrop-blur' : 'border-transparent bg-transparent');
    };
    apply();
    if (header.dataset.bound === '1') return;
    header.dataset.bound = '1';
    window.addEventListener('scroll', apply, { passive: true });
  }

  // ---- Re-render ----------------------------------------------------------

  let rerenderQueued = false;

  /**
   * Redesenha a página inteira preservando rolagem, foco e seleção do campo
   * ativo. É isso que permite digitar na busca sem perder o cursor quando o
   * store muda.
   */
  function rerender() {
    if (typeof global.renderPage !== 'function') return;

    const active = document.activeElement;
    const focusId = active && active.id ? active.id : null;
    let selStart = null;
    let selEnd = null;
    try {
      selStart = active.selectionStart;
      selEnd = active.selectionEnd;
    } catch (_) {}

    const scroller = document.getElementById('app-scroll');
    const scrollTop = scroller ? scroller.scrollTop : window.scrollY;

    updateShell();
    global.renderPage();
    I18n.apply(document);
    renderToasts();
    renderCookieBanner();

    if (focusId) {
      const el = document.getElementById(focusId);
      if (el && typeof el.focus === 'function') {
        el.focus({ preventScroll: true });
        if (selStart != null) {
          try {
            el.setSelectionRange(selStart, selEnd);
          } catch (_) {}
        }
      }
    }
    if (scroller) scroller.scrollTop = scrollTop;
    else window.scrollTo(0, scrollTop);
  }

  function queueRerender() {
    if (rerenderQueued) return;
    rerenderQueued = true;
    Promise.resolve().then(function () {
      rerenderQueued = false;
      rerender();
    });
  }

  // ---- Menus, modais e gavetas --------------------------------------------

  function closeAllMenus(except) {
    document.querySelectorAll('[data-menu-toggle]').forEach(function (btn) {
      const id = btn.getAttribute('data-menu-toggle');
      if (id === except) return;
      const menu = document.getElementById(id);
      if (menu) menu.classList.add('hidden');
    });
  }

  /** Modais e gavetas moram no DOM da página; abrir/fechar é do chamador. */
  const modalCloseHandlers = {};

  function onModalClose(id, cb) {
    modalCloseHandlers[id] = cb;
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
    document.body.style.overflow = '';
    if (modalCloseHandlers[id]) modalCloseHandlers[id]();
  }

  function openModal(html) {
    const holder = document.createElement('div');
    holder.innerHTML = html;
    const node = holder.firstElementChild;
    document.body.appendChild(node);
    document.body.style.overflow = 'hidden';
    I18n.apply(node);
    return node;
  }

  // ---- Handlers globais ----------------------------------------------------
  //
  // TUDO que é delegado passa por aqui e é ligado UMA ÚNICA VEZ. Nada de
  // addEventListener dentro de render: `#page` sobrevive ao redesenho e o
  // clique seria contado duas vezes.

  let bound = false;

  function handleClick(e) {
    const target = e.target;

    const menuBtn = target.closest('[data-menu-toggle]');
    if (menuBtn) {
      const id = menuBtn.getAttribute('data-menu-toggle');
      const menu = document.getElementById(id);
      closeAllMenus(id);
      if (menu) menu.classList.toggle('hidden');
      return;
    }
    if (!target.closest('[data-menu-root]')) closeAllMenus();

    const langBtn = target.closest('[data-lang]');
    if (langBtn) {
      I18n.setLang(langBtn.getAttribute('data-lang')).then(function () {
        closeAllMenus();
        rerender();
      });
      return;
    }

    if (target.closest('[data-toggle-dark]')) {
      State.toggleDarkMode();
      return;
    }

    if (target.closest('[data-toggle-mobile-nav]')) {
      const nav = document.getElementById('mobile-nav');
      const btn = target.closest('[data-toggle-mobile-nav]');
      if (nav) {
        nav.classList.toggle('hidden');
        btn.innerHTML = icon(nav.classList.contains('hidden') ? 'menu' : 'x', { size: 22 });
      }
      return;
    }

    if (target.closest('[data-toggle-sidebar]')) {
      State.toggleSidebar();
      return;
    }
    if (target.closest('[data-toggle-sidebar-any]')) {
      if (window.innerWidth < 1024) State.toggleSidebarMobile();
      else State.toggleSidebar();
      return;
    }
    if (target.id === 'sidebar-backdrop') {
      State.toggleSidebarMobile(false);
      return;
    }

    if (target.closest('[data-logout]')) {
      Auth.logout();
      location.href = 'login.html';
      return;
    }

    const dismiss = target.closest('[data-dismiss-toast]');
    if (dismiss) {
      State.dismissToast(Number(dismiss.getAttribute('data-dismiss-toast')));
      return;
    }

    const cookie = target.closest('[data-cookie]');
    if (cookie) {
      if (cookie.getAttribute('data-cookie') === 'accept') State.acceptCookies();
      else State.declineCookies();
      return;
    }

    const modalClose = target.closest('[data-modal-close]');
    if (modalClose) {
      closeModal(modalClose.getAttribute('data-modal-close'));
      return;
    }
    if (target.hasAttribute && target.hasAttribute('data-modal-backdrop')) {
      closeModal(target.getAttribute('data-modal-backdrop'));
      return;
    }

    // ---- Simulador de financiamento (prazo e comparação) ----
    const months = target.closest('[data-sim-months]');
    if (months) {
      sim.months = Number(months.getAttribute('data-sim-months'));
      updateSimulator();
      return;
    }
    const term = target.closest('[data-sim-term]');
    if (term) {
      sim.months = Number(term.getAttribute('data-sim-term'));
      updateSimulator();
      return;
    }

    // ---- Avaliação de troca ----
    const cond = target.closest('[data-ti-condition]');
    if (cond) {
      trade.condition = cond.getAttribute('data-ti-condition');
      updateAppraisal(true);
      return;
    }
    const opt = target.closest('[data-ti-option]');
    if (opt) {
      const name = opt.getAttribute('data-ti-option');
      const at = trade.options.indexOf(name);
      if (at === -1) trade.options = trade.options.concat([name]);
      else trade.options = trade.options.filter((o) => o !== name);
      updateAppraisal(true);
      return;
    }

    // ---- Galeria ----
    const galleryNav = target.closest('[data-gallery]');
    if (galleryNav) {
      const seeds = (global.currentGallerySeeds || []).length;
      if (seeds) {
        const dir = galleryNav.getAttribute('data-gallery') === 'next' ? 1 : -1;
        galleryIndex = (galleryIndex + dir + seeds) % seeds;
        rerender();
      }
      return;
    }
    const thumb = target.closest('[data-gallery-index]');
    if (thumb) {
      galleryIndex = Number(thumb.getAttribute('data-gallery-index'));
      rerender();
      return;
    }

    // ---- Agenda de test-drive ----
    const driveVehicle = target.closest('[data-drive-vehicle]');
    if (driveVehicle) {
      drive.vehicleId = Number(driveVehicle.getAttribute('data-drive-vehicle'));
      updateDriveScheduler();
      return;
    }
    const driveStep = target.closest('[data-drive-step]');
    if (driveStep) {
      captureDriveFields();
      drive.step = Number(driveStep.getAttribute('data-drive-step'));
      updateDriveScheduler();
      return;
    }
    const driveDay = target.closest('[data-drive-day]');
    if (driveDay) {
      drive.dayOffset = Number(driveDay.getAttribute('data-drive-day'));
      updateDriveScheduler();
      return;
    }
    const driveSlot = target.closest('[data-drive-slot]');
    if (driveSlot) {
      drive.slot = driveSlot.getAttribute('data-drive-slot');
      updateDriveScheduler();
      return;
    }
    if (target.closest('[data-drive-submit]')) {
      submitDrive();
      return;
    }
  }

  /** Confirma o agendamento — os três motivos de recusa vêm separados. */
  function submitDrive() {
    captureDriveFields();
    drive.conflict = null;
    drive.cnhRefused = false;

    const customer = DL.saveCustomer({
      name: drive.name || 'Visitante',
      email: drive.email,
      phone: drive.phone,
      cnhUntil: drive.cnhUntil ? new Date(drive.cnhUntil + 'T12:00:00').toISOString() : null,
    });

    const result = DL.scheduleDrive({
      vehicleId: drive.vehicleId,
      customerId: customer.id,
      sellerId: drive.sellerId,
      date: Data.dayKey(drive.dayOffset),
      from: drive.slot,
      to: Data.plusHour(drive.slot),
    });

    if (result.ok && result.drive) {
      drive.booked = result.drive;
      State.notifySuccess(t('drive.success', { date: fmtDate(Data.dayKey(drive.dayOffset) + 'T12:00:00'), time: drive.slot }));
      return;
    }

    drive.conflict = { vehicle: result.vehicleClash, seller: result.sellerClash };
    drive.cnhRefused = !result.cnhOk;
    updateDriveScheduler();
  }

  function handleInput(e) {
    const target = e.target;

    // Entrada do financiamento: recalcula a cada digitada, sem tocar no campo.
    if (target.hasAttribute && target.hasAttribute('data-sim-down')) {
      sim.down = Number(target.value);
      updateSimulator(target.id === 'sim-down' ? 'number' : 'range');
      return;
    }
    if (target.hasAttribute && target.hasAttribute('data-sim-rate')) {
      sim.rate = Number(target.value);
      updateSimulator();
      return;
    }

    // Avaliação de troca ao vivo.
    if (target.hasAttribute && target.hasAttribute('data-ti-km')) {
      trade.km = Math.max(0, Number(target.value));
      updateAppraisal(false);
      return;
    }
    if (target.hasAttribute && target.hasAttribute('data-ti-model')) {
      trade.modelId = Number(target.value);
      updateAppraisal(false);
      return;
    }
    if (target.hasAttribute && target.hasAttribute('data-ti-year')) {
      trade.year = Number(target.value);
      updateAppraisal(false);
      return;
    }

    if (target.hasAttribute && target.hasAttribute('data-drive-seller')) {
      drive.sellerId = Number(target.value);
      updateDriveScheduler();
      return;
    }
  }

  function handleDragStart(e) {
    const card = e.target.closest && e.target.closest('[data-deal]');
    if (!card) return;
    draggingDeal = Number(card.getAttribute('data-deal'));
    card.classList.add('opacity-40');
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  }

  function handleDragEnd() {
    document.querySelectorAll('[data-deal]').forEach((el) => el.classList.remove('opacity-40'));
    document.querySelectorAll('[data-stage]').forEach((el) => el.classList.remove('border-brand-500'));
    draggingDeal = null;
  }

  function handleDragOver(e) {
    const column = e.target.closest && e.target.closest('[data-stage]');
    if (!column || draggingDeal === null) return;
    e.preventDefault();
    column.classList.add('border-brand-500');
  }

  function handleDragLeave(e) {
    const column = e.target.closest && e.target.closest('[data-stage]');
    if (column) column.classList.remove('border-brand-500');
  }

  /**
   * Soltar na coluna aprovada reserva o veículo; tirar de lá o devolve. Os dias
   * em estoque não zeram em nenhum dos dois caminhos.
   */
  function handleDrop(e) {
    const column = e.target.closest && e.target.closest('[data-stage]');
    if (!column || draggingDeal === null) return;
    e.preventDefault();
    const stage = column.getAttribute('data-stage');
    const s = st();
    const deal = s.deals.find((d) => d.id === draggingDeal);
    const id = draggingDeal;
    handleDragEnd();
    if (!deal || deal.stage === stage) return;

    const vehicle = Query.vehicleById(s.vehicles, deal.vehicleId);
    const name = vehicle ? Query.vehicleLabel(s.models, s.brands, vehicle) : t('common.vehicle');
    const wasState = vehicle ? vehicle.state : null;

    DL.moveDeal(id, stage);
    State.notify(t('deals.moved', { stage: t('status.deal.' + stage) }), 'info');
    if (stage === 'aprovada' && wasState === 'disponivel') State.notify(t('deals.reserved', { name: name }), 'warning');
    if (deal.stage === 'aprovada' && stage !== 'aprovada' && wasState === 'reservado') {
      State.notify(t('deals.released', { name: name }), 'success');
    }
  }

  function bindGlobalHandlers() {
    if (bound) return;
    bound = true;

    document.addEventListener('click', handleClick);
    document.addEventListener('input', handleInput);
    document.addEventListener('change', handleInput);
    document.addEventListener('dragstart', handleDragStart);
    document.addEventListener('dragend', handleDragEnd);
    document.addEventListener('dragover', handleDragOver);
    document.addEventListener('dragleave', handleDragLeave);
    document.addEventListener('drop', handleDrop);

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      const open = document.querySelector('[data-modal-backdrop]');
      if (open) closeModal(open.getAttribute('data-modal-backdrop'));
      closeAllMenus();
    });

    document.addEventListener('i18n:changed', function () {
      updateShell();
    });
  }

  // ---- Arranque ------------------------------------------------------------

  let shell = 'public';

  function start() {
    shell = document.body.getAttribute('data-shell') || 'public';

    if (shell === 'app' && !Auth.requireAuth()) return;

    if (shell === 'app') buildAppShell();
    else if (shell === 'blank') buildBlankShell();
    else buildPublicShell();

    bindGlobalHandlers();

    // Toda mutação do domínio ou da interface redesenha a página.
    DL.subscribe(queueRerender);
    State.subscribe(function () {
      renderToasts();
      renderCookieBanner();
      queueRerender();
    });

    if (typeof global.renderPage === 'function') global.renderPage();
    I18n.apply(document);
    renderToasts();
    renderCookieBanner();

    // Banner de cookies na primeira visita, como no React.
    if (!State.get().cookiesAccepted) setTimeout(() => State.openCookieBanner(), 800);
  }

  global.UI = {
    t: t,
    tArr: tArr,
    lang: lang,
    esc: esc,
    icon: icon,
    setTitle: setTitle,
    param: param,
    setParam: setParam,
    now: now,
    fmtCurrency: fmtCurrency,
    fmtCurrencyCompact: fmtCurrencyCompact,
    fmtDate: fmtDate,
    fmtDateTime: fmtDateTime,
    fmtNumber: fmtNumber,
    fmtPercent: fmtPercent,
    fmtRate: fmtRate,
    badge: badge,
    stockPill: stockPill,
    dealStagePill: dealStagePill,
    driveStatusPill: driveStatusPill,
    conditionPill: conditionPill,
    fuelBadge: fuelBadge,
    avatar: avatar,
    initials: initials,
    kpiCard: kpiCard,
    emptyState: emptyState,
    breadcrumb: breadcrumb,
    pageHeader: pageHeader,
    switchToggle: switchToggle,
    filterBar: filterBar,
    filterSelect: filterSelect,
    tabs: tabs,
    modal: modal,
    drawer: drawer,
    pagination: pagination,
    dataTable: dataTable,
    openModal: openModal,
    closeModal: closeModal,
    onModalClose: onModalClose,
    authShell: authShell,
    chart: chart,
    vehicleCard: vehicleCard,
    vehicleGallery: vehicleGallery,
    setGalleryIndex: setGalleryIndex,
    specGrid: specGrid,
    financeMemo: financeMemo,
    financeSimulator: financeSimulator,
    updateSimulator: updateSimulator,
    simulation: simulateNow,
    appraisalBreakdown: appraisalBreakdown,
    tradeInForm: tradeInForm,
    tradeState: trade,
    tradeAppraisal: tradeAppraisal,
    updateAppraisal: updateAppraisal,
    dealBoard: dealBoard,
    driveScheduler: driveScheduler,
    commissionTable: commissionTable,
    notify: State.notify,
    notifySuccess: State.notifySuccess,
    notifyError: State.notifyError,
    notifyWarning: State.notifyWarning,
    rerender: rerender,
    queueRerender: queueRerender,
    updateShell: updateShell,
  };

  // O dicionário precisa estar carregado antes do primeiro render.
  I18n.whenReady(start);
})(window);
