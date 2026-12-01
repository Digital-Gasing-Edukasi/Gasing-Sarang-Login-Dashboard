import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import bgDesktop from "@/assets/dark-mode/Background-Desktop.png";
import smallMandiri from "@/assets/payments/small-mandiri.svg";
import smallOvo from "@/assets/payments/small-ovo.svg";
import smallDana from "@/assets/payments/small-dana.svg";
import smallShopeepay from "@/assets/payments/small-shopeepay.svg";
import smallQris from "@/assets/payments/small-qris.svg";
import smallBca from "@/assets/payments/small-bca.svg";
import smallBni from "@/assets/payments/small-bni.svg";
import smallBri from "@/assets/payments/small-bri.svg";
import smallPermata from "@/assets/payments/small-permata.svg";
import smallGopay from "@/assets/payments/small-gopay.svg";
import smallBjb from "@/assets/payments/small-bjb.svg";
import smallBsi from "@/assets/payments/small-bsi.svg";
import smallCimb from "@/assets/payments/small-cimb.svg";
import smallMastercard from "@/assets/payments/small-mastercard.svg";
import smallVisa from "@/assets/payments/small-visa.svg";
import { Logo } from "@/components/shared/Logo";
import { ProfileMenu } from "@/components/shared/ProfileMenu";
import { subscriptionApi } from "@/lib/api";
import { usePendingPaymentCheck } from "@/hooks/usePendingPaymentCheck";
import { formatRp } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronLeft, Loader2 } from "lucide-react";
import XenditPaymentForm from "@/components/payment/XenditPaymentForm";

const channels = {
  card: ["CARDS", "Kartu Kredit / Debit"],
  bri: ["BRI_DIRECT_DEBIT", "BRI Direct Debit"],
  ovo: ["OVO", "OVO"],
  dana: ["DANA", "DANA"],
  gopay: ["GOPAY", "GoPay"],
  shopeepay: ["SHOPEEPAY", "ShopeePay"],
  qris: ["QRIS", "QRIS"],
};

function PaymentRadio({ active }) {
  return (
    <span
      className={cn(
        "w-5 h-5 rounded-full border-[1.5px] border-white/60 flex items-center justify-center shrink-0",
        active ? "bg-white" : "",
      )}
    >
      {active && <span className="w-3 h-3 rounded-full bg-blue-500" />}
    </span>
  );
}

function channelCodeFor(item) {
  if (!item) return "";
  return (
    item.channelCode ||
    item.code ||
    channels[item.id]?.[0] ||
    String(item.id || "").toUpperCase()
  );
}

function channelLabelFor(item) {
  if (!item) return "";
  return item.name || channels[item.id]?.[1] || item.channelName || item.id;
}

const WALLET_CHANNELS = new Set(["ovo", "dana", "gopay", "shopeepay"]);
const isWalletChannel = (item) =>
  WALLET_CHANNELS.has(
    String(item?.id || item?.code || item?.channelCode || "").toLowerCase(),
  );
const isVirtualAccountChannel = (item) => item?.group === "virtual_account";

const CHANNEL_ICONS = {
  ovo: smallOvo,
  dana: smallDana,
  gopay: smallGopay,
  shopeepay: smallShopeepay,
  qris: smallQris,
  bca_va: smallBca,
  bni_va: smallBni,
  bri_va: smallBri,
  bjb_va: smallBjb,
  bsi_va: smallBsi,
  cimb_va: smallCimb,
  mandiri_va: smallMandiri,
  permata_va: smallPermata,
  card: [smallVisa, smallMastercard],
  cards: [smallVisa, smallMastercard],
  visa: smallVisa,
  mastercard: smallMastercard,
};
const channelIconsFor = (item) => {
  const icons = CHANNEL_ICONS[item.id];
  return (Array.isArray(icons) ? icons : [icons]).filter(Boolean);
};

export default function XenditPaymentPage({
  user,
  packageId,
  onSignOut,
  onBack,
  onPaymentSuccess,
  onCheckoutManual,
  paymentId = null,
  resumeMethod = "",
}) {
  const navigate = useNavigate();
  const pendingCheck = usePendingPaymentCheck();
  const [pkg, setPkg] = useState(null);
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState("");
  const [session, setSession] = useState(null);
  const [orderId, setOrderId] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [vaOpen, setVaOpen] = useState(false);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);
  const [guardLoading, setGuardLoading] = useState(true);
  useEffect(() => {
    if (!pendingCheck.loading) {
      setGuardLoading(false);
      if (pendingCheck.isPending && !paymentId) {
        navigate("/login/subscription/history", { replace: true });
      }
    }
  }, [navigate, paymentId, pendingCheck.isPending, pendingCheck.loading]);
  useEffect(() => {
    Promise.all([
      subscriptionApi.getPlans(),
      subscriptionApi.getXenditChannels(),
    ])
      .then(([plans, list]) => {
        console.log("subscriptionApi", {
          plans,
          list,
        });

        const found = (Array.isArray(plans) ? plans : plans.data || []).find(
          (p) => String(p.id) === String(packageId),
        );
        if (!found) throw new Error("Paket tidak ditemukan atau tidak aktif.");
        setPkg(found);
        const enabled = (Array.isArray(list) ? list : list.data || []).filter(
          (x) => x.enabled !== false,
        );
        setItems(enabled);
        const resumed = String(resumeMethod || "").toLowerCase();
        const resumeItem = resumed
          ? enabled.find(
              (item) =>
                String(item.id || "").toLowerCase() === resumed ||
                String(item.code || item.channelCode || "").toLowerCase() ===
                  resumed,
            )
          : null;
        setSelected(resumeItem?.id || enabled[0]?.id || "");
      })
      .catch((e) => setError(e.message));
  }, [packageId]);
  useEffect(() => {
    if (!paymentId) return;
    setBusy(true);
    subscriptionApi
      .resumeXenditOrder(paymentId)
      .then((resumed) => {
        setOrderId(paymentId);
        setSession(resumed.session || resumed.data?.session);
      })
      .catch((e) => setError(e.message))
      .finally(() => setBusy(false));
  }, [paymentId]);
  const pay = async () => {
    if (!selected || busy) return;
    if (selected === "manual") {
      manual();
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await subscriptionApi.checkoutXenditComponents({
        packageId,
        channel: selected,
      });
      const id = result.order?.id || result.data?.order?.id || result.orderId;
      if (!id) throw new Error("Order pembayaran tidak lengkap.");
      const resumed = await subscriptionApi.resumeXenditOrder(id);
      setOrderId(id);
      setSession(resumed.session || resumed.data?.session);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const cancelPending = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await subscriptionApi.cancelPending();
      navigate("/login/subscription/history", { replace: true });
    } catch (e) {
      setError(e.message || "Gagal membatalkan pembayaran.");
    } finally {
      setBusy(false);
    }
  };
  const walletItems = items.filter(isWalletChannel);
  const vaItems = items.filter(isVirtualAccountChannel);
  const regularItems = items.filter(
    (item) => !isWalletChannel(item) && !isVirtualAccountChannel(item),
  );

  const renderChannel = (item, index) => (
    <>
      {index > 0 && (
        <div className="w-full px-[18px]">
          <div className="w-full h-[1px] bg-white/15" />
        </div>
      )}
      <button
        key={item.id}
        disabled={busy}
        onClick={() => setSelected(item.id)}
        className={cn(
          "text-left rounded-2xl border-2 p-4 flex items-center gap-3",
          selected === item.id
            ? "border-[#3B82F6] bg-[#3B82F6]/20"
            : "border-transparent",
        )}
      >
        <PaymentRadio active={selected === item.id} />
        <div className="min-w-0">
          <strong className="block">{channelLabelFor(item)}</strong>
          <span className="block text-sm text-white/55 mt-1">
            {item.enabled === false ? item.reason : "Bayar aman melalui Xendit"}
          </span>
          <div className="flex items-center gap-1 mt-1">
            {channelIconsFor(item).map((icon, iconIndex) => (
              <img
                key={iconIndex}
                src={icon}
                alt={channelLabelFor(item)}
                className="h-[23px] shrink-0"
              />
            ))}
          </div>
        </div>
      </button>
    </>
  );
  const renderGroupItem = (item) => (
    <button
      key={item.id}
      type="button"
      disabled={busy}
      onClick={() => setSelected(item.id)}
      className={cn(
        "text-left rounded-xl border p-4 flex items-center gap-3",
        selected === item.id
          ? "border-[#3B82F6] bg-[#3B82F6]/20"
          : "border-white/15 bg-white/5",
      )}
    >
      <PaymentRadio active={selected === item.id} />
      {channelIconsFor(item).map((icon, iconIndex) => (
        <img
          key={iconIndex}
          src={icon}
          alt={channelLabelFor(item)}
          className="h-[23px] shrink-0"
        />
      ))}
      <span className="truncate text-sm">{channelLabelFor(item)}</span>
    </button>
  );
  const paketLabel =
    pkg?.duration && pkg?.durationUnit
      ? `${pkg.name} · ${pkg.duration} ${pkg.durationUnit === "month" ? "bulan" : pkg.durationUnit}`
      : pkg?.name || "-";
  const selectedItem = items.find((item) => item.id === selected);

  const metodeLabel =
    selected === "manual"
      ? "Transfer Manual"
      : selectedItem?.name || channels[selected]?.[1] || selected || "-";

  const packageSummary = (
    <div className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold hidden md:block">Ringkasan Pesanan</h2>
      <div className="flex justify-between text-sm">
        <span className="text-white/70">Paket</span>
        <span>{paketLabel}</span>
      </div>
      <div className="flex justify-between text-sm">
        <span className="text-white/70">Metode</span>
        <span>{metodeLabel}</span>
      </div>
      <hr className="border-white/15 my-1" />
      <div className="flex justify-between text-sm">
        <span className="text-white/70">Harga paket</span>
        <span>Rp{formatRp(pkg?.price)}</span>
      </div>
      <div className="flex justify-between text-sm">
        <span className="text-white/70">Total Bayar</span>
        <span className="text-lg font-bold text-[#33E5F2]">
          Rp{formatRp(pkg?.price)}
        </span>
      </div>
      {(paymentId || orderId) && (
        <button
          type="button"
          disabled={busy}
          onClick={cancelPending}
          className="mt-3 w-full rounded-full border border-[#ff5c72] py-2 text-[#ff7b8b] font-semibold disabled:opacity-50"
        >
          {busy ? "Memproses…" : "Batalkan Pembayaran"}
        </button>
      )}
    </div>
  );

  const done = useCallback(async () => {
    if (!orderId) return;
    setBusy(true);
    setError("");
    let lastStatus = "pending";
    try {
      // Xendit completes the client session before the webhook necessarily
      // reaches our API. Give the backend time to settle the order instead of
      // treating the first pending response as a payment failure.
      for (let attempt = 0; attempt < 30; attempt += 1) {
        const response = await subscriptionApi.getXenditOrder(orderId);
        const order = response?.data || response;
        lastStatus = String(order?.status || "pending").toLowerCase();
        if (["paid", "completed", "success"].includes(lastStatus)) {
          onPaymentSuccess?.(pkg?.name);
          return;
        }
        if (
          ["failed", "expired", "canceled", "cancelled"].includes(lastStatus)
        ) {
          setError(
            "Pembayaran tidak berhasil. Silakan pilih metode pembayaran lain.",
          );
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 4000));
      }
      setError(
        `Pembayaran belum terkonfirmasi (${lastStatus}). Silakan cek status lagi.`,
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }, [onPaymentSuccess, orderId, pkg?.name]);

  const manual = () =>
    onCheckoutManual?.(
      {
        id: pkg.id,
        name: pkg.name,
        priceMonthly: pkg.price,
        priceTotal: null,
        billingCycle: "monthly",
      },
      null,
    );

  if (guardLoading || (pendingCheck.isPending && !paymentId)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0D0B2E] text-white">
        <Loader2 className="animate-spin" aria-label="Memuat pembayaran" />
      </div>
    );
  }

  return (
    <div
      className="min-h-screen relative overflow-hidden text-white"
      style={{
        backgroundImage: `url(${bgDesktop})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      }}
    >
      {/* <button onClick={() => console.log({ pkg, items })}>log</button> */}
      <div className="relative z-10 max-w-6xl mx-auto px-5 py-6">
        <div className="flex justify-between items-center mb-10">
          <button
            onClick={onBack}
            className="flex items-center gap-1 text-white/70"
          >
            <ChevronLeft size={18} />
            <span className="hidden md:block">Kembali</span>
          </button>
          <Logo />
          <ProfileMenu user={user} onSignOut={onSignOut} />
        </div>
        <h1 className="text-2xl md:text-3xl font-semibold md:font-bold">
          Pilih Metode Pembayaran
        </h1>
        {error && (
          <p role="alert" className="mt-5 text-[#ff9eaa]">
            {error}
          </p>
        )}
        {!pkg ? (
          <Loader2 className="animate-spin mt-8" />
        ) : session ? (
          <div className="mt-8 grid lg:grid-cols-[1.35fr_.85fr] gap-10 items-start">
            <div className="rounded-3xl border border-white/15 bg-white/10 p-6">
              <h2 className="text-xl font-semibold mb-5">
                Bayar dengan {channels[selected]?.[1] || selected}
              </h2>
              <XenditPaymentForm
                session={session}
                channelCode={channelCodeFor(
                  items.find((item) => item.id === selected) || {
                    id: selected,
                  },
                )}
                onDone={done}
              />
            </div>
            <aside className="rounded-3xl border border-white/15 bg-white/15 p-6">
              {packageSummary}
            </aside>
          </div>
        ) : (
          <div className="mt-8 pb-32 lg:pb-0 grid lg:grid-cols-[1.35fr_.85fr] gap-10 items-start">
            <div className="grid gap-4">
              {/* Mobile Top Summary */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => setMobileSummaryOpen((o) => !o)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setMobileSummaryOpen((o) => !o);
                  }
                }}
                className="lg:hidden rounded-2xl border border-white/15 bg-white/5 p-5 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <strong className="block">Paket {paketLabel}</strong>
                    <span className="block text-xs text-white/55 mt-0.5">
                      Masa aktif Dimulai setelah pembayaran berhasil
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <strong className="text-base font-bold text-[#33E5F2]">
                      Rp{formatRp(pkg?.price)}
                    </strong>
                    <ChevronDown
                      size={18}
                      className={cn("transition-transform", mobileSummaryOpen && "rotate-180")}
                    />
                  </div>
                </div>
                {mobileSummaryOpen && (
                  <>
                    <hr className="border-white/15 my-3" />
                    {packageSummary}
                  </>
                )}
              </div>
              {/* Transfer Manual */}
              <div className="rounded-2xl border border-white/15 bg-white/5 p-5 grid gap-3">
                <p className="text-xs font-semibold tracking-wide text-white/60">
                  Transfer Manual
                </p>
                <button
                  type="button"
                  onClick={() => setSelected("manual")}
                  className={cn(
                    "w-full text-left rounded-2xl border-2 p-4 flex items-center gap-3 transition-colors",
                    selected === "manual"
                      ? "border-[#3B82F6] bg-[#3B82F6]/20"
                      : "border-transparent",
                  )}
                >
                  <PaymentRadio active={selected === "manual"} />
                  <img
                    src={smallMandiri}
                    alt="Mandiri"
                    className="h-5 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <strong className="block">Transfer Manual</strong>
                    <span className="block text-sm text-white/55 mt-0.5">
                      Transfer ke rekening Mandiri, unggah bukti, dicek admin
                      maks. 1×24 jam.
                    </span>
                  </div>
                  <span className="text-xs text-white/70 shrink-0 hidden md:block">
                    Tanpa biaya layanan
                  </span>
                </button>
              </div>

              {/* PEMBAYARAN OTOMATIS  */}
              <div className="rounded-2xl border border-white/15 bg-white/5 p-5 grid gap-0">
                <p className="text-xs font-semibold tracking-wide text-white/60 mb-5">
                  PEMBAYARAN OTOMATIS · langsung aktif, tanpa unggah bukti · ada
                  biaya layanan
                </p>
                {regularItems.map(renderChannel)}
                {walletItems.length > 0 && (
                  <>
                    <div className="w-full px-[18px]">
                      <div className="w-full h-[1px] bg-white/15" />
                    </div>
                    <div className="overflow-hidden">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setWalletOpen((open) => !open)}
                        className="w-full flex items-center justify-between text-left p-5"
                      >
                        <div className="flex flex-col gap-1">
                          <strong>E-Wallet</strong>
                          <span className="text-sm text-white/55">
                            Bayar dari aplikasi e-wallet.
                          </span>
                          <div className="flex flex-wrap items-center gap-2 mt-1">
                            {walletItems.map(
                              (item) =>
                                CHANNEL_ICONS[item.id] && (
                                  <img
                                    key={item.id}
                                    src={CHANNEL_ICONS[item.id]}
                                    alt={channelLabelFor(item)}
                                    className="h-[18px]"
                                  />
                                ),
                            )}
                          </div>
                        </div>
                        <ChevronDown
                          size={20}
                          className={cn(
                            "transition-transform shrink-0",
                            walletOpen && "rotate-180",
                          )}
                        />
                      </button>
                      {walletOpen && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 px-3 pb-3">
                          {walletItems.map(renderGroupItem)}
                        </div>
                      )}
                    </div>
                  </>
                )}
                {vaItems.length > 0 && (
                  <>
                    <div className="w-full px-[18px]">
                      <div className="w-full h-[1px] bg-white/15" />
                    </div>
                    <div className="overflow-hidden">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setVaOpen((open) => !open)}
                        className="w-full flex items-center justify-between text-left p-5"
                      >
                        <div className="flex flex-col gap-1">
                          <strong>Virtual Account</strong>
                          <span className="text-sm text-white/55">
                            Transfer ke nomor rekening khusus, dicek otomatis.
                          </span>
                          <div className="flex flex-wrap items-center gap-2 mt-1">
                            {vaItems.map(
                              (item) =>
                                CHANNEL_ICONS[item.id] && (
                                  <img
                                    key={item.id}
                                    src={CHANNEL_ICONS[item.id]}
                                    alt={channelLabelFor(item)}
                                    className="h-[18px] shrink-0"
                                  />
                                ),
                            )}
                          </div>
                        </div>
                        <ChevronDown
                          size={20}
                          className={cn(
                            "transition-transform shrink-0",
                            vaOpen && "rotate-180",
                          )}
                        />
                      </button>
                      {vaOpen && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 px-3 pb-3">
                          {vaItems.map(renderGroupItem)}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
            <aside className="hidden lg:block rounded-2xl border border-white/15 bg-white/5 p-6">
              {packageSummary}
              <button
                className="bg-white text-black rounded-full py-2 w-full font-semibold mt-4"
                disabled={busy || !selected}
                onClick={pay}
              >
                {busy ? "Membuat pembayaran…" : "Lanjutkan Pembayaran"}
              </button>
            </aside>
            <div className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-[#061446F5] border-t border-white/12 px-5 py-4">
              <div className="flex justify-between items-center gap-4">
                <div className="min-w-0">
                  <span className="block text-xs text-white/60">Metode terpilih</span>
                  <span className="block text-sm font-medium truncate">{metodeLabel}</span>
                </div>
                <div className="text-right shrink-0">
                  <span className="block text-xs text-white/60">Total</span>
                  <strong className="block text-base font-bold text-[#33E5F2]">
                    Rp{formatRp(pkg?.price)}
                  </strong>
                </div>
              </div>
              <button
                className="bg-white text-black rounded-full py-2.5 w-full font-semibold mt-3 disabled:opacity-50"
                disabled={busy || !selected}
                onClick={pay}
              >
                {busy ? "Membuat pembayaran…" : "Lanjutkan Pembayaran"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
