/* ===== Store do domínio — porta o useDealerStore do React. Chave "dl-data" =====

   Guarda estoque, clientes, propostas, trocas, test-drives e as regras da loja.
   Toda mutação avisa os assinantes, e o layout redesenha a página.

   Duas regras vivem AQUI e em nenhum outro lugar:
   - mover uma proposta para `aprovada` reserva o veículo (ele some da vitrine);
     sair de `aprovada` devolve o carro — e `arrivedAt` NUNCA é tocado, então os
     dias em estoque continuam de onde pararam;
   - o agendamento de test-drive devolve os três motivos de recusa separados:
     a agenda do veículo, a agenda do vendedor e a CNH. */
(function (global) {
  const KEY = 'dl-data';

  /* A semente nasce com datas relativas a hoje. Se a demonstração ficar guardada
     no navegador por dias, a agenda de test-drive e o funil de 90 dias saem do
     lugar — por isso a base é refeita depois de algumas horas. */
  const SEED_TTL_MS = 6 * 3600000;

  const nextId = (list) => (list.length ? Math.max.apply(null, list.map((i) => i.id)) + 1 : 1);

  let state = Data.seedData();
  const listeners = new Set();

  // ---- Persistência --------------------------------------------------------

  function load() {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch (_) {}
    if (!raw) return;
    try {
      const p = JSON.parse(raw);
      if (!p || !p.vehicles || !p.seededAt) return;
      // Semente velha = agenda e funil fora do lugar: melhor recomeçar.
      if (Date.now() - p.seededAt > SEED_TTL_MS) return;
      state = {
        brands: p.brands || Data.BRANDS,
        models: p.models || Data.MODELS,
        vehicles: p.vehicles,
        customers: p.customers || [],
        sellers: p.sellers || Data.SELLERS,
        deals: p.deals || [],
        tradeIns: p.tradeIns || [],
        drives: p.drives || [],
        rules: Object.assign({}, Data.RULES, p.rules || {}),
        seededAt: p.seededAt,
      };
    } catch (_) {}
  }

  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function emit() {
    persist();
    Array.from(listeners).forEach((cb) => cb(state));
  }

  function set(patch) {
    state = Object.assign({}, state, patch);
    emit();
  }

  const get = () => state;

  function subscribe(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  }

  /**
   * "Agora" compartilhado pela página inteira, estável dentro do mesmo minuto —
   * porta o hook useNow do React. Sem ele, dois cards da mesma lista poderiam
   * cair em dias diferentes e o contador de dias em estoque mudaria a cada F5.
   */
  const STEP_MS = 60000;
  let nowValue = Date.now();
  let nowStamp = nowValue;
  function now() {
    const real = Date.now();
    if (real - nowStamp >= STEP_MS) {
      nowValue = real;
      nowStamp = real;
    }
    return nowValue;
  }

  // ---- Estoque -------------------------------------------------------------

  function saveVehicle(patch) {
    const list = state.vehicles;
    if (patch.id) {
      const updated = list.map((v) => (v.id === patch.id ? Object.assign({}, v, patch) : v));
      set({ vehicles: updated });
      return updated.find((v) => v.id === patch.id);
    }

    const id = nextId(list);
    const model = Query.modelById(state.models, patch.modelId != null ? patch.modelId : state.models[0].id);
    const brand = state.brands.find((b) => model && b.id === model.brandId);
    const version = patch.version != null ? patch.version : 'Padrão';
    const modelYear = patch.modelYear != null ? patch.modelYear : patch.year != null ? patch.year : new Date().getFullYear();
    const slug =
      (brand ? brand.slug : 'veiculo') + '-' + Data.slugify(model ? model.name : 'modelo') + '-' +
      Data.slugify(version) + '-' + modelYear + '-' + id;

    const created = {
      id: id,
      slug: slug,
      modelId: model ? model.id : 1,
      version: version,
      year: patch.year != null ? patch.year : modelYear,
      modelYear: modelYear,
      km: patch.km != null ? patch.km : 0,
      color: patch.color != null ? patch.color : 'Branco',
      plateEnd: patch.plateEnd != null ? patch.plateEnd : '0',
      transmission: patch.transmission || 'manual',
      fuel: patch.fuel || 'flex',
      doors: patch.doors != null ? patch.doors : 4,
      options: patch.options || [],
      photoSeeds: patch.photoSeeds || [slug + '-a', slug + '-b', slug + '-c'],
      acquisitionCost: patch.acquisitionCost != null ? patch.acquisitionCost : 0,
      prepCost: patch.prepCost != null ? patch.prepCost : 0,
      price: patch.price != null ? patch.price : 0,
      state: patch.state || 'preparacao',
      // A entrada define o início da contagem de dias em estoque.
      arrivedAt: patch.arrivedAt || new Date().toISOString(),
      soldAt: null,
    };
    set({ vehicles: list.concat([created]) });
    return created;
  }

  function removeVehicle(id) {
    set({
      vehicles: state.vehicles.filter((v) => v.id !== id),
      deals: state.deals.filter((d) => d.vehicleId !== id),
      drives: state.drives.filter((d) => d.vehicleId !== id),
    });
  }

  function setVehicleState(id, next) {
    // `arrivedAt` nunca é tocado aqui: mudar de situação não zera os dias.
    set({
      vehicles: state.vehicles.map((v) =>
        v.id === id
          ? Object.assign({}, v, {
              state: next,
              soldAt: next === 'vendido' ? v.soldAt || new Date().toISOString() : null,
            })
          : v
      ),
    });
  }

  // ---- Propostas -----------------------------------------------------------

  /**
   * Mover a proposta mexe no estoque: entrar em `aprovada` reserva o veículo e
   * ele some da vitrine; sair de `aprovada` libera. Em nenhum dos dois caminhos
   * `arrivedAt` muda — os dias em estoque continuam.
   */
  function moveDeal(id, stage, lostReason) {
    const deal = state.deals.find((d) => d.id === id);
    if (!deal || deal.stage === stage) return;

    const entering = stage === 'aprovada';
    const leaving = deal.stage === 'aprovada';

    const vehicles = state.vehicles.map(function (v) {
      if (v.id !== deal.vehicleId) return v;
      if (entering && v.state === 'disponivel') return Object.assign({}, v, { state: 'reservado' });
      if (leaving && v.state === 'reservado') return Object.assign({}, v, { state: 'disponivel' });
      return v;
    });

    set({
      vehicles: vehicles,
      deals: state.deals.map((d) =>
        d.id === id
          ? Object.assign({}, d, {
              stage: stage,
              movedAt: new Date().toISOString(),
              lostReason: stage === 'perdida' ? lostReason || d.lostReason || '' : undefined,
            })
          : d
      ),
    });
  }

  function saveDeal(patch) {
    const list = state.deals;
    if (patch.id) {
      const updated = list.map((d) => (d.id === patch.id ? Object.assign({}, d, patch) : d));
      set({ deals: updated });
      return updated.find((d) => d.id === patch.id);
    }
    const nowIso = new Date().toISOString();
    const created = {
      id: nextId(list),
      vehicleId: patch.vehicleId != null ? patch.vehicleId : 0,
      customerId: patch.customerId != null ? patch.customerId : 0,
      sellerId: patch.sellerId != null ? patch.sellerId : state.sellers[0].id,
      stage: patch.stage || 'contato',
      createdAt: patch.createdAt || nowIso,
      movedAt: patch.movedAt || nowIso,
      discount: patch.discount != null ? patch.discount : 0,
      tradeInId: patch.tradeInId != null ? patch.tradeInId : null,
      finance: patch.finance || null,
    };
    set({ deals: list.concat([created]) });
    return created;
  }

  function removeDeal(id) {
    const deal = state.deals.find((d) => d.id === id);
    let vehicles = state.vehicles;
    if (deal && deal.stage === 'aprovada') {
      vehicles = vehicles.map((v) =>
        v.id === deal.vehicleId && v.state === 'reservado' ? Object.assign({}, v, { state: 'disponivel' }) : v
      );
    }
    set({ vehicles: vehicles, deals: state.deals.filter((d) => d.id !== id) });
  }

  /** Fecha a venda de uma proposta aprovada: o veículo sai do estoque. */
  function closeSale(dealId) {
    const deal = state.deals.find((d) => d.id === dealId);
    if (!deal || deal.stage !== 'aprovada') return;
    const nowIso = new Date().toISOString();
    set({
      vehicles: state.vehicles.map((v) =>
        v.id === deal.vehicleId ? Object.assign({}, v, { state: 'vendido', soldAt: v.soldAt || nowIso }) : v
      ),
    });
  }

  // ---- Trocas --------------------------------------------------------------

  function saveTradeIn(patch) {
    const list = state.tradeIns;
    if (patch.id) {
      const updated = list.map((t) => (t.id === patch.id ? Object.assign({}, t, patch) : t));
      set({ tradeIns: updated });
      return updated.find((t) => t.id === patch.id);
    }
    const created = {
      id: nextId(list),
      dealId: patch.dealId != null ? patch.dealId : null,
      customerId: patch.customerId != null ? patch.customerId : 0,
      modelId: patch.modelId != null ? patch.modelId : state.models[0].id,
      year: patch.year != null ? patch.year : new Date().getFullYear() - 3,
      km: patch.km != null ? patch.km : 0,
      condition: patch.condition || 'bom',
      options: patch.options || [],
      accepted: patch.accepted != null ? patch.accepted : false,
      createdAt: patch.createdAt || new Date().toISOString(),
    };
    set({ tradeIns: list.concat([created]) });
    return created;
  }

  function setTradeInAccepted(id, accepted) {
    set({ tradeIns: state.tradeIns.map((t) => (t.id === id ? Object.assign({}, t, { accepted: accepted }) : t)) });
  }

  // ---- Test-drives ---------------------------------------------------------

  /**
   * O agendamento devolve os três motivos de recusa separados: a agenda do
   * veículo, a agenda do vendedor e a CNH. A tela mostra qual deles bateu.
   */
  function scheduleDrive(input) {
    const customer = Query.customerById(state.customers, input.customerId);
    const clash = Query.driveConflict(input, state.drives);
    const cnhOk = Query.cnhValid(customer, input.date);

    if (clash.vehicle || clash.seller || !cnhOk) {
      return { ok: false, cnhOk: cnhOk, vehicleClash: clash.vehicle, sellerClash: clash.seller };
    }

    const drive = {
      id: nextId(state.drives),
      vehicleId: input.vehicleId,
      customerId: input.customerId,
      sellerId: input.sellerId,
      date: input.date,
      from: input.from,
      to: input.to,
      status: 'agendado',
      cnhOk: true,
    };
    set({ drives: state.drives.concat([drive]) });
    return { ok: true, cnhOk: true, drive: drive };
  }

  function setDriveStatus(id, status) {
    set({ drives: state.drives.map((d) => (d.id === id ? Object.assign({}, d, { status: status }) : d)) });
  }

  // ---- Clientes ------------------------------------------------------------

  function saveCustomer(patch) {
    const list = state.customers;
    if (patch.id) {
      const updated = list.map((c) => (c.id === patch.id ? Object.assign({}, c, patch) : c));
      set({ customers: updated });
      return updated.find((c) => c.id === patch.id);
    }
    const created = {
      id: nextId(list),
      name: patch.name || 'Novo cliente',
      email: patch.email || '',
      phone: patch.phone || '',
      document: patch.document || '',
      avatar: patch.avatar || '',
      cnhUntil: patch.cnhUntil != null ? patch.cnhUntil : null,
      createdAt: patch.createdAt || new Date().toISOString(),
    };
    set({ customers: list.concat([created]) });
    return created;
  }

  function removeCustomer(id) {
    set({ customers: state.customers.filter((c) => c.id !== id) });
  }

  // ---- Regras --------------------------------------------------------------

  function saveRules(patch) {
    set({ rules: Object.assign({}, state.rules, patch) });
  }

  function reset() {
    state = Data.seedData();
    state.rules = Object.assign({}, Data.RULES);
    emit();
  }

  load();

  global.DL = {
    get: get,
    subscribe: subscribe,
    now: now,
    saveVehicle: saveVehicle,
    removeVehicle: removeVehicle,
    setVehicleState: setVehicleState,
    moveDeal: moveDeal,
    saveDeal: saveDeal,
    removeDeal: removeDeal,
    closeSale: closeSale,
    saveTradeIn: saveTradeIn,
    setTradeInAccepted: setTradeInAccepted,
    scheduleDrive: scheduleDrive,
    setDriveStatus: setDriveStatus,
    saveCustomer: saveCustomer,
    removeCustomer: removeCustomer,
    saveRules: saveRules,
    reset: reset,
    VISITOR_CUSTOMER_ID: Data.VISITOR_CUSTOMER_ID,
  };
})(window);
