import { useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { DataTable } from "../../components/DataTable.jsx";
import { Button } from "../../components/ui/button.jsx";
import { toast } from "../../components/ui/use-toast.js";
import {
  fetchTopicsPage,
  formatSessionTime,
  getNextTopicsPage,
} from "./discourse.js";
import { CreateVirtualDialog } from "./components/CreateVirtualDialog.jsx";

const TOPICS_QUERY_KEY = ["discourse", "virtual-meetup-topics"];
const columns = [
  {
    key: "topic",
    header: "Topik Temu Virtual",
    wrap: true,
    render: (topic) => (
      <span className="text-sm font-medium text-foreground">
        {topic.fancy_title || "—"}
      </span>
    ),
  },
  {
    key: "type",
    header: "Jenis",
    render: (topic) =>
      topic.tags?.some((tag) => tag.name === "webinar-vip" || tag.slug === "webinar-vip")
        ? "Khusus Pelanggan"
        : "Untuk Semua",
  },
  {
    key: "session-time",
    header: "Waktu Sesi",
    render: formatSessionTime,
  },
  { key: "registration-deadline", header: "Batas Daftar", render: () => "—" },
  { key: "quota", header: "Kuota", render: () => "—" },
  { key: "status", header: "Status", render: () => "—" },
  { key: "home", header: "Tampil di Home?", render: () => "—" },
];

export default function KelolaTemuVirtualPage() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const {
    data,
    error,
    fetchNextPage,
    hasNextPage,
    isError,
    isFetchingNextPage,
    isPending,
    refetch,
  } = useInfiniteQuery({
    queryKey: TOPICS_QUERY_KEY,
    queryFn: ({ pageParam }) => fetchTopicsPage(pageParam),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) =>
      getNextTopicsPage(lastPage.topic_list.more_topics_url),
  });

  const topics = data?.pages.flatMap((page) => page.topic_list.topics) ?? [];
  const initialError = isError && topics.length === 0;
  const nextPageError = isError && topics.length > 0;

  const handleTopicCreated = (result) => {
    setCreateOpen(false);
    toast({
      title: result.pending
        ? "Topik menunggu moderasi"
        : "Topik Temu Virtual dibuat",
    });
    queryClient.invalidateQueries({ queryKey: TOPICS_QUERY_KEY });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end gap-3">
        <Button type="button" onClick={() => setCreateOpen(true)}>
          <Plus aria-hidden="true" />
          Buat Temu Virtual
        </Button>
      </div>

      <DataTable
        columns={columns}
        rows={topics}
        keyOf={(topic) => topic.id}
        loading={isPending}
        error={initialError ? error : null}
        onRetry={() => refetch()}
        emptyText="Belum ada topik Temu Virtual."
      />

      {nextPageError && (
        <p role="alert" className="text-sm text-red-600">
          Gagal memuat halaman berikutnya: {error.message}
        </p>
      )}
      {hasNextPage && (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            onClick={() => fetchNextPage()}
            disabled={isFetchingNextPage}
          >
            {isFetchingNextPage ? "Memuat..." : "Muat lebih banyak"}
          </Button>
        </div>
      )}

      <CreateVirtualDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={handleTopicCreated}
      />
    </div>
  );
}
