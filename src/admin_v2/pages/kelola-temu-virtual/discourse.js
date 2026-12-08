function getProxyUrl(endpoint, page) {
  const baseUrl = import.meta.env.VITE_DISCOURSE_API_URL;
  if (!baseUrl) {
    throw new Error("Base URL API Discourse belum dikonfigurasi.");
  }

  const path = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = new URL(`${baseUrl.replace(/\/+$/, "")}${path}`);
  if (page !== undefined) url.searchParams.set("page", page);
  return url.toString();
}

export function getNextTopicsPage(moreTopicsUrl) {
  if (!moreTopicsUrl) return undefined;
  const next = new URL(moreTopicsUrl, "https://discourse.invalid");
  const page = next.searchParams.get("page");
  if (!page || !/^[1-9]\d*$/.test(page)) {
    throw new Error("Tautan halaman Discourse tidak valid.");
  }
  return page;
}

export function buildVirtualTopicPayload({
  title,
  speakers,
  maxAttendees,
  eventStart,
  eventEnd,
  isAllDay,
  isVip,
  description,
}) {
  const formattedStart = isAllDay
    ? eventStart.slice(0, 10)
    : eventStart.replace("T", " ");
  const eventName = title.trim().replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const attributes = [
    `start=${isAllDay ? formattedStart : `"${formattedStart}"`}`,
    "status=public",
    `name="${eventName}"`,
    "timezone=Asia/Jakarta",
    "showLocalTime=true",
    !isAllDay && `end="${eventEnd.replace("T", " ")}"`,
    maxAttendees && `maxAttendees=${Number(maxAttendees)}`,
    isAllDay && "allDay=true",
    "reminders=notification.1.days",
  ].filter(Boolean);
  const event = `[event ${attributes.join(" ")}]\n[/event]`;
  const raw = [speakers.trim(), event, description.trim()]
    .filter(Boolean)
    .join("\n\n");

  return {
    title: title.trim(),
    raw,
    tags: isVip ? [{ id: 33, name: "webinar-vip" }] : [],
  };
}

export async function fetchTopicsPage(page) {
  const response = await fetch(getProxyUrl("/get-virtual", page), {
    headers: { Accept: "application/json" },
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data?.message ?? `Gagal memuat topik Temu Virtual (HTTP ${response.status}).`,
    );
  }
  if (!Array.isArray(data?.topic_list?.topics)) {
    throw new Error("Format respons topik Temu Virtual tidak valid.");
  }
  return data;
}

export async function createVirtualTopic({ payload, thumbnail }) {
  const formData = new FormData();
  formData.append("title", payload.title);
  formData.append("raw", payload.raw);
  formData.append("tags", JSON.stringify(payload.tags));
  if (thumbnail) formData.append("thumbnail", thumbnail, thumbnail.name);

  const response = await fetch(getProxyUrl("/create-virtual"), {
    method: "POST",
    headers: { Accept: "application/json" },
    body: formData,
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data?.message ?? `Gagal membuat topik Temu Virtual (HTTP ${response.status}).`,
    );
  }
  if (!data?.success) {
    throw new Error("Respons pembuatan topik Temu Virtual tidak valid.");
  }
  return data;
}

export function formatSessionTime(topic) {
  const start = topic.event_starts_at;
  if (!start) return "—";

  const partsFor = (value, includeTime) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    const options = {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "short",
      year: "numeric",
    };
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("id-ID", options)
        .formatToParts(date)
        .map(({ type, value: part }) => [type, part]),
    );
    const formattedDate = `${parts.day} ${parts.month} ${parts.year}`;
    if (!includeTime) return { date: formattedDate };

    const timeParts = Object.fromEntries(
      new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(date)
        .map(({ type, value: part }) => [type, part]),
    );
    return {
      date: formattedDate,
      time: `${timeParts.hour}:${timeParts.minute}`,
    };
  };

  const startParts = partsFor(start, Boolean(topic.event_ends_at) && !topic.event_all_day);
  if (!startParts) return "—";
  if (!topic.event_ends_at || topic.event_all_day) return startParts.date;

  const endParts = partsFor(topic.event_ends_at, true);
  if (!endParts) return "—";
  return startParts.date === endParts.date
    ? `${startParts.date}, ${startParts.time} – ${endParts.time}`
    : `${startParts.date}, ${startParts.time} – ${endParts.date}, ${endParts.time}`;
}
