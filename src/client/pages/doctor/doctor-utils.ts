export function parseJsonObject(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, any>;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

export function parseJsonArray(raw: unknown): string[] {
  if (!raw) return [];
  const items = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? (() => {
        try {
          const parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : [raw];
        } catch {
          return raw.split(',').map((s) => s.trim());
        }
      })()
    : [];

  return items
    .map((s) => String(s).trim())
    .filter((s) => s.length > 0 && s.toLowerCase() !== 'none');
}

export function formatWaitDuration(checkedInAt?: string | null, arrivedAt?: string | null): string {
  const ts = checkedInAt || arrivedAt;
  if (!ts) return 'Just checked in';
  const diffMs = Math.max(0, Date.now() - new Date(ts).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `Waiting ${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `Waiting ${hrs}h ${rem}m` : `Waiting ${hrs}h`;
}
