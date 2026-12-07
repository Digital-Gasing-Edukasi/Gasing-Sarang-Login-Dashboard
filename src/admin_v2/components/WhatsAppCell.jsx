import { useState } from "react";
import { OverflowText } from "./OverflowText.jsx";
import { revealUserPhone } from "../../lib/api/admin.js";
import { Button } from "./ui/button.jsx";
import { Input } from "./ui/input.jsx";
import { Label } from "./ui/label.jsx";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog.jsx";

export function WhatsAppCell({ value, userId }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [decryptedPhone, setDecryptedPhone] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!value) {
    return <span className="text-sm text-orange-500">Belum diisi</span>;
  }

  if (decryptedPhone) {
    const phone = decryptedPhone.replace(/^\+62/, "");
    return <OverflowText value={`+62 ${phone}`} className="text-sm text-foreground" />;
  }

  const phone = String(value).replace(/^\+62/, "");
  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const result = await revealUserPhone(userId, password);
      const decrypted = result?.data?.mobilePhoneNo;
      if (!decrypted) setError("Nomor WhatsApp tidak ditemukan.");
      else {
        setDecryptedPhone(decrypted);
        setOpen(false);
      }
    } catch (err) {
      setError(err.message || "Gagal membuka nomor WhatsApp.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button type="button" className="text-sm font-medium text-blue-600 underline hover:text-blue-800" onClick={() => { setPassword(""); setError(""); setOpen(true); }}>
        {`+62 ${phone}`}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Lihat nomor WhatsApp</DialogTitle>
            <DialogDescription>Masukkan kata sandi untuk melihat data nomor WhatsApp</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="whatsapp-vault-password">Password</Label>
              <Input id="whatsapp-vault-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} disabled={loading} autoFocus />
              {error && <p className="text-sm text-red-500">{error}</p>}
            </div>
            <DialogFooter>
              <Button type="submit" disabled={!password || loading}>{loading ? "Memuat..." : "Lihat nomor"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
