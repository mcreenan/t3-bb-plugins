const KEY = "t3-code-viz.heights.v1";
const LIMIT = 200;

let known: Map<string, number> | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

function load(): Map<string, number> {
  if (known) return known;
  known = new Map();
  try {
    for (const [key, height] of JSON.parse(localStorage.getItem(KEY) ?? "[]") as [string, number][]) {
      if (typeof key === "string" && Number.isFinite(height)) known.set(key, height);
    }
  } catch { /* A page without a remembered height starts from its estimate. */ }
  return known;
}

export function knownHeight(id: string, width: number): number | undefined {
  return load().get(`${id}:${Math.round(width)}`);
}

export function rememberHeight(id: string, width: number, height: number): void {
  const heights = load();
  const key = `${id}:${Math.round(width)}`;
  heights.delete(key);
  heights.set(key, height);
  if (heights.size > LIMIT) heights.delete(heights.keys().next().value!);
  clearTimeout(timer);
  timer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify([...heights])); } catch { /* Storage is full or off. */ }
  }, 500);
}
