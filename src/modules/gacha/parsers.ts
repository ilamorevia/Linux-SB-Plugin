import type {
  ForgeMaterialItem,
  ForgeSourceRarity,
  MarketListing,
  MarketMineData,
  MarketOrderRecord,
  MarketOrderSide,
  MarketOrdersPageData,
  MarketPageData,
  MyListing,
  ProfileFormSpec,
  ProfileTitleItem,
  PublishableTitle,
  PulledTitleCount,
  Rarity,
  RecycleItem,
  TitleBadgeInfo,
} from './types';

const VALID_RARITIES = new Set<Rarity>(['ur', 'ssr', 'sr', 'r', 'n']);

export function parseIntSafe(text: string | null | undefined, fallback = 0): number {
  if (!text) return fallback;
  const cleaned = text.replace(/,/g, '').match(/-?\d+/);
  if (!cleaned) return fallback;
  const n = Number.parseInt(cleaned[0], 10);
  return Number.isFinite(n) ? n : fallback;
}

export function normalizeRarity(raw: string | null | undefined): Rarity | null {
  if (!raw) return null;
  const low = raw.trim().toLowerCase() as Rarity;
  return VALID_RARITIES.has(low) ? low : null;
}

export function parseTitleBadge(badgeEl: Element | null): TitleBadgeInfo | null {
  if (!badgeEl) return null;
  const name = badgeEl.querySelector('.gacha-title-name')?.textContent?.trim() ?? '';
  if (!name) return null;
  const icon = badgeEl.querySelector('.gacha-title-icon')?.textContent?.trim() ?? '';
  const rarityText = badgeEl.querySelector('.gacha-title-rarity')?.textContent?.trim() ?? '';

  // Prefer class name (gacha-title-ur/ssr/sr/r/n) because UR cards show serial number in .gacha-title-rarity
  let rarity: Rarity | null = null;
  for (const cls of Array.from(badgeEl.classList)) {
    const m = cls.match(/^gacha-title-(ur|ssr|sr|r|n)$/i);
    if (m) {
      rarity = m[1].toLowerCase() as Rarity;
      break;
    }
  }
  if (!rarity) {
    rarity = normalizeRarity(rarityText) ?? 'n';
  }

  let serial: string | undefined;
  if (rarity === 'ur' && rarityText && rarityText.toLowerCase() !== 'ur') {
    serial = rarityText.replace(/^#/, '');
  }

  return { name, icon, rarity, serial };
}

export function parsePointsBalance(doc: Document): number | null {
  const stats = Array.from(doc.querySelectorAll('.gacha-center-stat'));
  for (const el of stats) {
    const txt = el.textContent?.trim() ?? '';
    const m = txt.match(/积分\s*([\d,]+)/);
    if (m) return parseIntSafe(m[1], 0);
  }
  const subStats = doc.querySelector('.gacha-sub-stats');
  if (subStats) {
    const txt = subStats.textContent ?? '';
    const m = txt.match(/积分[：:]\s*([\d,]+)/);
    if (m) return parseIntSafe(m[1], 0);
  }
  return null;
}

export function parseGachaCatalog(doc: Document): TitleBadgeInfo[] {
  const items: TitleBadgeInfo[] = [];
  const seen = new Set<string>();
  const nodes = doc.querySelectorAll('.gacha-all-item .gacha-title-badge');
  for (const node of Array.from(nodes)) {
    const info = parseTitleBadge(node);
    if (!info) continue;
    const key = `${info.rarity}:${info.name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(info);
  }
  return items;
}

function normalizeFormAction(rawAction: string | null): string {
  const trimmed = rawAction?.trim() || '';
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      return `${u.pathname}${u.search}`;
    } catch {
      return '';
    }
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function extractFormSpec(form: HTMLFormElement, doc: Document): ProfileFormSpec | null {
  const action = normalizeFormAction(form.getAttribute('action'));
  if (!action) return null;

  const fields: Array<[string, string]> = [];
  const seenControls = new Set<Element>();
  let instanceField: string | undefined;

  const collectControl = (el: Element) => {
    if (seenControls.has(el)) return;
    seenControls.add(el);
    if (
      el instanceof HTMLInputElement ||
      el instanceof HTMLSelectElement ||
      el instanceof HTMLTextAreaElement
    ) {
      if (el.disabled || !el.name) return;
      if (/csrf/i.test(el.name)) return;
      if (el instanceof HTMLInputElement) {
        const type = (el.type || 'text').toLowerCase();
        if (type === 'submit' || type === 'button' || type === 'reset' || type === 'file') return;
        if ((type === 'checkbox' || type === 'radio') && !el.checked) return;
        fields.push([el.name, el.value]);
      } else if (el instanceof HTMLSelectElement) {
        if (/(instance|inventory)/i.test(el.name)) {
          instanceField = el.name;
        }
        fields.push([el.name, el.value]);
      } else {
        fields.push([el.name, el.value]);
      }
    }
  };

  for (const el of Array.from(form.elements)) {
    collectControl(el);
  }
  if (form.id) {
    const escapedId = form.id.replace(/["\\]/g, '\\$&');
    for (const el of Array.from(doc.querySelectorAll(`[form="${escapedId}"]`))) {
      collectControl(el);
    }
  }

  return { action, fields, instanceField };
}

function classifyProfileForm(form: HTMLFormElement): 'equip' | 'unequip' | null {
  const action = (form.getAttribute('action') || '').toLowerCase();
  const btnTexts = Array.from(form.querySelectorAll('button, input[type="submit"]'))
    .map((el) =>
      el instanceof HTMLInputElement
        ? (el.value || '').trim()
        : (el.textContent || '').trim(),
    )
    .join(' ');
  const hiddenAction =
    form.querySelector<HTMLInputElement>('input[name="action"], input[name="op"], input[name="mode"]')?.value?.toLowerCase() || '';
  const combined = `${action} ${hiddenAction} ${btnTexts}`.toLowerCase();

  if (/(lock|unlock|gift|sell|market|recycle|forge|锁|赠|售|回收|熔炼)/i.test(combined)) {
    return null;
  }
  if (/(unequip|remove|clear|卸下|取消佩戴|摘下|取消使用)/i.test(combined)) {
    return 'unequip';
  }
  if (/(equip|wear|use|佩戴|装备|切换|使用)/i.test(combined)) {
    return 'equip';
  }
  return null;
}

export interface ModalConfirmFormSpec {
  action: string;
  fields: Array<[string, string]>;
  text: string;
}

/**
 * Parse a server-returned confirmation modal HTML (e.g. jubaopen_confirm when switching
 * away from a passive-perk title on /gacha_equip or /gacha_unequip).
 */
export function parseModalConfirmForm(modalHtml: string): ModalConfirmFormSpec | null {
  if (!modalHtml || !modalHtml.trim()) return null;
  const doc = new DOMParser().parseFromString(modalHtml, 'text/html');
  const form = doc.querySelector<HTMLFormElement>('form[action]');
  if (!form) return null;
  const spec = extractFormSpec(form, doc);
  if (!spec) return null;

  const clone = doc.body.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('form, script, style, button').forEach((el) => el.remove());
  const text = (clone.textContent || '')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    action: spec.action,
    fields: spec.fields,
    text,
  };
}

export function parseProfilePage(doc: Document): { balance: number | null; items: ProfileTitleItem[] } {
  const balance = parsePointsBalance(doc);
  const items: ProfileTitleItem[] = [];

  // Fallback page-level unequip form if the page exposes a single global unequip form outside cards
  let globalUnequipForm: ProfileFormSpec | undefined;
  for (const form of Array.from(doc.querySelectorAll<HTMLFormElement>('form'))) {
    if (form.closest('.gacha-profile-item')) continue;
    if (classifyProfileForm(form) === 'unequip') {
      globalUnequipForm = extractFormSpec(form, doc) ?? undefined;
      if (globalUnequipForm) break;
    }
  }

  const cards = doc.querySelectorAll('.gacha-profile-item');
  for (const card of Array.from(cards)) {
    const badge = parseTitleBadge(card.querySelector('.gacha-title-badge'));
    if (!badge) continue;
    const desc = card.querySelector('.gacha-profile-desc')?.textContent?.trim() ?? '';
    const equipped = card.classList.contains('is-equipped');

    let count = 1;
    let locked = false;
    const tags = card.querySelectorAll('.gacha-status-tag, .gacha-profile-meta span');
    for (const tag of Array.from(tags)) {
      const txt = tag.textContent?.trim() ?? '';
      const countMatch = txt.match(/^[×xX]\s*([\d,]+)$/);
      if (countMatch) {
        count = parseIntSafe(countMatch[1], 1);
      }
      if (txt.includes('已锁定')) {
        locked = true;
      }
    }

    let titleId: number | undefined;
    const idInput = card.querySelector<HTMLInputElement>('input[name="title_id"]');
    if (idInput?.value && /^\d+$/.test(idInput.value.trim())) {
      titleId = Number.parseInt(idInput.value.trim(), 10);
    }
    if (titleId === undefined) {
      const giftBtn = card.querySelector<HTMLElement>('.gacha-gift-btn[onclick]');
      const onclick = giftBtn?.getAttribute('onclick') ?? '';
      const idMatch = onclick.match(/"id"\s*:\s*(\d+)/);
      if (idMatch) titleId = Number.parseInt(idMatch[1], 10);
    }

    const instances: Array<{ id: string; serial: string }> = [];
    const seenInst = new Set<string>();
    let selectedInstanceId: string | undefined;
    const instSelect = card.querySelector<HTMLSelectElement>('select[name="instance_id"]');
    if (instSelect) {
      for (const opt of Array.from(instSelect.querySelectorAll('option'))) {
        const id = opt.value?.trim() || '';
        const serial = (opt.textContent?.trim() || '').replace(/^#/, '');
        if (!id && !serial) continue;
        if (opt.selected || opt.hasAttribute('selected')) {
          selectedInstanceId = id || undefined;
        }
        const key = `${id}:${serial}`;
        if (seenInst.has(key)) continue;
        seenInst.add(key);
        instances.push({ id, serial });
      }
    }
    if (instances.length === 0 && badge.rarity === 'ur' && badge.serial) {
      instances.push({ id: '', serial: badge.serial });
    }

    let equippedInstanceId: string | undefined;
    if (equipped) {
      if (badge.serial) {
        const matchedBySerial = instances.find((inst) => inst.serial === badge.serial);
        equippedInstanceId = matchedBySerial?.id || selectedInstanceId;
      } else {
        equippedInstanceId = selectedInstanceId;
      }
    }

    let equipForm: ProfileFormSpec | undefined;
    let unequipForm: ProfileFormSpec | undefined;
    for (const form of Array.from(card.querySelectorAll<HTMLFormElement>('form'))) {
      const kind = classifyProfileForm(form);
      if (kind === 'equip' && !equipForm) {
        equipForm = extractFormSpec(form, doc) ?? undefined;
      } else if (kind === 'unequip' && !unequipForm) {
        unequipForm = extractFormSpec(form, doc) ?? undefined;
      }
    }
    if (!equipForm && titleId !== undefined) {
      equipForm = {
        action: '/gacha_equip',
        fields: [['title_id', String(titleId)]],
        instanceField: badge.rarity === 'ur' ? 'instance_id' : undefined,
      };
    }
    if (equipped && !unequipForm && globalUnequipForm) {
      unequipForm = globalUnequipForm;
    }

    items.push({
      ...badge,
      titleId,
      count,
      equipped,
      equippedInstanceId,
      locked,
      desc,
      instances,
      equipForm,
      unequipForm,
    });
  }
  return { balance, items };
}

export function parseForgeCenterPage(doc: Document): {
  balance: number | null;
  items: ForgeMaterialItem[];
  sourceRarityValues: Record<ForgeSourceRarity, string>;
} {
  const balance = parsePointsBalance(doc);

  // Read exact hidden input `source_rarity` values from live forms (site uses lowercase n/r/sr)
  const sourceRarityValues: Record<ForgeSourceRarity, string> = {
    n: 'n',
    r: 'r',
    sr: 'sr',
  };
  for (const tier of ['n', 'r', 'sr'] as const) {
    const form =
      doc.querySelector<HTMLFormElement>(`#gachaForge${tier}`) ||
      doc.querySelector<HTMLButtonElement>(`[data-gacha-forge-button="${tier}"]`)?.closest('form');
    const rawVal = form?.querySelector<HTMLInputElement>('input[name="source_rarity"]')?.value?.trim();
    if (rawVal) {
      sourceRarityValues[tier] = rawVal;
    }
  }

  const items: ForgeMaterialItem[] = [];
  const cards = doc.querySelectorAll('article.gacha-operation-card');
  for (const card of Array.from(cards)) {
    const badge = parseTitleBadge(card.querySelector('.gacha-title-badge'));
    const checkbox = card.querySelector<HTMLInputElement>('input[name="material_title_ids[]"]');
    const qtyInput = card.querySelector<HTMLInputElement>('input[name^="material_quantities["]');
    if (!badge || !checkbox || !qtyInput) continue;

    const rarityAttr = normalizeRarity(checkbox.getAttribute('data-gacha-forge-rarity')) ?? badge.rarity;
    if (rarityAttr !== 'n' && rarityAttr !== 'r' && rarityAttr !== 'sr') continue;
    const sourceRarity: ForgeSourceRarity = rarityAttr;

    const rawCheckboxVal = checkbox.getAttribute('value')?.trim() || '';
    const nameIdMatch = qtyInput.name.match(/material_quantities\[(\d+)\]/);
    const titleId = nameIdMatch
      ? Number.parseInt(nameIdMatch[1], 10)
      : parseIntSafe(rawCheckboxVal, 0);
    if (!titleId) continue;

    const availableAttr = checkbox.getAttribute('data-gacha-forge-quantity') || qtyInput.getAttribute('max');
    const available = Math.max(0, parseIntSafe(availableAttr, 0));

    let owned = available;
    const spans = Array.from(card.querySelectorAll('span'));
    for (const s of spans) {
      const txt = s.textContent ?? '';
      const ownedMatch = txt.match(/拥有\s*([\d,]+)\s*个/);
      if (ownedMatch) {
        owned = parseIntSafe(ownedMatch[1], available);
        break;
      }
    }

    const desc = card.querySelector('p')?.textContent?.trim() ?? '';
    items.push({
      titleId,
      checkboxValue: rawCheckboxVal || String(titleId),
      name: badge.name,
      icon: badge.icon,
      rarity: sourceRarity,
      owned,
      available,
      desc,
    });
  }
  return { balance, items, sourceRarityValues };
}

export function parseRecycleCenterPage(doc: Document): {
  todayPrice: number;
  items: RecycleItem[];
} {
  let todayPrice = 0;
  const btn = doc.querySelector<HTMLElement>('[data-gacha-recycle-price]');
  if (btn) {
    todayPrice = parseIntSafe(btn.getAttribute('data-gacha-recycle-price'), 0);
  }
  if (!todayPrice) {
    const stats = Array.from(doc.querySelectorAll('.gacha-center-stat, .gacha-recycle-btn small'));
    for (const el of stats) {
      const m = (el.textContent ?? '').match(/回收价[：:]?\s*([\d,]+)/);
      if (m) {
        todayPrice = parseIntSafe(m[1], 0);
        break;
      }
    }
  }

  const items: RecycleItem[] = [];
  const cards = doc.querySelectorAll('article.gacha-operation-card');
  for (const card of Array.from(cards)) {
    const badge = parseTitleBadge(card.querySelector('.gacha-title-badge'));
    const checkbox = card.querySelector<HTMLInputElement>('input[name="recycle_title_ids[]"]');
    const qtyInput = card.querySelector<HTMLInputElement>('input[name^="recycle_quantities["]');
    if (!badge || !checkbox || !qtyInput) continue;

    const rawCheckboxVal = checkbox.getAttribute('value')?.trim() || '';
    const nameIdMatch = qtyInput.name.match(/recycle_quantities\[(\d+)\]/);
    const titleId = nameIdMatch
      ? Number.parseInt(nameIdMatch[1], 10)
      : parseIntSafe(rawCheckboxVal, 0);
    if (!titleId) continue;

    const availableAttr = checkbox.getAttribute('data-gacha-recycle-quantity') || qtyInput.getAttribute('max');
    const available = Math.max(0, parseIntSafe(availableAttr, 0));

    let owned = available;
    for (const s of Array.from(card.querySelectorAll('span'))) {
      const m = (s.textContent ?? '').match(/拥有\s*([\d,]+)\s*个/);
      if (m) {
        owned = parseIntSafe(m[1], available);
        break;
      }
    }

    const desc = card.querySelector('p')?.textContent?.trim() ?? '';
    items.push({
      titleId,
      checkboxValue: rawCheckboxVal || String(titleId),
      name: badge.name,
      icon: badge.icon,
      rarity: 'ssr',
      owned,
      available,
      desc,
    });
  }

  return { todayPrice, items };
}

export function parseMarketPage(doc: Document): MarketPageData {
  const balance = parsePointsBalance(doc);

  let totalCount = 0;
  const headText = doc.querySelector('.gacha-market-head')?.textContent ?? '';
  const totalMatch = headText.match(/共\s*([\d,]+)\s*条/);
  if (totalMatch) {
    totalCount = parseIntSafe(totalMatch[1], 0);
  }

  let currentPage = 1;
  let totalPages = 1;
  const activePageEl = doc.querySelector('ul li.active a, .pagination li.active a');
  if (activePageEl) {
    currentPage = Math.max(1, parseIntSafe(activePageEl.textContent, 1));
  }
  const pageLinks = Array.from(doc.querySelectorAll<HTMLAnchorElement>('a[href*="/gacha_market"][href*="p="]'));
  for (const a of pageLinks) {
    const href = a.getAttribute('href') ?? '';
    const m = href.match(/[?&]p=(\d+)/);
    if (m) {
      const p = Number.parseInt(m[1], 10);
      if (p > totalPages) totalPages = p;
    }
  }
  if (totalCount > 0 && totalPages === 1) {
    totalPages = Math.max(1, Math.ceil(totalCount / 24));
  }

  const listings: MarketListing[] = [];
  const cards = doc.querySelectorAll('article.gacha-market-card');
  for (const card of Array.from(cards)) {
    const badge = parseTitleBadge(card.querySelector('.gacha-title-badge'));
    if (!badge) continue;

    let unitPrice = 0;
    let remaining = 0;
    let timeLeft = '';
    const metaSpans = Array.from(card.querySelectorAll('.gacha-market-meta span'));
    for (const span of metaSpans) {
      const txt = span.textContent?.trim() ?? '';
      const strong = span.querySelector('strong')?.textContent?.trim() ?? '';
      if (txt.includes('单价')) {
        unitPrice = parseIntSafe(strong || txt, 0);
      } else if (txt.includes('剩余时间')) {
        timeLeft = strong || txt.replace(/^剩余时间\s*/, '');
      } else if (txt.includes('剩余')) {
        remaining = parseIntSafe(strong || txt, 0);
      }
    }

    const buyForm = card.querySelector<HTMLFormElement>('form.gacha-market-buy');
    if (!unitPrice && buyForm) {
      unitPrice = parseIntSafe(buyForm.getAttribute('data-gacha-market-price'), 0);
    }
    const listingId = buyForm?.querySelector<HTMLInputElement>('input[name="listing_id"]')?.value?.trim() || undefined;
    const isOwn = card.querySelector('.gacha-market-own') !== null;

    listings.push({
      ...badge,
      listingId,
      unitPrice,
      remaining,
      timeLeft,
      isOwn,
    });
  }

  return {
    balance,
    totalCount: totalCount || listings.length,
    currentPage,
    totalPages,
    listings,
  };
}

export function parseMarketMinePage(doc: Document): MarketMineData {
  const balance = parsePointsBalance(doc);
  const publishable: PublishableTitle[] = [];

  const select = doc.querySelector<HTMLSelectElement>('form.gacha-market-publish select[name="title_id"]');
  if (select) {
    for (const opt of Array.from(select.querySelectorAll('option'))) {
      const val = opt.value?.trim();
      if (!val || !/^\d+$/.test(val)) continue;
      const titleId = Number.parseInt(val, 10);
      const text = opt.textContent?.trim() ?? '';
      const name = opt.getAttribute('data-title')?.trim() || text.replace(/（.*?）/g, '').trim();
      const rarity = normalizeRarity(opt.getAttribute('data-rarity')) ?? 'n';
      const sellMatch = text.match(/可出售\s*([\d,]+)/);
      const sellable = sellMatch ? parseIntSafe(sellMatch[1], 0) : 0;

      // Extract leading icon/emoji before the title name if present
      let icon = '';
      if (name && text.includes(name)) {
        const prefix = text.slice(0, text.indexOf(name)).trim();
        if (prefix) icon = prefix;
      }

      let instances: Array<{ id: string; serial: string }> = [];
      const instAttr = opt.getAttribute('data-instances');
      if (instAttr) {
        try {
          const parsed = JSON.parse(instAttr);
          if (Array.isArray(parsed)) {
            instances = parsed.map((x: Record<string, unknown>) => ({
              id: String(x.id ?? ''),
              serial: String(x.serial ?? ''),
            }));
          }
        } catch {
          instances = [];
        }
      }

      publishable.push({
        titleId,
        name,
        icon,
        rarity,
        sellable,
        instances,
      });
    }
  }

  let totalListingsCount = 0;
  for (const head of Array.from(doc.querySelectorAll('.gacha-section-head'))) {
    const txt = head.textContent ?? '';
    if (txt.includes('我的交易')) {
      const m = txt.match(/共\s*([\d,]+)\s*条/);
      if (m) totalListingsCount = parseIntSafe(m[1], 0);
    }
  }

  let currentPage = 1;
  let totalPages = 1;
  const activePageEl = doc.querySelector('ul li.active a, .pagination li.active a');
  if (activePageEl) {
    currentPage = Math.max(1, parseIntSafe(activePageEl.textContent, 1));
  }
  const pageLinks = Array.from(doc.querySelectorAll<HTMLAnchorElement>('a[href*="/gacha_market_mine"][href*="p="]'));
  for (const a of pageLinks) {
    const href = a.getAttribute('href') ?? '';
    const m = href.match(/[?&]p=(\d+)/);
    if (m) {
      const p = Number.parseInt(m[1], 10);
      if (p > totalPages) totalPages = p;
    }
  }

  const myListings: MyListing[] = [];
  const rows = doc.querySelectorAll('.gacha-market-row');
  for (const row of Array.from(rows)) {
    const badge = parseTitleBadge(row.querySelector('.gacha-title-badge'));
    if (!badge) continue;

    const firstDivSmall = row.querySelector('div:first-child small')?.textContent?.trim() ?? '';
    const [orderCodeRaw = '', createdAtRaw = ''] = firstDivSmall.split('·').map((s) => s.trim());

    const rowText = row.textContent ?? '';
    const priceMatch = rowText.match(/单价\s*([\d,]+)/);
    const unitPrice = priceMatch ? parseIntSafe(priceMatch[1], 0) : 0;

    const soldMatch = rowText.match(/已售\s*([\d,]+)\s*\/\s*([\d,]+)/);
    const sold = soldMatch ? parseIntSafe(soldMatch[1], 0) : 0;
    const total = soldMatch ? parseIntSafe(soldMatch[2], 0) : 0;
    const remaining = Math.max(0, total - sold);

    const status = row.querySelector('strong')?.textContent?.trim() ?? '';
    const cancelForm = row.querySelector<HTMLFormElement>('form[action="/gacha_market_cancel"]');
    const isActive = Boolean(cancelForm) && status.includes('在售');
    const listingId = cancelForm?.querySelector<HTMLInputElement>('input[name="listing_id"]')?.value?.trim() || orderCodeRaw.replace(/^#/, '');
    const returnPage = cancelForm?.querySelector<HTMLInputElement>('input[name="return_p"]')?.value?.trim() || String(currentPage);

    myListings.push({
      ...badge,
      listingId,
      returnPage,
      orderCode: orderCodeRaw,
      createdAt: createdAtRaw,
      unitPrice,
      sold,
      total,
      remaining: isActive ? remaining : 0,
      status,
      isActive,
    });
  }

  return {
    balance,
    publishable,
    myListings,
    totalListingsCount: totalListingsCount || myListings.length,
    currentPage,
    totalPages,
  };
}

export function parseMarketOrdersPage(doc: Document): MarketOrdersPageData {
  const balance = parsePointsBalance(doc);

  let totalCount = 0;
  const headerContainers = Array.from(doc.querySelectorAll('.gacha-section-head, .gacha-market-head, h2'));
  for (const el of headerContainers) {
    const parentText = el.parentElement?.textContent ?? el.textContent ?? '';
    const m = parentText.match(/共\s*([\d,]+)\s*条/);
    if (m) {
      totalCount = parseIntSafe(m[1], 0);
      break;
    }
  }

  let currentPage = 1;
  let totalPages = 1;
  const activePageEl = doc.querySelector('ul li.active a, .pagination li.active a');
  if (activePageEl) {
    currentPage = Math.max(1, parseIntSafe(activePageEl.textContent, 1));
  }
  const pageLinks = Array.from(
    doc.querySelectorAll<HTMLAnchorElement>('a[href*="/gacha_market_orders"][href*="p="]'),
  );
  for (const a of pageLinks) {
    const href = a.getAttribute('href') ?? '';
    const m = href.match(/[?&]p=(\d+)/);
    if (m) {
      const p = Number.parseInt(m[1], 10);
      if (p > totalPages) totalPages = p;
    }
  }
  if (totalCount > 0 && totalPages === 1) {
    totalPages = Math.max(1, Math.ceil(totalCount / 30));
  }

  const orders: MarketOrderRecord[] = [];
  const rows = doc.querySelectorAll('.gacha-market-row');
  for (const row of Array.from(rows)) {
    const badge = parseTitleBadge(row.querySelector('.gacha-title-badge'));
    if (!badge) continue;

    const firstSmall = row.querySelector('div:first-child small')?.textContent?.trim() ?? '';
    const orderIdMatch = firstSmall.match(/#\s*(\d+)/);
    const orderId = orderIdMatch ? orderIdMatch[1] : '';
    const timeParts = firstSmall.split('·').map((s) => s.trim());
    const createdAt = timeParts.length > 1 ? timeParts[timeParts.length - 1] : '';

    const rowText = row.textContent ?? '';
    const strongEl = row.querySelector('strong');
    const isBuy =
      strongEl?.classList.contains('gacha-market-cost') ||
      /买入\s*[\d,]+/.test(rowText) ||
      (strongEl?.textContent?.trim().startsWith('-') ?? false);
    const side: MarketOrderSide = isBuy ? 'buy' : 'sell';

    const qtyMatch = rowText.match(/(?:卖出|买入)\s*([\d,]+)\s*个/);
    const quantity = Math.max(1, parseIntSafe(qtyMatch?.[1], 1));

    const totalMatch = rowText.match(/实付\s*([\d,]+)/);
    const taxMatch = rowText.match(/扣税\s*([\d,]+)/);
    const netMatch = rowText.match(/卖家到账\s*([\d,]+)/);

    const totalPrice = parseIntSafe(totalMatch?.[1], 0);
    const tax = parseIntSafe(taxMatch?.[1], 0);
    const sellerNet = netMatch ? parseIntSafe(netMatch[1], 0) : Math.max(0, totalPrice - tax);
    const unitPrice = quantity > 0 ? Number((totalPrice / quantity).toFixed(2)) : 0;
    const balanceDelta = side === 'sell' ? sellerNet : -totalPrice;

    orders.push({
      ...badge,
      orderId,
      createdAt,
      side,
      quantity,
      unitPrice,
      totalPrice,
      tax,
      sellerNet,
      balanceDelta,
    });
  }

  return {
    balance,
    totalCount: totalCount || orders.length,
    currentPage,
    totalPages,
    orders,
  };
}

/**
 * Attempt to parse drawn titles directly from a /gacha_pull_100 HTML or modal response.
 * Ignores static catalog (.gacha-all-titles) and marquee announcements.
 * Returns null if no unambiguous result section was found so caller can fall back to profile delta.
 */
export function parsePullResultFromHtml(html: string): PulledTitleCount[] | null {
  if (!html || !html.trim()) return null;
  const doc = new DOMParser().parseFromString(html, 'text/html');

  // Remove known non-result sections so we never accidentally count the 23-item catalog or marquee
  const excludedSelectors = ['.gacha-all-titles', '.gacha-marquee', '.gacha-xibao', '.gacha-pool-grid', 'header', 'nav', 'footer'];
  for (const sel of excludedSelectors) {
    doc.querySelectorAll(sel).forEach((el) => el.remove());
  }

  const candidateContainers = doc.querySelectorAll(
    '.gacha-result, .gacha-results, .gacha-pull-result, .gacha-pull-results, .gacha-result-grid, .gacha-result-list, .gacha-result-modal, [class*="gacha-result"], [class*="pull-result"]',
  );

  const root: ParentNode = candidateContainers.length > 0 ? candidateContainers[0] : doc.body;
  const badges = Array.from(root.querySelectorAll('.gacha-title-badge'));
  if (badges.length === 0) return null;

  const map = new Map<string, PulledTitleCount>();
  for (const badgeEl of badges) {
    const info = parseTitleBadge(badgeEl);
    if (!info) continue;

    // Look for an adjacent multiplier like "× 12" or "x12" on the card wrapper
    let count = 1;
    const itemWrapper = badgeEl.parentElement;
    if (itemWrapper) {
      const siblingText = Array.from(itemWrapper.childNodes)
        .filter((n) => n !== badgeEl)
        .map((n) => n.textContent ?? '')
        .join(' ');
      const multMatch = siblingText.match(/[×xX]\s*(\d+)/);
      if (multMatch) {
        count = parseIntSafe(multMatch[1], 1);
      }
    }

    const key = `${info.rarity}:${info.name}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += count;
    } else {
      map.set(key, { ...info, count });
    }
  }

  const result = Array.from(map.values());
  return result.length > 0 ? result : null;
}
