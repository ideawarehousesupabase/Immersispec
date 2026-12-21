// Demonstration data for ImmersiSpec Twin. Everything here is fictional mock data held in frontend state.
// Dates are generated relative to "today" so programme alerts and ages stay meaningful.
import type {
  Actor,
  ActivityEvent,
  AppData,
  BimElement,
  Decision,
  DecisionStatus,
  DesignOption,
  ElementGeometry,
  ElementState,
  HistoryEntry,
  ModelRevision,
  Project,
  Receipt,
  Role,
  Room,
} from '../domain/types';
import { addWorkingDays } from '../domain/dates';
import { shortHash } from '../domain/hash';
import { receiptFingerprint } from '../domain/receipt';
import { AUTHORITY_LABEL, CLIENT_PM_LIMIT, routeForCost } from '../domain/approval';
import { compareRevisionStates } from '../domain/drift';

// ---------------------------------------------------------------------------------------------------
// People (fictional personas used in seeded history)

export const SYSTEM_ACTOR: Actor = { id: 'system', name: 'Revision-Drift Guard', role: 'system', title: 'Automated check' };

const persona = (id: string, name: string, role: Role, title: string): Actor => ({ id, name, role, title });

const PEOPLE = {
  LON: {
    designer: persona('p-amelia', 'Amelia Hart', 'designer', 'Senior Interior Designer, Studio Arca'),
    pm: persona('p-priya', 'Priya Shah', 'client', 'Client Project Manager, Northbank Capital'),
    director: persona('p-helen', 'Helen Carter', 'client', 'Client Project Director, Northbank Capital'),
    contractor: persona('p-tom', 'Tom Reeves', 'contractor', 'Project Manager, Halden Interiors'),
  },
  MAN: {
    designer: persona('p-owen', 'Owen Price', 'designer', 'Interior Designer, Studio Arca'),
    pm: persona('p-rachel', 'Rachel Doyle', 'client', 'Client Project Manager, Ardwick Mutual'),
    director: persona('p-martin', 'Martin Shaw', 'client', 'Client Project Director, Ardwick Mutual'),
    contractor: persona('p-kieran', 'Kieran Walsh', 'contractor', 'Contracts Manager, Pennine Fit-Out'),
  },
  EDI: {
    designer: persona('p-isla', 'Isla Fraser', 'designer', 'Associate Designer, Studio Arca'),
    pm: persona('p-calum', 'Calum Reid', 'client', 'Client Project Manager, Caledon Hotels'),
    director: persona('p-fiona', 'Fiona Grant', 'client', 'Client Project Director, Caledon Hotels'),
    contractor: persona('p-euan', 'Euan Murray', 'contractor', 'Project Manager, Lothian Interiors'),
  },
} as const;

type ProjectKey = keyof typeof PEOPLE;

// ---------------------------------------------------------------------------------------------------
// Element & option definitions

interface OptionSeed {
  code: string;
  name: string;
  manufacturer: string;
  product: string;
  finish: string;
  dimensions: string;
  compliance: string;
  lead: number;
  unit: number;
  visual: DesignOption['visual'];
  spec?: string;
}

interface ElementSeed {
  id: string;
  room: string;
  name: string;
  category: BimElement['category'];
  ifcClass: string;
  typeMark: string;
  qty: number;
  unit: BimElement['unit'];
  allowance: number;
  geometry: ElementGeometry;
  activity: string;
  dependsOn?: string[];
  options: OptionSeed[];
}

const IFC_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
function fakeIfcGuid(seed: string): string {
  let out = '';
  for (let i = 0; i < 22; i++) {
    const n = parseInt(shortHash(`${seed}:${i}`, 8), 16);
    out += IFC_CHARS[n % IFC_CHARS.length];
  }
  return out;
}

const LONDON_ELEMENTS: ElementSeed[] = [
  // Reception -------------------------------------------------------------------------------------
  {
    id: 'FLOOR-002', room: 'RM-LON-REC', name: 'Reception floor finish', category: 'Flooring', ifcClass: 'IfcCovering (FLOORING)',
    typeMark: 'FL-02', qty: 72, unit: 'm²', allowance: 9_000, geometry: { kind: 'floor' }, activity: 'ACT-LON-06', dependsOn: ['FURN-001'],
    options: [
      { code: 'A', name: 'Polished concrete overlay', manufacturer: 'Calder Surfaces', product: 'Microtopping concrete overlay', finish: 'Warm grey, satin seal', dimensions: '3 mm overlay, seamless', compliance: 'Slip resistance PTV ≥ 36 (wet); Bfl-s1', lead: 5, unit: 95, visual: { color: '#a9a69f', texture: 'concrete', roughness: 0.55 } },
      { code: 'B', name: 'Terrazzo tile — Venato', manufacturer: 'Calder Stone', product: 'Venato cement terrazzo tile', finish: 'Honed, ivory with grey aggregate', dimensions: '600 × 600 × 20 mm', compliance: 'Slip resistance PTV ≥ 36 (wet); A1fl', lead: 12, unit: 170, visual: { color: '#ddd7cc', texture: 'terrazzo', roughness: 0.4 } },
      { code: 'C', name: 'Large-format porcelain — Pietra', manufacturer: 'Harrow Tile Co.', product: 'Pietra rectified porcelain', finish: 'Matt, limestone effect', dimensions: '1200 × 600 × 10 mm', compliance: 'R10 slip rating; A1fl', lead: 6, unit: 120, visual: { color: '#d3cdc1', texture: 'porcelain', roughness: 0.5 } },
    ],
  },
  {
    id: 'WALL-002', room: 'RM-LON-REC', name: 'Reception feature wall panelling', category: 'Wall panels', ifcClass: 'IfcCovering (CLADDING)',
    typeMark: 'WP-02', qty: 20, unit: 'm²', allowance: 9_500, geometry: { kind: 'wall-panel', wall: 'n', width: 7.2, height: 2.7 }, activity: 'ACT-LON-04', dependsOn: ['FURN-001'],
    options: [
      { code: 'A', name: 'Premium Oak', manufacturer: 'Thameside Joinery', product: 'Premium Oak slatted feature panel', finish: 'European oak, natural matt lacquer', dimensions: '45 × 18 mm slats at 65 mm centres on acoustic backer', compliance: 'Euroclass B-s1,d0 (FR treated); FSC® certified timber', lead: 8, unit: 560, visual: { color: '#b98a58', texture: 'oak', variant: 'slats', roughness: 0.55 } },
      { code: 'B', name: 'Textured Stone', manufacturer: 'Calder Stone', product: 'Textured Stone cladding — Portland', finish: 'Riven-textured limestone, sealed', dimensions: '1200 × 600 × 20 mm panels on rail system', compliance: 'Euroclass A1; mechanical fixings to BS 8298', lead: 12, unit: 690, visual: { color: '#cbc3b4', texture: 'stone', variant: 'slab', roughness: 0.85 } },
      { code: 'C', name: 'Acoustic Felt', manufacturer: 'Brindle Acoustics', product: 'Acoustic felt tile system', finish: 'Moss green PET felt', dimensions: '600 × 600 × 24 mm tiles', compliance: 'Class A absorber (αw 0.90); Euroclass B-s2,d0', lead: 4, unit: 310, visual: { color: '#5f6e62', texture: 'felt', variant: 'tiles', roughness: 1 } },
    ],
  },
  {
    id: 'FURN-001', room: 'RM-LON-REC', name: 'Reception desk', category: 'Furniture', ifcClass: 'IfcFurniture',
    typeMark: 'FF-01', qty: 1, unit: 'nr', allowance: 14_000, geometry: { kind: 'furniture', item: 'reception-desk' }, activity: 'ACT-LON-05',
    options: [
      { code: 'A', name: 'Oak veneer desk', manufacturer: 'Thameside Joinery', product: 'Bespoke reception desk, oak veneer', finish: 'Crown-cut oak veneer, Corian worktop', dimensions: '3200 × 850 × 1100 mm', compliance: 'DDA-compliant lowered section at 760 mm', lead: 9, unit: 13_200, visual: { color: '#b48a5c', texture: 'oak', accent: '#ece9e2' } },
      { code: 'B', name: 'Mineral solid-surface desk', manufacturer: 'Thameside Joinery', product: 'Bespoke reception desk, solid surface', finish: 'Thermoformed mineral solid surface, warm white', dimensions: '3200 × 850 × 1100 mm', compliance: 'DDA-compliant lowered section at 760 mm', lead: 10, unit: 15_600, visual: { color: '#ecebe6', texture: 'laminate', accent: '#b48a5c' } },
    ],
  },
  {
    id: 'LIGHT-001', room: 'RM-LON-REC', name: 'Reception feature pendants', category: 'Lighting', ifcClass: 'IfcLightFixture',
    typeMark: 'LT-01', qty: 3, unit: 'nr', allowance: 3_600, geometry: { kind: 'light', item: 'globe-pendant' }, activity: 'ACT-LON-03', dependsOn: ['FURN-001'],
    options: [
      { code: 'A', name: 'Opal globe pendant', manufacturer: 'Lumen & Line', product: 'Orb 500 opal glass pendant', finish: 'Opal glass, brushed brass gallery', dimensions: 'Ø500 mm, 1500 mm drop', compliance: 'LED 32 W, 3000 K, CRI 90; IP20', lead: 6, unit: 980, visual: { color: '#fff4de', texture: 'glass', variant: 'globe', accent: '#b8924a' } },
      { code: 'B', name: 'Brass ring pendant', manufacturer: 'Lumen & Line', product: 'Halo 900 brass ring pendant', finish: 'Brushed brass', dimensions: 'Ø900 mm, 1200 mm drop', compliance: 'LED 48 W, 3000 K, CRI 90; IP20', lead: 8, unit: 1_450, visual: { color: '#b8924a', texture: 'metal', variant: 'ring', metalness: 0.8 } },
    ],
  },
  // Meeting rooms ---------------------------------------------------------------------------------
  {
    id: 'FLOOR-003', room: 'RM-LON-MTG', name: 'Meeting room carpet tiles', category: 'Flooring', ifcClass: 'IfcCovering (FLOORING)',
    typeMark: 'FL-03', qty: 90, unit: 'm²', allowance: 4_000, geometry: { kind: 'floor' }, activity: 'ACT-LON-06',
    options: [
      { code: 'A', name: 'Loop pile — Slate', manufacturer: 'Harrow Flooring', product: 'Arbour loop pile carpet tile', finish: 'Slate, monolithic install', dimensions: '500 × 500 mm', compliance: 'Bfl-s1; Class 33 heavy contract', lead: 5, unit: 42, visual: { color: '#5f666c', texture: 'carpet' } },
      { code: 'B', name: 'Cut pile — Moss', manufacturer: 'Harrow Flooring', product: 'Meadow cut pile carpet tile', finish: 'Moss, quarter-turn install', dimensions: '500 × 500 mm', compliance: 'Bfl-s1; Class 33 heavy contract', lead: 6, unit: 55, visual: { color: '#6a735e', texture: 'carpet' } },
    ],
  },
  {
    id: 'LIGHT-003', room: 'RM-LON-MTG', name: 'Meeting room pendant luminaires', category: 'Lighting', ifcClass: 'IfcLightFixture',
    typeMark: 'LT-03', qty: 4, unit: 'nr', allowance: 5_000, geometry: { kind: 'light', item: 'ring-pendant' }, activity: 'ACT-LON-03', dependsOn: ['FURN-005'],
    options: [
      { code: 'A', name: 'Light A', manufacturer: 'Northlight Studio', product: 'Halo ring pendant Ø800', finish: 'Matt black, opal diffuser', dimensions: 'Ø800 mm, adjustable drop to 1500 mm', compliance: 'LED 38 W, 3000 K, UGR < 19 to EN 12464-1', lead: 6, unit: 1_200, visual: { color: '#2b2f33', texture: 'metal', variant: 'ring', metalness: 0.4 } },
      { code: 'B', name: 'Light B', manufacturer: 'Northlight Studio', product: 'Prism linear pendant 1500', finish: 'Anodised silver, microprismatic diffuser', dimensions: '1500 × 70 × 60 mm', compliance: 'LED 42 W, 4000 K, UGR < 16 to EN 12464-1', lead: 10, unit: 1_525, visual: { color: '#c9ccd0', texture: 'metal', variant: 'linear', metalness: 0.6 } },
    ],
  },
  {
    id: 'FURN-004', room: 'RM-LON-MTG', name: 'Meeting chairs', category: 'Furniture', ifcClass: 'IfcFurniture',
    typeMark: 'FF-04', qty: 16, unit: 'nr', allowance: 9_600, geometry: { kind: 'furniture', item: 'meeting-chair' }, activity: 'ACT-LON-07', dependsOn: ['FURN-005'],
    options: [
      { code: 'A', name: 'Chair A', manufacturer: 'Kestrel Seating', product: 'Kestrel conference chair, upholstered', finish: 'Wool fabric, Storm blue; black frame', dimensions: '560 × 560 × 820 mm', compliance: 'BS EN 16139 Level 1; BS 7176 medium hazard', lead: 8, unit: 560, visual: { color: '#3e5061', texture: 'fabric', accent: '#26292d' } },
      { code: 'B', name: 'Chair B', manufacturer: 'Kestrel Seating', product: 'Kestrel mesh-back conference chair', finish: 'Black mesh, polished aluminium base', dimensions: '600 × 600 × 900 mm', compliance: 'BS EN 16139 Level 1; BS 7176 medium hazard', lead: 10, unit: 680, visual: { color: '#2a2d31', texture: 'fabric', variant: 'mesh', accent: '#b7bbbf' } },
    ],
  },
  {
    id: 'FURN-005', room: 'RM-LON-MTG', name: 'Meeting tables', category: 'Furniture', ifcClass: 'IfcFurniture',
    typeMark: 'FF-05', qty: 2, unit: 'nr', allowance: 7_000, geometry: { kind: 'furniture', item: 'meeting-table' }, activity: 'ACT-LON-07',
    options: [
      { code: 'A', name: 'Oak meeting table', manufacturer: 'Thameside Joinery', product: 'Boardroom table, oak veneer', finish: 'Rift oak veneer, black steel pedestals', dimensions: '3200 × 1200 × 740 mm', compliance: 'Integrated power and data module; FSC® certified', lead: 12, unit: 3_400, visual: { color: '#b58b5e', texture: 'oak', accent: '#26292d' } },
      { code: 'B', name: 'Matt laminate table', manufacturer: 'Kestrel Furniture', product: 'Meeting table, nano-matt laminate', finish: 'Anthracite nano-matt laminate', dimensions: '3200 × 1200 × 740 mm', compliance: 'Integrated power and data module', lead: 7, unit: 2_900, visual: { color: '#3a3d40', texture: 'laminate', accent: '#26292d' } },
      { code: 'C', name: 'Walnut veneer table', manufacturer: 'Thameside Joinery', product: 'Boardroom table, walnut veneer', finish: 'American black walnut, bronze pedestals', dimensions: '3200 × 1200 × 740 mm', compliance: 'Integrated power and data module; FSC® certified', lead: 12, unit: 4_600, visual: { color: '#6b4a33', texture: 'walnut', accent: '#6d5a3f' } },
    ],
  },
  {
    id: 'WALL-004', room: 'RM-LON-MTG', name: 'Meeting room acoustic wall panels', category: 'Wall panels', ifcClass: 'IfcCovering (CLADDING)',
    typeMark: 'WP-04', qty: 20, unit: 'm²', allowance: 4_000, geometry: { kind: 'wall-panel', wall: 'n', width: 8, height: 2.4 }, activity: 'ACT-LON-04',
    options: [
      { code: 'A', name: 'Fabric-wrapped panel — Storm', manufacturer: 'Brindle Acoustics', product: 'Fabric-wrapped acoustic panel', finish: 'Storm grey wool fabric', dimensions: '1200 × 2400 × 50 mm', compliance: 'Class A absorber (αw 0.95); Euroclass B-s1,d0', lead: 6, unit: 190, visual: { color: '#6e7b85', texture: 'fabric', variant: 'panels' } },
      { code: 'B', name: 'Timber-slat acoustic panel', manufacturer: 'Brindle Acoustics', product: 'Slatted oak acoustic panel', finish: 'Oak veneer slats on black felt', dimensions: '600 × 2400 × 22 mm', compliance: 'Class A absorber (αw 0.85); Euroclass B-s1,d0', lead: 10, unit: 260, visual: { color: '#a97f52', texture: 'oak', variant: 'slats' } },
    ],
  },
  // Open office -----------------------------------------------------------------------------------
  {
    id: 'FLOOR-001', room: 'RM-LON-OPN', name: 'Open office carpet tiles', category: 'Flooring', ifcClass: 'IfcCovering (FLOORING)',
    typeMark: 'FL-01', qty: 160, unit: 'm²', allowance: 7_600, geometry: { kind: 'floor' }, activity: 'ACT-LON-06',
    options: [
      { code: 'A', name: 'Carpet A', manufacturer: 'Harrow Flooring', product: 'Arbour loop pile carpet tile — Graphite', finish: 'Graphite, ashlar install', dimensions: '500 × 500 mm', compliance: 'Bfl-s1; Class 33; 70% recycled content', lead: 5, unit: 44, visual: { color: '#4c5159', texture: 'carpet' } },
      { code: 'B', name: 'Carpet B', manufacturer: 'Harrow Flooring', product: 'Fjord recycled-yarn carpet tile', finish: 'Fjord blue-grey, monolithic', dimensions: '500 × 500 mm', compliance: 'Bfl-s1; Class 33; 100% regenerated nylon', lead: 7, unit: 52, visual: { color: '#5b6c78', texture: 'carpet' } },
    ],
  },
  {
    id: 'FURN-002', room: 'RM-LON-OPN', name: 'Workstation bench desks', category: 'Furniture', ifcClass: 'IfcFurniture',
    typeMark: 'FF-02', qty: 24, unit: 'nr', allowance: 21_600, geometry: { kind: 'furniture', item: 'bench-desk' }, activity: 'ACT-LON-07',
    options: [
      { code: 'A', name: 'Bench desk 1600, oak top', manufacturer: 'Kestrel Furniture', product: 'Linea bench system, 1600 mm positions', finish: 'Oak-veneer top, white powder-coated frame', dimensions: '1600 × 800 mm per position', compliance: 'BS EN 527-1; integrated cable management', lead: 8, unit: 1_120, visual: { color: '#c39c6d', texture: 'oak', accent: '#f1f1ef' } },
      { code: 'B', name: 'Bench desk 1400, white', manufacturer: 'Kestrel Furniture', product: 'Linea bench system, 1400 mm positions', finish: 'White laminate top, white frame', dimensions: '1400 × 800 mm per position', compliance: 'BS EN 527-1; integrated cable management', lead: 7, unit: 860, visual: { color: '#f2f1ee', texture: 'laminate', accent: '#f1f1ef' } },
    ],
  },
  {
    id: 'FURN-003', room: 'RM-LON-OPN', name: 'Task chairs', category: 'Furniture', ifcClass: 'IfcFurniture',
    typeMark: 'FF-03', qty: 24, unit: 'nr', allowance: 12_000, geometry: { kind: 'furniture', item: 'task-chair' }, activity: 'ACT-LON-07', dependsOn: ['FURN-002'],
    options: [
      { code: 'A', name: 'Ergonomic mesh task chair', manufacturer: 'Kestrel Seating', product: 'Kestrel Flex mesh task chair', finish: 'Black mesh, graphite frame', dimensions: '680 × 680 × 1050 mm', compliance: 'BS EN 1335-1 Type A; 12-year warranty', lead: 8, unit: 495, visual: { color: '#2b2e33', texture: 'fabric', variant: 'mesh' } },
      { code: 'B', name: 'Upholstered task chair', manufacturer: 'Kestrel Seating', product: 'Kestrel Form upholstered task chair', finish: 'Wool fabric, Storm blue', dimensions: '700 × 700 × 1080 mm', compliance: 'BS EN 1335-1 Type A; adjustable lumbar', lead: 10, unit: 620, visual: { color: '#44546a', texture: 'fabric' } },
    ],
  },
  {
    id: 'LIGHT-002', room: 'RM-LON-OPN', name: 'Linear suspended LED luminaires', category: 'Lighting', ifcClass: 'IfcLightFixture',
    typeMark: 'LT-02', qty: 12, unit: 'nr', allowance: 9_000, geometry: { kind: 'light', item: 'linear-pendant' }, activity: 'ACT-LON-03', dependsOn: ['FURN-002'],
    options: [
      { code: 'A', name: 'Direct/indirect linear 1800', manufacturer: 'Fenwick Lighting', product: 'Arc 1800 direct/indirect suspended LED', finish: 'Matt black extrusion', dimensions: '1800 × 60 × 75 mm', compliance: 'UGR < 19; 500 lux maintained at desk; DALI dimming', lead: 8, unit: 720, visual: { color: '#2b2f33', texture: 'metal', variant: 'linear', metalness: 0.4 } },
      { code: 'B', name: 'Microprismatic linear 1800', manufacturer: 'Fenwick Lighting', product: 'Arc 1800 microprismatic suspended LED', finish: 'White extrusion', dimensions: '1800 × 60 × 75 mm', compliance: 'UGR < 16; 500 lux maintained at desk; DALI dimming', lead: 9, unit: 780, visual: { color: '#e6e7e8', texture: 'metal', variant: 'linear', metalness: 0.2 } },
    ],
  },
  {
    id: 'WALL-001', room: 'RM-LON-OPN', name: 'Open office wall finish', category: 'Wall finishes', ifcClass: 'IfcCovering (FINISH)',
    typeMark: 'WF-01', qty: 120, unit: 'm²', allowance: 3_000, geometry: { kind: 'wall-finish' }, activity: 'ACT-LON-04',
    options: [
      { code: 'A', name: 'Matt emulsion — Chalk White', manufacturer: 'Ardley Paints', product: 'Trade matt emulsion', finish: 'Chalk White, 2 coats', dimensions: 'Applied finish', compliance: 'Low VOC (< 1 g/l); Class 0 surface spread of flame', lead: 1, unit: 18, visual: { color: '#efede8', texture: 'paint' } },
      { code: 'B', name: 'Washable eggshell — Warm Grey', manufacturer: 'Ardley Paints', product: 'Durable eggshell', finish: 'Warm Grey, 2 coats', dimensions: 'Applied finish', compliance: 'Low VOC; Class 1 scrub resistance', lead: 1, unit: 24, visual: { color: '#d9d3ca', texture: 'paint' } },
    ],
  },
  // Breakout --------------------------------------------------------------------------------------
  {
    id: 'FLOOR-004', room: 'RM-LON-BRK', name: 'Breakout floor finish', category: 'Flooring', ifcClass: 'IfcCovering (FLOORING)',
    typeMark: 'FL-04', qty: 128, unit: 'm²', allowance: 10_500, geometry: { kind: 'floor' }, activity: 'ACT-LON-06',
    options: [
      { code: 'A', name: 'Engineered oak plank — Natural', manufacturer: 'Havenwood Floors', product: 'Engineered oak plank', finish: 'Natural oil, brushed', dimensions: '1900 × 190 × 15 mm', compliance: 'Cfl-s1; FSC® certified', lead: 6, unit: 95, visual: { color: '#c39868', texture: 'oak', roughness: 0.6 } },
      { code: 'B', name: 'Luxury vinyl tile — Smoked Oak', manufacturer: 'Havenwood Floors', product: 'Commercial LVT plank', finish: 'Smoked oak effect', dimensions: '1220 × 180 × 5 mm', compliance: 'Bfl-s1; R10; 0.55 mm wear layer', lead: 4, unit: 62, visual: { color: '#7d6550', texture: 'lvt', roughness: 0.5 } },
    ],
  },
  {
    id: 'FURN-006', room: 'RM-LON-BRK', name: 'Breakout banquette seating', category: 'Furniture', ifcClass: 'IfcFurniture',
    typeMark: 'FF-06', qty: 8, unit: 'lin m', allowance: 9_600, geometry: { kind: 'furniture', item: 'banquette' }, activity: 'ACT-LON-07', dependsOn: ['WALL-003'],
    options: [
      { code: 'A', name: 'Bouclé banquette', manufacturer: 'Kestrel Seating', product: 'Bespoke upholstered banquette', finish: 'Wool bouclé, ivory; oak plinth', dimensions: '8000 × 650 × 900 mm', compliance: 'BS 7176 medium hazard; Crib 5 FR', lead: 14, unit: 2_200, visual: { color: '#e6dfd2', texture: 'boucle', accent: '#b98a58' } },
      { code: 'B', name: 'Performance-fabric banquette', manufacturer: 'Kestrel Seating', product: 'Bespoke upholstered banquette', finish: 'Terracotta performance fabric; black plinth', dimensions: '8000 × 650 × 900 mm', compliance: 'BS 7176 medium hazard; 100,000 Martindale', lead: 10, unit: 1_350, visual: { color: '#a3613f', texture: 'fabric', accent: '#26292d' } },
    ],
  },
  {
    id: 'FURN-007', room: 'RM-LON-BRK', name: 'Breakout café tables', category: 'Furniture', ifcClass: 'IfcFurniture',
    typeMark: 'FF-07', qty: 6, unit: 'nr', allowance: 4_200, geometry: { kind: 'furniture', item: 'cafe-table' }, activity: 'ACT-LON-07', dependsOn: ['FLOOR-004'],
    options: [
      { code: 'A', name: 'Café table — ash', manufacturer: 'Kestrel Furniture', product: 'Round café table, solid ash', finish: 'Natural ash, black pedestal', dimensions: 'Ø800 × 740 mm', compliance: 'BS EN 15372 Level 2', lead: 8, unit: 640, visual: { color: '#d6c09c', texture: 'ash', accent: '#26292d' } },
      { code: 'B', name: 'Café table — terrazzo', manufacturer: 'Calder Stone', product: 'Round café table, terrazzo top', finish: 'Ivory terrazzo, bronze pedestal', dimensions: 'Ø800 × 740 mm', compliance: 'BS EN 15372 Level 2', lead: 10, unit: 920, visual: { color: '#e2ddd3', texture: 'terrazzo', accent: '#6d5a3f' } },
    ],
  },
  {
    id: 'LIGHT-004', room: 'RM-LON-BRK', name: 'Breakout pendant cluster', category: 'Lighting', ifcClass: 'IfcLightFixture',
    typeMark: 'LT-04', qty: 5, unit: 'nr', allowance: 3_000, geometry: { kind: 'light', item: 'dome-pendant' }, activity: 'ACT-LON-03', dependsOn: ['FURN-007'],
    options: [
      { code: 'A', name: 'Opal dome pendant', manufacturer: 'Lumen & Line', product: 'Dome 400 opal pendant', finish: 'Opal acrylic, white canopy', dimensions: 'Ø400 mm, 1800 mm drop', compliance: 'LED 18 W, 2700 K, CRI 90', lead: 6, unit: 560, visual: { color: '#f6f1e6', texture: 'glass', variant: 'dome' } },
      { code: 'B', name: 'Rattan dome pendant', manufacturer: 'Lumen & Line', product: 'Weave 450 rattan pendant', finish: 'Natural rattan, black canopy', dimensions: 'Ø450 mm, 1400 mm drop', compliance: 'LED 18 W, 2700 K, CRI 90', lead: 9, unit: 640, visual: { color: '#b58a55', texture: 'rattan', variant: 'dome' } },
    ],
  },
  {
    id: 'WALL-003', room: 'RM-LON-BRK', name: 'Breakout splashback and feature wall', category: 'Wall finishes', ifcClass: 'IfcCovering (CLADDING)',
    typeMark: 'WF-03', qty: 12, unit: 'm²', allowance: 3_600, geometry: { kind: 'wall-panel', wall: 'e', width: 5, height: 2.4 }, activity: 'ACT-LON-04',
    options: [
      { code: 'A', name: 'Glazed ceramic tile — Sage', manufacturer: 'Harrow Tile Co.', product: 'Handmade-effect glazed wall tile', finish: 'Sage gloss, stack bond', dimensions: '75 × 300 mm', compliance: 'Euroclass A1; frost resistant', lead: 4, unit: 180, visual: { color: '#9fb5a0', texture: 'ceramic' } },
      { code: 'B', name: 'Back-painted glass', manufacturer: 'Clearline Glass', product: 'Toughened back-painted glass', finish: 'Deep teal, low-iron', dimensions: '6 mm toughened, full-height panels', compliance: 'BS EN 12150 toughened safety glass', lead: 6, unit: 340, visual: { color: '#3f6663', texture: 'glass', variant: 'solid' } },
      { code: 'C', name: 'Book-matched marble slab', manufacturer: 'Calder Stone', product: 'Calacatta-style marble slab', finish: 'Honed, book-matched', dimensions: '2400 × 1200 × 20 mm slabs', compliance: 'Euroclass A1; sealed for wet areas', lead: 12, unit: 1_050, visual: { color: '#ece9e4', texture: 'marble' } },
    ],
  },
];

const MANCHESTER_ELEMENTS: ElementSeed[] = [
  {
    id: 'FLOOR-101', room: 'RM-MAN-TEAM', name: 'Team neighbourhood carpet tiles', category: 'Flooring', ifcClass: 'IfcCovering (FLOORING)',
    typeMark: 'FL-01', qty: 168, unit: 'm²', allowance: 7_600, geometry: { kind: 'floor' }, activity: 'ACT-MAN-04',
    options: [
      { code: 'A', name: 'Loop pile — Graphite', manufacturer: 'Harrow Flooring', product: 'Arbour loop pile carpet tile', finish: 'Graphite, ashlar install', dimensions: '500 × 500 mm', compliance: 'Bfl-s1; Class 33', lead: 5, unit: 44, visual: { color: '#4f545b', texture: 'carpet' } },
      { code: 'B', name: 'Recycled-yarn — Heather', manufacturer: 'Harrow Flooring', product: 'Fjord recycled-yarn carpet tile', finish: 'Heather, monolithic', dimensions: '500 × 500 mm', compliance: 'Bfl-s1; Class 33', lead: 7, unit: 52, visual: { color: '#6e6470', texture: 'carpet' } },
    ],
  },
  {
    id: 'FURN-101', room: 'RM-MAN-TEAM', name: 'Team desks', category: 'Furniture', ifcClass: 'IfcFurniture',
    typeMark: 'FF-01', qty: 16, unit: 'nr', allowance: 14_400, geometry: { kind: 'furniture', item: 'bench-desk' }, activity: 'ACT-MAN-05',
    options: [
      { code: 'A', name: 'Bench desk 1400', manufacturer: 'Kestrel Furniture', product: 'Linea bench system, 1400 mm', finish: 'White laminate, white frame', dimensions: '1400 × 800 mm per position', compliance: 'BS EN 527-1', lead: 7, unit: 860, visual: { color: '#f2f1ee', texture: 'laminate', accent: '#f1f1ef' } },
      { code: 'B', name: 'Sit-stand desk 1600', manufacturer: 'Kestrel Furniture', product: 'Ascend electric sit-stand bench', finish: 'Oak-veneer top, graphite frame', dimensions: '1600 × 800 mm per position', compliance: 'BS EN 527-1; dual-motor, 650–1250 mm', lead: 10, unit: 1_380, visual: { color: '#c39c6d', texture: 'oak', accent: '#3a3d40' } },
    ],
  },
  {
    id: 'LIGHT-101', room: 'RM-MAN-TEAM', name: 'Linear suspended LED luminaires', category: 'Lighting', ifcClass: 'IfcLightFixture',
    typeMark: 'LT-01', qty: 8, unit: 'nr', allowance: 6_000, geometry: { kind: 'light', item: 'linear-pendant' }, activity: 'ACT-MAN-02', dependsOn: ['FURN-101'],
    options: [
      { code: 'A', name: 'Direct/indirect linear 1800', manufacturer: 'Fenwick Lighting', product: 'Arc 1800 suspended LED', finish: 'Matt black', dimensions: '1800 × 60 × 75 mm', compliance: 'UGR < 19; DALI dimming', lead: 8, unit: 720, visual: { color: '#2b2f33', texture: 'metal', variant: 'linear' } },
      { code: 'B', name: 'Microprismatic linear 1800', manufacturer: 'Fenwick Lighting', product: 'Arc 1800 microprismatic LED', finish: 'White', dimensions: '1800 × 60 × 75 mm', compliance: 'UGR < 16; DALI dimming', lead: 9, unit: 780, visual: { color: '#e6e7e8', texture: 'metal', variant: 'linear' } },
    ],
  },
  {
    id: 'WALL-101', room: 'RM-MAN-CLT', name: 'Client suite acoustic wall panels', category: 'Wall panels', ifcClass: 'IfcCovering (CLADDING)',
    typeMark: 'WP-01', qty: 18, unit: 'm²', allowance: 3_600, geometry: { kind: 'wall-panel', wall: 'n', width: 7.5, height: 2.4 }, activity: 'ACT-MAN-03',
    options: [
      { code: 'A', name: 'Fabric-wrapped panel — Linen', manufacturer: 'Brindle Acoustics', product: 'Fabric-wrapped acoustic panel', finish: 'Linen wool fabric', dimensions: '1200 × 2400 × 50 mm', compliance: 'Class A absorber; Euroclass B-s1,d0', lead: 6, unit: 190, visual: { color: '#cbc2b3', texture: 'fabric', variant: 'panels' } },
      { code: 'B', name: 'Timber-slat acoustic panel', manufacturer: 'Brindle Acoustics', product: 'Slatted walnut acoustic panel', finish: 'Walnut veneer slats on black felt', dimensions: '600 × 2400 × 22 mm', compliance: 'Class A absorber; Euroclass B-s1,d0', lead: 10, unit: 260, visual: { color: '#6e4b33', texture: 'walnut', variant: 'slats' } },
    ],
  },
  {
    id: 'FURN-102', room: 'RM-MAN-CLT', name: 'Client suite table', category: 'Furniture', ifcClass: 'IfcFurniture',
    typeMark: 'FF-02', qty: 1, unit: 'nr', allowance: 4_000, geometry: { kind: 'furniture', item: 'meeting-table' }, activity: 'ACT-MAN-05',
    options: [
      { code: 'A', name: 'Walnut veneer table', manufacturer: 'Thameside Joinery', product: 'Boardroom table, walnut veneer', finish: 'American black walnut', dimensions: '4000 × 1300 × 740 mm', compliance: 'Integrated power and data; FSC® certified', lead: 12, unit: 4_600, visual: { color: '#6b4a33', texture: 'walnut', accent: '#26292d' } },
      { code: 'B', name: 'Matt laminate table', manufacturer: 'Kestrel Furniture', product: 'Meeting table, nano-matt laminate', finish: 'Anthracite', dimensions: '4000 × 1300 × 740 mm', compliance: 'Integrated power and data', lead: 7, unit: 2_900, visual: { color: '#3a3d40', texture: 'laminate', accent: '#26292d' } },
    ],
  },
  {
    id: 'FURN-103', room: 'RM-MAN-CLT', name: 'Client suite chairs', category: 'Furniture', ifcClass: 'IfcFurniture',
    typeMark: 'FF-03', qty: 10, unit: 'nr', allowance: 6_000, geometry: { kind: 'furniture', item: 'meeting-chair' }, activity: 'ACT-MAN-05', dependsOn: ['FURN-102'],
    options: [
      { code: 'A', name: 'Upholstered conference chair', manufacturer: 'Kestrel Seating', product: 'Kestrel conference chair', finish: 'Wool fabric, Ochre', dimensions: '560 × 560 × 820 mm', compliance: 'BS EN 16139 Level 1', lead: 8, unit: 560, visual: { color: '#b0823a', texture: 'fabric', accent: '#26292d' } },
      { code: 'B', name: 'Mesh-back conference chair', manufacturer: 'Kestrel Seating', product: 'Kestrel mesh-back chair', finish: 'Black mesh', dimensions: '600 × 600 × 900 mm', compliance: 'BS EN 16139 Level 1', lead: 10, unit: 680, visual: { color: '#2a2d31', texture: 'fabric', variant: 'mesh', accent: '#b7bbbf' } },
    ],
  },
  {
    id: 'FLOOR-102', room: 'RM-MAN-HUB', name: 'Collaboration hub flooring', category: 'Flooring', ifcClass: 'IfcCovering (FLOORING)',
    typeMark: 'FL-02', qty: 70, unit: 'm²', allowance: 5_600, geometry: { kind: 'floor' }, activity: 'ACT-MAN-04',
    options: [
      { code: 'A', name: 'Luxury vinyl tile — Smoked Oak', manufacturer: 'Havenwood Floors', product: 'Commercial LVT plank', finish: 'Smoked oak effect', dimensions: '1220 × 180 × 5 mm', compliance: 'Bfl-s1; R10', lead: 4, unit: 62, visual: { color: '#7d6550', texture: 'lvt' } },
      { code: 'B', name: 'Engineered oak plank', manufacturer: 'Havenwood Floors', product: 'Engineered oak plank', finish: 'Natural oil', dimensions: '1900 × 190 × 15 mm', compliance: 'Cfl-s1; FSC® certified', lead: 6, unit: 95, visual: { color: '#c39868', texture: 'oak' } },
    ],
  },
  {
    id: 'FURN-104', room: 'RM-MAN-HUB', name: 'Collaboration booths', category: 'Furniture', ifcClass: 'IfcFurniture',
    typeMark: 'FF-04', qty: 3, unit: 'nr', allowance: 9_000, geometry: { kind: 'furniture', item: 'booth' }, activity: 'ACT-MAN-05', dependsOn: ['FLOOR-102'],
    options: [
      { code: 'A', name: 'Acoustic high-back booth', manufacturer: 'Kestrel Seating', product: 'Haven 4-person acoustic booth', finish: 'Teal wool, oak table', dimensions: '2000 × 1600 × 1400 mm', compliance: 'BS 7176 medium hazard', lead: 12, unit: 3_200, visual: { color: '#2f5d5a', texture: 'fabric', accent: '#c39c6d' } },
      { code: 'B', name: 'Open low-back booth', manufacturer: 'Kestrel Seating', product: 'Haven 4-person low booth', finish: 'Charcoal wool, laminate table', dimensions: '2000 × 1600 × 1000 mm', compliance: 'BS 7176 medium hazard', lead: 9, unit: 2_600, visual: { color: '#3d4247', texture: 'fabric', accent: '#e6e3dc', variant: 'low' } },
    ],
  },
  {
    id: 'LIGHT-102', room: 'RM-MAN-HUB', name: 'Hub pendant lights', category: 'Lighting', ifcClass: 'IfcLightFixture',
    typeMark: 'LT-02', qty: 6, unit: 'nr', allowance: 3_000, geometry: { kind: 'light', item: 'dome-pendant' }, activity: 'ACT-MAN-02',
    options: [
      { code: 'A', name: 'Spun-metal dome pendant', manufacturer: 'Lumen & Line', product: 'Dome 400 spun aluminium', finish: 'Signal teal', dimensions: 'Ø400 mm', compliance: 'LED 18 W, 3000 K', lead: 6, unit: 480, visual: { color: '#2f6f6a', texture: 'metal', variant: 'dome', metalness: 0.3 } },
      { code: 'B', name: 'Opal globe pendant', manufacturer: 'Lumen & Line', product: 'Orb 350 opal pendant', finish: 'Opal glass', dimensions: 'Ø350 mm', compliance: 'LED 18 W, 3000 K', lead: 7, unit: 560, visual: { color: '#fff4de', texture: 'glass', variant: 'globe' } },
    ],
  },
];

const EDINBURGH_ELEMENTS: ElementSeed[] = [
  {
    id: 'FLOOR-201', room: 'RM-EDI-LNG', name: 'Lobby lounge floor', category: 'Flooring', ifcClass: 'IfcCovering (FLOORING)',
    typeMark: 'FL-01', qty: 168, unit: 'm²', allowance: 20_000, geometry: { kind: 'floor' }, activity: 'ACT-EDI-05',
    options: [
      { code: 'A', name: 'Herringbone oak parquet', manufacturer: 'Havenwood Floors', product: 'Engineered oak herringbone block', finish: 'Smoked oak, matt lacquer', dimensions: '600 × 120 × 15 mm blocks', compliance: 'Cfl-s1; FSC® certified', lead: 10, unit: 120, visual: { color: '#9c6d44', texture: 'oak', variant: 'herringbone' } },
      { code: 'B', name: 'Wool carpet with border', manufacturer: 'Harrow Flooring', product: 'Axminster wool-rich broadloom', finish: 'Claret with gold border', dimensions: '4 m broadloom', compliance: 'Bfl-s1; hospitality heavy use', lead: 9, unit: 105, visual: { color: '#6b2f3a', texture: 'carpet' } },
    ],
  },
  {
    id: 'WALL-201', room: 'RM-EDI-LNG', name: 'Lounge feature panelling', category: 'Wall panels', ifcClass: 'IfcCovering (CLADDING)',
    typeMark: 'WP-01', qty: 30, unit: 'm²', allowance: 15_000, geometry: { kind: 'wall-panel', wall: 'n', width: 12, height: 2.5 }, activity: 'ACT-EDI-03',
    options: [
      { code: 'A', name: 'Fluted walnut panelling', manufacturer: 'Thameside Joinery', product: 'Fluted walnut wall panelling', finish: 'American black walnut, satin', dimensions: '2500 mm high, 40 mm flutes', compliance: 'Euroclass B-s1,d0 (FR treated)', lead: 12, unit: 520, visual: { color: '#5d4030', texture: 'walnut', variant: 'slats' } },
      { code: 'B', name: 'Honed sandstone cladding', manufacturer: 'Calder Stone', product: 'Scottish sandstone cladding', finish: 'Honed buff sandstone', dimensions: '1200 × 600 × 30 mm', compliance: 'Euroclass A1', lead: 14, unit: 690, visual: { color: '#cfc2a8', texture: 'stone', variant: 'slab' } },
    ],
  },
  {
    id: 'LIGHT-201', room: 'RM-EDI-LNG', name: 'Lounge chandeliers', category: 'Lighting', ifcClass: 'IfcLightFixture',
    typeMark: 'LT-01', qty: 4, unit: 'nr', allowance: 12_000, geometry: { kind: 'light', item: 'chandelier' }, activity: 'ACT-EDI-02', dependsOn: ['WALL-201'],
    options: [
      { code: 'A', name: 'Brass ring chandelier', manufacturer: 'Northlight Studio', product: 'Halo 1200 brass ring chandelier', finish: 'Aged brass', dimensions: 'Ø1200 mm', compliance: 'LED 60 W, 2700 K, dimmable', lead: 10, unit: 2_400, visual: { color: '#b8924a', texture: 'metal', variant: 'ring', metalness: 0.85 } },
      { code: 'B', name: 'Crystal cascade chandelier', manufacturer: 'Northlight Studio', product: 'Cascade 1000 crystal chandelier', finish: 'Clear crystal, polished nickel', dimensions: 'Ø1000 × 1400 mm', compliance: 'LED 80 W, 2700 K, dimmable', lead: 14, unit: 4_200, visual: { color: '#f4f6f8', texture: 'glass', variant: 'chandelier', accent: '#c9ccd0' } },
    ],
  },
  {
    id: 'FURN-201', room: 'RM-EDI-LNG', name: 'Lounge armchairs', category: 'Furniture', ifcClass: 'IfcFurniture',
    typeMark: 'FF-01', qty: 12, unit: 'nr', allowance: 14_400, geometry: { kind: 'furniture', item: 'armchair' }, activity: 'ACT-EDI-06', dependsOn: ['FLOOR-201'],
    options: [
      { code: 'A', name: 'Velvet club armchair', manufacturer: 'Kestrel Seating', product: 'Bramble club armchair', finish: 'Forest green velvet, walnut legs', dimensions: '820 × 780 × 760 mm', compliance: 'BS 7176 medium hazard; Crib 5 FR', lead: 10, unit: 1_150, visual: { color: '#2f5d50', texture: 'velvet', accent: '#5d4030' } },
      { code: 'B', name: 'Leather club armchair', manufacturer: 'Kestrel Seating', product: 'Bramble club armchair, leather', finish: 'Tan aniline leather', dimensions: '820 × 780 × 760 mm', compliance: 'BS 7176 medium hazard', lead: 12, unit: 1_480, visual: { color: '#8a5530', texture: 'leather', accent: '#3a2a20' } },
    ],
  },
  {
    id: 'FURN-202', room: 'RM-EDI-REC', name: 'Reception and concierge desk', category: 'Furniture', ifcClass: 'IfcFurniture',
    typeMark: 'FF-02', qty: 1, unit: 'nr', allowance: 18_000, geometry: { kind: 'furniture', item: 'reception-desk' }, activity: 'ACT-EDI-04',
    options: [
      { code: 'A', name: 'Stone-clad desk', manufacturer: 'Thameside Joinery', product: 'Bespoke desk, sandstone cladding', finish: 'Honed sandstone, brass trim', dimensions: '4200 × 900 × 1100 mm', compliance: 'Accessible lowered section', lead: 12, unit: 19_500, visual: { color: '#d4cbbb', texture: 'stone', accent: '#b8924a' } },
      { code: 'B', name: 'Oak-panelled desk', manufacturer: 'Thameside Joinery', product: 'Bespoke desk, oak panelling', finish: 'Smoked oak, brass trim', dimensions: '4200 × 900 × 1100 mm', compliance: 'Accessible lowered section', lead: 10, unit: 15_800, visual: { color: '#8f6a45', texture: 'oak', accent: '#b8924a' } },
    ],
  },
  {
    id: 'WALL-202', room: 'RM-EDI-REC', name: 'Reception wall finish', category: 'Wall finishes', ifcClass: 'IfcCovering (FINISH)',
    typeMark: 'WF-02', qty: 40, unit: 'm²', allowance: 3_000, geometry: { kind: 'wall-finish' }, activity: 'ACT-EDI-03', dependsOn: ['FURN-202'],
    options: [
      { code: 'A', name: 'Limewash plaster', manufacturer: 'Ardley Paints', product: 'Mineral limewash', finish: 'Oatmeal, brushed', dimensions: 'Applied finish', compliance: 'Breathable; zero VOC', lead: 2, unit: 65, visual: { color: '#e4d9c6', texture: 'plaster' } },
      { code: 'B', name: 'Matt emulsion', manufacturer: 'Ardley Paints', product: 'Trade matt emulsion', finish: 'Stone white', dimensions: 'Applied finish', compliance: 'Low VOC', lead: 1, unit: 22, visual: { color: '#ece8df', texture: 'paint' } },
    ],
  },
  {
    id: 'FLOOR-202', room: 'RM-EDI-BAR', name: 'Lobby bar floor', category: 'Flooring', ifcClass: 'IfcCovering (FLOORING)',
    typeMark: 'FL-02', qty: 48, unit: 'm²', allowance: 7_200, geometry: { kind: 'floor' }, activity: 'ACT-EDI-05',
    options: [
      { code: 'A', name: 'Terrazzo tile — Grigio', manufacturer: 'Calder Stone', product: 'Cement terrazzo tile', finish: 'Grey with white aggregate', dimensions: '600 × 600 × 20 mm', compliance: 'A1fl; PTV ≥ 36 wet', lead: 12, unit: 170, visual: { color: '#a7a7a3', texture: 'terrazzo' } },
      { code: 'B', name: 'Porcelain — Pietra', manufacturer: 'Harrow Tile Co.', product: 'Rectified porcelain', finish: 'Matt limestone effect', dimensions: '1200 × 600 × 10 mm', compliance: 'R10; A1fl', lead: 6, unit: 120, visual: { color: '#d3cdc1', texture: 'porcelain' } },
    ],
  },
  {
    id: 'FURN-203', room: 'RM-EDI-BAR', name: 'Bar stools', category: 'Furniture', ifcClass: 'IfcFurniture',
    typeMark: 'FF-03', qty: 8, unit: 'nr', allowance: 4_000, geometry: { kind: 'furniture', item: 'bar-stool' }, activity: 'ACT-EDI-06', dependsOn: ['FLOOR-202'],
    options: [
      { code: 'A', name: 'Leather and brass stool', manufacturer: 'Kestrel Seating', product: 'Perch bar stool', finish: 'Oxblood leather, brass frame', dimensions: 'Seat height 750 mm', compliance: 'BS EN 16139 Level 2', lead: 8, unit: 420, visual: { color: '#5a2e2a', texture: 'leather', accent: '#b8924a' } },
      { code: 'B', name: 'Upholstered stool', manufacturer: 'Kestrel Seating', product: 'Perch upholstered stool', finish: 'Charcoal wool, black frame', dimensions: 'Seat height 750 mm', compliance: 'BS EN 16139 Level 2', lead: 8, unit: 520, visual: { color: '#3d4247', texture: 'fabric', accent: '#26292d' } },
    ],
  },
  {
    id: 'LIGHT-202', room: 'RM-EDI-BAR', name: 'Bar pendants', category: 'Lighting', ifcClass: 'IfcLightFixture',
    typeMark: 'LT-02', qty: 4, unit: 'nr', allowance: 2_800, geometry: { kind: 'light', item: 'globe-pendant' }, activity: 'ACT-EDI-02',
    options: [
      { code: 'A', name: 'Opal globe pendant', manufacturer: 'Lumen & Line', product: 'Orb 350 opal pendant', finish: 'Opal glass, brass', dimensions: 'Ø350 mm', compliance: 'LED 12 W, 2700 K', lead: 8, unit: 580, visual: { color: '#fff4de', texture: 'glass', variant: 'globe', accent: '#b8924a' } },
      { code: 'B', name: 'Smoked glass pendant', manufacturer: 'Lumen & Line', product: 'Orb 350 smoked pendant', finish: 'Smoked glass, bronze', dimensions: 'Ø350 mm', compliance: 'LED 12 W, 2200 K', lead: 9, unit: 640, visual: { color: '#7a6a5c', texture: 'glass', variant: 'globe', accent: '#6d5a3f' } },
    ],
  },
];

// ---------------------------------------------------------------------------------------------------
// Decision definitions: an ordered list of workflow steps replayed into history, status and receipts.

type Step =
  | { a: 'created'; d: number; by: 'designer'; note?: string }
  | { a: 'submitted'; d: number; by: 'designer'; note?: string }
  | { a: 'approved'; d: number; by: 'pm' | 'director'; note?: string }
  | { a: 'rejected'; d: number; by: 'pm'; note: string }
  | { a: 'changes'; d: number; by: 'pm'; note: string }
  | { a: 'comment'; d: number; by: 'designer' | 'pm' | 'director' | 'contractor'; note: string }
  | { a: 'reopened'; d: number; rev: string; to: string; note: string }
  | { a: 'retained'; d: number; rev: string };

interface DecisionSeed {
  id: string;
  element: string;
  option: string;
  revision: string;
  verified?: string;
  notes?: string;
  complianceNotes?: string;
  steps: Step[];
}

const LONDON_DECISIONS: DecisionSeed[] = [
  {
    id: 'DEC-LON-001', element: 'FLOOR-001', option: 'A', revision: 'REV-LON-B', verified: 'REV-LON-C',
    notes: 'Graphite loop pile to tie in with the client brand palette. Ashlar install conceals wear in circulation routes.',
    steps: [
      { a: 'created', d: -40, by: 'designer' },
      { a: 'submitted', d: -38, by: 'designer' },
      { a: 'approved', d: -33, by: 'pm', note: 'Approved within allowance. Sample board signed at the client design review.' },
      { a: 'retained', d: -14, rev: 'REV-LON-C' },
    ],
  },
  {
    id: 'DEC-LON-002', element: 'WALL-002', option: 'A', revision: 'REV-LON-C',
    notes: 'Feature wall behind reception desk. Oak slats over acoustic backer to soften the double-height entrance.',
    complianceNotes: 'Fire-retardant treatment certificate required before installation (Euroclass B-s1,d0).',
    steps: [
      { a: 'created', d: -12, by: 'designer' },
      { a: 'submitted', d: -11, by: 'designer' },
      { a: 'comment', d: -10, by: 'pm', note: 'Reviewed all three finishes in the 3D walkthrough. Oak reads best against the brand wall. Can we confirm the FR treatment?' },
      { a: 'comment', d: -9, by: 'designer', note: 'Confirmed: Thameside will supply an FR certificate with the delivery note.' },
      { a: 'approved', d: -8, by: 'pm', note: 'Approved £1,700 over allowance. Overage absorbed within the reception contingency line.' },
    ],
  },
  {
    id: 'DEC-LON-003', element: 'LIGHT-003', option: 'A', revision: 'REV-LON-C',
    notes: 'Halo ring pendants centred over each meeting table (two per table).',
    steps: [
      { a: 'created', d: -10, by: 'designer' },
      { a: 'submitted', d: -9, by: 'designer' },
      { a: 'approved', d: -6, by: 'pm', note: 'Approved. Ring pendants preferred over linear for the meeting rooms.' },
    ],
  },
  {
    id: 'DEC-LON-004', element: 'FURN-004', option: 'A', revision: 'REV-LON-B', verified: 'REV-LON-C',
    steps: [
      { a: 'created', d: -35, by: 'designer' },
      { a: 'submitted', d: -34, by: 'designer' },
      { a: 'approved', d: -30, by: 'pm', note: 'Approved within allowance after seating trial.' },
      { a: 'retained', d: -14, rev: 'REV-LON-C' },
    ],
  },
  {
    id: 'DEC-LON-005', element: 'FURN-002', option: 'A', revision: 'REV-LON-B', verified: 'REV-LON-C',
    notes: '1600 mm positions to meet the client workplace standard for dual-screen set-ups.',
    steps: [
      { a: 'created', d: -44, by: 'designer' },
      { a: 'submitted', d: -43, by: 'designer' },
      { a: 'comment', d: -41, by: 'director', note: 'Reviewed with finance. The 1600 mm positions align with our workplace standard.' },
      { a: 'approved', d: -38, by: 'director', note: 'Approved at Project Director level. £5,280 over allowance funded from the workplace standards budget.' },
      { a: 'retained', d: -14, rev: 'REV-LON-C' },
    ],
  },
  {
    id: 'DEC-LON-006', element: 'FLOOR-002', option: 'B', revision: 'REV-LON-C',
    notes: 'Terrazzo continues the stone palette from the building core into reception.',
    complianceNotes: 'Wet slip resistance PTV ≥ 36 required at the entrance; matting well to be coordinated.',
    steps: [
      { a: 'created', d: -9, by: 'designer' },
      { a: 'submitted', d: -3, by: 'designer' },
    ],
  },
  {
    id: 'DEC-LON-007', element: 'LIGHT-002', option: 'A', revision: 'REV-LON-C',
    steps: [
      { a: 'created', d: -6, by: 'designer' },
      { a: 'submitted', d: -5, by: 'designer' },
    ],
  },
  {
    id: 'DEC-LON-008', element: 'FURN-006', option: 'A', revision: 'REV-LON-C',
    notes: 'Bouclé banquette as the hero piece of the breakout. Performance fabric offered as the value option.',
    steps: [
      { a: 'created', d: -8, by: 'designer' },
      { a: 'submitted', d: -6, by: 'designer' },
      { a: 'comment', d: -4, by: 'pm', note: 'This is above my authority. Helen, please review the bouclé against the performance fabric.' },
    ],
  },
  {
    id: 'DEC-LON-009', element: 'FURN-003', option: 'B', revision: 'REV-LON-C',
    steps: [
      { a: 'created', d: -16, by: 'designer' },
      { a: 'submitted', d: -15, by: 'designer' },
      { a: 'rejected', d: -11, by: 'pm', note: 'The upholstered chair exceeds the allowance with no ergonomic case. Please resubmit with the mesh chair or provide justification.' },
    ],
  },
  {
    id: 'DEC-LON-010', element: 'FLOOR-004', option: 'A', revision: 'REV-LON-C',
    notes: 'Draft: oak plank proposed; LVT retained as a value alternative.',
    steps: [{ a: 'created', d: -3, by: 'designer' }],
  },
  {
    id: 'DEC-LON-011', element: 'FURN-001', option: 'A', revision: 'REV-LON-B', verified: 'REV-LON-C',
    steps: [
      { a: 'created', d: -30, by: 'designer' },
      { a: 'submitted', d: -29, by: 'designer' },
      { a: 'approved', d: -24, by: 'pm', note: 'Approved within allowance.' },
      { a: 'retained', d: -14, rev: 'REV-LON-C' },
    ],
  },
  {
    id: 'DEC-LON-012', element: 'WALL-004', option: 'B', revision: 'REV-LON-C',
    notes: 'Timber slats to Thames room back wall to control reverberation for video calls.',
    steps: [
      { a: 'created', d: -13, by: 'designer' },
      { a: 'submitted', d: -12, by: 'designer' },
      { a: 'comment', d: -4, by: 'designer', note: 'Reminder: this is now past the 5-day approval target and the acoustic panel order window is approaching.' },
    ],
  },
  {
    id: 'DEC-LON-013', element: 'LIGHT-004', option: 'A', revision: 'REV-LON-B',
    steps: [
      { a: 'created', d: -40, by: 'designer' },
      { a: 'submitted', d: -39, by: 'designer' },
      { a: 'approved', d: -36, by: 'pm', note: 'Approved within allowance.' },
      { a: 'reopened', d: -14, rev: 'REV-LON-C', to: 'B', note: 'Element LIGHT-004 changed in Rev C (Opal dome pendant → Rattan dome pendant) following ceiling coordination. The approved approval no longer matches the model and must be re-approved.' },
    ],
  },
  {
    id: 'DEC-LON-014', element: 'WALL-001', option: 'A', revision: 'REV-LON-B', verified: 'REV-LON-C',
    steps: [
      { a: 'created', d: -42, by: 'designer' },
      { a: 'submitted', d: -41, by: 'designer' },
      { a: 'approved', d: -39, by: 'pm' },
      { a: 'retained', d: -14, rev: 'REV-LON-C' },
    ],
  },
  {
    id: 'DEC-LON-015', element: 'FURN-005', option: 'A', revision: 'REV-LON-C',
    steps: [
      { a: 'created', d: -5, by: 'designer' },
      { a: 'submitted', d: -4, by: 'designer' },
    ],
  },
  {
    id: 'DEC-LON-016', element: 'FLOOR-003', option: 'A', revision: 'REV-LON-B', verified: 'REV-LON-C',
    steps: [
      { a: 'created', d: -28, by: 'designer' },
      { a: 'submitted', d: -27, by: 'designer' },
      { a: 'approved', d: -22, by: 'pm' },
      { a: 'retained', d: -14, rev: 'REV-LON-C' },
    ],
  },
  {
    id: 'DEC-LON-017', element: 'LIGHT-001', option: 'A', revision: 'REV-LON-C',
    steps: [
      { a: 'created', d: -11, by: 'designer' },
      { a: 'submitted', d: -10, by: 'designer' },
      { a: 'approved', d: -7, by: 'pm', note: 'Approved. Opal globes keep the reception calm against the oak wall.' },
    ],
  },
];

const MANCHESTER_DECISIONS: DecisionSeed[] = [
  {
    id: 'DEC-MAN-001', element: 'FLOOR-101', option: 'A', revision: 'REV-MAN-A', verified: 'REV-MAN-B',
    steps: [
      { a: 'created', d: -34, by: 'designer' },
      { a: 'submitted', d: -33, by: 'designer' },
      { a: 'approved', d: -30, by: 'pm' },
      { a: 'retained', d: -20, rev: 'REV-MAN-B' },
    ],
  },
  {
    id: 'DEC-MAN-002', element: 'FURN-101', option: 'B', revision: 'REV-MAN-B',
    notes: 'Sit-stand positions requested by the client wellbeing working group.',
    steps: [
      { a: 'created', d: -6, by: 'designer' },
      { a: 'submitted', d: -4, by: 'designer' },
    ],
  },
  {
    id: 'DEC-MAN-003', element: 'LIGHT-101', option: 'A', revision: 'REV-MAN-A', verified: 'REV-MAN-B',
    steps: [
      { a: 'created', d: -28, by: 'designer' },
      { a: 'submitted', d: -27, by: 'designer' },
      { a: 'approved', d: -25, by: 'pm' },
      { a: 'retained', d: -20, rev: 'REV-MAN-B' },
    ],
  },
  {
    id: 'DEC-MAN-004', element: 'WALL-101', option: 'B', revision: 'REV-MAN-B',
    steps: [
      { a: 'created', d: -11, by: 'designer' },
      { a: 'submitted', d: -10, by: 'designer' },
    ],
  },
  {
    id: 'DEC-MAN-005', element: 'FURN-102', option: 'A', revision: 'REV-MAN-B',
    steps: [
      { a: 'created', d: -18, by: 'designer' },
      { a: 'submitted', d: -17, by: 'designer' },
      { a: 'approved', d: -15, by: 'pm', note: 'Approved £600 over allowance; walnut matches the client suite joinery.' },
    ],
  },
  {
    id: 'DEC-MAN-006', element: 'FURN-103', option: 'A', revision: 'REV-MAN-B',
    steps: [
      { a: 'created', d: -3, by: 'designer' },
      { a: 'submitted', d: -2, by: 'designer' },
    ],
  },
  {
    id: 'DEC-MAN-007', element: 'FLOOR-102', option: 'B', revision: 'REV-MAN-B',
    steps: [
      { a: 'created', d: -7, by: 'designer' },
      { a: 'submitted', d: -6, by: 'designer' },
      { a: 'changes', d: -3, by: 'pm', note: 'Please show the LVT alternative side by side with the oak and confirm durability for the hub.' },
    ],
  },
  {
    id: 'DEC-MAN-008', element: 'FURN-104', option: 'A', revision: 'REV-MAN-A',
    steps: [
      { a: 'created', d: -38, by: 'designer' },
      { a: 'submitted', d: -37, by: 'designer' },
      { a: 'approved', d: -35, by: 'pm' },
      { a: 'reopened', d: -20, rev: 'REV-MAN-B', to: 'A', note: 'Element FURN-104 changed in Rev B (geometry or type parameters changed: booth footprint enlarged). The approved approval no longer matches the model and must be re-approved.' },
    ],
  },
  {
    id: 'DEC-MAN-009', element: 'LIGHT-102', option: 'A', revision: 'REV-MAN-B',
    steps: [
      { a: 'created', d: -19, by: 'designer' },
      { a: 'submitted', d: -19, by: 'designer' },
      { a: 'approved', d: -18, by: 'pm' },
    ],
  },
];

const EDINBURGH_DECISIONS: DecisionSeed[] = [
  {
    id: 'DEC-EDI-001', element: 'FLOOR-201', option: 'A', revision: 'REV-EDI-A',
    steps: [
      { a: 'created', d: -4, by: 'designer' },
      { a: 'submitted', d: -2, by: 'designer' },
    ],
  },
  {
    id: 'DEC-EDI-002', element: 'WALL-201', option: 'A', revision: 'REV-EDI-A',
    notes: 'Draft: fluted walnut proposed; sandstone shown as the heritage alternative.',
    steps: [{ a: 'created', d: -2, by: 'designer' }],
  },
  {
    id: 'DEC-EDI-003', element: 'LIGHT-201', option: 'B', revision: 'REV-EDI-A',
    steps: [
      { a: 'created', d: -3, by: 'designer' },
      { a: 'submitted', d: -1, by: 'designer' },
    ],
  },
  {
    id: 'DEC-EDI-004', element: 'FURN-201', option: 'A', revision: 'REV-EDI-A',
    steps: [
      { a: 'created', d: -8, by: 'designer' },
      { a: 'submitted', d: -7, by: 'designer' },
      { a: 'approved', d: -5, by: 'pm' },
    ],
  },
  {
    id: 'DEC-EDI-005', element: 'FURN-203', option: 'A', revision: 'REV-EDI-A',
    steps: [
      { a: 'created', d: -7, by: 'designer' },
      { a: 'submitted', d: -6, by: 'designer' },
      { a: 'approved', d: -4, by: 'pm' },
    ],
  },
  {
    id: 'DEC-EDI-006', element: 'LIGHT-202', option: 'A', revision: 'REV-EDI-A',
    steps: [
      { a: 'created', d: -6, by: 'designer' },
      { a: 'submitted', d: -5, by: 'designer' },
      { a: 'rejected', d: -3, by: 'pm', note: 'Opal globes conflict with the heritage bar scheme. Please propose the smoked-glass alternative.' },
    ],
  },
  {
    id: 'DEC-EDI-007', element: 'WALL-202', option: 'A', revision: 'REV-EDI-A',
    steps: [
      { a: 'created', d: -9, by: 'designer' },
      { a: 'submitted', d: -8, by: 'designer' },
      { a: 'approved', d: -6, by: 'pm' },
    ],
  },
];

// ---------------------------------------------------------------------------------------------------

export function createSeed(now: Date = new Date()): AppData {
  const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const at = (d: number, hour = 10, minute = 0) => new Date(base + d * 86_400_000 + hour * 3_600_000 + minute * 60_000).toISOString();
  const day = (d: number) => at(d, 0).slice(0, 10);

  const data: AppData = {
    projects: {},
    rooms: {},
    elements: {},
    options: {},
    decisions: {},
    revisions: {},
    receipts: {},
    events: [],
    exports: [],
  };

  // --- Projects -----------------------------------------------------------------------------------
  const projects: Project[] = [
    {
      id: 'PRJ-LON',
      code: 'LON',
      name: 'London Office Fit-out',
      client: 'Northbank Capital Partners',
      type: 'Office fit-out (Cat B)',
      location: 'Clerkenwell, London EC1',
      stage: 'RIBA Stage 4 — Technical design',
      areaM2: 450,
      description:
        'Category B fit-out of Level 3 for Northbank Capital’s London headquarters: arrival reception, a two-room meeting suite, open-plan workspace for 24 and a breakout café.',
      designPractice: 'Studio Arca',
      contractor: 'Halden Interiors Ltd',
      team: { designLead: 'Studio Arca', designer: PEOPLE.LON.designer.name, clientPm: PEOPLE.LON.pm.name, clientDirector: PEOPLE.LON.director.name, contractorPm: PEOPLE.LON.contractor.name },
      currentRevisionId: 'REV-LON-C',
      incomingRevisionId: 'REV-LON-D',
      programme: [
        { id: 'ACT-LON-01', name: 'Strip-out and enabling works', date: day(-21) },
        { id: 'ACT-LON-02', name: 'Partitions and drylining', date: day(14) },
        { id: 'ACT-LON-03', name: 'Ceilings and lighting installation', date: day(98) },
        { id: 'ACT-LON-04', name: 'Wall finishes and feature panelling', date: day(112) },
        { id: 'ACT-LON-05', name: 'Joinery installation', date: day(119) },
        { id: 'ACT-LON-06', name: 'Floor finishes', date: day(126) },
        { id: 'ACT-LON-07', name: 'FF&E installation', date: day(147) },
      ],
      practicalCompletion: day(168),
    },
    {
      id: 'PRJ-MAN',
      code: 'MAN',
      name: 'Manchester Workplace Refurbishment',
      client: 'Ardwick Mutual Insurance',
      type: 'Workplace refurbishment',
      location: 'Spinningfields, Manchester M3',
      stage: 'RIBA Stage 5 — Manufacturing and construction',
      areaM2: 310,
      description:
        'Refurbishment of an occupied insurance office floor: a client suite, a hybrid-working team neighbourhood and a collaboration hub with acoustic booths.',
      designPractice: 'Studio Arca',
      contractor: 'Pennine Fit-Out Ltd',
      team: { designLead: 'Studio Arca', designer: PEOPLE.MAN.designer.name, clientPm: PEOPLE.MAN.pm.name, clientDirector: PEOPLE.MAN.director.name, contractorPm: PEOPLE.MAN.contractor.name },
      currentRevisionId: 'REV-MAN-B',
      programme: [
        { id: 'ACT-MAN-01', name: 'Strip-out', date: day(-35) },
        { id: 'ACT-MAN-02', name: 'Ceilings and lighting installation', date: day(56) },
        { id: 'ACT-MAN-03', name: 'Wall finishes and acoustic panels', date: day(63) },
        { id: 'ACT-MAN-04', name: 'Floor finishes', date: day(77) },
        { id: 'ACT-MAN-05', name: 'FF&E installation', date: day(91) },
      ],
      practicalCompletion: day(105),
    },
    {
      id: 'PRJ-EDI',
      code: 'EDI',
      name: 'Edinburgh Hotel Lobby Refurbishment',
      client: 'Caledon Hotels Group',
      type: 'Hospitality refurbishment',
      location: 'New Town, Edinburgh EH2',
      stage: 'RIBA Stage 3 — Spatial coordination',
      areaM2: 264,
      description:
        'Refurbishment of a listed hotel’s ground-floor lobby: lounge, reception and concierge, and a lobby bar, respecting the building’s heritage character.',
      designPractice: 'Studio Arca',
      contractor: 'Lothian Interiors Ltd',
      team: { designLead: 'Studio Arca', designer: PEOPLE.EDI.designer.name, clientPm: PEOPLE.EDI.pm.name, clientDirector: PEOPLE.EDI.director.name, contractorPm: PEOPLE.EDI.contractor.name },
      currentRevisionId: 'REV-EDI-A',
      programme: [
        { id: 'ACT-EDI-01', name: 'Soft strip and protection', date: day(21) },
        { id: 'ACT-EDI-02', name: 'Lighting and ceiling works', date: day(120) },
        { id: 'ACT-EDI-03', name: 'Wall finishes and panelling', date: day(140) },
        { id: 'ACT-EDI-04', name: 'Joinery installation', date: day(150) },
        { id: 'ACT-EDI-05', name: 'Floor finishes', date: day(161) },
        { id: 'ACT-EDI-06', name: 'FF&E installation', date: day(182) },
      ],
      practicalCompletion: day(203),
    },
  ];
  for (const p of projects) data.projects[p.id] = p;

  // --- Rooms --------------------------------------------------------------------------------------
  const rooms: Room[] = [
    { id: 'RM-LON-OPN', projectId: 'PRJ-LON', name: 'Open Office', level: 'Level 3', kind: 'open-office', areaM2: 160, bounds: { x: 0, z: 0, w: 16, d: 10 } },
    { id: 'RM-LON-MTG', projectId: 'PRJ-LON', name: 'Meeting Rooms', level: 'Level 3', kind: 'meeting', areaM2: 90, bounds: { x: 16, z: 0, w: 9, d: 10 }, partitionsZ: [5] },
    { id: 'RM-LON-REC', projectId: 'PRJ-LON', name: 'Reception', level: 'Level 3', kind: 'reception', areaM2: 72, bounds: { x: 0, z: 10, w: 9, d: 8 } },
    { id: 'RM-LON-BRK', projectId: 'PRJ-LON', name: 'Breakout Area', level: 'Level 3', kind: 'breakout', areaM2: 128, bounds: { x: 9, z: 10, w: 16, d: 8 } },
    { id: 'RM-MAN-TEAM', projectId: 'PRJ-MAN', name: 'Team Neighbourhood', level: 'Level 6', kind: 'open-office', areaM2: 168, bounds: { x: 0, z: 0, w: 12, d: 14 } },
    { id: 'RM-MAN-CLT', projectId: 'PRJ-MAN', name: 'Client Suite', level: 'Level 6', kind: 'meeting', areaM2: 70, bounds: { x: 12, z: 0, w: 10, d: 7 } },
    { id: 'RM-MAN-HUB', projectId: 'PRJ-MAN', name: 'Collaboration Hub', level: 'Level 6', kind: 'breakout', areaM2: 70, bounds: { x: 12, z: 7, w: 10, d: 7 } },
    { id: 'RM-EDI-LNG', projectId: 'PRJ-EDI', name: 'Lobby Lounge', level: 'Ground floor', kind: 'lounge', areaM2: 168, bounds: { x: 0, z: 0, w: 14, d: 12 } },
    { id: 'RM-EDI-REC', projectId: 'PRJ-EDI', name: 'Reception & Concierge', level: 'Ground floor', kind: 'reception', areaM2: 48, bounds: { x: 14, z: 0, w: 8, d: 6 } },
    { id: 'RM-EDI-BAR', projectId: 'PRJ-EDI', name: 'Lobby Bar', level: 'Ground floor', kind: 'bar', areaM2: 48, bounds: { x: 14, z: 6, w: 8, d: 6 } },
  ];
  for (const r of rooms) data.rooms[r.id] = r;

  // --- Elements and options -----------------------------------------------------------------------
  const addElements = (projectId: string, seeds: ElementSeed[]) => {
    for (const s of seeds) {
      const optionIds = s.options.map((o) => `OPT-${s.id}-${o.code}`);
      data.elements[s.id] = {
        id: s.id,
        projectId,
        roomId: s.room,
        name: s.name,
        category: s.category,
        ifcClass: s.ifcClass,
        ifcGuid: fakeIfcGuid(s.id),
        typeMark: s.typeMark,
        quantity: s.qty,
        unit: s.unit,
        costAllowance: s.allowance,
        optionIds,
        geometry: s.geometry,
        installActivityId: s.activity,
        dependsOn: s.dependsOn ?? [],
      };
      for (const o of s.options) {
        const id = `OPT-${s.id}-${o.code}`;
        data.options[id] = {
          id,
          elementId: s.id,
          code: o.code,
          name: o.name,
          manufacturer: o.manufacturer,
          product: o.product,
          finish: o.finish,
          dimensions: o.dimensions,
          compliance: o.compliance,
          leadTimeWeeks: o.lead,
          unitCost: o.unit,
          specRef: `${s.typeMark}-${o.code}`,
          specification:
            o.spec ??
            `${o.product}, as manufactured by ${o.manufacturer}. Finish: ${o.finish}. Size: ${o.dimensions}. Performance: ${o.compliance}. Supply and install to the manufacturer's instructions; submit a physical sample for approval before ordering.`,
          visual: o.visual,
        };
      }
    }
  };
  addElements('PRJ-LON', LONDON_ELEMENTS);
  addElements('PRJ-MAN', MANCHESTER_ELEMENTS);
  addElements('PRJ-EDI', EDINBURGH_ELEMENTS);

  const optionCost = (optionId: string) => {
    const option = data.options[optionId];
    return option.unitCost * data.elements[option.elementId].quantity;
  };

  // --- Model revisions ----------------------------------------------------------------------------
  const projectElementIds = (projectId: string) => Object.values(data.elements).filter((e) => e.projectId === projectId).map((e) => e.id);

  const states = (
    projectId: string,
    codes: Record<string, string>,
    geometryChanges: Record<string, string> = {},
  ): Record<string, ElementState> => {
    const out: Record<string, ElementState> = {};
    for (const id of projectElementIds(projectId)) {
      const optionId = `OPT-${id}-${codes[id] ?? 'A'}`;
      out[id] = { optionId, paramHash: shortHash(`${id}|${optionId}|${geometryChanges[id] ?? ''}`) };
    }
    return out;
  };

  const lonC = { 'FLOOR-002': 'B', 'FURN-003': 'B', 'WALL-004': 'B', 'LIGHT-004': 'B' };
  const lonB = { ...lonC, 'LIGHT-004': 'A' };
  const lonA = { ...lonB, 'FLOOR-002': 'A', 'WALL-004': 'A' };
  const lonD = { ...lonC, 'WALL-002': 'B', 'LIGHT-003': 'B' };
  const manB = { 'FURN-101': 'B', 'WALL-101': 'B', 'FLOOR-102': 'B' };
  const manA = { 'FURN-101': 'B', 'WALL-101': 'B' };

  const revisions: ModelRevision[] = [
    { id: 'REV-LON-A', projectId: 'PRJ-LON', code: 'Rev A', label: 'Stage 3 coordinated model', issuedAt: at(-84, 16), issuedBy: 'Amelia Hart (Studio Arca)', source: 'Revit 2025 export (IFC4)', notes: 'Initial coordinated design model issued for client review.', status: 'Superseded', elementStates: states('PRJ-LON', lonA) },
    { id: 'REV-LON-B', projectId: 'PRJ-LON', code: 'Rev B', label: 'Stage 4 technical design model', issuedAt: at(-45, 15), issuedBy: 'Amelia Hart (Studio Arca)', source: 'Revit 2025 export (IFC4)', notes: 'Reception floor finish and meeting room acoustic treatment updated after client workshop.', status: 'Superseded', elementStates: states('PRJ-LON', lonB) },
    { id: 'REV-LON-C', projectId: 'PRJ-LON', code: 'Rev C', label: 'Ceiling coordination update', issuedAt: at(-14, 14), issuedBy: 'Amelia Hart (Studio Arca)', source: 'Revit 2025 export (IFC4)', notes: 'Breakout pendant type changed following ceiling services coordination.', status: 'Current', elementStates: states('PRJ-LON', lonC) },
    { id: 'REV-LON-D', projectId: 'PRJ-LON', code: 'Rev D', label: 'Client value-engineering and lighting update', issuedAt: at(0, 9), issuedBy: 'Amelia Hart (Studio Arca)', source: 'Revit 2025 export (IFC4)', notes: 'Prepared demonstration revision: reception feature wall finish and meeting room luminaire type revised in the model.', status: 'Incoming', elementStates: states('PRJ-LON', lonD) },
    { id: 'REV-MAN-A', projectId: 'PRJ-MAN', code: 'Rev A', label: 'Stage 4 design model', issuedAt: at(-60, 11), issuedBy: 'Owen Price (Studio Arca)', source: 'Revit 2025 export (IFC4)', notes: 'Coordinated design model for client sign-off.', status: 'Superseded', elementStates: states('PRJ-MAN', manA) },
    { id: 'REV-MAN-B', projectId: 'PRJ-MAN', code: 'Rev B', label: 'Collaboration hub update', issuedAt: at(-20, 12), issuedBy: 'Owen Price (Studio Arca)', source: 'Revit 2025 export (IFC4)', notes: 'Booth footprint enlarged; hub flooring revised.', status: 'Current', elementStates: states('PRJ-MAN', manB, { 'FURN-104': 'footprint-2200' }) },
    { id: 'REV-EDI-A', projectId: 'PRJ-EDI', code: 'Rev A', label: 'Stage 3 spatial coordination model', issuedAt: at(-10, 10), issuedBy: 'Isla Fraser (Studio Arca)', source: 'Revit 2025 export (IFC4)', notes: 'First coordinated model of the lobby refurbishment.', status: 'Current', elementStates: states('PRJ-EDI', {}) },
  ];
  for (const r of revisions) data.revisions[r.id] = r;

  // --- Decisions, history and receipts ----------------------------------------------------------
  let historySeq = 0;
  const receiptSeq: Record<string, number> = {};

  const replay = (projectKey: ProjectKey, projectId: string, seed: DecisionSeed) => {
    const people = PEOPLE[projectKey];
    const element = data.elements[seed.element];
    let selectedOptionId = `OPT-${seed.element}-${seed.option}`;
    let status = 'Proposed' as DecisionStatus;
    let authority: Decision['authority'] = 'client-pm';
    let revisionId = seed.revision;
    const history: HistoryEntry[] = [];
    const receiptIds: string[] = [];
    let submittedAt: string | undefined;
    let dueAt: string | undefined;
    let approvedAt: string | undefined;
    let approvedBy: Actor | undefined;
    let changesRequested = false;
    let createdAt = at(0);
    let updatedAt = at(0);
    let reopen: Decision['reopen'];
    let verifiedRevisionId: string | undefined;

    const push = (entry: Omit<HistoryEntry, 'id'>) => {
      history.push({ id: `h-seed-${++historySeq}`, ...entry });
      updatedAt = entry.at;
    };

    seed.steps.forEach((step, i) => {
      const t = at(step.d, 9 + (i % 7), (i * 13) % 60);
      switch (step.a) {
        case 'created':
          createdAt = t;
          push({ at: t, action: 'created', actor: people.designer, note: step.note ?? `Decision created for ${element.name} from the 3D option review.`, toStatus: 'Proposed', revisionId });
          break;
        case 'submitted': {
          const diff = optionCost(selectedOptionId) - element.costAllowance;
          submittedAt = t;
          dueAt = addWorkingDays(t, 5);
          changesRequested = false;
          authority = routeForCost(diff);
          const from = status;
          status = 'Pending';
          push({ at: t, action: 'submitted', actor: people.designer, note: step.note ?? 'Submitted for client approval.', fromStatus: from, toStatus: 'Pending', revisionId });
          if (authority === 'client-director') {
            status = 'Escalated';
            push({
              at: t,
              action: 'escalated',
              actor: SYSTEM_ACTOR,
              note: `Cost difference £${diff.toLocaleString('en-GB')} exceeds the £${CLIENT_PM_LIMIT.toLocaleString('en-GB')} Client Project Manager limit. Routed to ${people.director.name}, Client Project Director.`,
              fromStatus: 'Pending',
              toStatus: 'Escalated',
              revisionId,
            });
          }
          break;
        }
        case 'approved': {
          const approver = people[step.by];
          const from = status;
          status = 'Approved';
          approvedAt = t;
          approvedBy = approver;
          push({ at: t, action: 'approved', actor: approver, note: step.note ?? 'Approved.', fromStatus: from, toStatus: 'Approved', revisionId });
          const option = data.options[selectedOptionId];
          const n = (receiptSeq[projectKey] = (receiptSeq[projectKey] ?? 0) + 1);
          const cost = optionCost(selectedOptionId);
          const receiptBase = {
            id: `RCPT-${projectKey}-${String(n).padStart(4, '0')}`,
            decisionId: seed.id,
            projectId,
            roomId: element.roomId,
            elementId: element.id,
            optionId: option.id,
            optionName: option.name,
            product: option.product,
            manufacturer: option.manufacturer,
            specRef: option.specRef,
            specification: option.specification,
            quantity: element.quantity,
            unit: element.unit,
            costAllowance: element.costAllowance,
            approvedCost: cost,
            costDifference: cost - element.costAllowance,
            approverName: approver.name,
            approverAuthority: AUTHORITY_LABEL[authority],
            approvedAt: t,
            revisionId,
          };
          const receipt: Receipt = { ...receiptBase, status: 'Valid', fingerprint: receiptFingerprint(receiptBase) };
          data.receipts[receipt.id] = receipt;
          receiptIds.push(receipt.id);
          break;
        }
        case 'rejected': {
          const from = status;
          status = 'Rejected';
          push({ at: t, action: 'rejected', actor: people.pm, note: step.note, fromStatus: from, toStatus: 'Rejected', revisionId });
          break;
        }
        case 'changes': {
          const from = status;
          status = 'Proposed';
          changesRequested = true;
          push({ at: t, action: 'changes-requested', actor: people.pm, note: step.note, fromStatus: from, toStatus: 'Proposed', revisionId });
          break;
        }
        case 'comment':
          push({ at: t, action: 'comment', actor: people[step.by], note: step.note });
          break;
        case 'reopened': {
          const from = status;
          const toOptionId = `OPT-${seed.element}-${step.to}`;
          reopen = { revisionId: step.rev, fromOptionId: selectedOptionId, toOptionId, at: t };
          selectedOptionId = toOptionId;
          revisionId = step.rev;
          status = 'Re-opened';
          push({ at: t, action: 'reopened', actor: SYSTEM_ACTOR, note: step.note, fromStatus: from, toStatus: 'Re-opened', revisionId: step.rev });
          for (const rid of receiptIds) {
            const r = data.receipts[rid];
            if (r.status === 'Valid') {
              data.receipts[rid] = { ...r, status: 'Superseded', supersededAt: t, supersededReason: `Element ${element.id} changed in ${data.revisions[step.rev].code}; approval reopened.` };
            }
          }
          break;
        }
        case 'retained':
          verifiedRevisionId = step.rev;
          history.push({
            id: `h-seed-${++historySeq}`,
            at: t,
            action: 'retained',
            actor: SYSTEM_ACTOR,
            note: `Element ${element.id} verified unchanged in ${data.revisions[step.rev].code}. Approval retained.`,
            revisionId: step.rev,
          });
          break;
      }
    });

    const decision: Decision = {
      id: seed.id,
      projectId,
      roomId: element.roomId,
      elementId: element.id,
      title: element.name,
      optionIds: element.optionIds,
      selectedOptionId,
      costAllowance: element.costAllowance,
      authority,
      revisionId,
      verifiedRevisionId: seed.verified ?? verifiedRevisionId,
      status,
      changesRequested,
      createdBy: people.designer,
      createdAt,
      updatedAt,
      submittedAt,
      dueAt,
      approvedAt: status === 'Approved' ? approvedAt : undefined,
      approvedBy: status === 'Approved' ? approvedBy : undefined,
      notes: seed.notes,
      complianceNotes: seed.complianceNotes,
      dependsOn: [],
      receiptIds,
      history,
      reopen,
    };
    data.decisions[decision.id] = decision;
  };

  for (const s of LONDON_DECISIONS) replay('LON', 'PRJ-LON', s);
  for (const s of MANCHESTER_DECISIONS) replay('MAN', 'PRJ-MAN', s);
  for (const s of EDINBURGH_DECISIONS) replay('EDI', 'PRJ-EDI', s);

  // Resolve decision-level dependencies from element links.
  const decisionByElement = new Map(Object.values(data.decisions).map((d) => [d.elementId, d.id]));
  for (const d of Object.values(data.decisions)) {
    d.dependsOn = data.elements[d.elementId].dependsOn.map((e) => decisionByElement.get(e)).filter((x): x is string => !!x);
  }

  // Drift summaries for processed revisions (computed with the same rules the app uses).
  const summarise = (fromId: string, toId: string, reopened: string[], retained: string[]) => {
    const cmp = compareRevisionStates(data.revisions[fromId].elementStates, data.revisions[toId].elementStates);
    data.revisions[toId].drift = {
      fromRevisionId: fromId,
      toRevisionId: toId,
      changed: cmp.changed,
      unchanged: cmp.unchanged,
      reopenedDecisionIds: reopened,
      retainedDecisionIds: retained,
      processedAt: data.revisions[toId].issuedAt,
    };
  };
  summarise('REV-LON-A', 'REV-LON-B', [], []);
  summarise('REV-LON-B', 'REV-LON-C', ['DEC-LON-013'], ['DEC-LON-001', 'DEC-LON-004', 'DEC-LON-005', 'DEC-LON-011', 'DEC-LON-014', 'DEC-LON-016']);
  summarise('REV-MAN-A', 'REV-MAN-B', ['DEC-MAN-008'], ['DEC-MAN-001', 'DEC-MAN-003']);

  // --- Activity and notifications derived from the seeded history --------------------------------
  const events: ActivityEvent[] = [];
  const recentCutoff = at(-2, 0);
  let eventSeq = 0;
  const addEvent = (e: Omit<ActivityEvent, 'id' | 'readBy'>) => {
    events.push({ ...e, id: `ev-seed-${++eventSeq}`, readBy: e.at < recentCutoff ? ['*'] : [] });
  };

  for (const d of Object.values(data.decisions)) {
    const element = data.elements[d.elementId];
    for (const h of d.history) {
      const base = { projectId: d.projectId, decisionId: d.id, actor: h.actor.name, at: h.at };
      switch (h.action) {
        case 'submitted':
          addEvent({ ...base, type: 'submitted', title: `${d.id} submitted for approval`, detail: `${element.name} (${element.id}) awaits client review.`, audience: ['client', 'designer'] });
          break;
        case 'escalated':
          addEvent({ ...base, type: 'escalated', title: `${d.id} escalated`, detail: h.note ?? '', audience: ['client', 'designer'] });
          break;
        case 'approved':
          addEvent({ ...base, type: 'approved', title: `${d.id} approved`, detail: `${element.name} approved by ${h.actor.name}. Receipt issued.`, audience: ['designer', 'contractor', 'client'] });
          addEvent({ ...base, at: h.at, actor: 'Procurement schedule', type: 'procurement', title: `Procurement schedule updated`, detail: `${element.id} ${element.name} added to the approved procurement schedule.`, audience: ['contractor'] });
          break;
        case 'rejected':
          addEvent({ ...base, type: 'rejected', title: `${d.id} rejected`, detail: h.note ?? '', audience: ['designer', 'client'] });
          break;
        case 'changes-requested':
          addEvent({ ...base, type: 'changes-requested', title: `Changes requested on ${d.id}`, detail: h.note ?? '', audience: ['designer', 'client'] });
          break;
        case 'reopened':
          addEvent({ ...base, type: 'reopened', title: `${d.id} re-opened by Revision-Drift Guard`, detail: h.note ?? '', audience: ['designer', 'client', 'contractor'] });
          break;
        case 'comment':
          addEvent({ ...base, type: 'comment', title: `Comment on ${d.id}`, detail: h.note ?? '', audience: ['designer', 'client'] });
          break;
      }
    }
  }
  for (const r of Object.values(data.revisions)) {
    if (r.status === 'Incoming') continue;
    const changed = r.drift?.changed.length ?? 0;
    addEvent({
      type: 'revision',
      projectId: r.projectId,
      title: `${r.code} uploaded — ${r.label}`,
      detail: r.drift
        ? `${changed} changed element${changed === 1 ? '' : 's'}; ${r.drift.reopenedDecisionIds.length} approval(s) re-opened, ${r.drift.retainedDecisionIds.length} retained.`
        : 'Baseline revision for decision tracking.',
      actor: r.issuedBy,
      at: r.issuedAt,
      audience: ['designer', 'client', 'contractor'],
    });
  }
  events.sort((a, b) => (a.at < b.at ? 1 : -1));
  data.events = events;

  return data;
}
