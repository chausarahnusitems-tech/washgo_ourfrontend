// =============================================================================
// SHOP SERVICE MENUS  ·  BẢNG GIÁ DỊCH VỤ CỦA CỬA HÀNG
// =============================================================================
// A richer service menu for the new booking page (BookingScreenV2): tabs
// (Wash & care / Repair / Products), Car / Motorbike, car-size prices,
// car-origin prices for repairs, a "Best value" row, price ranges, "Ask shop"
// items and products (e.g. engine oils).
//
// Prices are in THOUSANDS of VND (65 = 65.000₫). Per item, use ONE of:
//   p: [a, b, c]   one price per size of the section's vehicle (0 = Free)
//   o: [eu, asia]  one price per car origin (repairs)
//   r: [lo, hi]    a price range — the wallet is charged the lower price
//   f: n           one fixed price
//   ask: true      price set by the shop ("Ask shop")
//
// Every concrete price (item + size / origin) is its own bookable service in the
// database (shop_custom_services), found BY NAME: "Rửa xe · 5-seater",
// "Thay nhớt, kiểm tra & reset oil light · Asian", or just the Vietnamese name for
// fixed / range / ask items (see menuServices for the exact names). The price
// shown and charged is the database price; the numbers below are the defaults
// used for the demo and to create those services. The menu only shows for a shop
// that has ALL of them, so it never offers something it can't book.
// =============================================================================

const TDRIVE = {
  match: "T-Drive",
  source: "Prices from T-Drive's in-store price boards (photographed 11/2026).",
  vehicles: {
    car: { label: "Car", sizes: ["4-seater", "5-seater", "7-seater / pickup"], defaultSize: 1 },
    bike: { label: "Motorbike", sizes: ["Underbone", "Scooter", "Motorcycle"], defaultSize: 1 }
  },
  origins: ["European / American", "Asian"],
  tabs: [
    {
      id: "wash",
      label: "Wash & care",
      sections: [
        {
          title: "Basic services",
          vehicle: "car",
          items: [
            { id: "rx", vn: "Rửa xe", en: "Exterior wash", p: [65, 75, 85], cat: "wash" },
            { id: "hb", vn: "Hút bụi", en: "Vacuum", p: [30, 35, 40] },
            { id: "ln", vn: "Lau nội thất", en: "Interior wipe-down", p: [30, 35, 40] },
            { id: "bl", vn: "Bảo dưỡng lốp", en: "Tyre care", p: [0, 0, 0] },
            { id: "cb", vn: "Combo trọn gói", en: "Rửa xe, Hút bụi, Lau nội thất, Bảo dưỡng lốp", p: [140, 170, 200], best: true, cat: "wash" },
            { id: "xg", vn: "Xịt gầm", en: "Underbody spray", p: [25, 35, 45] }
          ]
        },
        {
          title: "Other car services",
          vehicle: "car",
          items: [
            { id: "km", vn: "Khử mùi nội thất", en: "Interior deodorising", p: [25, 25, 25] },
            { id: "wx", vn: "Wax bóng xe nhanh", en: "Quick wax & shine", p: [130, 150, 160] },
            { id: "tn", vn: "Tẩy nhựa đường", en: "Tar removal", r: [250, 350] },
            { id: "rk", vn: "Rửa khoang máy", en: "Engine bay cleaning", f: 800 },
            { id: "tb", vn: "Tẩy bụi sơn", en: "Paint decontamination", r: [300, 500] },
            { id: "dn", vn: "Dưỡng nhựa ngoài", en: "Exterior trim dressing", p: [130, 150, 170] },
            { id: "dt", vn: "Dưỡng nội thất", en: "Interior conditioning", p: [250, 300, 350] },
            { id: "cr", vn: "Làm sạch chrome", en: "Chrome cleaning", f: 150 },
            { id: "kk", vn: "Khử khuẩn, khử nấm", en: "Disinfection & anti-mould", f: 320 }
          ]
        },
        {
          title: "Motorbike wash",
          vehicle: "bike",
          items: [{ id: "bw", vn: "Rửa xe máy", en: "Motorbike wash", p: [25, 30, 50], cat: "wash" }]
        }
      ]
    },
    {
      id: "repair",
      label: "Repair",
      carOnly: true,
      note: "Prices from the shop's \"Giá dịch vụ\" board. Ask T-Drive about parts and oil.",
      sections: [
        {
          title: "Repair & maintenance · labour price",
          vehicle: "car",
          items: [
            { id: "tn1", vn: "Thay nhớt, kiểm tra & reset oil light", en: "Oil change", o: [300, 200] },
            { id: "bp", vn: "Bảo dưỡng phanh", en: "Brake service", o: [600, 400] },
            { id: "nlm", vn: "Thay nước làm mát", en: "Coolant change", o: [500, 350] },
            { id: "hs", vn: "Thay nhớt hộp số, vệ sinh cate", en: "Gearbox oil + pan clean", o: [700, 500] },
            { id: "hg", vn: "Vệ sinh họng ga", en: "Throttle body clean", o: [350, 300] },
            { id: "bg", vn: "Vệ sinh bugi (1 cái)", en: "Spark plug clean, each", o: [75, 40] },
            { id: "kp", vn: "Vệ sinh kim phun gián tiếp", en: "Port injector clean", o: [250, 150] },
            { id: "ch4", vn: "Vệ sinh cổ hút, chân supap – máy xăng 4 máy", en: "Intake & valve clean, 4-cyl", o: [2500, 2000] },
            { id: "ch6", vn: "Vệ sinh cổ hút, chân supap – máy xăng 6 máy", en: "Intake & valve clean, 6-cyl", o: [4000, 3000] },
            { id: "lx", vn: "Thay lọc xăng trong thùng xăng", en: "In-tank fuel filter", o: [600, 400] },
            { id: "mp", vn: "Thay má phanh", en: "Brake pads", o: [500, 300] },
            { id: "dp", vn: "Thay dầu phanh", en: "Brake fluid change", o: [500, 300] },
            { id: "tl", vn: "Thay dầu trợ lực lái", en: "Power steering fluid", o: [300, 200] }
          ]
        }
      ]
    },
    {
      id: "prod",
      label: "Products",
      products: {
        title: "Repair products · oils T-Drive uses",
        // Picking a product adds this service (car only) and notes the product.
        addsService: "tn1",
        note: "Your pick is added to the booking note; T-Drive quotes the price when confirming.",
        items: [
          { name: "Mobil 1 Extended Performance", kind: "Engine oil", color: "#1d4ed8", img: "https://i5.walmartimages.com/seo/Mobil-1-Extended-Performance-Full-Synthetic-Motor-Oil-5W-30-5-Quart_22933a32-cca3-49c5-a1e1-7bc372156f65.4b1e109340f9885a834674baa7470ce6.jpeg?odnHeight=768&odnWidth=768&odnBg=FFFFFF" },
          { name: "Mobil 1 European Car Formula", kind: "Engine oil", color: "#1d4ed8", img: "https://www.okpetroleummarketplace.com/mm5/graphics/00000001/1/MOBIL-112628-1_960x960.png" },
          { name: "Mobil 1 Super", kind: "Engine oil", color: "#1d4ed8", img: "https://i5.walmartimages.com/seo/Mobil-Super-Synthetic-Blend-Motor-Oil-10W-40-1-Quart_82a379bd-7b33-48db-8fb5-0c3dad0d6f31.f40ddf48dcae01ae468d843d59ab0771.jpeg?odnHeight=768&odnWidth=768&odnBg=FFFFFF" },
          { name: "Mobil 1 Truck", kind: "Engine oil", color: "#1d4ed8", img: "https://i5.walmartimages.com/seo/Mobil-1-Truck-SUV-Full-Synthetic-Motor-Oil-5W-30-1-Quart_9a7aa5ba-ac9f-4ee6-b9c5-5f50d221a7db.e396b93eb030f2b911bfc4ef2a804825.jpeg?odnHeight=768&odnWidth=768&odnBg=FFFFFF" },
          { name: "Total Quartz 5000", kind: "Engine oil", color: "#c0262d", img: "https://dxm.content-center.totalenergies.com/api/wedia/dam/transform/xysh7dg731ta7dne53mijnku4w/2022_pck_total_quartz_5000.webp?option=default&outputWidth=480&outputHeight=480" },
          { name: "Castrol Edge", kind: "Engine oil", color: "#15803d", img: "https://www.castrol.com/content/dam/castrol/country-sites-new/en_au/australia/home/images/products/edge-5w-30-a3-b4-5l.png" },
          { name: "Castrol DOT 4", kind: "Brake fluid", color: "#15803d", img: "https://www.silmid.com/Images/Product/Default/large/p0200004-castrol-brake-fluid-dot-4-1lt-bottle.png" },
          { name: "Pennzoil Platinum", kind: "Engine oil", color: "#b8860b", img: "https://www.pennzoil.com/en_us/products/full-synthetic-motor-oils/pennzoil-platinum/_jcr_content/root/main/section/simple_copy/simple/simple/gallery/standalone_asset_cop.shellimg.jpeg/1751401935896/cs20063-pz-productpg-plat-5qt-2000x2000.jpeg?imdensity=1&imwidth=301&impolicy=amidala-image-1x1" },
          { name: "BMW M TwinPower Turbo", kind: "Engine oil", color: "#1e3a8a", img: "https://assets.ecstuning.com/product_library/1952480_x800.jpg" },
          { name: "Motul 300V", kind: "Engine oil", color: "#a61b1b", img: "https://azupim01.motul.com/media/motulData/IM/bigweb/Motul_104118_300V%20FL%20ROAD%20RACING%2010W40%2012X1L_png.png" },
          { name: "Torco SR-1", kind: "Engine oil", color: "#334155", img: "https://torcousa.com/cdn/shop/products/torco-sr-1-0w20-motor-oil_f7bbb9a3-a1f6-4124-89fc-be4bc86fa55e_1200x.png?v=1651537331" },
          { name: "Torco SX-8", kind: "Engine oil", color: "#334155", img: "https://torcousa.com/cdn/shop/products/torco-sx-8-motor-oil_1200x.png?v=1651259217" }
        ],
        empty: [
          { title: "Wash products", text: "T-Drive has not published wash products yet." },
          { title: "Accessories & decor", text: "T-Drive has not published accessories yet." }
        ]
      }
    }
  ]
};

export const SHOP_MENUS = [TDRIVE];

// ---- helpers (no need to edit below) ---------------------------------------

const normalize = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const k = (n) => n * 1000;

/** The configured menu for a shop (matched by id or name), or null. */
export function menuConfigFor(shop) {
  if (!shop) return null;
  const id = normalize(shop.id);
  const name = normalize(shop.name);
  return (
    SHOP_MENUS.find((m) => {
      const key = normalize(m.match);
      return key && (key === id || name.includes(key));
    }) ?? null
  );
}

/** Every item of a menu with its section's vehicle attached. */
export function menuItems(menu) {
  return menu.tabs.flatMap((tab) =>
    (tab.sections ?? []).flatMap((sec) => sec.items.map((item) => ({ ...item, vehicle: sec.vehicle, tab: tab.id })))
  );
}

/**
 * The bookable service id for an item at the current selection:
 * size-priced → "rx.car1", origin-priced → "tn1.o0", otherwise the item id.
 */
export function variantId(item, sel) {
  if (item.p) return `${item.id}.${item.vehicle}${sel.size[item.vehicle]}`;
  if (item.o) return `${item.id}.o${sel.origin}`;
  return item.id;
}

/**
 * Price info for an item at the current selection, in VND. With a resolved
 * menu (from shopMenu) the database price is used; a range keeps its upper bound.
 */
export function itemPrice(item, sel, menu) {
  if (item.ask) return { lo: 0, hi: 0, ask: true };
  const db = menu?.prices?.[variantId(item, sel)];
  if (item.r) return { lo: db ?? k(item.r[0]), hi: Math.max(db ?? 0, k(item.r[1])) };
  if (db != null) return { lo: db, hi: db };
  if (item.f != null) return { lo: k(item.f), hi: k(item.f) };
  const v = item.p ? item.p[sel.size[item.vehicle]] : item.o[sel.origin];
  return { lo: k(v), hi: k(v) };
}

/**
 * All concrete, bookable services of a menu — one per item and size / origin.
 * Shape matches a shop's customServices: { id, name, price, range?, ask? }.
 */
export function menuServices(menu) {
  const out = [];
  for (const item of menuItems(menu)) {
    const base = { vn: item.vn, en: item.en, menuItem: item.id };
    if (item.p) {
      menu.vehicles[item.vehicle].sizes.forEach((size, i) =>
        out.push({ ...base, id: `${item.id}.${item.vehicle}${i}`, name: `${item.vn} · ${size}`, price: k(item.p[i]) })
      );
    } else if (item.o) {
      menu.origins.forEach((origin, i) =>
        out.push({ ...base, id: `${item.id}.o${i}`, name: `${item.vn} · ${origin}`, price: k(item.o[i]) })
      );
    } else if (item.r) {
      out.push({ ...base, id: item.id, name: item.vn, price: k(item.r[0]), range: [k(item.r[0]), k(item.r[1])] });
    } else if (item.ask) {
      out.push({ ...base, id: item.id, name: item.vn, price: 0, ask: true });
    } else {
      out.push({ ...base, id: item.id, name: item.vn, price: k(item.f) });
    }
  }
  return out;
}

const nameKey = (s) => String(s ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();

/**
 * The menu to show for a shop, or null. Each concrete service of the menu is
 * matched by name to one of the shop's own services (customServices); the menu
 * is only returned when ALL of them exist, so every selection can be booked.
 * The result adds:
 *   ids[key]    → the shop service id to book   (key = variantId, e.g. "rx.car1")
 *   prices[key] → its price in VND (what is charged)
 *   meta[id]    → { item, range?, ask? } for a shop service id
 */
export function shopMenu(shop) {
  const menu = menuConfigFor(shop);
  if (!menu) return null;
  const rows = new Map((shop.customServices ?? []).map((c) => [nameKey(c.name), c]));
  const ids = {};
  const prices = {};
  const meta = {};
  for (const v of menuServices(menu)) {
    const row = rows.get(nameKey(v.name));
    if (!row) return null;
    ids[v.id] = row.id;
    prices[v.id] = row.price;
    meta[row.id] = {
      item: v.menuItem,
      ...(v.range ? { range: [row.price, Math.max(row.price, v.range[1])] } : {}),
      ...(v.ask ? { ask: true } : {})
    };
  }
  return { ...menu, ids, prices, meta };
}
