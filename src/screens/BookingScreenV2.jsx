"use client";

// PREVIEW — new "Book now" flow in the company's reference layout
// (shop page with service rows + "Your booking" summary, then a step-by-step
// booking sheet). Lives at /shops/[shopId]/book-v2 next to the current
// BookingScreen so it can be reviewed without changing the live flow. It uses
// the same booking logic (AppContext.confirmBooking / startCheckout).

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { times } from "../data/catalog.js";
import {
  formatVnd,
  generateSlots,
  getCouponDiscount,
  getDayHours,
  getDiscount,
  getSelectedServices,
  getSubtotal,
  getTotal,
  isBookingElapsed,
  isWeeklyClosed
} from "../lib/booking.js";
import { formatIsoLabel, resolveBookingIso, toIsoDate } from "../lib/calendar.js";
import { useApp } from "../lib/AppContext.jsx";
import { createClient } from "../lib/supabase/client.js";
import { fetchSlotAvailability } from "../lib/data/api.js";
import { startCheckout } from "../lib/data/billing.js";
import { useBackOr } from "../lib/useBackOr.js";
import { cx } from "../lib/cx.js";
import { Icon } from "../components/ui/Icon.jsx";
import { CarModelPicker } from "../components/booking/CarModelPicker.jsx";
import { ServiceDetailsView } from "../components/ServiceDetailsView.jsx";
import { OfferBadge, OfferBox } from "../components/ShopOffer.jsx";
import { itemPrice, menuItems, shopMenu, variantId } from "../data/shopMenus.js";
import { shopLogo } from "../data/shopBrands.js";

// Reference palette (WASH GO! brand sheet): red #CB422D, ink #241F1E, mist #F1F1F2.
const FONT_HREF = "https://fonts.googleapis.com/css2?family=Anton&family=Poppins:wght@400;500;600;700&display=swap";
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const STEPS = 5; // services+vehicle, time, payment, confirm, done

const pill = "inline-flex items-center gap-1.5 rounded-full px-3.5 py-[7px] text-[13px] font-semibold";
const primaryBtn =
  "min-h-12 flex-1 rounded-[14px] bg-[#CB422D] px-4 font-semibold text-white disabled:cursor-not-allowed disabled:bg-[#8A8683]";
const ghostBtn = "min-h-12 flex-[.6] rounded-[14px] bg-[#F1F1F2] px-4 font-semibold text-[#241F1E]";

// A guest's booking in progress, kept in the browser while they sign in or sign
// up (which reloads the page, or leaves the site for Google) so they come back
// to the same booking at the Payment step.
const DRAFT_KEY = "washgo.bookingDraft";
const DRAFT_MAX_AGE = 60 * 60 * 1000; // 1 hour

export function BookingScreenV2({ shopId }) {
  const router = useRouter();
  const onBack = useBackOr("/explore");
  const supabase = useMemo(() => createClient(), []);
  const {
    t, state, catalog, mode, auth, requireAuth, isGuest, continueAsGuest, promo, applyPromo, clearPromo,
    setDate, setTime, toggleService, setVehicle, confirmBooking
  } = useApp();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [payMethod, setPayMethod] = useState("wallet");
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [availability, setAvailability] = useState(null);
  const [detailsService, setDetailsService] = useState(null);
  const [vehicleForm, setVehicleForm] = useState({ model: "", plate: "", notes: "" });
  // Guest checkout contact (saved to the guest's profile; the shop sees it).
  const [guestForm, setGuestForm] = useState({ name: "", phone: "" });
  const [guestBusy, setGuestBusy] = useState(false);
  const [promoInput, setPromoInput] = useState("");
  const [promoError, setPromoError] = useState(false);
  // Shop menu selections (only used when the shop has a menu, see shopMenus.js).
  const [tab, setTab] = useState("wash");
  const [kind, setKind] = useState("car");
  const [sel, setSel] = useState({ size: { car: 1, bike: 1 }, origin: 1 });
  const [oil, setOil] = useState("");

  const shop = (catalog.shops ?? []).find((s) => s.id === shopId) ?? null;

  // Anyone can browse the services and pick a time; signing in is asked for at
  // the Payment step (goSignIn), then restoreRef brings the booking back.
  const restoredRef = useRef(false);
  const restoreRef = useRef(null);
  useEffect(() => {
    if (!auth.loading && !requireAuth && shop) restoreRef.current?.();
  }, [auth.loading, requireAuth, shop]);

  // Guests pay by VietQR / card only (no wallet), and promo codes need an account.
  useEffect(() => {
    if (isGuest && payMethod !== "card") setPayMethod("card");
  }, [isGuest, payMethod]);
  useEffect(() => {
    if (isGuest && promo) clearPromo();
  }, [isGuest, promo, clearPromo]);
  // Prefill the guest contact from a returning guest's profile.
  useEffect(() => {
    const p = auth.profile;
    if (p && (p.full_name || p.phone)) {
      setGuestForm((f) => (f.name || f.phone ? f : { name: p.full_name || "", phone: p.phone || "" }));
    }
  }, [auth.profile]);

  // Seed the vehicle from the saved profile once.
  useEffect(() => {
    const v = state.vehicle;
    if (v && (v.model || v.plate)) {
      setVehicleForm((prev) =>
        prev.model || prev.plate ? prev : { model: v.model || "", plate: v.plate || "", notes: v.notes || "" }
      );
    }
  }, [state.vehicle]);

  // Normalise legacy date ids ("today") to an ISO date for the day strip.
  const isoDate = resolveBookingIso(state.selectedDate);
  const dayHours = getDayHours(shop, state.selectedDate);
  const weeklyClosed = isWeeklyClosed(shop, state.selectedDate);
  const slots = useMemo(() => {
    const base = dayHours ? generateSlots(dayHours.open, dayHours.close, shop?.slotMinutes) ?? times : [];
    return base.filter((time) => !isBookingElapsed({ dateId: state.selectedDate, time }));
  }, [dayHours?.open, dayHours?.close, shop?.slotMinutes, state.selectedDate]);

  useEffect(() => {
    if (mode !== "backend" || !supabase || !shop?.id || !isoDate) {
      setAvailability(null);
      return undefined;
    }
    let active = true;
    fetchSlotAvailability(supabase, shop.id, isoDate)
      .then((res) => active && setAvailability(res))
      .catch(() => active && setAvailability(null));
    return () => {
      active = false;
    };
  }, [mode, supabase, shop?.id, isoDate]);

  const slotFull = (time) => Boolean(availability && (availability.counts?.[time] ?? 0) >= (availability.cap ?? 1));

  // Close the sheet with Escape.
  useEffect(() => {
    if (!sheetOpen) return undefined;
    const onKey = (e) => e.key === "Escape" && step < 4 && setSheetOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen, step]);

  if (!shop || shop.listingType === "directory") {
    const msg = !shop ? t("shopNotFound") : t("notBookable");
    return (
      <Frame>
        <BackLink onClick={onBack} />
        <div className="mt-6 rounded-[18px] bg-[#F1F1F2] p-6 text-center text-sm text-[#8A8683]">{msg}</div>
      </Frame>
    );
  }

  // ---- services & pricing (same rules as BookingScreen) --------------------
  const STANDARD = ["exterior", "interior", "detailing", "wax"];
  const all = catalog.services ?? [];
  const own = (shop.services ?? []).map((id) => all.find((s) => s.id === id)).filter(Boolean);
  const details = shop.serviceDetails ?? {};
  // A shop with a menu books only its menu's priced services (size / origin
  // variants); other shops keep the catalogue + custom services list.
  const menu = shopMenu(shop);
  const customs = (shop.customServices ?? []).map((c) => ({
    ...c, description: c.description ?? null, imageUrl: c.imageUrl ?? null, videoUrl: c.videoUrl ?? null
  }));
  // Menu services carry their range / "Ask shop" info (menu.meta).
  const services = menu
    ? customs.filter((c) => menu.meta[c.id]).map((c) => ({ ...c, ...menu.meta[c.id] }))
    : [...(own.length ? own : all.filter((s) => STANDARD.includes(s.id))).map((s) => ({ ...s, ...(details[s.id] ?? {}) })), ...customs];
  const nameOf = (s) => s.name ?? t(s.id);
  const selectedIds = state.selectedServices.filter((id) => services.some((s) => s.id === id));
  const selected = getSelectedServices(selectedIds, services);
  const subtotal = getSubtotal(selectedIds, services);
  const discount = getDiscount(state.selectedPlan, selectedIds, services);
  const total = getTotal(state.selectedPlan, selectedIds, services);
  const standardId = shop.standardServiceId || "exterior";
  const redeeming = !isGuest && Boolean(state.pendingVoucher && state.voucher && selectedIds.includes(standardId));
  const freeWash = redeeming ? (selected.find((s) => s.id === standardId)?.price ?? 0) : 0;
  const coupon = redeeming || isGuest ? 0 : getCouponDiscount(promo, subtotal, discount);
  const charge = Math.max(0, total - coupon - freeWash);
  const shortfall = Math.max(0, charge - state.funds);
  const canCard = mode === "backend" && charge > 0 && !redeeming;
  const vehicleOk = Boolean(vehicleForm.model.trim() && vehicleForm.plate.trim());
  const dateClosed = Boolean(weeklyClosed || availability?.closed);
  const slotOk = slots.includes(state.selectedTime) && !slotFull(state.selectedTime);
  const n = selectedIds.length;

  // ---- menu helpers ---------------------------------------------------------
  const items = menu ? menuItems(menu) : [];
  const kVnd = (v) => formatVnd(v);
  const priceLabel = (pr) =>
    pr.ask ? "Ask shop" : pr.lo === 0 && pr.hi === 0 ? "Free" : pr.lo === pr.hi ? kVnd(pr.lo) : `${kVnd(pr.lo)} – ${kVnd(pr.hi)}`;
  const svcPriceLabel = (s) => priceLabel(s.ask ? { ask: true } : s.range ? { lo: s.range[0], hi: s.range[1] } : { lo: s.price, hi: s.price });
  // Range items charge the lower price; the upper bound and "Ask shop" items are
  // settled with the shop, so the estimate shows a range / "+ quote".
  const rangeExtra = selected.reduce((sum, s) => sum + (s.range ? s.range[1] - s.range[0] : 0), 0);
  const hasAsk = selected.some((s) => s.ask);
  const estimate = `${rangeExtra ? `${kVnd(charge)} – ${kVnd(charge + rangeExtra)}` : kVnd(charge)}${hasAsk ? " + quote" : ""}`;
  const itemOf = (id) => items.find((x) => x.id === menu?.meta[id]?.item);
  const selectedMenuItems = selectedIds.map(itemOf).filter(Boolean);
  const vehicleLabel = menu
    ? [
        menu.vehicles[kind].label,
        menu.vehicles[kind].sizes[sel.size[kind]],
        kind === "car" && selectedMenuItems.some((it) => it.o) ? menu.origins[sel.origin] : null
      ].filter(Boolean).join(" · ")
    : null;

  // Swap every selected item to its variant under a new size / origin.
  const applySel = (nextSel) => {
    for (const it of items) {
      const from = menu.ids[variantId(it, sel)];
      const to = menu.ids[variantId(it, nextSel)];
      if (from !== to && selectedIds.includes(from)) {
        toggleService(from);
        toggleService(to);
      }
    }
    setSel(nextSel);
  };
  // Switching Car / Motorbike drops the other vehicle's services.
  const applyKind = (k) => {
    for (const id of selectedIds) {
      const it = itemOf(id);
      if (it && it.vehicle !== k) toggleService(id);
    }
    if (k === "bike") setOil("");
    setKind(k);
  };
  const pickOil = (name) => {
    const next = oil === name ? "" : name;
    setOil(next);
    const addId = menu?.tabs.find((x) => x.products)?.products.addsService;
    const addItem = items.find((x) => x.id === addId);
    if (next && addItem) {
      if (kind !== "car") applyKind("car");
      const vid = menu.ids[variantId(addItem, sel)];
      if (!selectedIds.includes(vid)) toggleService(vid);
    }
  };

  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d;
  });

  const openSheet = () => {
    if (!n) return;
    setError(null);
    setStep(0);
    setPayMethod(shortfall > 0 && canCard ? "card" : "wallet");
    if (menu) {
      setVehicleForm((f) => {
        const rest = f.notes.replace(/^Preferred oil: .*\n?/m, "").trim();
        return { ...f, notes: oil ? `Preferred oil: ${oil}${rest ? `\n${rest}` : ""}` : rest };
      });
    }
    setSheetOpen(true);
  };

  const next = () => {
    setError(null);
    if (step === 0 && !vehicleOk) return setError(t("vehicleRequired"));
    if (step === 1 && (dateClosed || !slotOk)) return setError("Pick an open time slot.");
    if (step === 2 && isGuest && !canCard) return setError("Free bookings need an account. Please sign in or create one.");
    if (step === 2 && payMethod === "wallet" && shortfall > 0) return setError(t("insufficientBalance"));
    setStep((s) => s + 1);
  };

  // "Continue as guest": a guest session (no account) + the contact the shop
  // needs. The sheet stays open and moves on to Payment (VietQR / card).
  const onContinueAsGuest = async () => {
    setError(null);
    const name = guestForm.name.trim();
    const phone = guestForm.phone.replace(/[\s.-]/g, "");
    if (!name) return setError("Please enter your name.");
    if (!/^(\+?84|0)\d{9,10}$/.test(phone)) return setError("Please enter a valid phone number.");
    setGuestBusy(true);
    const err = await continueAsGuest({ name, phone });
    setGuestBusy(false);
    if (err) return setError(err);
    setPayMethod("card");
  };

  // Guests: save the booking, then sign in / sign up and come back here.
  const goSignIn = (signup) => {
    try {
      window.localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          shopId, ids: selectedIds, date: isoDate, time: state.selectedTime,
          vehicleForm, sel, kind, oil, tab, at: Date.now()
        })
      );
    } catch {
      /* storage unavailable: they just re-pick after signing in */
    }
    const next = encodeURIComponent(`/shops/${shopId}/book-v2`);
    router.push(`/login?next=${next}${signup ? "&mode=signup" : ""}`);
  };

  // Back from signing in: restore the saved booking and open it at Payment.
  // (Runs from the effect above the early return; see restoreRef.)
  restoreRef.current = () => {
    if (restoredRef.current || !services.length) return;
    restoredRef.current = true;
    let draft = null;
    try {
      draft = JSON.parse(window.localStorage.getItem(DRAFT_KEY) || "null");
    } catch {
      /* ignore */
    }
    if (!draft || draft.shopId !== shopId || Date.now() - (draft.at ?? 0) > DRAFT_MAX_AGE) return;
    window.localStorage.removeItem(DRAFT_KEY);
    const valid = new Set(services.map((s) => s.id));
    const want = (draft.ids ?? []).filter((id) => valid.has(id));
    if (!want.length) return;
    for (const id of selectedIds) if (!want.includes(id)) toggleService(id);
    for (const id of want) if (!selectedIds.includes(id)) toggleService(id);
    if (draft.sel) setSel(draft.sel);
    if (draft.kind) setKind(draft.kind);
    if (typeof draft.oil === "string") setOil(draft.oil);
    if (draft.tab) setTab(draft.tab);
    if (draft.vehicleForm) setVehicleForm(draft.vehicleForm);
    if (draft.date) setDate(draft.date);
    if (draft.time) setTime(draft.time);
    setPayMethod("wallet");
    setError(null);
    setStep(2);
    setSheetOpen(true);
  };

  const vehiclePayload = () => ({
    ...(state.vehicle ?? {}),
    model: vehicleForm.model.trim(),
    plate: vehicleForm.plate.trim(),
    notes: vehicleForm.notes
  });

  const onConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    const v = vehiclePayload();
    if (payMethod === "card") {
      setVehicle(v);
      const err = await startCheckout({
        kind: "booking", shopId: shop.id, date: isoDate, slot: state.selectedTime,
        serviceIds: selectedIds, couponCode: promo?.code || null, expectedPlate: v.plate,
        next: `/shops/${shop.id}/book-v2`
      });
      if (err) {
        setError(err === "payments_not_configured" ? "Card payment isn't set up yet — please pay from your wallet." : t("bookingFailed"));
        setSubmitting(false);
      }
      return; // redirected to the payment page
    }
    const ok = await confirmBooking(shop.id, selectedIds, { expectedPlate: v.plate, services });
    setSubmitting(false);
    if (ok) {
      // Save after the booking, like BookingScreen: saving first would make the demo
      // confirmBooking (setState updater) report failure.
      setVehicle(v);
      setStep(4);
    }
    else setError(t("bookingFailed"));
  };

  const onApplyPromo = async () => {
    setPromoError(false);
    const ok = await applyPromo(promoInput);
    if (ok) setPromoInput("");
    else setPromoError(true);
  };

  const whenLabel = `${state.selectedTime} · ${formatIsoLabel(isoDate) || ""}`;
  const distance = shop.distanceKm != null ? `${shop.distanceKm.toFixed(1)} km` : shop.distance;
  const dirUrl =
    shop.lat != null && shop.lng != null
      ? `https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${shop.name} ${shop.address ?? ""}`)}`;

  const summaryLines = (
    <>
      {selected.map((s) => (
        <Line key={s.id} label={nameOf(s)} value={svcPriceLabel(s)} />
      ))}
      {menu && oil ? <Line label="Preferred oil" value={oil} /> : null}
      {discount ? <Line label={t("discount")} value={`-${formatVnd(discount)}`} green /> : null}
      {coupon ? <Line label={`${t("couponDiscount")} · ${promo?.code ?? ""}`} value={`-${formatVnd(coupon)}`} green /> : null}
      {redeeming ? <Line label={t("freeWashApplied")} value={`-${formatVnd(freeWash)}`} green /> : null}
    </>
  );

  return (
    <Frame>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-7">
        <div className="min-w-0">
          <BackLink onClick={onBack} />

          {/* Shop header card, offer box on the right on wider screens. */}
          <div className="rounded-[22px] border border-[#E7E5E4] bg-white p-5 md:grid md:grid-cols-[minmax(0,1fr)_minmax(240px,320px)] md:items-center md:gap-x-6">
            <div className="min-w-0">
              {shopLogo(shop) ? (
                <img src={shopLogo(shop)} alt={shop.name} className="mb-2.5 block w-[200px] max-w-full" />
              ) : shop.imageUrl ? (
                <img src={shop.imageUrl} alt="" className="mb-3 h-20 w-32 rounded-xl object-cover" />
              ) : null}
              <h1 className="m-0 flex flex-wrap items-center gap-2 text-[clamp(20px,2.4vw,28px)] font-semibold leading-tight">
                <span>{shop.name}</span>
                <OfferBadge shop={shop} />
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FA] px-2 py-0.5 text-[11px] font-semibold text-[#1F63B8]">
                  WASH GO! partner
                </span>
                {shop.rating && shop.rating !== "0.0" ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#CB422D]">
                    <Icon name="Star" className="h-3.5 w-3.5" />
                    {shop.rating} <small className="font-normal text-[#8A8683]">({shop.reviews})</small>
                  </span>
                ) : null}
                <span className="text-[#8A8683]">
                  {[shop.hours, distance].filter(Boolean).join(" · ")}
                </span>
              </div>
              {shop.address ? (
                <div className="my-2 flex gap-2 text-[13px] text-[#4A4744]">
                  <Icon name="MapPin" className="mt-0.5 h-4 w-4 shrink-0" />
                  {shop.district ? `${shop.district} · ` : ""}
                  {shop.address}
                </div>
              ) : null}
              <div className="mt-2.5 flex flex-wrap gap-2">
                <a className={cx(pill, "bg-[#FCEDEA] text-[#CB422D]")} href={dirUrl} target="_blank" rel="noopener noreferrer">
                  <Icon name="Navigation" className="h-4 w-4" />
                  Get directions
                </a>
                {shop.phone ? (
                  <a className={cx(pill, "bg-[#F1F1F2]")} href={`tel:${shop.phone.replace(/\s/g, "")}`}>
                    <Icon name="Phone" className="h-4 w-4" />
                    Call {shop.phone}
                  </a>
                ) : null}
              </div>
            </div>
            <OfferBox shop={shop} className="mt-3 md:mt-0" />
          </div>

          {redeeming ? (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#DCFCE7] px-4 py-2 text-sm font-semibold text-[#16A34A]">
              <Icon name="Gift" className="h-4 w-4" />
              {t("freeWashReady")}
            </div>
          ) : null}

          {menu ? (
            <MenuView
              menu={menu}
              tab={tab}
              setTab={setTab}
              kind={kind}
              setKind={applyKind}
              sel={sel}
              setSel={applySel}
              oil={oil}
              pickOil={pickOil}
              selectedIds={selectedIds}
              priceLabel={priceLabel}
              toggleService={toggleService}
            />
          ) : (
            <>
          {/* Service rows with round + buttons. */}
            <div className="mb-2 mt-5 text-[13px] font-semibold">Services</div>
            <div className="grid gap-x-7 sm:grid-cols-2">
              {services.map((s) => {
                const on = selectedIds.includes(s.id);
                const hasDetails = Boolean(s.description || s.imageUrl || s.videoUrl);
                return (
                  <div key={s.id} className="flex items-center gap-3 border-b border-[#E7E5E4] px-0.5 py-3">
                    <div className="min-w-0 flex-1">
                      <b className="block text-sm font-semibold">{nameOf(s)}</b>
                      {hasDetails ? (
                        <button
                          type="button"
                          onClick={() => setDetailsService({ ...s, name: nameOf(s) })}
                          className="text-xs text-[#8A8683] underline-offset-2 hover:underline"
                        >
                          {s.description ? s.description.slice(0, 60) + (s.description.length > 60 ? "…" : "") : t("serviceDetails")}
                        </button>
                      ) : null}
                    </div>
                    <div className="whitespace-nowrap text-right text-[13.5px] font-semibold">{formatVnd(s.price)}</div>
                    <button
                      type="button"
                      onClick={() => toggleService(s.id)}
                      aria-pressed={on}
                      aria-label={`${on ? "Remove" : "Add"} ${nameOf(s)}`}
                      className={cx(
                        "grid h-9 w-9 shrink-0 place-items-center rounded-full border-[1.5px] border-[#CB422D] text-xl leading-none",
                        on ? "bg-[#CB422D] text-white" : "text-[#CB422D]"
                      )}
                    >
                      {on ? <Icon name="Check" className="h-4 w-4" /> : "+"}
                    </button>
                  </div>
                );
              })}
            </div>
            <p className="mt-4 text-[11.5px] text-[#8A8683]">Prices are set by the shop. Membership and promo discounts are applied at payment.</p>
            </>
          )}
        </div>

        {/* Desktop: sticky "Your booking" summary. */}
        <aside className="sticky top-6 hidden lg:block">
          <div className="rounded-[18px] border border-[#E7E5E4] bg-white p-4">
            <b className="text-base">Your booking</b>
            <div className="text-xs text-[#8A8683]">
              {shop.name}
              {n && vehicleLabel ? ` · ${vehicleLabel}` : ""}
            </div>
            {n ? (
              <Summary>
                {summaryLines}
                <Line label="Estimate" value={estimate} total />
              </Summary>
            ) : (
              <div className="my-2.5 rounded-[14px] bg-[#F1F1F2] p-4 text-[13px] text-[#8A8683]">Tap + to add services.</div>
            )}
            <button type="button" onClick={openSheet} disabled={!n} className={cx(primaryBtn, "w-full shadow-[0_6px_14px_rgba(203,66,45,.25)]")}>
              {t("bookNow")}
            </button>
          </div>
        </aside>
      </div>

      {/* Mobile: dark cart bar. */}
      {n ? (
        <div className="fixed inset-x-2 bottom-3 z-30 flex items-center justify-between gap-2.5 rounded-2xl bg-[#241F1E] py-2.5 pl-4 pr-3 text-white lg:hidden">
          <div className="min-w-0">
            <b className="block truncate">
              {n} service{n > 1 ? "s" : ""} · {shop.name}
            </b>
            <div className="text-[12.5px] opacity-85">{estimate}</div>
          </div>
          <button type="button" onClick={openSheet} className="min-h-[42px] shrink-0 rounded-full bg-[#CB422D] px-[18px] font-semibold">
            Book
          </button>
        </div>
      ) : null}

      {/* Booking sheet: bottom sheet on mobile, centred dialog on desktop. */}
      {sheetOpen ? (
        <>
          <div className="fixed inset-0 z-50 bg-black/45" onClick={() => step < 4 && setSheetOpen(false)} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("bookNow")}
            className="fixed inset-x-0 bottom-0 z-[51] max-h-[92dvh] overflow-auto rounded-t-[22px] bg-white px-[18px] pb-[22px] pt-3 font-[Poppins,system-ui,sans-serif] lg:inset-x-auto lg:bottom-auto lg:left-1/2 lg:top-1/2 lg:w-[520px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[22px]"
          >
            <div className="mb-3.5 mt-1 flex gap-1.5">
              {Array.from({ length: STEPS }, (_, i) => (
                <i key={i} className={cx("h-1 flex-1 rounded", i <= step ? "bg-[#CB422D]" : "bg-[#E7E5E4]")} />
              ))}
            </div>

            {step === 0 ? (
              <>
                <h3 className="m-0 text-lg font-semibold">Your services</h3>
                <div className="mb-2.5 text-xs text-[#8A8683]">
                  {shop.name}
                  {vehicleLabel ? ` · ${vehicleLabel}` : ""}
                </div>
                <Summary>
                  {summaryLines}
                  <Line label="Estimate" value={estimate} total />
                </Summary>
                <Field label={`${t("vehicleModel")} *`}>
                  <CarModelPicker value={vehicleForm.model} onSelect={(model) => setVehicleForm((f) => ({ ...f, model }))} t={t} placeholder={t("searchCarModel")} />
                </Field>
                <Field label={`${t("licensePlate")} *`}>
                  <input
                    value={vehicleForm.plate}
                    onChange={(e) => setVehicleForm((f) => ({ ...f, plate: e.target.value }))}
                    placeholder="e.g. 51K-123.45"
                    autoComplete="off"
                    className={inputCls}
                  />
                </Field>
                <Field label={t("notes")}>
                  <textarea
                    rows={2}
                    value={vehicleForm.notes}
                    onChange={(e) => setVehicleForm((f) => ({ ...f, notes: e.target.value }))}
                    placeholder={t("notesPlaceholder")}
                    className={inputCls}
                  />
                </Field>
              </>
            ) : null}

            {step === 1 ? (
              <>
                <h3 className="m-0 text-lg font-semibold">Date &amp; time</h3>
                <div className="flex gap-2 overflow-x-auto py-1">
                  {days.map((d) => {
                    const iso = toIsoDate(d);
                    const on = iso === isoDate;
                    const closed = isWeeklyClosed(shop, iso);
                    return (
                      <button
                        key={iso}
                        type="button"
                        disabled={closed}
                        onClick={() => setDate(iso)}
                        className={cx(
                          "w-14 flex-none rounded-[14px] border py-1.5 text-center text-[11.5px] disabled:opacity-35",
                          on ? "border-[#CB422D] bg-[#CB422D] text-white" : "border-[#E7E5E4]"
                        )}
                      >
                        {DOW[d.getDay()]}
                        <b className="block font-[Anton,Impact,sans-serif] text-xl font-normal">{d.getDate()}</b>
                        {MON[d.getMonth()]}
                      </button>
                    );
                  })}
                </div>
                <div className="mb-2 mt-3 text-[13px] font-semibold">Available slots</div>
                {dateClosed ? (
                  <div className="rounded-[14px] bg-[#F1F1F2] p-4 text-[13px] text-[#8A8683]">{t("closedOnDate")}</div>
                ) : slots.length === 0 ? (
                  <div className="rounded-[14px] bg-[#F1F1F2] p-4 text-[13px] text-[#8A8683]">{t("noSlotsToday")}</div>
                ) : (
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(70px,1fr))] gap-2">
                    {slots.map((time) => {
                      const full = slotFull(time);
                      const on = state.selectedTime === time;
                      return (
                        <button
                          key={time}
                          type="button"
                          disabled={full}
                          onClick={() => setTime(time)}
                          className={cx(
                            "min-h-11 rounded-xl border py-2.5 text-[13px] font-semibold disabled:line-through disabled:opacity-35",
                            on ? "border-[#CB422D] bg-[#CB422D] text-white" : "border-[#E7E5E4]"
                          )}
                        >
                          {time}
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : null}

            {step === 2 && requireAuth ? (
              <>
                <h3 className="m-0 mb-1 text-lg font-semibold">Almost done</h3>
                <Summary>
                  <Line label="Shop" value={shop.name} />
                  <Line label="Time" value={whenLabel} />
                  <Line label="Vehicle" value={`${vehicleForm.model} · ${vehicleForm.plate}`} />
                  {summaryLines}
                  <Line label="Estimate" value={estimate} total />
                </Summary>

                <div className="mt-1 rounded-[14px] border border-[#E7E5E4] p-3.5">
                  <div className="text-sm font-semibold">Book as a guest</div>
                  <p className="mb-1 mt-0.5 text-xs text-[#8A8683]">
                    No account needed. Pay the normal price by VietQR; the shop contacts you on this number.
                  </p>
                  <Field label="Your name *">
                    <input
                      value={guestForm.name}
                      onChange={(e) => setGuestForm({ ...guestForm, name: e.target.value })}
                      placeholder="Nguyễn Văn A"
                      autoComplete="name"
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Phone number *">
                    <input
                      value={guestForm.phone}
                      onChange={(e) => setGuestForm({ ...guestForm, phone: e.target.value })}
                      placeholder="0901 234 567"
                      inputMode="tel"
                      autoComplete="tel"
                      className={inputCls}
                    />
                  </Field>
                </div>

                <div className="mt-2.5 rounded-[14px] bg-[#FCEDEA] p-3.5 text-[13px]">
                  <div className="font-semibold text-[#CB422D]">Have an account? Save more</div>
                  <p className="mb-2 mt-0.5 text-xs text-[#241F1E]">
                    Member discounts, free washes (wash 5, get 1 free), promo codes and wallet payment.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={cx(pill, "bg-white text-[#CB422D]")} onClick={() => goSignIn(false)}>
                      Sign in
                    </button>
                    <button type="button" className={cx(pill, "bg-white text-[#CB422D]")} onClick={() => goSignIn(true)}>
                      Create account
                    </button>
                  </div>
                </div>
              </>
            ) : null}

            {step === 2 && !requireAuth ? (
              <>
                <h3 className="m-0 mb-3 text-lg font-semibold">Payment</h3>
                {isGuest ? null : (
                  <Opt on={payMethod === "wallet"} onClick={() => setPayMethod("wallet")} title="WASH GO! wallet" sub={`Balance ${formatVnd(state.funds)}`} />
                )}
                {canCard ? (
                  <Opt on={payMethod === "card"} onClick={() => setPayMethod("card")} title={t("payByCard")} sub={t("securedByPayos")} />
                ) : null}
                {payMethod === "wallet" && shortfall > 0 ? (
                  <button
                    type="button"
                    onClick={() => router.push(`/topup?amount=${shortfall}&next=${encodeURIComponent(`/shops/${shop.id}/book-v2`)}`)}
                    className="mb-2 w-full rounded-[14px] border border-[#F5C2B9] bg-[#FCEDEA] px-3.5 py-2.5 text-left text-[13px] font-semibold text-[#CB422D]"
                  >
                    {t("insufficientBalance")} · {t("shortBy")} {formatVnd(shortfall)} — {t("topUpToBook")} →
                  </button>
                ) : null}
                {isGuest ? (
                  <p className="m-0 rounded-xl bg-[#F1F1F2] px-3 py-2.5 text-xs text-[#8A8683]">
                    Booking as a guest at the normal price.{" "}
                    <button type="button" className="font-semibold text-[#CB422D]" onClick={() => goSignIn(true)}>
                      Create an account
                    </button>{" "}
                    for member discounts, promo codes and free washes.
                  </p>
                ) : !redeeming ? (
                  promo ? (
                    <div className="flex items-center justify-between rounded-xl bg-[#DCFCE7] px-3 py-2 text-sm font-semibold text-[#16A34A]">
                      <span>{promo.code} · {t("codeApplied")}</span>
                      <button type="button" onClick={clearPromo} className="text-xs underline">{t("removeCode")}</button>
                    </div>
                  ) : (
                    <div className="mt-1">
                      <span className="text-[12.5px] font-semibold text-[#8A8683]">{t("havePromo")}</span>
                      <div className="mt-1 flex gap-2">
                        <input
                          value={promoInput}
                          onChange={(e) => { setPromoInput(e.target.value); setPromoError(false); }}
                          placeholder={t("promoPlaceholder")}
                          className={cx(inputCls, "mt-0 flex-1 uppercase placeholder:normal-case")}
                        />
                        <button type="button" onClick={onApplyPromo} disabled={!promoInput.trim()} className="rounded-xl bg-[#CB422D] px-4 text-sm font-semibold text-white disabled:opacity-40">
                          {t("applyCode")}
                        </button>
                      </div>
                      {promoError ? <p className="mt-1 text-xs font-semibold text-[#CB422D]">{t("invalidCode")}</p> : null}
                    </div>
                  )
                ) : null}
                <Summary>
                  <Line label="To pay now" value={formatVnd(charge)} total noBorder />
                </Summary>
                {rangeExtra || hasAsk ? (
                  <p className="text-xs text-[#8A8683]">
                    Price ranges and &quot;Ask shop&quot; services are finalised by the shop; you pay the starting price now.
                  </p>
                ) : null}
              </>
            ) : null}

            {step === 3 ? (
              <>
                <h3 className="m-0 mb-1 text-lg font-semibold">Confirm booking</h3>
                <Summary>
                  <Line label="Shop" value={shop.name} />
                  <Line label="Time" value={whenLabel} />
                  <Line label="Vehicle" value={`${vehicleForm.model} · ${vehicleForm.plate}`} />
                  {summaryLines}
                  <Line label={payMethod === "card" ? t("payByCard") : "Charged to wallet"} value={formatVnd(charge)} total />
                </Summary>
              </>
            ) : null}

            {step === 4 ? (
              <div className="py-3.5 text-center">
                <div className="mx-auto mb-2.5 grid h-16 w-16 place-items-center rounded-full bg-[#DCFCE7] text-3xl text-[#16A34A]">✓</div>
                <h3 className="m-0 text-lg font-semibold">Booking confirmed</h3>
                <p className="text-xs text-[#8A8683]">
                  {shop.name} · {whenLabel}
                </p>
              </div>
            ) : null}

            <div className="min-h-[18px] text-[12.5px] text-[#CB422D]">{error}</div>
            <div className="mt-2 flex gap-2.5">
              {step === 4 ? (
                <button type="button" className={primaryBtn} onClick={() => router.push("/bookings")}>
                  View bookings
                </button>
              ) : (
                <>
                  <button type="button" className={ghostBtn} onClick={() => (step === 0 ? setSheetOpen(false) : (setError(null), setStep(step - 1)))}>
                    {step === 0 ? "Close" : "Back"}
                  </button>
                  {step === 2 && requireAuth ? (
                    <button type="button" className={primaryBtn} onClick={onContinueAsGuest} disabled={guestBusy}>
                      {guestBusy ? "…" : "Continue as guest"}
                    </button>
                  ) : step < 3 ? (
                    <button type="button" className={primaryBtn} onClick={next}>
                      {["Pick a time", "Continue", "Review"][step]}
                    </button>
                  ) : (
                    <button type="button" className={primaryBtn} onClick={onConfirm} disabled={submitting}>
                      {submitting ? "…" : payMethod === "card" ? `${t("payByCard")} · ${formatVnd(charge)}` : "Confirm booking"}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </>
      ) : null}

      {detailsService ? <ServiceDetailsView service={detailsService} onClose={() => setDetailsService(null)} /> : null}
    </Frame>
  );
}

const inputCls =
  "mt-1 w-full rounded-xl border border-[#E7E5E4] bg-[#F1F1F2] px-3.5 py-[11px] text-base outline-none focus:ring-4 focus:ring-[#CB422D]/20";

function Frame({ children }) {
  return (
    <section className="h-full overflow-y-auto overflow-x-hidden bg-[#F5F5F6] font-[Poppins,system-ui,sans-serif] text-[14px] leading-normal text-[#241F1E]">
      <link rel="stylesheet" href={FONT_HREF} precedence="default" />
      <div className="mx-auto max-w-[1320px] px-4 pb-28 pt-4 lg:px-6 lg:pb-16 lg:pt-7">{children}</div>
    </section>
  );
}

function BackLink({ onClick }) {
  return (
    <button type="button" onClick={onClick} className="mb-2 inline-flex min-h-10 items-center gap-1.5 font-semibold">
      ← Back
    </button>
  );
}

function Summary({ children }) {
  return <div className="my-2.5 rounded-[14px] bg-[#F1F1F2] px-3.5 py-3 text-[13.5px]">{children}</div>;
}

function Line({ label, value, total, green, noBorder }) {
  return (
    <div
      className={cx(
        "flex justify-between gap-2.5 py-[3px]",
        total && "font-bold",
        total && !noBorder && "mt-1.5 border-t border-dashed border-[#8A8683] pt-2",
        green && "text-[#16A34A]"
      )}
    >
      <span>{label}</span>
      <span className="whitespace-nowrap text-right font-semibold">{value}</span>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="mt-3 block">
      <span className="text-[12.5px] font-semibold text-[#8A8683]">{label}</span>
      {children}
    </label>
  );
}

function Opt({ on, onClick, title, sub }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "mb-2 flex min-h-14 w-full items-center gap-3 rounded-[14px] border-[1.5px] px-3.5 py-3 text-left",
        on ? "border-[#CB422D] bg-[#FCEDEA]" : "border-[#E7E5E4]"
      )}
    >
      <span className={cx("h-[18px] w-[18px] shrink-0 rounded-full", on ? "border-[5px] border-[#CB422D]" : "border-2 border-[#8A8683]")} />
      <span>
        <b className="block">{title}</b>
        <span className="text-xs text-[#8A8683]">{sub}</span>
      </span>
    </button>
  );
}

const chipCls = (on) =>
  cx(
    "inline-flex min-h-10 flex-none items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13.5px] font-semibold",
    on ? "border-[#CB422D] bg-[#FCEDEA] text-[#CB422D]" : "border-[#E7E5E4] bg-white"
  );

function Chips({ options, value, onChange }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((label, i) => (
        <button key={label} type="button" className={chipCls(i === value)} aria-pressed={i === value} onClick={() => onChange(i)}>
          {label}
        </button>
      ))}
    </div>
  );
}

const Label = ({ children }) => <div className="mb-2 mt-3 text-[13px] font-semibold">{children}</div>;

// One service row: name (+ English sub-line), price, round add button. `best`
// renders the highlighted "Best value" row.
function ServiceRow({ title, sub, price, on, onToggle, best }) {
  return (
    <div
      className={cx(
        "flex items-center gap-3 px-0.5 py-3",
        best ? "my-1 rounded-xl border-0 bg-[#CB422D] px-2.5 text-white shadow-[0_4px_14px_rgba(203,66,45,.28)]" : "border-b border-[#E7E5E4]"
      )}
    >
      <div className="min-w-0 flex-1">
        <b className="block text-sm font-semibold">
          {title}
          {best ? (
            <span className="ml-1.5 inline-block rounded-full bg-white px-[7px] py-px align-middle text-[10px] font-bold tracking-wide text-[#CB422D]">
              BEST VALUE
            </span>
          ) : null}
        </b>
        {sub ? <span className={cx("text-xs", best ? "text-white/85" : "text-[#8A8683]")}>{sub}</span> : null}
      </div>
      <div className="whitespace-nowrap text-right text-[13.5px] font-semibold">{price}</div>
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={on}
        aria-label={`${on ? "Remove" : "Add"} ${title}`}
        className={cx(
          "grid h-9 w-9 shrink-0 place-items-center rounded-full border-[1.5px] text-xl leading-none",
          best
            ? on ? "border-white bg-white text-[#CB422D]" : "border-white text-white"
            : on ? "border-[#CB422D] bg-[#CB422D] text-white" : "border-[#CB422D] text-[#CB422D]"
        )}
      >
        {on ? <Icon name="Check" className="h-4 w-4" /> : "+"}
      </button>
    </div>
  );
}

// The full shop menu from src/data/shopMenus.js: tabs, vehicle / size / origin
// choices, service sections and products.
function MenuView({ menu, tab, setTab, kind, setKind, sel, setSel, oil, pickOil, selectedIds, priceLabel, toggleService }) {
  const current = menu.tabs.find((x) => x.id === tab) ?? menu.tabs[0];
  const vehicleKinds = Object.keys(menu.vehicles);
  const rows = (sections) => (
    <div className="grid gap-x-7 sm:grid-cols-2">
      {sections.flatMap((sec) =>
        sec.items.map((item) => {
          const it = { ...item, vehicle: sec.vehicle };
          const vid = menu.ids[variantId(it, sel)];
          return (
            <ServiceRow
              key={item.id}
              title={item.vn}
              sub={item.en}
              price={priceLabel(itemPrice(it, sel, menu))}
              best={item.best}
              on={selectedIds.includes(vid)}
              onToggle={() => toggleService(vid)}
            />
          );
        })
      )}
    </div>
  );

  return (
    <>
      <div className="mb-1 mt-4 flex max-w-[520px] gap-1 rounded-[14px] bg-[#F1F1F2] p-1">
        {menu.tabs.map((x) => (
          <button
            key={x.id}
            type="button"
            onClick={() => setTab(x.id)}
            className={cx(
              "min-h-11 flex-1 rounded-[11px] px-0.5 py-2 text-[13.5px] font-semibold",
              x.id === current.id ? "bg-white text-[#241F1E] shadow-[0_1px_3px_rgba(0,0,0,.12)]" : "text-[#8A8683]"
            )}
          >
            {x.label}
          </button>
        ))}
      </div>

      {current.sections && !current.carOnly ? (
        <>
          <Label>Vehicle</Label>
          <Chips options={vehicleKinds.map((v) => menu.vehicles[v].label)} value={vehicleKinds.indexOf(kind)} onChange={(i) => setKind(vehicleKinds[i])} />
          <Label>{kind === "car" ? "Size" : "Type"}</Label>
          <Chips
            options={menu.vehicles[kind].sizes}
            value={sel.size[kind]}
            onChange={(i) => setSel({ ...sel, size: { ...sel.size, [kind]: i } })}
          />
          {current.sections
            .filter((sec) => sec.vehicle === kind)
            .map((sec) => (
              <div key={sec.title}>
                <Label>{sec.title}</Label>
                {rows([sec])}
              </div>
            ))}
        </>
      ) : null}

      {current.carOnly ? (
        kind !== "car" ? (
          <div className="mt-3 rounded-[14px] bg-[#F1F1F2] p-4 text-[13px] text-[#8A8683]">
            {current.label} services are for cars only.{" "}
            <button type="button" className="font-semibold text-[#CB422D]" onClick={() => setKind("car")}>
              Switch to car
            </button>
          </div>
        ) : (
          <>
            <Label>Car origin</Label>
            <Chips options={menu.origins} value={sel.origin} onChange={(i) => setSel({ ...sel, origin: i })} />
            {current.sections.map((sec) => (
              <div key={sec.title}>
                <Label>{sec.title}</Label>
                {rows([sec])}
              </div>
            ))}
            {current.note ? <p className="mx-0.5 my-2.5 text-xs text-[#8A8683]">{current.note}</p> : null}
          </>
        )
      ) : null}

      {current.products ? (
        <>
          <Label>{current.products.title}</Label>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2.5">
            {current.products.items.map((pr) => {
              const on = oil === pr.name;
              return (
                <div key={pr.name} className="flex flex-col gap-1 rounded-2xl border border-[#E7E5E4] bg-white p-3">
                  <ProductImage product={pr} />
                  <b className="text-[13px] leading-snug">{pr.name}</b>
                  <span className="text-xs text-[#8A8683]">{pr.kind} · Price on request</span>
                  <button
                    type="button"
                    onClick={() => pickOil(pr.name)}
                    aria-pressed={on}
                    className={cx(
                      "mt-auto min-h-10 rounded-[10px] border p-2 text-[12.5px] font-semibold",
                      on ? "border-[#1F63B8] bg-[#1F63B8] text-white" : "border-[#E7E5E4]"
                    )}
                  >
                    {on ? "✓ Selected" : "Use for my oil change"}
                  </button>
                </div>
              );
            })}
          </div>
          {current.products.note ? <p className="mx-0.5 my-2.5 text-xs text-[#8A8683]">{current.products.note}</p> : null}
          {(current.products.empty ?? []).map((e) => (
            <div key={e.title}>
              <Label>{e.title}</Label>
              <div className="rounded-[14px] bg-[#F1F1F2] p-4 text-[13px] text-[#8A8683]">{e.text}</div>
            </div>
          ))}
        </>
      ) : null}

      {menu.source ? <p className="mt-4 text-[11.5px] text-[#8A8683]">{menu.source}</p> : null}
    </>
  );
}

// Product photo with a coloured name tile as fallback when the image fails.
function ProductImage({ product }) {
  const [failed, setFailed] = useState(false);
  if (!product.img || failed) {
    return (
      <div
        className="grid h-[50px] place-items-center rounded-[10px] p-1 text-center text-[12.5px] font-bold text-white"
        style={{ background: product.color }}
      >
        {product.name.split(" ").slice(0, 2).join(" ")}
      </div>
    );
  }
  return (
    <div className="flex h-[120px] items-center justify-center overflow-hidden rounded-[10px] bg-white p-1.5">
      <img src={product.img} alt={product.name} loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-contain" />
    </div>
  );
}
