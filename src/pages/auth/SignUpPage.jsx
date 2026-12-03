import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Loader2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RightPanel } from "@/components/layout/RightPanel";
import { StepBar, StepProgress } from "@/components/layout/StepIndicator";
import { IconInput, TogglePassword } from "@/components/shared/IconInput";
import { DateField } from "@/components/shared/DateField";
import { authApi, regionsApi } from "@/lib/api";
import { ID_MONTHS as MONTHS, withBase, abbrevRegion } from "@/lib/format";
import { getPasswordRules, isPasswordValid } from "@/lib/password";
import { translateApiError } from "@/lib/errorMessages";
// Dipin ke bad-words 3.x: rilis 4.0.0 (masih `latest` di npm) di-publish tanpa
// folder `dist/` yang ditunjuk package.json-nya, jadi build gagal me-resolve-nya.
// v3 mengekspor Filter sebagai default, bukan named export.
import Filter from 'bad-words';

const filter = new Filter();
const indonesianBadWords = [
  "anjing", "njing", "anying", "asu", "babi", "celeng", "monyet", "kunyuk",
  "kampret", "bajingan", "bangsat", "keparat", "ngepet",
  "goblok", "tolol", "bego", "dongo", "idiot", "geblek", "oranggila", "sinting", "sarap", "udik",
  "ngentot", "ngewe", "memek", "kontol", "peler", "jembut", "bawok", "sange", "bokep", "porno", "bugil", "cipok",
  "lonte", "pelacur", "perek", "sundal", "kimpek", "jablay", "banci",
  "tai", "berak", "telek", "sampah", "jahanam",
  // Slur etnis/penghinaan (bukan sekadar penyebutan identitas) tetap diblokir.
  // Kata identitas/agama netral (cina/islam/kristen/yahudi/budha/hindu/komunis/pki)
  // SENGAJA tidak dimasukkan: memblokirnya menolak nama & nama sekolah yang sah
  // (mis. "Sekolah Kristen ...", "SD Islam ..."). Filter SARA jangan nabrak identitas.
  "kafir", "cokin", "tiko"
];
filter.addWords(...indonesianBadWords);

const ERR_INPUT =
  "!border-red-500 focus-visible:!border-red-500 focus-visible:ring-red-200";
// Placeholder dropdown "langkah berikutnya" (mis. Kab/Kota atau Bulan) saat
// pasangannya (Provinsi / Tahun) sudah terisi tapi field ini belum.
const PLACEHOLDER_HINT =
  "!text-[#D1D3DA] data-[placeholder]:!text-[#D1D3DA] [&_span]:!text-[#D1D3DA]";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_PHONE_RE = /^\+628\d{8,11}$/;
const MOBILE_PHONE_FORMAT_ERROR =
  "Nomor WhatsApp harus diawali 8 dan terdiri dari 9–12 digit setelah +62.";

const asList = (data) =>
  Array.isArray(data) ? data : data?.data || data?.items || [];

export function SignUpPage({ onNavigate, onOtpToken }) {
  // Draft form di sessionStorage (audit #38): step OTP tidak punya tombol back
  // (data sudah ter-submit), tapi draft menjaga isian saat navigasi internal
  // step 1 ↔ 2 dan saat reload /register di tengah jalan.
  const location = useLocation();
  const loadDraft = () => {
    try {
      return JSON.parse(sessionStorage.getItem('signup-draft') || '{}');
    } catch {
      return {};
    }
  };
  const draft = loadDraft();
  const [step, setStep] = useState(location.state?.step ?? draft.step ?? 1);
  const [name, setName] = useState(draft.name || "");
  const [username, setUsername] = useState(draft.username || "");
  const [email, setEmail] = useState(draft.email || "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [birthdate, setBirthdate] = useState(draft.birthdate || "");
  const [schoolName, setSchoolName] = useState(draft.schoolName || "");
  const [mobilePhoneNo, setMobilePhoneNo] = useState(draft.mobilePhoneNo || "");
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [agree, setAgree] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const clearFieldError = (field) =>
    setErrors((prev) => ({ ...prev, [field]: "" }));

  // Lokasi saat ini (Provinsi → Kab/Kota = regionId)
  const [provinces, setProvinces] = useState([]);
  const [provincesLoading, setProvincesLoading] = useState(true);
  const [provinceId, setProvinceId] = useState(draft.provinceId || "");
  const [regencies, setRegencies] = useState([]);
  const [regencyLoading, setRegencyLoading] = useState(false);
  const [regionId, setRegionId] = useState(draft.regionId || "");

  // Kapan pelatihan Gasing pertama (independen — tidak memfilter daerah).
  const [kapanYear, setKapanYear] = useState(draft.kapanYear || "");
  const [kapanMonth, setKapanMonth] = useState(draft.kapanMonth || "");

  // Daerah pelatihan pertama (Provinsi → Kab/Kota = firstTrainingRegionId) —
  // sama polanya seperti "Lokasi kamu saat ini".
  const [trainingProvinceId, setTrainingProvinceId] = useState(draft.trainingProvinceId || "");
  const [trainingRegencies, setTrainingRegencies] = useState([]);
  const [trainingRegencyLoading, setTrainingRegencyLoading] = useState(false);
  const [trainingRegionId, setTrainingRegionId] = useState(draft.trainingRegionId || "");

  // Persist draft tiap ada perubahan (audit #38: Back dari OTP tidak reset).
  useEffect(() => {
    try {
      sessionStorage.setItem(
        'signup-draft',
        JSON.stringify({ step, name, username, email, birthdate, schoolName, mobilePhoneNo, provinceId, regionId, kapanYear, kapanMonth, trainingProvinceId, trainingRegionId })
      );
    } catch {
      /* storage penuh/nonaktif — abaikan */
    }
  }, [step, name, username, email, birthdate, schoolName, mobilePhoneNo, provinceId, regionId, kapanYear, kapanMonth, trainingProvinceId, trainingRegionId]);

  useEffect(() => {
    regionsApi
      .list()
      .then((d) => setProvinces(asList(d)))
      .catch(() => setProvinces([]))
      .finally(() => setProvincesLoading(false));
  }, []);

  // Ambil daftar kab/kota anak suatu provinsi (dipakai Lokasi + Daerah pelatihan).
  const fetchRegencies = (parentId) =>
    regionsApi
      .list({ type: "REGENCY", parentId })
      .then((d) => asList(d))
      .catch(() => []);

  // Restore kab/kota saat kembali dari OTP dengan draft provinceId (audit #38).
  useEffect(() => {
    if (provinceId) {
      setRegencyLoading(true);
      fetchRegencies(provinceId).then((d) => {
        setRegencies(d);
        setRegencyLoading(false);
      });
    }
    if (trainingProvinceId) {
      setTrainingRegencyLoading(true);
      fetchRegencies(trainingProvinceId).then((d) => {
        setTrainingRegencies(d);
        setTrainingRegencyLoading(false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleProvinceChange = (v) => {
    setProvinceId(v);
    setRegionId("");
    setRegencies([]);
    setRegencyLoading(true);
    fetchRegencies(v).then((d) => {
      setRegencies(d);
      setRegencyLoading(false);
    });
  };

  const handleTrainingProvinceChange = (v) => {
    setTrainingProvinceId(v);
    setTrainingRegionId("");
    clearFieldError("trainingRegionId");
    setTrainingRegencies([]);
    setTrainingRegencyLoading(true);
    fetchRegencies(v).then((d) => {
      setTrainingRegencies(d);
      setTrainingRegencyLoading(false);
    });
  };

  // Tahun pelatihan: hanya dari 2024 sampai tahun berjalan (independen,
  // tidak diambil dari sessions).
  const yearOptions = (() => {
    const current = Math.max(new Date().getFullYear(), 2024);
    const years = [];
    for (let y = current; y >= 2024; y -= 1) years.push(String(y));
    return years;
  })();
  const monthOptions = MONTHS.map((_, i) => String(i));

  const handleYearChange = (v) => {
    setKapanYear(v);
    setKapanMonth("");
  };

  const handleMonthChange = (v) => {
    setKapanMonth(v);
  };

  const passwordRules = getPasswordRules(password);
  const allRulesOk = isPasswordValid(password);
  const mobilePhoneError = mobilePhoneNo && !MOBILE_PHONE_RE.test(mobilePhoneNo)
      ? MOBILE_PHONE_FORMAT_ERROR
      : errors.mobilePhoneNo;

  // Semua field step 1 valid (belum termasuk checkbox persetujuan).
  const step1FieldsValid =
    name &&
    username &&
    email &&
    EMAIL_RE.test(email) &&
    mobilePhoneNo &&
    MOBILE_PHONE_RE.test(mobilePhoneNo) &&
    password &&
    allRulesOk &&
    confirm &&
    confirm === password;
  // Tombol Lanjutkan aktif hanya kalau semua field valid + checkbox dicentang.
  const step1Complete = step1FieldsValid && agree;

  const step2Complete =
    birthdate &&
    provinceId &&
    regionId &&
    kapanYear &&
    kapanMonth &&
    trainingRegionId &&
    schoolName;
  // Checklist password hanya tampil saat field password sedang fokus (bukan lagi
  // setelah blur walau ada isi). onBlur ikon mata dijaga preventDefault → tak kedip.
  const showPasswordRules = passwordFocused;

  const handleNextToData = async () => {
    const next = {};
    if (!name) next.name = "Nama lengkap wajib diisi.";
    else if (filter.isProfane(name))
      next.name = "Nama mengandung kata yang tidak pantas atau unsur SARA.";

    if (!username) next.username = "Username wajib diisi.";
    else if (username.length < 5)
      next.username = "Username minimal 5 karakter.";
    else if (username.length > 20)
      next.username = "Maksimal 20 karakter.";
    else if (!/^[a-z][a-z0-9_]*$/.test(username))
      next.username =
        "Username harus diawali huruf kecil dan hanya berisi huruf kecil, angka, dan underscore.";
    else if (filter.isProfane(username.replace(/_/g, ' ')))
      next.username = "Username mengandung kata yang tidak pantas atau unsur SARA.";

    if (!email) next.email = "Email wajib diisi.";
    else if (!EMAIL_RE.test(email)) next.email = "Format email tidak sesuai.";

    if (!mobilePhoneNo) next.mobilePhoneNo = "Nomor WhatsApp wajib diisi.";
    else if (!MOBILE_PHONE_RE.test(mobilePhoneNo))
      next.mobilePhoneNo = MOBILE_PHONE_FORMAT_ERROR;

    if (!password) next.password = "Password wajib diisi.";
    else if (!allRulesOk)
      next.password = "Password belum memenuhi semua ketentuan.";

    if (!confirm) next.confirm = "Konfirmasi password wajib diisi.";
    else if (password !== confirm)
      next.confirm = "Konfirmasi password tidak cocok.";

    if (!agree)
      next.agree =
        "Kamu harus menyetujui Ketentuan Layanan & Kebijakan Privasi.";

    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }

    setErrors({});
    setLoading(true);
    try {
      const result = await authApi.checkEmail(email);
      if (result?.exists) {
        setErrors({ email: "Email sudah terdaftar. Silakan login atau gunakan email lain." });
        return;
      }
      setStep(2);
    } catch (e) {
      setErrors({ email: translateApiError(e.message || "") });
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    const next = {};
    if (!birthdate) next.birthdate = "Tanggal lahir wajib diisi.";
    if (!regionId) next.regionId = "Lokasi kamu wajib dipilih.";
    if (!trainingRegionId)
      next.trainingRegionId = "Lokasi pelatihan wajib dipilih.";
    if (!schoolName) next.schoolName = "Nama sekolah wajib diisi.";
    else if (schoolName.length > 100)
      next.schoolName = "Nama sekolah terlalu panjang. Maksimal 100 karakter.";
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }

    setErrors({});
    setLoading(true);
    try {
      // Endpoint /auth/register mengharapkan tahun/bulan + region (kab/kota)
      // pelatihan pertama.
      const data = await authApi.register({
        username,
        email,
        password,
        name,
        birthdate,
        regionId,
        firstTrainingYear: Number(kapanYear),
        firstTrainingMonth: Number(kapanMonth) + 1, // kapanMonth 0-based (getMonth)
        firstTrainingRegionId: trainingRegionId,
        schoolName,
        mobilePhoneNo,
      });
      onOtpToken(data.token, email, null, 'register');
      try {
        sessionStorage.removeItem('signup-draft');
      } catch {
        /* noop */
      }
      onNavigate("signup-otp");
    } catch (e) {
      // Routing field pakai teks mentah e.message (biar keyword sniff akurat);
      // yang ditampilkan ke user tetap versi terjemahan.
      const msg = e.message || "";
      const msgLower = msg.toLowerCase();
      const displayMsg = translateApiError(msg);
      if (msgLower.includes("username")) {
        setErrors({ username: displayMsg });
        setStep(1);
      } else if (msgLower.includes("email")) {
        setErrors({ email: displayMsg });
        setStep(1);
      } else if (msgLower.includes("password")) {
        setErrors({ password: displayMsg });
        setStep(1);
      } else if (msgLower.includes("phone") || msgLower.includes("mobile") || msgLower.includes("nomor")) {
        setErrors({ mobilePhoneNo: displayMsg });
      } else {
        setErrors({ general: displayMsg });
      }
    } finally {
      setLoading(false);
    }
  };

  // Satu definisi CTA per-step; dipakai di footer sticky (mobile + desktop app-shell).
  const cta =
    step === 1 ? (
      <Button
        className="w-full rounded-full"
        onClick={handleNextToData}
        disabled={loading || !step1Complete}
      >
        Lanjutkan
      </Button>
    ) : (
      <>
        <Button
          className="w-full rounded-full"
          onClick={handleRegister}
          disabled={loading || !step2Complete}
        >
          {loading ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Mendaftarkan...
            </>
          ) : (
            "Konfirmasi"
          )}
        </Button>

        {step === 2 &&
          <div className="font-medium text-center text-xs text-[#81858F]">Sebelum konfirmasi, pastikan semua data yang kamu masukkan sudah benar.</div>
        }
      </>
    );

  // Link "Log In" (step 1 saja). Desktop app-shell menaruhnya di footer sticky
  // (di bawah CTA, sesuai desain). Mobile tetap pakai versi di dalam konten.
  const loginLink = (
    <p className="text-sm text-center text-muted-foreground">
      Sudah punya akun?{" "}
      <button
        onClick={() => onNavigate("login")}
        className="font-bold text-[#0033EC] underline underline-offset-2 hover:text-[#0033EC]/80 transition-colors"
      >
        Log In
      </button>
    </p>
  );

  // Isi footer sticky: CTA + link Log In (step 1, desktop saja — mobile tidak
  // perlu). Step 2 tetap render placeholder `invisible` (tinggi tetap dipesan)
  // supaya tinggi container CTA identik antar-step.
  const footerNode = (
    <div className="space-y-4">
      {cta}
      <div
        className="hidden lg:block"
        aria-hidden={step !== 1}
      >
        {step === 1 ? loginLink : <p className="text-sm text-center invisible">{"\u00A0"}</p>}
      </div>
    </div >
  );

  // Spacer fleksibel desktop app-shell (flex item area scroll). Ngisi ruang kosong:
  // step padat → nyusut ke min, step pendek (OTP) → mekar sampai max 148.
  // gapTop = title→body (min 20), gapBottom = body→cta (min 40). Mobile: disembunyiin.
  const gapTop = (
    <div aria-hidden className="hidden lg:block flex-1 min-h-[20px] max-h-[148px]" />
  );
  // Jarak body→CTA FIXED 40px di step 1 & 2 supaya IDENTIK. Karena footer nempel
  // bawah, gapBottom fixed bikin button selalu 40px di bawah body. Slack diserap
  // gapTop; link "Log In" di footer step 1 pun nyolong dari gapTop, bukan sini —
  // jadi jarak ke button "Lanjutkan" gak kehitung link tsb.
  const gapBottom = (
    <div aria-hidden className="hidden lg:block h-10 shrink-0" />
  );

  return (
    <RightPanel
      stickyFooter={footerNode}
      lockDesktop
      lgContentJustify="lg:justify-start"
      progress={step === 1 ? 1 / 3 : 2 / 3}
      topBar={
        <>
          {/* MOBILE: header lama (back + judul + close) + fill bar dari RightPanel. */}
          <div className="lg:hidden">
            <StepBar
              title={step === 1 ? "Data Akun" : "Data Pribadi"}
              onBack={step === 2 ? () => setStep(1) : undefined}
              onClose={() => onNavigate("login")}
            />
          </div>
          {/* DESKTOP: progress tersegmen + counter + back bulat. Step 1 tanpa back (audit #13). */}
          <div className="hidden lg:block">
            <StepProgress
              current={step}
              total={3}
              onBack={step === 2 ? () => setStep(1) : undefined}
            />
          </div>
        </>
      }
    >
      {step === 1 ? (
        <>
          <h1 className="hidden lg:block text-center text-2xl font-bold lg:font-semibold text-foreground animate-fade-in-up">
            Data Akun
          </h1>
          <div className="space-y-6 animate-fade-in-up delay-200 lg:shrink-0 md:mt-5">
            {errors.general && (
              <p className="text-sm text-red-500 text-center">
                {errors.general}
              </p>
            )}
            <div className="space-y-2 lg:space-y-2">
              <Label className="text-[13px] font-medium">Nama Lengkap</Label>
              <Input
                type="text"
                placeholder="Cth: Budi Susanto"
                value={name}
                className={`placeholder:text-[#81858F] ${errors.name ? ERR_INPUT : ""}`}
                onChange={(e) => {
                  setName(e.target.value);
                  clearFieldError("name");
                }}
              />
              {errors.name && (
                <p className="text-xs text-red-500 !mt-1">{errors.name}</p>
              )}
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-5">
              <div className="space-y-2 lg:space-y-2">
                <Label className="text-[13px] font-medium">Username</Label>
                <Input
                  type="text"
                  placeholder="Min. 5 karakter"
                  value={username.toLowerCase()}
                  maxLength={20}
                  className={`placeholder:text-[#81858F] ${errors.username ? ERR_INPUT : ""}`}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    clearFieldError("username");
                  }}
                />
                {errors.username && (
                  <p className="text-xs text-red-500 !mt-1">{errors.username}</p>
                )}
              </div>
              <div className="space-y-2 lg:space-y-2">
                <Label className="text-[13px] font-medium">Email</Label>
                <Input
                  type="email"
                  placeholder="aku@gmail.com"
                  value={email}
                  className={`placeholder:text-[#81858F] ${errors.email ? ERR_INPUT : ""}`}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError("email");
                  }}
                />
                {errors.email && (
                  <p className="text-xs text-red-500">{errors.email}</p>
                )}
              </div>
            </div>
            <div className="space-y-2 lg:space-y-2">
              <Label className="text-[13px] font-medium leading-normal">
                Nomor WhatsApp
              </Label>
              <div className="flex gap-1">
                <input
                  type="text"
                  value="+62"
                  disabled
                  className="w-14 rounded-l-full border bg-muted/40 text-black/80 text-sm font-medium text-center"
                  aria-label="Kode negara"
                />
                <Input
                  type="tel"
                  inputMode="numeric"
                  placeholder="812345..."
                  value={mobilePhoneNo.replace(/^\+62/, "")}
                  maxLength={12}
                  className={`flex-1 rounded-l-none placeholder:text-[#81858F] ${mobilePhoneError ? ERR_INPUT : ""}`}
                  onChange={(e) => {
                    const subscriber = e.target.value.replace(/\D/g, "");
                    if (subscriber && !subscriber.startsWith("8")) return;
                    setMobilePhoneNo(subscriber ? `+62${subscriber}` : "");
                    clearFieldError("mobilePhoneNo");
                  }}
                />
              </div>
              <p className={mobilePhoneError ? "text-xs text-red-500" : "text-xs text-black"}>
                {mobilePhoneError || "Contoh: 81234567890 (tanpa 0)"}
              </p>
            </div>

            <div className="space-y-2 lg:space-y-2">
              <Label className="text-[13px] font-medium">Password</Label>
              <IconInput
                type={showPass ? "text" : "password"}
                placeholder="Password unikmu"
                value={password}
                className={errors.password ? ERR_INPUT : ""}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError("password");
                }}
                onFocus={() => setPasswordFocused(true)}
                onBlur={() => setPasswordFocused(false)}
                iconRight={
                  <TogglePassword
                    show={showPass}
                    onToggle={() => setShowPass((v) => !v)}
                  />
                }
              />
              {errors.password && (
                <p className="text-xs text-red-500">{errors.password}</p>
              )}
              {showPasswordRules && (
                <div className="space-y-3 pt-1 animate-in fade-in slide-in-from-top-1">
                  <p className="text-[13px] lg:text-[12px] font-regular lg:font-medium text-foreground">
                    Password harus memiliki:
                  </p>
                  <ul className="space-y-3 lg:space-y-2">
                    {passwordRules.map((rule) => (
                      <li
                        key={rule.label}
                        className={`flex items-center gap-2 text-[12px] transition-colors ${rule.ok ? "text-green-600" : "text-muted-foreground"
                          }`}
                      >
                        {rule.ok ? (
                          <span className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full bg-green-600 text-white">
                            <Check size={11} strokeWidth={3} />
                          </span>
                        ) : (
                          <div className="h-4 w-4 flex-shrink-0 rounded-full border-[1.5px] border-dashed border-muted-foreground/50" />
                        )}
                        {rule.label}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="space-y-2 lg:space-y-2">
              <Label className="text-[13px] font-medium">
                Konfirmasi Password
              </Label>
              <IconInput
                type={showConfirm ? "text" : "password"}
                placeholder="Konfirmasi password"
                value={confirm}
                disabled={!password}
                className={errors.confirm ? ERR_INPUT : "disabled:bg-muted/40 "}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  clearFieldError("confirm");
                }}
                iconRight={
                  <TogglePassword
                    show={showConfirm}
                    onToggle={() => setShowConfirm((v) => !v)}
                  />
                }
              />
              {errors.confirm ? (
                <p className="text-xs text-red-500 !mt-1">{errors.confirm}</p>
              ) : confirm && confirm !== password ? (
                <p className="text-xs text-red-500 !mt-1">Password tidak cocok.</p>
              ) : confirm && confirm === password ? (
                <p className="flex items-center gap-1 text-xs text-green-600 !mt-1">
                  <Check size={12} strokeWidth={3} /> Password cocok.
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5 lg:space-y-2">
              <div className="flex items-start gap-3">
                <Checkbox
                  id="agree"
                  checked={agree}
                  onCheckedChange={(v) => {
                    setAgree(v === true);
                    clearFieldError("agree");
                  }}
                  className="mt-0.5 border-[#B8BCC8]"
                />
                <Label
                  htmlFor="agree"
                  className="!text-[12px] lg:!text-[14px] font-medium leading-snug text-muted-foreground cursor-pointer"
                >
                  Dengan mendaftar akun, saya menyetujui{" "}
                  <a
                    href={withBase("/register/id/TOS")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-medium text-[#0033EC] hover:text-[#0033EC]/80"
                  >
                    Ketentuan Layanan
                  </a>{" "}
                  &amp;{" "}
                  <a
                    href={withBase("/register/id/privacy")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-medium text-[#0033EC] hover:text-[#0033EC]/80"
                  >
                    Kebijakan Privasi
                  </a>{" "}
                  Sarang Gasing.
                </Label>
              </div>
              {errors.agree && (
                <p className="text-xs text-red-500">{errors.agree}</p>
              )}
            </div>
          </div>
          {gapBottom}
        </>
      ) : (
        <>
          <h1 className="hidden lg:block text-center text-2xl font-bold lg:font-semibold text-foreground animate-fade-in-up">
            Data Pribadi
          </h1>
          {/* Desktop dirapetin (lg:space-y-4, 16px) supaya step 2 fit tanpa scroll
              di viewport 1366x768 dengan rules jarak yang ada. Mobile tetap 16px. */}
          <div className="space-y-6 animate-fade-in-up delay-200 lg:shrink-0">
            {errors.general && (
              <p className="text-sm text-red-500 text-center">
                {errors.general}
              </p>
            )}
            <div className="space-y-2 lg:space-y-2">
              <Label className="text-[13px] font-medium">Tanggal Lahir</Label>
              <DateField
                value={birthdate}
                className={errors.birthdate ? ERR_INPUT : ""}
                onChange={(e) => {
                  setBirthdate(e.target.value);
                  clearFieldError("birthdate");
                }}
              />
              {errors.birthdate && (
                <p className="text-xs text-red-500">{errors.birthdate}</p>
              )}
            </div>

            <div className="space-y-2 lg:space-y-2">
              <Label className="text-[13px] font-medium">
                Lokasi kamu saat ini
              </Label>
              <div className="grid grid-cols-2 gap-2 lg:gap-5">
                <Select
                  value={provinceId}
                  onValueChange={handleProvinceChange}
                  disabled={provincesLoading}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={
                        provincesLoading ? "Memuat..." : "Pilih Provinsi"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {provinces.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.regionName || p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={regionId}
                  onValueChange={(v) => {
                    setRegionId(v);
                    clearFieldError("regionId");
                  }}
                  disabled={!provinceId || regencyLoading}
                >
                  <SelectTrigger
                    className={`${errors.regionId ? ERR_INPUT : ""} ${provinceId && !regionId ? PLACEHOLDER_HINT : ""
                      }`}
                  >
                    <SelectValue
                      placeholder={
                        regencyLoading ? "Memuat..." : "Pilih Kab./Kota"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {regencies.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {abbrevRegion(r.regionName || r.name)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {errors.regionId && (
                <p className="text-xs text-red-500">{errors.regionId}</p>
              )}
            </div>

            <div className="space-y-2 lg:space-y-2">
              <Label className="text-[13px] font-medium leading-normal">
                Kapan kamu mendapat pelatihan Gasing pertama?
              </Label>
              <div className="grid grid-cols-2 gap-2 lg:gap-5">
                <Select
                  value={kapanYear}
                  onValueChange={handleYearChange}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Tahun" />
                  </SelectTrigger>
                  <SelectContent>
                    {yearOptions.map((year) => (
                      <SelectItem key={year} value={year}>
                        {year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={kapanMonth}
                  onValueChange={handleMonthChange}
                  disabled={!kapanYear}
                >
                  <SelectTrigger
                    className={
                      kapanYear && !kapanMonth ? PLACEHOLDER_HINT : ""
                    }
                  >
                    <SelectValue placeholder="Bulan" />
                  </SelectTrigger>
                  <SelectContent>
                    {monthOptions.map((m) => (
                      <SelectItem key={m} value={m}>
                        {MONTHS[Number(m)]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2 lg:space-y-2">
              <Label className="text-[13px] font-medium leading-normal">
                Daerah pelatihan pertama?
              </Label>
              <div className="grid grid-cols-2 gap-2 lg:gap-5">
                <Select
                  value={trainingProvinceId}
                  onValueChange={handleTrainingProvinceChange}
                  disabled={provincesLoading}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={
                        provincesLoading ? "Memuat..." : "Pilih Provinsi"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {provinces.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.regionName || p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={trainingRegionId}
                  onValueChange={(v) => {
                    setTrainingRegionId(v);
                    clearFieldError("trainingRegionId");
                  }}
                  disabled={!trainingProvinceId || trainingRegencyLoading}
                >
                  <SelectTrigger
                    className={`${errors.trainingRegionId ? ERR_INPUT : ""} ${trainingProvinceId && !trainingRegionId ? PLACEHOLDER_HINT : ""
                      }`}
                  >
                    <SelectValue
                      placeholder={
                        trainingRegencyLoading ? "Memuat..." : "Pilih Kab./Kota"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {trainingRegencies.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {abbrevRegion(r.regionName || r.name)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {errors.trainingRegionId && (
                <p className="text-xs text-red-500">{errors.trainingRegionId}</p>
              )}
            </div>

            <div className="space-y-2 lg:space-y-2">
              <Label className="text-[13px] font-medium leading-normal">
                Sekolah asal kamu saat pelatihan Gasing pertama?
              </Label>
              <Input
                placeholder="Nama sekolah"
                value={schoolName}
                maxLength={100}
                className={`placeholder:text-[#81858F] ${errors.schoolName ? ERR_INPUT : ""}`}
                onChange={(e) => {
                  setSchoolName(e.target.value);
                  clearFieldError("schoolName");
                }}
              />
              <p className="text-xs text-[#81858F] text-right">{schoolName.length}/100</p>
              {errors.schoolName && (
                <p className="text-xs text-red-500">{errors.schoolName}</p>
              )}
            </div>
          </div>
          {gapBottom}
        </>
      )}
    </RightPanel>
  );
}
