"use client";

import { useState } from "react";
import { offerForShop } from "../data/offers.js";
import { useApp } from "../lib/AppContext.jsx";
import { cx } from "../lib/cx.js";
import { Icon } from "./ui/Icon.jsx";

// Offers are configured in src/data/offers.js.
export function useShopOffer(shop) {
  const { state } = useApp();
  return offerForShop(shop, state.lang);
}

// Small red pill shown next to a shop's name ("Rửa 5 tặng 1").
export function OfferBadge({ shop, className }) {
  const offer = useShopOffer(shop);
  if (!offer?.badge) return null;
  return (
    <span
      className={cx(
        "inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full bg-wash-500 px-2 py-0.5 align-middle font-body text-[0.68rem] font-black leading-tight text-white",
        className
      )}
    >
      <Icon name="Tag" className="h-3 w-3 shrink-0" />
      <span className="truncate">{offer.badge}</span>
    </span>
  );
}

// Dashed "Special offer" box: details, expiry and a copyable code.
export function OfferBox({ shop, className }) {
  const { t } = useApp();
  const offer = useShopOffer(shop);
  const [copied, setCopied] = useState(false);
  if (!offer) return null;

  const onCopy = async (e) => {
    e.stopPropagation();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(offer.code);
      } else {
        const ta = document.createElement("textarea");
        ta.value = offer.code;
        ta.style.cssText = "position:fixed;opacity:0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable — the code is still visible to read out */
    }
  };

  return (
    <div
      className={cx(
        "flex flex-col gap-1 rounded-xl border-[1.5px] border-dashed border-wash-500 bg-wash-50 px-3 py-2.5 text-[0.8rem]",
        className
      )}
    >
      <div className="flex items-center gap-1.5 text-[0.7rem] font-black uppercase tracking-wide text-wash-600">
        <Icon name="Tag" className="h-3.5 w-3.5" />
        {t("specialOffer")}
      </div>
      <div className="font-bold text-ink">{offer.detail}</div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {offer.until ? (
          <span className="text-[0.72rem] text-neutral-600">
            {t("validUntil")} {offer.until}
          </span>
        ) : null}
        {offer.code ? (
          <span className="inline-flex items-center gap-1.5">
            <b className="rounded-md border border-wash-200 bg-white px-2 py-0.5 font-mono text-[0.8rem] text-wash-600">
              {offer.code}
            </b>
            <button
              type="button"
              onClick={onCopy}
              className="rounded-lg bg-wash-500 px-2.5 py-1 text-[0.72rem] font-bold text-white transition hover:bg-wash-600"
            >
              {copied ? t("copied") : t("copy")}
            </button>
          </span>
        ) : null}
      </div>
      <span aria-live="polite" className="sr-only">
        {copied ? t("copied") : ""}
      </span>
    </div>
  );
}
