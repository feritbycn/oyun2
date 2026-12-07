import type { ReactNode } from "react";
/** Menü simgeleri: tek çizgi stili, aktif olduğunda altın vurgu. */
const P: Record<string, ReactNode> = {
  home: <><path d="M3.5 11 12 4l8.5 7" /><path d="M5.5 10v9.5h13V10" /><path d="M10 19.5v-5h4v5" /></>,
  biz: <><rect x="4" y="3.5" width="10" height="17" rx="1.5" /><path d="M14 9h5.5v11.5H14" /><path d="M7.5 7.5h3M7.5 11h3M7.5 14.5h3M17 13h.01M17 16.5h.01" /></>,
  map: <><path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6z" /><path d="M9 4v14M15 6v14" /></>,
  staff: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3 20c.4-3.6 3-5.5 6-5.5s5.6 1.9 6 5.5" /><circle cx="17.2" cy="9.5" r="2.4" /><path d="M16.5 14.4c2.6-.2 4.5 1.4 4.8 4.6" /></>,
  rank: <><path d="M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0z" /><path d="M7.5 6H4.5v1.5A3 3 0 0 0 7.8 10.5M16.5 6h3v1.5a3 3 0 0 1-3.3 3" /><path d="M12 14v3.5M8.5 20.5h7M9.5 17.5h5" /></>,
  clan: <><path d="M12 3.5 19.5 6v5.5c0 4.4-3 7.6-7.5 9-4.5-1.4-7.5-4.6-7.5-9V6z" /><path d="m9 12 2.2 2.2L15.2 10" /></>,
  chat: <><path d="M4 5.5h16v10.5H9.5L5.5 19.5V16H4z" /><path d="M8 9.5h8M8 12.5h5" /></>,
  bank: <><path d="M3.5 9.5 12 4l8.5 5.5" /><path d="M5.5 10.5v7M10 10.5v7M14 10.5v7M18.5 10.5v7M3.5 19.5h17" /></>,
  shop: <><path d="M3.5 5h2.5l2 10h9.5l2-7.5H7" /><circle cx="9.5" cy="19" r="1.3" /><circle cx="17" cy="19" r="1.3" /></>,
  user: <><circle cx="12" cy="8.5" r="3.6" /><path d="M4.5 20c.6-4 3.6-6 7.5-6s6.9 2 7.5 6" /></>,
  coin: <><circle cx="12" cy="12" r="8" /><path d="M12 7.5v9M9.5 10c0-1 1-1.6 2.5-1.6s2.5.7 2.5 1.7c0 2.3-5 1.2-5 3.6 0 1 1 1.7 2.5 1.7s2.5-.6 2.5-1.6" /></>,
  back: <path d="m14.5 5-7 7 7 7" />,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8" /></>,
};
export function Icon({ n, size = 24 }: { n: string; size?: number }) {
  return <svg className="ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{P[n]}</svg>;
}
