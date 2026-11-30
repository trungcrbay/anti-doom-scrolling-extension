// Danh sách app có thể chọn. Quy tắc khớp (host/path) nằm ở content.js, giữ id đồng bộ 2 nơi.
export const APPS = [
  { id: "instagram", label: "Instagram" },
  { id: "tiktok", label: "TikTok" },
  { id: "facebook", label: "Facebook" },
  { id: "twitter", label: "X / Twitter" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "reddit", label: "Reddit" },
  { id: "youtube_shorts", label: "YouTube Shorts" },
];

// Đổi số giây thành chuỗi dễ đọc: 45 giây / 19 phút / 1 giờ 5 phút
const viDur = (s) => {
  if (s < 60) return `${s} giây`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h} giờ ${m} phút` : `${m} phút`;
};
const enDur = (s) => {
  if (s < 60) return `${s} sec`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h} hr ${m} min` : `${m} min`;
};

export const STRINGS = {
  vi: {
    title: "Anti Doom Scroller",
    toggle: "Bật/tắt",
    lead: (sec) => (
      <>
        Hôm nay bạn đã cuộn <b>{viDur(sec)}</b>.
      </>
    ),
    meta: (n) => `Bạn đã nghỉ ${n} lần.`,
    tideLabel: "Tiến độ tới giờ nghỉ",
    due: "Đã tới giờ nghỉ.",
    left: (t) => `Còn ${t} cuộn nữa là tới giờ nghỉ.`,
    limit: (n) => (
      <>
        Nghỉ sau mỗi <b>{n} phút</b> cuộn
      </>
    ),
    breath: (n) => (
      <>
        Thời gian thở bắt buộc <b>{n} giây</b>
      </>
    ),
    apps: "Website cần chống doomscrolling",
    others: "Trang khác",
    remove: (s) => `Bỏ ${s}`,
    placeholder: "Thêm trang, ví dụ zingnews.vn",
    add: "Thêm",
    showTimer: "Hiện đồng hồ đếm ngược trên trang (chỉ chạy khi bạn đang cuộn)",
  },
  en: {
    title: "Scroll Mindfully",
    toggle: "Turn on/off",
    lead: (sec) => (
      <>
        Today you've scrolled for <b>{enDur(sec)}</b>.
      </>
    ),
    meta: (n) => `${n} ${n === 1 ? "break" : "breaks"} taken.`,
    tideLabel: "Progress to next break",
    due: "Time for a break.",
    left: (t) => `${t} of scrolling left until your next break.`,
    limit: (n) => (
      <>
        Break after <b>{n} min</b> of scrolling
      </>
    ),
    breath: (n) => (
      <>
        Mandatory breathing time <b>{n} sec</b>
      </>
    ),
    apps: "Apps to protect you from",
    others: "Other sites",
    remove: (s) => `Remove ${s}`,
    placeholder: "Add a site, e.g. news.ycombinator.com",
    add: "Add",
    showTimer: "Show countdown timer on the page (runs only while you scroll)",
  },
};
