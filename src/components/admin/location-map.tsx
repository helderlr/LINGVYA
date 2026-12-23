"use client";

const TILE = 256;

function project(latitude: number, longitude: number, zoom: number) {
  const scale = TILE * 2 ** zoom;
  const lat = Math.max(-85.0511, Math.min(85.0511, latitude));
  const sin = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((longitude + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

export function LocationMap({ latitude, longitude, zoom = 16 }: { latitude: number; longitude: number; zoom?: number }) {
  const center = project(latitude, longitude, zoom);
  const tiles: Array<{ key: string; src: string; left: number; top: number }> = [];
  const max = 2 ** zoom;
  const cx = Math.floor(center.x / TILE);
  const cy = Math.floor(center.y / TILE);
  for (let dx = -2; dx <= 2; dx += 1) {
    for (let dy = -2; dy <= 2; dy += 1) {
      const ty = cy + dy;
      if (ty < 0 || ty >= max) continue;
      const tx = (((cx + dx) % max) + max) % max;
      tiles.push({
        key: `${zoom}-${cx + dx}-${ty}`,
        src: `https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png`,
        left: (cx + dx) * TILE - center.x,
        top: ty * TILE - center.y,
      });
    }
  }

  return (
    <div className="relative h-80 w-full overflow-hidden rounded-xl border border-border bg-muted">
      {tiles.map((tile) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={tile.key}
          src={tile.src}
          alt=""
          width={TILE}
          height={TILE}
          draggable={false}
          className="absolute max-w-none select-none"
          style={{ left: `calc(50% + ${tile.left}px)`, top: `calc(50% + ${tile.top}px)` }}
        />
      ))}
      <div
        aria-hidden
        className="absolute left-1/2 top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-red-600 shadow"
      />
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
        className="absolute bottom-0 right-0 bg-white/80 px-1.5 py-0.5 text-[10px] text-black"
      >
        © OpenStreetMap
      </a>
    </div>
  );
}
