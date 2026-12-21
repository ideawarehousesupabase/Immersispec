// Core domain model for ImmersiSpec Twin.
// Everything here lives in frontend state / mock data. Firebase is used only for user accounts.

export type Role = 'designer' | 'client' | 'contractor';

export const ROLE_LABEL: Record<Role, string> = {
  designer: 'Designer',
  client: 'Client Approver',
  contractor: 'Contractor',
};

export type DecisionStatus = 'Proposed' | 'Pending' | 'Approved' | 'Escalated' | 'Re-opened' | 'Rejected';

export const DECISION_STATUSES: DecisionStatus[] = [
  'Proposed',
  'Pending',
  'Approved',
  'Escalated',
  'Re-opened',
  'Rejected',
];

export type ElementCategory = 'Flooring' | 'Wall finishes' | 'Wall panels' | 'Furniture' | 'Lighting';

export const ELEMENT_CATEGORIES: ElementCategory[] = ['Flooring', 'Wall finishes', 'Wall panels', 'Furniture', 'Lighting'];

export type AuthorityTier = 'client-pm' | 'client-director';

export interface Actor {
  id: string;
  name: string;
  role: Role | 'system';
  /** Short descriptor shown in history, e.g. "Client Project Director". */
  title?: string;
}

export interface ProgrammeActivity {
  id: string;
  name: string;
  /** ISO date the activity starts on site. */
  date: string;
}

export interface ProjectTeam {
  designLead: string;
  designer: string;
  clientPm: string;
  clientDirector: string;
  contractorPm: string;
}

export interface Project {
  id: string;
  code: string;
  name: string;
  client: string;
  type: string;
  location: string;
  stage: string;
  areaM2: number;
  description: string;
  designPractice: string;
  contractor: string;
  team: ProjectTeam;
  currentRevisionId: string;
  /** Id of a controlled, not-yet-processed revision that can be simulated (Revision-Drift Guard demo). */
  incomingRevisionId?: string;
  programme: ProgrammeActivity[];
  practicalCompletion: string;
}

export type RoomKind = 'reception' | 'meeting' | 'open-office' | 'breakout' | 'lounge' | 'bar';

export interface RoomBounds {
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface Room {
  id: string;
  projectId: string;
  name: string;
  level: string;
  kind: RoomKind;
  areaM2: number;
  bounds: RoomBounds;
  /** Optional internal glass partitions (used for meeting suites). Axis-aligned at a z offset within the room. */
  partitionsZ?: number[];
}

export type WallSide = 'n' | 's' | 'e' | 'w';

export type FurnitureKind =
  | 'reception-desk'
  | 'bench-desk'
  | 'task-chair'
  | 'meeting-table'
  | 'meeting-chair'
  | 'banquette'
  | 'cafe-table'
  | 'armchair'
  | 'bar-stool'
  | 'booth';

export type LightKind = 'ring-pendant' | 'linear-pendant' | 'globe-pendant' | 'dome-pendant' | 'chandelier';

export type ElementGeometry =
  | { kind: 'floor' }
  | { kind: 'wall-finish' }
  | { kind: 'wall-panel'; wall: WallSide; width: number; height: number }
  | { kind: 'furniture'; item: FurnitureKind }
  | { kind: 'light'; item: LightKind };

export interface BimElement {
  /** Stable element ID carried across model revisions. */
  id: string;
  projectId: string;
  roomId: string;
  name: string;
  category: ElementCategory;
  ifcClass: string;
  ifcGuid: string;
  typeMark: string;
  quantity: number;
  unit: 'm²' | 'nr' | 'lin m';
  costAllowance: number;
  optionIds: string[];
  geometry: ElementGeometry;
  /** Programme activity that installs this element (drives last-responsible-moment alerts). */
  installActivityId: string;
  /** Elements whose decisions this element's decision depends on. */
  dependsOn: string[];
}

export type TextureKind =
  | 'oak'
  | 'walnut'
  | 'ash'
  | 'stone'
  | 'terrazzo'
  | 'concrete'
  | 'porcelain'
  | 'marble'
  | 'carpet'
  | 'felt'
  | 'fabric'
  | 'boucle'
  | 'ceramic'
  | 'lvt'
  | 'rattan'
  | 'plaster'
  | 'paint'
  | 'glass'
  | 'metal'
  | 'leather'
  | 'velvet'
  | 'laminate';

export interface OptionVisual {
  color: string;
  texture: TextureKind;
  /** Secondary colour (frames, legs, trims). */
  accent?: string;
  /** Geometry variant consumed by the procedural 3D builders. */
  variant?: string;
  roughness?: number;
  metalness?: number;
}

export interface DesignOption {
  id: string;
  elementId: string;
  code: string;
  name: string;
  manufacturer: string;
  product: string;
  finish: string;
  dimensions: string;
  compliance: string;
  leadTimeWeeks: number;
  unitCost: number;
  specRef: string;
  specification: string;
  visual: OptionVisual;
}

export interface ElementState {
  optionId: string;
  /** Simulated hash of the element's geometry and type parameters in this revision. */
  paramHash: string;
}

export interface DriftSummary {
  fromRevisionId: string;
  toRevisionId: string;
  changed: string[];
  unchanged: string[];
  reopenedDecisionIds: string[];
  retainedDecisionIds: string[];
  processedAt: string;
}

export interface ModelRevision {
  id: string;
  projectId: string;
  code: string;
  label: string;
  issuedAt: string;
  issuedBy: string;
  source: string;
  notes: string;
  status: 'Superseded' | 'Current' | 'Incoming';
  elementStates: Record<string, ElementState>;
  drift?: DriftSummary;
}

export type HistoryAction =
  | 'created'
  | 'updated'
  | 'submitted'
  | 'resubmitted'
  | 'escalated'
  | 'approved'
  | 'rejected'
  | 'changes-requested'
  | 'reopened'
  | 'retained'
  | 'revision-linked'
  | 'comment';

export interface HistoryEntry {
  id: string;
  at: string;
  action: HistoryAction;
  actor: Actor;
  note?: string;
  fromStatus?: DecisionStatus;
  toStatus?: DecisionStatus;
  revisionId?: string;
}

export interface Decision {
  id: string;
  projectId: string;
  roomId: string;
  elementId: string;
  title: string;
  optionIds: string[];
  selectedOptionId: string;
  costAllowance: number;
  authority: AuthorityTier;
  /** Model revision the decision is recorded against. */
  revisionId: string;
  /** Latest revision in which the element was verified unchanged. */
  verifiedRevisionId?: string;
  status: DecisionStatus;
  changesRequested?: boolean;
  createdBy: Actor;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  dueAt?: string;
  approvedAt?: string;
  approvedBy?: Actor;
  notes?: string;
  complianceNotes?: string;
  dependsOn: string[];
  receiptIds: string[];
  history: HistoryEntry[];
  reopen?: { revisionId: string; fromOptionId: string; toOptionId: string; at: string };
}

export interface Receipt {
  id: string;
  decisionId: string;
  projectId: string;
  roomId: string;
  elementId: string;
  optionId: string;
  optionName: string;
  product: string;
  manufacturer: string;
  specRef: string;
  specification: string;
  quantity: number;
  unit: string;
  costAllowance: number;
  approvedCost: number;
  costDifference: number;
  approverName: string;
  approverAuthority: string;
  approvedAt: string;
  revisionId: string;
  status: 'Valid' | 'Superseded';
  supersededReason?: string;
  supersededAt?: string;
  fingerprint: string;
}

export type ActivityType =
  | 'created'
  | 'submitted'
  | 'approved'
  | 'rejected'
  | 'changes-requested'
  | 'escalated'
  | 'revision'
  | 'reopened'
  | 'procurement'
  | 'comment';

export interface ActivityEvent {
  id: string;
  type: ActivityType;
  projectId: string;
  decisionId?: string;
  title: string;
  detail: string;
  actor: string;
  at: string;
  audience: Role[];
  readBy: string[];
}

export interface ProcurementExport {
  id: string;
  projectLabel: string;
  format: 'CSV' | 'PDF';
  count: number;
  totalCost: number;
  at: string;
  by: string;
}

export interface AppData {
  projects: Record<string, Project>;
  rooms: Record<string, Room>;
  elements: Record<string, BimElement>;
  options: Record<string, DesignOption>;
  decisions: Record<string, Decision>;
  revisions: Record<string, ModelRevision>;
  receipts: Record<string, Receipt>;
  events: ActivityEvent[];
  exports: ProcurementExport[];
}
