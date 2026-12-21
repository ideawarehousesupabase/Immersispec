import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface UiState {
  activeProjectId: string;
  setActiveProject(id: string): void;
}

/** UI preferences only (selected project). Kept in localStorage, never in Firebase. */
export const useUi = create<UiState>()(
  persist(
    (set) => ({
      activeProjectId: 'PRJ-LON',
      setActiveProject: (id) => set({ activeProjectId: id }),
    }),
    { name: 'immersispec.ui.v1' },
  ),
);
