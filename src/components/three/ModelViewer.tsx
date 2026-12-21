// React wrapper around the imperative TwinViewer. The viewer is created once per set of rooms
// (i.e. per project); option, selection, tint and label changes are applied incrementally.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from 'react';
import { Box, Loader2 } from 'lucide-react';
import { TwinViewer, isWebGLAvailable } from '../../three/viewer';
import type { ViewerModel } from '../../three/scene';
import { cn } from '../../lib/format';

export interface ModelViewerHandle {
  resetView(): void;
  focusRoom(roomId: string): void;
  focusElement(elementId: string): void;
}

export interface ModelViewerProps {
  model: ViewerModel;
  /** Temporary option previews layered over model.active (elementId -> optionId). */
  preview?: Record<string, string>;
  selectedElementId?: string | null;
  onSelectElement?: (elementId: string | null) => void;
  onRoomClick?: (roomId: string) => void;
  tint?: Record<string, string> | null;
  cutaway?: boolean;
  roomLabels?: Record<string, string>;
  showLabels?: boolean;
  background?: string | null;
  interactive?: boolean;
  autoRotate?: boolean;
  zoom?: boolean;
  initialRoomId?: string | null;
  hoverContent?: (elementId: string) => ReactNode;
  className?: string;
  children?: ReactNode;
  ariaLabel?: string;
}

export const ModelViewer = forwardRef<ModelViewerHandle, ModelViewerProps>(function ModelViewer(props, ref) {
  const {
    model,
    preview,
    selectedElementId = null,
    tint = null,
    cutaway = false,
    roomLabels,
    showLabels = true,
    background,
    interactive = true,
    autoRotate = false,
    zoom = true,
    initialRoomId = null,
    hoverContent,
    className,
    children,
    ariaLabel = 'Interactive 3D model',
  } = props;
  const hostRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<TwinViewer | null>(null);
  const callbacks = useRef(props);
  callbacks.current = props;
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorText, setErrorText] = useState('');
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);

  const roomKey = model.rooms.map((r) => r.id).join('|');

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (!isWebGLAvailable()) {
      setState('error');
      setErrorText('This browser or device does not support WebGL, so the 3D model cannot be displayed.');
      return;
    }
    setState('loading');
    let viewer: TwinViewer | null = null;
    // Defer construction one frame so the loading state paints first.
    const frame = requestAnimationFrame(() => {
      try {
        const active = { ...model.active, ...(callbacks.current.preview ?? {}) };
        viewer = new TwinViewer(host, { ...model, active }, { background, labels: showLabels, interactive, autoRotate, initialRoomId, zoom });
        viewer.callbacks = {
          onSelect: (id) => callbacks.current.onSelectElement?.(id),
          onRoomClick: (id) => callbacks.current.onRoomClick?.(id),
          onHover: (id, cx, cy) => {
            if (!id) return setHover(null);
            const rect = host.getBoundingClientRect();
            setHover({ id, x: cx - rect.left, y: cy - rect.top });
          },
        };
        viewerRef.current = viewer;
        setState('ready');
      } catch (err) {
        console.error(err);
        setState('error');
        setErrorText('The 3D model could not be initialised on this device.');
      }
    });
    return () => {
      cancelAnimationFrame(frame);
      viewer?.dispose();
      viewerRef.current = null;
    };
    // The viewer is rebuilt only when the set of rooms changes; everything else is incremental.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomKey]);

  useImperativeHandle(ref, () => ({
    resetView: () => viewerRef.current?.resetView(null, true),
    focusRoom: (roomId) => viewerRef.current?.focusRoom(roomId, true),
    focusElement: (elementId) => viewerRef.current?.focusElement(elementId, true),
  }));

  const activeKey = JSON.stringify(model.active) + JSON.stringify(preview ?? {});
  useEffect(() => {
    if (state !== 'ready') return;
    viewerRef.current?.setModelActive({ ...model.active, ...(preview ?? {}) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey, state]);

  useEffect(() => {
    if (state === 'ready') viewerRef.current?.setSelected(selectedElementId);
  }, [selectedElementId, state]);

  const tintKey = JSON.stringify(tint);
  useEffect(() => {
    if (state === 'ready') viewerRef.current?.setTint(tint);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tintKey, state]);

  useEffect(() => {
    if (state === 'ready') viewerRef.current?.setCutaway(cutaway);
  }, [cutaway, state]);

  const labelsKey = JSON.stringify(roomLabels ?? {});
  useEffect(() => {
    if (state !== 'ready' || !roomLabels) return;
    Object.entries(roomLabels).forEach(([roomId, html]) => viewerRef.current?.setRoomLabel(roomId, html));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labelsKey, state]);

  useEffect(() => {
    if (state === 'ready') viewerRef.current?.setLabelsVisible(showLabels);
  }, [showLabels, state]);

  return (
    <div className={cn('relative overflow-hidden', className)} role="region" aria-label={ariaLabel}>
      <div ref={hostRef} className="absolute inset-0" />
      {state === 'loading' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#eef0f2]/80 text-sm text-ink-500">
          <Loader2 className="size-5 animate-spin" aria-hidden />
          Building 3D model…
        </div>
      )}
      {state === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-ink-50 px-6 text-center">
          <div className="flex size-10 items-center justify-center rounded-xl bg-ink-100 text-ink-500">
            <Box className="size-5" aria-hidden />
          </div>
          <p className="text-sm font-semibold text-ink-900">3D view unavailable</p>
          <p className="max-w-sm text-[13px] text-ink-500">{errorText} Element details, options and decisions remain available.</p>
        </div>
      )}
      {hover && hoverContent && state === 'ready' && (
        <div
          className="pointer-events-none absolute z-10 max-w-64 -translate-x-1/2 rounded-lg bg-ink-950/92 px-2.5 py-1.5 text-xs text-white shadow-pop"
          style={{ left: hover.x, top: Math.max(8, hover.y - 52) }}
        >
          {hoverContent(hover.id)}
        </div>
      )}
      {children}
    </div>
  );
});

export default ModelViewer;
