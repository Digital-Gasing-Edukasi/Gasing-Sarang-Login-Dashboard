import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { cn } from "../../../lib/utils.js";
import { Button } from "../../../components/ui/button.jsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../../components/ui/dialog.jsx";
import { Input } from "../../../components/ui/input.jsx";
import { Label } from "../../../components/ui/label.jsx";
import { Textarea } from "../../../components/ui/textarea.jsx";
import {
  buildVirtualTopicPayload,
  createVirtualTopic,
} from "../discourse.js";

function ToggleField({ id, label, description, checked, onCheckedChange }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="space-y-1">
        <Label htmlFor={id}>{label}</Label>
        <p id={`${id}-description`} className="text-xs text-muted-foreground">
          {description}
        </p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={checked}
        aria-describedby={`${id}-description`}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
          checked ? "bg-primary" : "bg-input",
        )}
      >
        <span
          className={cn(
            "inline-block h-5 w-5 rounded-full bg-white transition-transform",
            checked ? "translate-x-5" : "translate-x-0.5",
          )}
        />
      </button>
    </div>
  );
}

export function CreateVirtualDialog({ open, onClose, onCreated }) {
  const [title, setTitle] = useState("");
  const [speakers, setSpeakers] = useState("");
  const [maxAttendees, setMaxAttendees] = useState("");
  const [eventStart, setEventStart] = useState("");
  const [eventEnd, setEventEnd] = useState("");
  const [isAllDay, setIsAllDay] = useState(false);
  const [isVip, setIsVip] = useState(false);
  const [description, setDescription] = useState("");
  const [thumbnail, setThumbnail] = useState(null);
  const [thumbnailPreview, setThumbnailPreview] = useState("");
  const [thumbnailError, setThumbnailError] = useState("");
  const fileInputRef = useRef(null);
  const thumbnailPreviewRef = useRef("");
  const {
    mutate,
    reset,
    isPending,
    isError,
    error,
  } = useMutation({ mutationFn: createVirtualTopic, onSuccess: onCreated });

  const clearThumbnail = useCallback(() => {
    if (thumbnailPreviewRef.current) {
      URL.revokeObjectURL(thumbnailPreviewRef.current);
      thumbnailPreviewRef.current = "";
    }
    setThumbnail(null);
    setThumbnailPreview("");
    setThumbnailError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  useEffect(
    () => () => {
      if (thumbnailPreviewRef.current) {
        URL.revokeObjectURL(thumbnailPreviewRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (open) {
      setTitle("");
      setSpeakers("");
      setMaxAttendees("");
      setEventStart("");
      setEventEnd("");
      setIsAllDay(false);
      setIsVip(false);
      setDescription("");
      clearThumbnail();
      reset();
    }
  }, [clearThumbnail, open, reset]);

  const handleOpenChange = (nextOpen) => {
    if (nextOpen) return;
    if (isPending) return;
    setTitle("");
    setSpeakers("");
    setMaxAttendees("");
    setEventStart("");
    setEventEnd("");
    setIsAllDay(false);
    setIsVip(false);
    setDescription("");
    clearThumbnail();
    reset();
    onClose?.();
  };

  const handleThumbnailChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      clearThumbnail();
      setThumbnailError("Pilih file gambar.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      clearThumbnail();
      setThumbnailError("Ukuran thumbnail maksimal 2 MB.");
      return;
    }

    if (thumbnailPreviewRef.current) {
      URL.revokeObjectURL(thumbnailPreviewRef.current);
    }
    const previewUrl = URL.createObjectURL(file);
    thumbnailPreviewRef.current = previewUrl;
    setThumbnail(file);
    setThumbnailPreview(previewUrl);
    setThumbnailError("");
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (thumbnailError) return;

    mutate(
      {
        payload: buildVirtualTopicPayload({
          title,
          speakers,
          maxAttendees,
          eventStart,
          eventEnd,
          isAllDay,
          isVip,
          description,
        }),
        thumbnail,
      },
    );
  };

  const maxAttendeesValid =
    !maxAttendees || /^[1-9]\d*$/.test(maxAttendees);
  const endBeforeStart =
    !isAllDay && eventStart && eventEnd && eventEnd <= eventStart;
  const canSubmit =
    title.trim() &&
    eventStart &&
    (isAllDay || (eventEnd && !endBeforeStart)) &&
    description.trim() &&
    maxAttendeesValid;

  const handleAllDayChange = (nextValue) => {
    setIsAllDay(nextValue);
    setEventStart((current) => {
      if (!current) return "";
      if (nextValue) return current.slice(0, 10);
      return current.includes("T") ? current : `${current}T00:00`;
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[calc(100vh-2rem)] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Buat Temu Virtual</DialogTitle>
          <DialogDescription>
            Jadwal menggunakan zona waktu Asia/Jakarta.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="grid gap-4 sm:grid-cols-2"
        >
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="virtual-topic-title">Judul Topik</Label>
            <Input
              id="virtual-topic-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Masukkan judul topik"
              required
              disabled={isPending}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="virtual-topic-speakers">Pembicara</Label>
            <Input
              id="virtual-topic-speakers"
              value={speakers}
              onChange={(event) => setSpeakers(event.target.value)}
              placeholder="Contoh: Asrida S., M.Pd., John H., S.Pd."
              disabled={isPending}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="virtual-topic-max-attendees">Maksimal Peserta</Label>
            <Input
              id="virtual-topic-max-attendees"
              type="number"
              min="1"
              step="1"
              value={maxAttendees}
              onChange={(event) => setMaxAttendees(event.target.value)}
              placeholder="Kosongkan untuk tanpa batas"
              disabled={isPending}
            />
          </div>

          <ToggleField
            id="virtual-topic-all-day"
            label="Acara seharian"
            description="Acara tanpa waktu mulai dan selesai."
            checked={isAllDay}
            onCheckedChange={handleAllDayChange}
          />

          <ToggleField
            id="virtual-topic-vip"
            label="Akses VIP"
            description="Aktifkan untuk menambahkan tag webinar-vip."
            checked={isVip}
            onCheckedChange={setIsVip}
          />

          <div
            className={cn(
              "grid gap-4 sm:col-span-2",
              !isAllDay && "sm:grid-cols-2",
            )}
          >
            <div className="space-y-2">
              <Label htmlFor="virtual-topic-start">Waktu Mulai</Label>
              <Input
                id="virtual-topic-start"
                type={isAllDay ? "date" : "datetime-local"}
                value={
                  isAllDay ? eventStart.slice(0, 10) : eventStart
                }
                onChange={(event) => setEventStart(event.target.value)}
                required
                disabled={isPending}
              />
            </div>

            {!isAllDay && (
              <div className="space-y-2">
                <Label htmlFor="virtual-topic-end">Waktu Selesai</Label>
                <Input
                  id="virtual-topic-end"
                  type="datetime-local"
                  min={eventStart || undefined}
                  value={eventEnd}
                  onChange={(event) => setEventEnd(event.target.value)}
                  required
                  disabled={isPending}
                />
              </div>
            )}
          </div>

          {endBeforeStart && (
            <p role="alert" className="text-sm text-red-600 sm:col-span-2">
              Waktu selesai harus setelah waktu mulai.
            </p>
          )}

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="virtual-topic-thumbnail">Thumbnail (opsional)</Label>
            <Input
              ref={fileInputRef}
              id="virtual-topic-thumbnail"
              type="file"
              accept="image/*"
              onChange={handleThumbnailChange}
              disabled={isPending}
            />
            {thumbnailPreview && thumbnail && (
              <div className="flex items-center gap-3">
                <img
                  src={thumbnailPreview}
                  alt="Pratinjau thumbnail"
                  className="h-16 w-24 rounded border object-cover"
                />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {thumbnail.name}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearThumbnail}
                  disabled={isPending || Boolean(thumbnailError)}
                >
                  Hapus
                </Button>
              </div>
            )}
            {thumbnailError && (
              <p role="alert" className="text-sm text-red-600">
                {thumbnailError}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              File gambar maksimal 2 MB.
            </p>
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="virtual-topic-description">Deskripsi Acara</Label>
            <Textarea
              id="virtual-topic-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Tulis deskripsi acara"
              required
              disabled={isPending}
              rows={8}
            />
          </div>

          {isError && (
            <p role="alert" className="text-sm text-red-600 sm:col-span-2">
              Gagal membuat topik: {error.message}
            </p>
          )}

          <DialogFooter className="sm:col-span-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={isPending || !canSubmit}
            >
              {isPending ? "Membuat..." : "Buat Topik"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
