import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import KelolaTemuVirtualPage from "./KelolaTemuVirtualPage.jsx";

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <KelolaTemuVirtualPage />
    </QueryClientProvider>,
  );
}

function response(data) {
  return { ok: true, json: async () => data };
}

describe("KelolaTemuVirtualPage", () => {
  beforeEach(() => {
    vi.stubEnv(
      "VITE_DISCOURSE_API_URL",
      "https://gasing.example/api/dapur-mbg",
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("fetches Discourse topics and renders the requested columns", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        response({
          topic_list: {
            topics: [
              {
                id: 11,
                fancy_title: "Webinar khusus",
                tags: [{ name: "webinar-vip" }],
                event_starts_at: "2026-12-05T09:27:00.000Z",
                event_ends_at: "2026-12-05T10:27:00.000Z",
              },
              {
                id: 12,
                fancy_title: "Temu virtual umum",
                tags: [],
                event_starts_at: "2026-12-25T00:00:00.000Z",
                event_all_day: true,
              },
            ],
          },
        }),
      ),
    );

    renderPage();

    expect(await screen.findByText("Webinar khusus")).toBeInTheDocument();
    expect(screen.getByText("Khusus Pelanggan")).toBeInTheDocument();
    expect(screen.getByText("Untuk Semua")).toBeInTheDocument();
    expect(screen.getByText("05 Des 2026, 16:27 – 17:27")).toBeInTheDocument();
    expect(screen.getByText("25 Des 2026")).toBeInTheDocument();
    expect(screen.getAllByText("—")).toHaveLength(8);
    expect(fetch).toHaveBeenCalledWith(
      "https://gasing.example/api/dapur-mbg/get-virtual",
      { headers: { Accept: "application/json" } },
    );
  });

  it("uses more_topics_url for the next page and hides pagination on the last page", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        response({
          topic_list: {
            topics: [{ id: 1, fancy_title: "Halaman pertama", tags: [] }],
            more_topics_url:
              "/c/virtual-meetup/7/l/latest?order=created&page=1&per_page=10",
          },
        }),
      )
      .mockResolvedValueOnce(
        response({
          topic_list: {
            topics: [{ id: 2, fancy_title: "Halaman berikutnya", tags: [] }],
          },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    renderPage();
    expect(await screen.findByText("Halaman pertama")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Muat lebih banyak" }));

    expect(await screen.findByText("Halaman berikutnya")).toBeInTheDocument();
    await waitFor(() =>
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        "https://gasing.example/api/dapur-mbg/get-virtual?page=1",
        { headers: { Accept: "application/json" } },
      ),
    );
    expect(
      screen.queryByRole("button", { name: "Muat lebih banyak" }),
    ).not.toBeInTheDocument();
  });

  it("creates a timed VIP event and refreshes the list", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ topic_list: { topics: [] } }))
      .mockResolvedValueOnce(response({ success: true, pending: false }))
      .mockResolvedValueOnce(
        response({
          topic_list: {
            topics: [{ id: 3, fancy_title: "Topik baru", tags: [] }],
          },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    const thumbnail = new File(["image data"], "thumbnail.png", {
      type: "image/png",
    });

    renderPage();
    await screen.findByText("Belum ada topik Temu Virtual.");
    await user.click(screen.getByRole("button", { name: "Buat Temu Virtual" }));
    await user.type(screen.getByLabelText("Judul Topik"), "Temu Virtual Baru");
    await user.type(screen.getByLabelText("Pembicara"), "Asrida S., M.Pd.");
    await user.type(screen.getByLabelText("Maksimal Peserta"), "50");
    fireEvent.change(screen.getByLabelText("Waktu Mulai"), {
      target: { value: "2026-12-10T10:00" },
    });
    fireEvent.change(screen.getByLabelText("Waktu Selesai"), {
      target: { value: "2026-12-10T11:30" },
    });
    await user.click(screen.getByRole("switch", { name: "Akses VIP" }));
    await user.type(screen.getByLabelText("Deskripsi Acara"), "Informasi acara");
    await user.upload(
      screen.getByLabelText("Thumbnail (opsional)"),
      thumbnail,
    );
    await user.click(screen.getByRole("button", { name: "Buat Topik" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        "https://gasing.example/api/dapur-mbg/create-virtual",
        expect.objectContaining({
          method: "POST",
          headers: { Accept: "application/json" },
          body: expect.any(FormData),
        }),
      ),
    );
    const formData = fetchMock.mock.calls[1][1].body;
    expect(formData.get("title")).toBe("Temu Virtual Baru");
    expect(formData.get("raw")).toBe(
      'Asrida S., M.Pd.\n\n[event start="2026-12-10 10:00" status=public name="Temu Virtual Baru" timezone=Asia/Jakarta showLocalTime=true end="2026-12-10 11:30" maxAttendees=50 reminders=notification.1.days]\n[/event]\n\nInformasi acara',
    );
    expect(JSON.parse(formData.get("tags"))).toEqual([
      { id: 33, name: "webinar-vip" },
    ]);
    expect(formData.get("thumbnail")).toMatchObject({
      name: "thumbnail.png",
      type: "image/png",
    });
    expect(await screen.findByText("Topik baru")).toBeInTheDocument();
  });

  it("creates an all-day public event without an end time or attendee limit", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ topic_list: { topics: [] } }))
      .mockResolvedValueOnce(response({ success: true, pending: false }))
      .mockResolvedValueOnce(response({ topic_list: { topics: [] } }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    renderPage();
    await screen.findByText("Belum ada topik Temu Virtual.");
    await user.click(screen.getByRole("button", { name: "Buat Temu Virtual" }));
    await user.type(screen.getByLabelText("Judul Topik"), "Acara Seharian");
    fireEvent.change(screen.getByLabelText("Waktu Mulai"), {
      target: { value: "2026-12-10T10:00" },
    });
    await user.click(screen.getByRole("switch", { name: "Acara seharian" }));

    expect(screen.getByLabelText("Waktu Mulai")).toHaveAttribute("type", "date");
    expect(screen.queryByLabelText("Waktu Selesai")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Deskripsi Acara"), "Deskripsi");
    await user.click(screen.getByRole("button", { name: "Buat Topik" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        "https://gasing.example/api/dapur-mbg/create-virtual",
        expect.objectContaining({
          method: "POST",
          headers: { Accept: "application/json" },
          body: expect.any(FormData),
        }),
      ),
    );
    const formData = fetchMock.mock.calls[1][1].body;
    expect(formData.get("title")).toBe("Acara Seharian");
    expect(formData.get("raw")).toBe(
      '[event start=2026-12-10 status=public name="Acara Seharian" timezone=Asia/Jakarta showLocalTime=true allDay=true reminders=notification.1.days]\n[/event]\n\nDeskripsi',
    );
    expect(JSON.parse(formData.get("tags"))).toEqual([]);
    expect(formData.get("thumbnail")).toBeNull();
  });

  it("rejects a thumbnail larger than 2 MB", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(response({ topic_list: { topics: [] } })),
    );
    const user = userEvent.setup();

    renderPage();
    await screen.findByText("Belum ada topik Temu Virtual.");
    await user.click(screen.getByRole("button", { name: "Buat Temu Virtual" }));
    await user.upload(
      screen.getByLabelText("Thumbnail (opsional)"),
      new File(["x".repeat(2 * 1024 * 1024 + 1)], "large.png", {
        type: "image/png",
      }),
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Ukuran thumbnail maksimal 2 MB.",
    );
    expect(screen.getByRole("button", { name: "Buat Topik" })).toBeDisabled();
  });
});
