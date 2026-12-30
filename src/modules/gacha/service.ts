import type { SiteClient } from '../../core/siteClient';
import type { AjaxResponse } from '../../core/types';
import type { TaskController } from '../../core/utils';
import {
  calcHitsFromCards,
  computeProfileDelta,
  isRecycleForbiddenTitle,
  isUrInstanceProtected,
  summarizeTitleMarket,
} from './logic';
import {
  parseForgeCenterPage,
  parseGachaCatalog,
  parseMarketMinePage,
  parseMarketOrdersPage,
  parseMarketPage,
  parsePointsBalance,
  parseProfilePage,
  parsePullResultFromHtml,
  parseRecycleCenterPage,
} from './parsers';
import {
  PULL_100_COUNT,
  type ForgeBatchPlan,
  type ForgeMaterialItem,
  type MarketListing,
  type MarketMineData,
  type MarketOrdersPageData,
  type MarketPageData,
  type ProfileTitleItem,
  type PulledTitleCount,
  type Rarity,
  type RecycleItem,
  type TitleBadgeInfo,
  type TitleMarketSummary,
} from './types';

export class GachaService {
  private readonly client: SiteClient;

  constructor(client: SiteClient) {
    this.client = client;
  }

  async fetchGachaHome(controller?: TaskController): Promise<{
    balance: number | null;
    catalog: TitleBadgeInfo[];
  }> {
    const { doc } = await this.client.getHtml('/gacha', { controller });
    return {
      balance: parsePointsBalance(doc),
      catalog: parseGachaCatalog(doc),
    };
  }

  async fetchProfile(controller?: TaskController): Promise<{
    balance: number | null;
    items: ProfileTitleItem[];
  }> {
    const { doc } = await this.client.getHtml('/gacha_profile', { controller });
    return parseProfilePage(doc);
  }

  async fetchForgeCenter(controller?: TaskController): Promise<{
    balance: number | null;
    items: ForgeMaterialItem[];
    sourceRarityValues: Record<'n' | 'r' | 'sr', string>;
  }> {
    const { doc } = await this.client.getHtml('/gacha_forge_center', { controller });
    return parseForgeCenterPage(doc);
  }

  async fetchRecycleCenter(controller?: TaskController): Promise<{
    todayPrice: number;
    items: RecycleItem[];
  }> {
    const { doc } = await this.client.getHtml('/gacha_recycle_center', { controller });
    return parseRecycleCenterPage(doc);
  }

  async fetchMarketMine(controller?: TaskController, maxActivePages = 5): Promise<MarketMineData> {
    const { doc } = await this.client.getHtml('/gacha_market_mine', { controller });
    const first = parseMarketMinePage(doc);

    // If the last listing on page 1 is still active, keep fetching subsequent pages until we see non-active rows
    const allListings = [...first.myListings];
    const seenIds = new Set(allListings.map((l) => `${l.orderCode}:${l.listingId}`));
    let page = 1;
    let lastPageEndedActive =
      first.myListings.length > 0 && first.myListings[first.myListings.length - 1].isActive;

    while (lastPageEndedActive && page < Math.min(first.totalPages, maxActivePages)) {
      page += 1;
      const { doc: nextDoc } = await this.client.getHtml(`/gacha_market_mine?p=${page}`, { controller });
      const nextData = parseMarketMinePage(nextDoc);
      for (const item of nextData.myListings) {
        const key = `${item.orderCode}:${item.listingId}`;
        if (!seenIds.has(key)) {
          seenIds.add(key);
          allListings.push(item);
        }
      }
      lastPageEndedActive =
        nextData.myListings.length > 0 && nextData.myListings[nextData.myListings.length - 1].isActive;
    }

    return {
      ...first,
      myListings: allListings,
    };
  }

  async fetchMarketOrdersPage(page = 1, controller?: TaskController): Promise<MarketOrdersPageData> {
    const path = page > 1 ? `/gacha_market_orders?p=${page}` : '/gacha_market_orders';
    const { doc } = await this.client.getHtml(path, { controller });
    return parseMarketOrdersPage(doc);
  }

  async fetchMarketPage(
    params: { q?: string; rarity?: Rarity | ''; sort?: 'latest' | 'price_asc' | 'price_desc'; p?: number },
    controller?: TaskController,
  ): Promise<MarketPageData> {
    const qs = new URLSearchParams();
    qs.set('a', 'gacha_market');
    if (params.q) qs.set('q', params.q);
    if (params.rarity) qs.set('rarity', params.rarity);
    if (params.sort) qs.set('sort', params.sort);
    if (params.p && params.p > 1) qs.set('p', String(params.p));
    const { doc } = await this.client.getHtml(`/gacha_market?${qs.toString()}`, { controller });
    return parseMarketPage(doc);
  }

  /**
   * Scan live market listings for a specific title (sorted by price_asc).
   * Fetches up to `maxPages` pages (default 2, i.e. 48 lowest listings) to get accurate floor + depth.
   */
  async scanTitleMarket(
    title: { titleId?: number; name: string; icon: string; rarity: Rarity },
    options?: {
      todayRecyclePrice?: number | null;
      maxPages?: number;
      controller?: TaskController;
    },
  ): Promise<TitleMarketSummary> {
    const maxPages = options?.maxPages ?? 2;
    const allListings: MarketListing[] = [];

    const first = await this.fetchMarketPage(
      { q: title.name, rarity: title.rarity, sort: 'price_asc', p: 1 },
      options?.controller,
    );
    allListings.push(...first.listings);

    const pagesToFetch = Math.min(first.totalPages, maxPages);
    for (let p = 2; p <= pagesToFetch; p++) {
      const pageData = await this.fetchMarketPage(
        { q: title.name, rarity: title.rarity, sort: 'price_asc', p },
        options?.controller,
      );
      allListings.push(...pageData.listings);
    }

    return summarizeTitleMarket(title, allListings, options?.todayRecyclePrice ?? null);
  }

  /**
   * Execute a single 100-pull (800 points).
   * Parses direct HTML/modal output if it matches 100 items, otherwise falls back to exact /gacha_profile diff!
   */
  async pull100(options?: {
    controller?: TaskController;
    beforeProfile?: ProfileTitleItem[];
  }): Promise<{
    response: AjaxResponse;
    gained: PulledTitleCount[];
    newBalance: number | null;
    afterProfile?: ProfileTitleItem[];
  }> {
    // Capture before snapshot if not provided and not dry-run
    const res = await this.client.postForm('/gacha_pull_100', {}, {
      controller: options?.controller,
      csrfFallbackPath: '/gacha',
      module: 'gacha-pull',
      actionLabel: '百连抽 (800 积分)',
      asFormPost: true,
    });

    if (res.dryRun) {
      return {
        response: res,
        gained: [],
        newBalance: null,
      };
    }

    const htmlCandidate = res.modal?.html || res.html || '';
    let newBalance: number | null = null;
    if (htmlCandidate) {
      const doc = new DOMParser().parseFromString(htmlCandidate, 'text/html');
      newBalance = parsePointsBalance(doc);
    }

    const directParsed = parsePullResultFromHtml(htmlCandidate);
    const directHits =
      directParsed?.reduce((s, x) => s + calcHitsFromCards(x.rarity, x.count), 0) ?? 0;
    if (directParsed && directHits === PULL_100_COUNT) {
      return {
        response: res,
        gained: directParsed,
        newBalance,
      };
    }

    // Bulletproof fallback: compare /gacha_profile before & after
    if (options?.beforeProfile) {
      const after = await this.fetchProfile(options.controller);
      const gained = computeProfileDelta(options.beforeProfile, after.items);
      return {
        response: res,
        gained,
        newBalance: newBalance ?? after.balance,
        afterProfile: after.items,
      };
    }

    return {
      response: res,
      gained: directParsed ?? [],
      newBalance,
    };
  }

  async executeForgeBatch(batch: ForgeBatchPlan, controller?: TaskController): Promise<AjaxResponse> {
    const fields: Array<[string, string]> = [
      ['source_rarity', batch.sourceRarityValue || batch.sourceRarity],
      ['forge_count', String(batch.forgeCount)],
    ];
    for (const alloc of batch.allocations) {
      fields.push(['material_title_ids[]', alloc.checkboxValue || String(alloc.titleId)]);
      fields.push([`material_quantities[${alloc.titleId}]`, String(alloc.qty)]);
    }
    return this.client.postForm('/gacha_forge', fields, {
      controller,
      csrfFallbackPath: '/gacha_forge_center',
      module: 'gacha-forge',
      actionLabel: `熔炼 ${batch.sourceCode}→${batch.targetCode} × ${batch.forgeCount}（消耗 ${batch.totalConsumed}）`,
    });
  }

  async executeRecycle(
    items: Array<{ titleId: number; checkboxValue?: string; name: string; qty: number }>,
    controller?: TaskController,
  ): Promise<AjaxResponse> {
    const forbidden = items.find((item) => isRecycleForbiddenTitle(item.name));
    if (forbidden) {
      throw new Error(`称号「${forbidden.name}」已禁止回收，操作已拦截`);
    }
    const fields: Array<[string, string]> = [];
    for (const item of items) {
      fields.push(['recycle_title_ids[]', item.checkboxValue || String(item.titleId)]);
      fields.push([`recycle_quantities[${item.titleId}]`, String(item.qty)]);
    }
    const total = items.reduce((s, x) => s + x.qty, 0);
    return this.client.postForm('/gacha_recycle', fields, {
      controller,
      csrfFallbackPath: '/gacha_recycle_center',
      module: 'gacha-recycle',
      actionLabel: `批量回收 ${items.length} 种 SSR（共 ${total} 个）`,
    });
  }

  async publishListing(
    params: {
      titleId: number;
      titleName: string;
      quantity: number;
      unitPrice: number;
      durationHours: number;
      instanceId?: string;
      serial?: string;
      protectedUrKeys?: string[];
    },
    controller?: TaskController,
  ): Promise<AjaxResponse> {
    if (
      params.protectedUrKeys &&
      (params.instanceId || params.serial) &&
      isUrInstanceProtected(params.protectedUrKeys, {
        titleName: params.titleName,
        serial: params.serial,
        instanceId: params.instanceId,
      })
    ) {
      throw new Error(
        `UR 编号「${params.titleName} #${params.serial || params.instanceId}」已开启保护，禁止出售`,
      );
    }

    const fields: Array<[string, string]> = [
      ['title_id', String(params.titleId)],
      ['quantity', String(params.quantity)],
      ['unit_price', String(params.unitPrice)],
      ['duration_hours', String(params.durationHours)],
    ];
    if (params.instanceId) {
      fields.push(['instance_id', params.instanceId]);
    }
    return this.client.postForm('/gacha_market_publish', fields, {
      controller,
      csrfFallbackPath: '/gacha_market_mine',
      module: 'gacha-market',
      actionLabel: `上架「${params.titleName}」×${params.quantity} @ ${params.unitPrice} 积分 (${params.durationHours}h)`,
    });
  }

  async cancelListing(
    params: { listingId: string; returnPage?: string; titleName?: string },
    controller?: TaskController,
  ): Promise<AjaxResponse> {
    const fields: Array<[string, string]> = [
      ['listing_id', params.listingId],
      ['return_p', params.returnPage || '1'],
    ];
    return this.client.postForm('/gacha_market_cancel', fields, {
      controller,
      csrfFallbackPath: '/gacha_market_mine',
      module: 'gacha-market',
      actionLabel: `撤回挂单 #${params.listingId}${params.titleName ? `（${params.titleName}）` : ''}`,
    });
  }

  async equipTitle(
    params: {
      item: ProfileTitleItem;
      instanceId?: string;
      serial?: string;
      extraFields?: Array<[string, string]>;
    },
    controller?: TaskController,
  ): Promise<AjaxResponse> {
    const form = params.item.equipForm;
    if (!form) {
      throw new Error(`未在站内背包页面检测到「${params.item.name}」的佩戴表单，请先点击「同步背包」重试`);
    }
    const fields: Array<[string, string]> = form.fields.map(([k, v]) => [k, v]);
    if (params.instanceId) {
      const targetKey = form.instanceField || 'instance_id';
      const idx = fields.findIndex(([k]) => k === targetKey);
      if (idx >= 0) fields[idx] = [targetKey, params.instanceId];
      else fields.push([targetKey, params.instanceId]);
    }
    if (params.extraFields) {
      for (const [k, v] of params.extraFields) {
        const idx = fields.findIndex(([fk]) => fk === k);
        if (idx >= 0) fields[idx] = [k, v];
        else fields.push([k, v]);
      }
    }
    const serialTag = params.serial ? ` #${params.serial.replace(/^#/, '')}` : '';
    return this.client.postForm(form.action, fields, {
      controller,
      csrfFallbackPath: '/gacha_profile',
      module: 'gacha-profile',
      actionLabel: `佩戴称号「${params.item.name}${serialTag}」`,
    });
  }

  async unequipTitle(
    params: {
      item: ProfileTitleItem;
      serial?: string;
      extraFields?: Array<[string, string]>;
    },
    controller?: TaskController,
  ): Promise<AjaxResponse> {
    const form = params.item.unequipForm;
    if (!form) {
      throw new Error(`未在站内背包页面检测到「${params.item.name}」的卸下表单，请先点击「同步背包」重试`);
    }
    const fields: Array<[string, string]> = form.fields.map(([k, v]): [string, string] => [k, v]);
    if (params.extraFields) {
      for (const [k, v] of params.extraFields) {
        const idx = fields.findIndex(([fk]) => fk === k);
        if (idx >= 0) fields[idx] = [k, v];
        else fields.push([k, v]);
      }
    }
    const serialTag = params.serial ? ` #${params.serial.replace(/^#/, '')}` : '';
    return this.client.postForm(form.action, fields, {
      controller,
      csrfFallbackPath: '/gacha_profile',
      module: 'gacha-profile',
      actionLabel: `卸下称号「${params.item.name}${serialTag}」`,
    });
  }

  async submitProfileForm(
    action: string,
    fields: Array<[string, string]>,
    actionLabel: string,
    controller?: TaskController,
  ): Promise<AjaxResponse> {
    return this.client.postForm(action, fields, {
      controller,
      csrfFallbackPath: '/gacha_profile',
      module: 'gacha-profile',
      actionLabel,
    });
  }

  async buyListing(
    params: {
      listingId: string;
      quantity: number;
      titleName: string;
      unitPrice: number;
      returnQ?: string;
      returnRarity?: Rarity | '';
      returnSort?: 'latest' | 'price_asc' | 'price_desc';
      returnP?: string;
    },
    controller?: TaskController,
  ): Promise<AjaxResponse> {
    const fields: Array<[string, string]> = [
      ['listing_id', params.listingId],
      ['quantity', String(params.quantity)],
      ['return_q', params.returnQ ?? params.titleName],
      ['return_rarity', params.returnRarity ?? 'ssr'],
      ['return_sort', params.returnSort ?? 'price_asc'],
      ['return_p', params.returnP ?? '1'],
    ];
    return this.client.postForm('/gacha_market_buy', fields, {
      controller,
      csrfFallbackPath: '/gacha_market',
      module: 'gacha-auto',
      actionLabel: `抄底买入「${params.titleName}」×${params.quantity} @ ${params.unitPrice}（挂单 #${params.listingId}）`,
    });
  }
}
