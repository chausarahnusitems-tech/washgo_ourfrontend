// =============================================================================
// SHOP SPECIAL OFFERS  ·  ƯU ĐÃI CỦA CỬA HÀNG
// =============================================================================
// This is the ONLY file you need to edit to add, change or remove a shop offer.
// You can edit it directly on GitHub (pencil icon → "Commit changes").
//
// Each offer shows:
//   • a red badge next to the shop name (shop cards, map card, booking page)
//   • a "Special offer" box with the details, expiry date and a copyable code
//
// How to add an offer — copy one block below and change the values:
//   match  : the shop's name as it appears on WASH GO! (or part of it).
//            Upper/lower case and Vietnamese accents don't matter.
//   badge  : short text for the red badge         { vi: "...", en: "..." }
//   detail : one sentence describing the offer    { vi: "...", en: "..." }
//   code   : code customers show / quote at the shop ("" = no code)
//   until  : last day of the offer, dd/mm/yyyy. After that day it hides itself.
//
// Thêm ưu đãi: sao chép một khối bên dưới, đổi tên cửa hàng (match), nội dung
// badge/detail, mã (code) và ngày hết hạn (until, dạng dd/mm/yyyy).
// =============================================================================

export const OFFERS = [
  {
    match: "T-Drive",
    badge: { vi: "Rửa 5 tặng 1", en: "Wash 5, get 1 free" },
    detail: {
      vi: "Tặng ngay 1 lần rửa xe khi rửa 5 lần",
      en: "Get 1 free wash after every 5 washes"
    },
    code: "TDriveWAshGO",
    until: "20/01/2027"
  }
  // ,{
  //   match: "Prisma",
  //   badge: { vi: "Giảm 10%", en: "10% off" },
  //   detail: { vi: "Giảm 10% cho lần rửa đầu tiên", en: "10% off your first wash" },
  //   code: "",
  //   until: "31/03/2027"
  // }
];

// ---- helpers (no need to edit below) ---------------------------------------

const normalize = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// "20/01/2027" -> end of that day in Vietnam time (UTC+7), as a timestamp.
function expiryOf(until) {
  const m = String(until ?? "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  return Date.UTC(+m[3], +m[2] - 1, +m[1], 23, 59, 59, 999) - 7 * 60 * 60 * 1000;
}

const pick = (value, lang) =>
  value && typeof value === "object" ? value[lang] ?? value.vi ?? value.en ?? "" : String(value ?? "");

/**
 * The active offer for a shop (matched by id or name), localised to `lang`,
 * or null when the shop has none or it has expired.
 */
export function offerForShop(shop, lang = "vi", now = Date.now()) {
  if (!shop) return null;
  const id = normalize(shop.id);
  const name = normalize(shop.name);
  const offer = OFFERS.find((o) => {
    const key = normalize(o.match ?? o.id);
    return key && (key === id || name.includes(key));
  });
  if (!offer) return null;
  const expiry = expiryOf(offer.until);
  if (expiry != null && now > expiry) return null;
  return {
    badge: pick(offer.badge, lang),
    detail: pick(offer.detail, lang),
    code: String(offer.code ?? "").trim(),
    until: String(offer.until ?? "").trim()
  };
}
