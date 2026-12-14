// 시각 처리 [공고 2.6.10]
// datetime-local 칸 값 "2026-12-15T09:00"에는 시간대가 없다.
// Vercel 서버는 UTC로 동작하므로, 시간대가 없으면 한국 시각(+09:00)으로 읽는다.
export function parseKstInput(raw: string): string | null {
  const s = raw.trim();
  let iso: string;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) {
    iso = `${s}:00+09:00`;
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(s)) {
    iso = `${s}+09:00`;
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(s)) {
    iso = s;
  } else {
    return null;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  // 2026-02-30처럼 없는 날짜가 다른 날로 넘어가는 것을 막음 (한국 시각으로 되돌려 비교)
  const back = toKstInputValue(d.toISOString());
  if (!/(Z|[+-]\d{2}:\d{2})$/.test(s) && back !== s.slice(0, 16)) return null;
  return d.toISOString();
}

// 화면에 보이는 시각: 한국 시각 [공고 2.2 3번]
export function formatKst(iso: string): string {
  const parts = kstParts(iso);
  return `${parts.y}-${parts.m}-${parts.d} ${parts.h}:${parts.mi} (한국 시각)`;
}

export function toKstInputValue(iso: string): string {
  const p = kstParts(iso);
  return `${p.y}-${p.m}-${p.d}T${p.h}:${p.mi}`;
}

function kstParts(iso: string) {
  const d = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    y: String(d.getUTCFullYear()),
    m: pad(d.getUTCMonth() + 1),
    d: pad(d.getUTCDate()),
    h: pad(d.getUTCHours()),
    mi: pad(d.getUTCMinutes()),
  };
}
