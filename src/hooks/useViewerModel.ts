import { useMemo } from 'react';
import { useApp } from '../store/appStore';
import { activeOptions, projectElements, projectRooms } from '../domain/selectors';
import type { AppData } from '../domain/types';
import type { ViewerModel } from '../three/scene';

export function buildViewerModel(data: AppData, projectId: string): ViewerModel | null {
  if (!data.projects[projectId]) return null;
  return {
    rooms: projectRooms(data, projectId),
    elements: projectElements(data, projectId),
    options: data.options,
    active: activeOptions(data, projectId),
  };
}

/** Viewer model for a project from the shared demo state; stable while the data is unchanged. */
export function useViewerModel(projectId: string): ViewerModel | null {
  const data = useApp((s) => s.data);
  return useMemo(() => buildViewerModel(data, projectId), [data, projectId]);
}
