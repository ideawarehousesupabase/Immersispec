// Renders a design option in its room context via the shared offscreen renderer.
import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import type { ViewerModel } from '../../three/scene';
import { cn } from '../../lib/format';

export function OptionSnapshot({
  model,
  elementId,
  optionId,
  alt,
  className,
}: {
  model: ViewerModel;
  elementId: string;
  optionId: string;
  alt: string;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const modelKey = JSON.stringify(model.active) + model.rooms.map((r) => r.id).join();

  useEffect(() => {
    let cancelled = false;
    setSrc(null);
    setFailed(false);
    import('../../three/snapshot')
      .then(({ renderOptionSnapshot }) => renderOptionSnapshot(model, elementId, optionId))
      .then((url) => !cancelled && setSrc(url))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelKey, elementId, optionId]);

  return (
    <div className={cn('relative overflow-hidden bg-[#eef0f2]', className)}>
      {src ? (
        <img src={src} alt={alt} className="h-full w-full object-cover" draggable={false} />
      ) : failed ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-xs text-ink-500">
          <ImageOff className="size-4" aria-hidden />
          Preview unavailable
        </div>
      ) : (
        <div className="h-full w-full animate-pulse bg-gradient-to-br from-ink-100 to-ink-50" aria-label="Rendering preview" />
      )}
    </div>
  );
}
