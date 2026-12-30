import { describe, expect, it } from 'vitest';
import {
  parseForgeCenterPage,
  parseGachaCatalog,
  parseMarketMinePage,
  parseMarketOrdersPage,
  parseMarketPage,
  parseModalConfirmForm,
  parsePointsBalance,
  parseProfilePage,
  parsePullResultFromHtml,
  parseRecycleCenterPage,
} from '../src/modules/gacha/parsers';

function makeDoc(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

describe('gacha HTML parsers (verified against linux.sb DOM)', () => {
  it('parses points balance from header stat and sub-stats without mistaking non-points stats', () => {
    const doc1 = makeDoc(`
      <div class="gacha-center-header">
        <span class="gacha-center-stat">积分 1,238</span>
      </div>
    `);
    expect(parsePointsBalance(doc1)).toBe(1238);

    const doc2 = makeDoc(`
      <span class="gacha-center-stat">14 种称号</span>
      <div class="gacha-sub-stats">积分：<strong>4,560</strong><span>｜</span>称号：<strong>14</strong> / 23</div>
    `);
    expect(parsePointsBalance(doc2)).toBe(4560);

    const doc3 = makeDoc(`<span class="gacha-center-stat">回收价 222 积分/个</span>`);
    expect(parsePointsBalance(doc3)).toBeNull();
  });

  it('parses gacha catalog on /gacha', () => {
    const doc = makeDoc(`
      <div class="gacha-all-titles">
        <div class="gacha-all-grid">
          <div class="gacha-all-item">
            <span class="gacha-title-badge gacha-title-n">
              <span class="gacha-title-icon">🐣</span>
              <span class="gacha-title-name">萌新</span>
              <span class="gacha-title-rarity">N</span>
            </span>
          </div>
          <div class="gacha-all-item">
            <span class="gacha-title-badge gacha-title-ssr">
              <span class="gacha-title-icon">💎</span>
              <span class="gacha-title-name">氪金大佬</span>
              <span class="gacha-title-rarity">SSR</span>
            </span>
          </div>
        </div>
      </div>
    `);
    const catalog = parseGachaCatalog(doc);
    expect(catalog).toEqual([
      { icon: '🐣', name: '萌新', rarity: 'n', serial: undefined },
      { icon: '💎', name: '氪金大佬', rarity: 'ssr', serial: undefined },
    ]);
  });

  it('parses /gacha_profile including equipped locked UR serial badges and normal SSR gift IDs', () => {
    const doc = makeDoc(`
      <div class="gacha-profile-item is-equipped">
        <div class="gacha-profile-badge">
          <span class="gacha-title-badge gacha-title-ur">
            <span class="gacha-title-icon">🎲</span>
            <span class="gacha-title-name">非必要不抽奖</span>
            <span class="gacha-title-rarity">720</span>
          </span>
        </div>
        <div class="gacha-profile-info">
          <div class="gacha-profile-desc">人生来就有参与抽奖的自由！</div>
          <div class="gacha-profile-meta">
            <span>2026-12-21 获得</span>
            <span class="gacha-status-tag gacha-status-permanent">× 2</span>
            <span class="gacha-status-tag gacha-status-permanent">已锁定</span>
          </div>
          <select name="instance_id">
            <option value="1317" selected>#720</option>
            <option value="1318">#062</option>
          </select>
        </div>
      </div>
      <div class="gacha-profile-item">
        <div class="gacha-profile-badge">
          <span class="gacha-title-badge gacha-title-ssr">
            <span class="gacha-title-icon">💋</span>
            <span class="gacha-title-name">全站偶像</span>
            <span class="gacha-title-rarity">SSR</span>
          </span>
        </div>
        <div class="gacha-profile-info">
          <div class="gacha-profile-desc">万众瞩目的焦点</div>
          <div class="gacha-profile-meta">
            <span>2026-12-21 获得</span>
            <span class="gacha-status-tag gacha-status-permanent">× 139</span>
          </div>
        </div>
        <button type="button" class="gacha-gift-btn"
          onclick='gachaGiftModalOpen({"id":19,"name":"全站偶像","rarity":"ssr","instances":[],"quantity":139})'>赠送</button>
      </div>
    `);
    const parsed = parseProfilePage(doc);
    expect(parsed.items).toHaveLength(2);
    expect(parsed.items[0]).toMatchObject({
      name: '非必要不抽奖',
      rarity: 'ur',
      serial: '720',
      count: 2,
      equipped: true,
      locked: true,
      instances: [
        { id: '1317', serial: '720' },
        { id: '1318', serial: '062' },
      ],
    });
    expect(parsed.items[1]).toMatchObject({
      titleId: 19,
      name: '全站偶像',
      rarity: 'ssr',
      count: 139,
      equipped: false,
      locked: false,
    });
  });

  it('extracts equip & unequip forms and UR instance selector from /gacha_profile', () => {
    const doc = makeDoc(`
      <div class="gacha-profile-item is-equipped">
        <div class="gacha-profile-badge">
          <span class="gacha-title-badge gacha-title-ur">
            <span class="gacha-title-icon">🎲</span>
            <span class="gacha-title-name">非必要不抽奖</span>
            <span class="gacha-title-rarity">720</span>
          </span>
        </div>
        <select name="instance_id" form="gachaUrEquip24">
          <option value="1317" selected>#720</option>
          <option value="1318">#062</option>
        </select>
        <form id="gachaUrEquip24" method="post" action="/gacha_equip">
          <input type="hidden" name="_csrf" value="secret">
          <input type="hidden" name="title_id" value="24">
          <button type="submit" class="gacha-equip-btn">佩戴</button>
        </form>
        <form method="post" action="/gacha_unequip">
          <input type="hidden" name="_csrf" value="secret">
          <button type="submit">卸下</button>
        </form>
        <form method="post" action="/gacha_title_lock">
          <input type="hidden" name="inventory_id" value="1171554">
          <input type="hidden" name="locked" value="0">
          <button type="submit" class="gacha-unequip-btn">解锁</button>
        </form>
      </div>
      <div class="gacha-profile-item">
        <div class="gacha-profile-badge">
          <span class="gacha-title-badge gacha-title-ssr">
            <span class="gacha-title-icon">💰</span>
            <span class="gacha-title-name">富可敌国</span>
            <span class="gacha-title-rarity">SSR</span>
          </span>
        </div>
        <form method="post" action="/gacha_equip">
          <input type="hidden" name="title_id" value="21">
          <button type="submit">佩戴</button>
        </form>
      </div>
    `);

    const parsed = parseProfilePage(doc);
    expect(parsed.items).toHaveLength(2);
    expect(parsed.items[0].equippedInstanceId).toBe('1317');
    expect(parsed.items[0].equipForm).toEqual({
      action: '/gacha_equip',
      fields: [
        ['instance_id', '1317'],
        ['title_id', '24'],
      ],
      instanceField: 'instance_id',
    });
    expect(parsed.items[0].unequipForm).toEqual({
      action: '/gacha_unequip',
      fields: [],
      instanceField: undefined,
    });
    expect(parsed.items[1].equipForm).toEqual({
      action: '/gacha_equip',
      fields: [['title_id', '21']],
      instanceField: undefined,
    });
    expect(parsed.items[1].unequipForm).toBeUndefined();

    const confirmModal = parseModalConfirmForm(`
      <div>当前正在佩戴聚宝盆/专属称号，切换后将中断当前权益，确认继续？</div>
      <form method="post" action="/gacha_equip">
        <input type="hidden" name="_csrf" value="abc">
        <input type="hidden" name="title_id" value="24">
        <input type="hidden" name="instance_id" value="1002">
        <input type="hidden" name="jubaopen_confirm" value="1">
        <button type="submit">确认切换</button>
      </form>
    `);
    expect(confirmModal).toEqual({
      action: '/gacha_equip',
      fields: [
        ['title_id', '24'],
        ['instance_id', '1002'],
        ['jubaopen_confirm', '1'],
      ],
      text: '当前正在佩戴聚宝盆/专属称号，切换后将中断当前权益，确认继续？',
    });
  });

  it('parses /gacha_forge_center material cards and live form source_rarity values', () => {
    const doc = makeDoc(`
      <form id="gachaForgen" method="post" action="/gacha_forge">
        <input type="hidden" name="source_rarity" value="n">
      </form>
      <form id="gachaForgesr" method="post" action="/gacha_forge">
        <input type="hidden" name="source_rarity" value="sr">
      </form>
      <article class="gacha-operation-card">
        <div>
          <span class="gacha-title-badge gacha-title-sr">
            <span class="gacha-title-icon">👻</span>
            <span class="gacha-title-name">键盘侠</span>
            <span class="gacha-title-rarity">SR</span>
          </span>
          <p>吐槽力度拉满</p>
        </div>
        <span>拥有 12 个 · 可熔炼 11 个</span>
        <label class="gacha-forge-select">
          <input type="checkbox" name="material_title_ids[]" value="13" form="gachaForgesr"
                 data-gacha-forge-rarity="sr" data-gacha-forge-quantity="11">
          <input type="number" name="material_quantities[13]" value="11" min="1" max="11">
        </label>
      </article>
    `);
    const parsed = parseForgeCenterPage(doc);
    expect(parsed.sourceRarityValues).toEqual({ n: 'n', r: 'r', sr: 'sr' });
    expect(parsed.items).toEqual([
      {
        titleId: 13,
        checkboxValue: '13',
        name: '键盘侠',
        icon: '👻',
        rarity: 'sr',
        owned: 12,
        available: 11,
        desc: '吐槽力度拉满',
      },
    ]);
  });

  it('parses /gacha_recycle_center today price and SSR cards', () => {
    const doc = makeDoc(`
      <span class="gacha-center-stat">回收价 222 积分/个</span>
      <button type="submit" class="gacha-recycle-btn" data-gacha-recycle-price="222">回收所选 SSR</button>
      <article class="gacha-operation-card">
        <div>
          <span class="gacha-title-badge gacha-title-ssr">
            <span class="gacha-title-icon">💋</span>
            <span class="gacha-title-name">全站偶像</span>
            <span class="gacha-title-rarity">SSR</span>
          </span>
          <p>万众瞩目的焦点</p>
        </div>
        <span>拥有 139 个 · 可回收 138 个</span>
        <label class="gacha-recycle-select">
          <input type="checkbox" name="recycle_title_ids[]" value="19" data-gacha-recycle-quantity="138">
          <input type="number" name="recycle_quantities[19]" value="138" min="1" max="138">
        </label>
      </article>
    `);
    const parsed = parseRecycleCenterPage(doc);
    expect(parsed.todayPrice).toBe(222);
    expect(parsed.items).toEqual([
      {
        titleId: 19,
        checkboxValue: '19',
        name: '全站偶像',
        icon: '💋',
        rarity: 'ssr',
        owned: 139,
        available: 138,
        desc: '万众瞩目的焦点',
      },
    ]);
  });

  it('parses /gacha_market cards including own-listing marker and pagination', () => {
    const doc = makeDoc(`
      <span class="gacha-center-stat">积分 2,500</span>
      <div class="gacha-market-head"><h2>在售列表</h2><span>共 194 条 · 当前 1-24</span></div>
      <div class="gacha-market-grid">
        <article class="gacha-market-card">
          <div class="gacha-market-title">
            <span class="gacha-title-badge gacha-title-ssr">
              <span class="gacha-title-icon">💎</span>
              <span class="gacha-title-name">氪金大佬</span>
              <span class="gacha-title-rarity">SSR</span>
            </span>
          </div>
          <div class="gacha-market-meta">
            <span>单价 <strong>1,000</strong> 积分</span>
            <span>剩余 <strong>2</strong> 个</span>
            <span>剩余时间 <strong>3 天</strong></span>
          </div>
          <form class="gacha-market-buy" method="post" action="/gacha_market_buy" data-gacha-market-price="1000">
            <input type="hidden" name="listing_id" value="9988">
          </form>
        </article>
        <article class="gacha-market-card">
          <div class="gacha-market-title">
            <span class="gacha-title-badge gacha-title-ssr">
              <span class="gacha-title-icon">💰</span>
              <span class="gacha-title-name">富可敌国</span>
              <span class="gacha-title-rarity">SSR</span>
            </span>
          </div>
          <div class="gacha-market-meta">
            <span>单价 <strong>3,750</strong> 积分</span>
            <span>剩余 <strong>13</strong> 个</span>
            <span>剩余时间 <strong>24 小时</strong></span>
          </div>
          <div class="gacha-market-own">我的发布</div>
        </article>
      </div>
      <ul>
        <li class="active"><a href="/gacha_market?p=1">1</a></li>
        <li><a href="/gacha_market?p=9">9</a></li>
      </ul>
    `);
    const parsed = parseMarketPage(doc);
    expect(parsed.balance).toBe(2500);
    expect(parsed.totalCount).toBe(194);
    expect(parsed.totalPages).toBe(9);
    expect(parsed.listings).toHaveLength(2);
    expect(parsed.listings[0]).toMatchObject({
      listingId: '9988',
      name: '氪金大佬',
      rarity: 'ssr',
      unitPrice: 1000,
      remaining: 2,
      isOwn: false,
    });
    expect(parsed.listings[1]).toMatchObject({
      name: '富可敌国',
      unitPrice: 3750,
      remaining: 13,
      isOwn: true,
    });
  });

  it('parses /gacha_market_mine publishable options and separates active vs cancelled listings', () => {
    const doc = makeDoc(`
      <span class="gacha-center-stat">积分 1,238</span>
      <div class="gacha-section-head"><h2>我的交易</h2><span>共 443 条</span></div>
      <form class="gacha-market-publish" method="post" action="/gacha_market_publish">
        <select name="title_id">
          <option value="" selected disabled>请选择称号</option>
          <option value="19" data-title="全站偶像" data-rarity="ssr" data-instances="[]">💋 全站偶像（可出售 139）</option>
          <option value="24" data-title="非必要不抽奖" data-rarity="ur" data-instances='[{"id":1317,"serial":"#720"}]'>🎲 非必要不抽奖（可出售 1）</option>
        </select>
      </form>
      <div class="gacha-market-row">
        <div>
          <span class="gacha-title-badge gacha-title-ssr">
            <span class="gacha-title-icon">💰</span>
            <span class="gacha-title-name">富可敌国</span>
            <span class="gacha-title-rarity">SSR</span>
          </span>
          <small>#28136 · 2026-12-21 13:53</small>
        </div>
        <div>单价 3,750<small>已售 2 / 13</small></div>
        <strong>在售</strong>
        <form method="post" action="/gacha_market_cancel">
          <input type="hidden" name="listing_id" value="28136">
          <input type="hidden" name="return_p" value="1">
        </form>
      </div>
      <div class="gacha-market-row">
        <div>
          <span class="gacha-title-badge gacha-title-ssr">
            <span class="gacha-title-icon">👑</span>
            <span class="gacha-title-name">管理员之友</span>
            <span class="gacha-title-rarity">SSR</span>
          </span>
          <small>#28134 · 2026-12-21 13:46</small>
        </div>
        <div>单价 1,000<small>已售 0 / 8</small></div>
        <strong>已撤回</strong>
      </div>
      <ul>
        <li class="active"><a href="/gacha_market_mine?p=1">1</a></li>
        <li><a href="/gacha_market_mine?p=15">15</a></li>
      </ul>
    `);
    const parsed = parseMarketMinePage(doc);
    expect(parsed.balance).toBe(1238);
    expect(parsed.totalListingsCount).toBe(443);
    expect(parsed.totalPages).toBe(15);
    expect(parsed.publishable).toHaveLength(2);
    expect(parsed.publishable[0]).toMatchObject({
      titleId: 19,
      name: '全站偶像',
      icon: '💋',
      rarity: 'ssr',
      sellable: 139,
    });
    expect(parsed.publishable[1]).toMatchObject({
      titleId: 24,
      rarity: 'ur',
      instances: [{ id: '1317', serial: '#720' }],
    });
    expect(parsed.myListings).toHaveLength(2);
    expect(parsed.myListings[0]).toMatchObject({
      listingId: '28136',
      name: '富可敌国',
      unitPrice: 3750,
      sold: 2,
      total: 13,
      remaining: 11,
      status: '在售',
      isActive: true,
    });
    expect(parsed.myListings[1]).toMatchObject({
      name: '管理员之友',
      status: '已撤回',
      isActive: false,
      remaining: 0,
    });
  });

  it('parses /gacha_market_orders sell and buy orders with derived unit price, total, tax, and pagination', () => {
    const doc = makeDoc(`
      <span class="gacha-center-stat">积分 61,442</span>
      <div><h2>交易流水</h2><span>共 400 条 · 交易双方匿名</span></div>
      <div class="gacha-market-list">
        <div class="gacha-market-row">
          <div>
            <span class="gacha-title-badge gacha-title-ssr">
              <span class="gacha-title-icon">🐉</span>
              <span class="gacha-title-name">传说之龙</span>
              <span class="gacha-title-rarity">SSR</span>
            </span>
            <small>订单 #24154 · 2026-12-21 16:40</small>
          </div>
          <div>
            卖出 62 个
            <small>实付 19778 · 扣税 594 · 卖家到账 19184 积分</small>
          </div>
          <strong class="gacha-market-income">+19,184 积分</strong>
        </div>
        <div class="gacha-market-row">
          <div>
            <span class="gacha-title-badge gacha-title-ssr">
              <span class="gacha-title-icon">💎</span>
              <span class="gacha-title-name">氪金大佬</span>
              <span class="gacha-title-rarity">SSR</span>
            </span>
            <small>订单 #24126 · 2026-12-21 14:47</small>
          </div>
          <div>
            买入 62 个
            <small>实付 13640 · 扣税 409 · 卖家到账 13231 积分</small>
          </div>
          <strong class="gacha-market-cost">-13,640 积分</strong>
        </div>
      </div>
      <ul>
        <li class="active"><a href="/gacha_market_orders?p=1">1</a></li>
        <li><a href="/gacha_market_orders?p=14">14</a></li>
      </ul>
    `);
    const parsed = parseMarketOrdersPage(doc);
    expect(parsed.balance).toBe(61442);
    expect(parsed.totalCount).toBe(400);
    expect(parsed.currentPage).toBe(1);
    expect(parsed.totalPages).toBe(14);
    expect(parsed.orders).toHaveLength(2);
    expect(parsed.orders[0]).toMatchObject({
      orderId: '24154',
      createdAt: '2026-12-21 16:40',
      name: '传说之龙',
      rarity: 'ssr',
      side: 'sell',
      quantity: 62,
      unitPrice: 319,
      totalPrice: 19778,
      tax: 594,
      sellerNet: 19184,
      balanceDelta: 19184,
    });
    expect(parsed.orders[1]).toMatchObject({
      orderId: '24126',
      name: '氪金大佬',
      side: 'buy',
      quantity: 62,
      unitPrice: 220,
      totalPrice: 13640,
      tax: 409,
      sellerNet: 13231,
      balanceDelta: -13640,
    });
  });

  it('parses pull results while ignoring static catalog and supports ×N multipliers', () => {
    const html = `
      <div class="gacha-all-titles">
        <span class="gacha-title-badge gacha-title-ssr">
          <span class="gacha-title-icon">👑</span>
          <span class="gacha-title-name">管理员之友</span>
          <span class="gacha-title-rarity">SSR</span>
        </span>
      </div>
      <div class="gacha-pull-result">
        <div class="item">
          <span class="gacha-title-badge gacha-title-n">
            <span class="gacha-title-icon">🐣</span>
            <span class="gacha-title-name">萌新</span>
            <span class="gacha-title-rarity">N</span>
          </span>
          <span>× 98</span>
        </div>
        <div class="item">
          <span class="gacha-title-badge gacha-title-ssr">
            <span class="gacha-title-icon">🍀</span>
            <span class="gacha-title-name">欧皇</span>
            <span class="gacha-title-rarity">SSR</span>
          </span>
          <span>× 2</span>
        </div>
      </div>
    `;
    const parsed = parsePullResultFromHtml(html);
    expect(parsed).toEqual([
      { icon: '🐣', name: '萌新', rarity: 'n', serial: undefined, count: 98 },
      { icon: '🍀', name: '欧皇', rarity: 'ssr', serial: undefined, count: 2 },
    ]);
  });
});
