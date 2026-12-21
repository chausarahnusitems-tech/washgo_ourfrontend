// Per-shop logos, shown (whole, on white) wherever the shop's photo would show:
// list cards, the map's shop card banner, the booking page header, bookings.
// Matched by shop id or name, like the menus in shopMenus.js. Files live in
// public/shops/.
const SHOP_LOGOS = [{ match: "T-Drive", logo: "/shops/t-drive-logo.webp" }];

const normalize = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** The shop's logo URL, or null. */
export function shopLogo(shop) {
  if (!shop) return null;
  const id = normalize(shop.id);
  const name = normalize(shop.name);
  const hit = SHOP_LOGOS.find((b) => {
    const key = normalize(b.match);
    return key && (key === id || name.includes(key));
  });
  return hit?.logo ?? null;
}

// Extra classes for an <img> showing a logo instead of a photo.
export const LOGO_IMG = "!object-contain !object-center bg-white p-[8%]";
