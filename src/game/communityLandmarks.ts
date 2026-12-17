import { MapData, Building } from './types';
import { drawSculptedVehicle25D, VehicleModelId } from './vehicleRenderer';
import { applyDirectionalSmashDamage, VehicleSmashDamage } from './crashDamage';
import {
  SolidVehiclePoolEntry,
  stepRestingVehicleFriction,
} from './vehiclePhysics';

/**
 * Strict distance-based activation and render radius (px from Devon).
 * Keeps mobile performance locked at 60fps across the 24,000x24,000 map.
 */
export const COMMUNITY_ACTIVE_RADIUS = 1300;
export const BASHMENT_AUDIO_RADIUS = 650;
export const BASHMENT_BPM = 104;

export type CommunityLandmarkKind =
  | 'rastas_corner'
  | 'albanian_cafe'
  | 'neighbourhood_mosque'
  | 'posh_church'
  | 'black_church'
  | 'gang_hangout';

export type CommunityNpcArchetype =
  | 'rasta'
  | 'albanian_business'
  | 'muslim_congregant'
  | 'posh_suit'
  | 'black_church_suit'
  | 'black_church_dress'
  | 'gang_mandem';

export interface CommunityParkedCar {
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  angle: number;
  angularVel?: number;
  length: number;
  width: number;
  bodyColor: string;
  roofColor: string;
  accentColor: string;
  modelId: VehicleModelId;
  hp?: number;
  maxHp?: number;
  hitFlashTimer?: number;
  smashDamage?: VehicleSmashDamage;
}

export interface CommunityNpc {
  id: string;
  archetype: CommunityNpcArchetype;
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  angle: number;
  skinColor: string;
  outfitColor: string;
  secondaryColor: string;
  hatColor: string;
  hasHat: boolean;
  seated: boolean;
  animPhase: number;
  /** Pair index for hugging/greeting or chatting pairs (-1 if solo) */
  pairPartnerIdx: number;
  /** Optional slow strolling / parting drift vector */
  partingDirX: number;
  partingDirY: number;
  /** Local speech bubble state */
  speechText: string | null;
  speechTimer: number;
}

export interface CommunityLandmark {
  id: string;
  kind: CommunityLandmarkKind;
  name: string;
  subtitle: string;
  /** Center of crowd / activation anchor */
  x: number;
  y: number;
  /** Direction the facade faces: 'north' means building sits south of pavement, 'south' means building sits north of pavement */
  facing: 'north' | 'south';
  /** Footprint of facade / architectural overlay behind the pavement */
  facadeX: number;
  facadeY: number;
  facadeW: number;
  facadeH: number;
  /** Optional street speaker / boombox coordinate (for Rastas Corner) */
  speakerX?: number;
  speakerY?: number;
  /** Optional spray-painted turf tag label (for Gang Hangouts) */
  turfTag?: string;
  turfColor?: string;
  /** Parked kerbside vehicles tied to this landmark */
  parkedCars: CommunityParkedCar[];
  /** NPCs belonging to this landmark */
  npcs: CommunityNpc[];
  /** Dialogue rotation lines */
  dialogueLines: string[];
  /** Optional warning lines when Devon draws a weapon nearby */
  armedWarningLines?: string[];
  dialogueCooldown: number;
  lastSpeakerIdx: number;
  /** Internal activity clock — only advances when within COMMUNITY_ACTIVE_RADIUS */
  activeTime: number;
  active: boolean;
}

export interface BashmentBeatPulse {
  beatPhase: number;
  sixteenthIndex: number;
  isKick: boolean;
  isSnare: boolean;
  skankBob: number;
  bassPulse: number;
}

/**
 * Pure distance activation check (strict <= 1,300px gate for 60fps mobile).
 */
export function isWithinActivationRadius(
  ax: number,
  ay: number,
  px: number,
  py: number,
  radius = COMMUNITY_ACTIVE_RADIUS
): boolean {
  const dx = ax - px;
  const dy = ay - py;
  return dx * dx + dy * dy <= radius * radius;
}

/**
 * Computes synchronized 104 BPM dancehall / bashment dem-bow beat pulse.
 * Shared between Rasta dancing animations, boombox speaker pulse, and Web Audio timing.
 */
export function computeBashmentBeatPulse(simTime: number): BashmentBeatPulse {
  const safeTime = Number.isFinite(simTime) && simTime >= 0 ? simTime : 0;
  const beatsPerSec = BASHMENT_BPM / 60;
  const beatPos = safeTime * beatsPerSec;
  const beatPhase = beatPos - Math.floor(beatPos);
  const sixteenthPos = beatPos * 4;
  const sixteenthIndex = Math.floor(sixteenthPos) % 16;
  const sixteenthFrac = sixteenthPos - Math.floor(sixteenthPos);

  // Classic dem-bow: heavy kick on 0, 4, 8, 12; syncopated rim/snare on 3, 6, 11, 14
  const isKick =
    (sixteenthIndex === 0 || sixteenthIndex === 4 || sixteenthIndex === 8 || sixteenthIndex === 12) &&
    sixteenthFrac < 0.45;
  const isSnare =
    (sixteenthIndex === 3 || sixteenthIndex === 6 || sixteenthIndex === 11 || sixteenthIndex === 14) &&
    sixteenthFrac < 0.4;

  // Smooth skanking bounce on half-beat + subtle double-time shoulder groove
  const skankBob = Math.abs(Math.sin(beatPos * Math.PI)) * 0.75 + Math.sin(beatPos * Math.PI * 2) * 0.25;
  const bassPulse = isKick ? 1.0 - sixteenthFrac * 1.4 : isSnare ? 0.55 : Math.max(0, 1 - beatPhase * 2.4) * 0.45;

  return {
    beatPhase,
    sixteenthIndex,
    isKick,
    isSnare,
    skankBob,
    bassPulse: Math.max(0, Math.min(1, bassPulse)),
  };
}

/**
 * Pure helper to ensure an NPC coordinate sits safely outside any solid building footprint.
 */
function nudgeOutsideBuildings(
  x: number,
  y: number,
  buildings: Building[],
  facing: 'north' | 'south'
): { x: number; y: number } {
  let outX = x;
  let outY = y;
  const pad = 10;
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (
      outX >= b.x - pad &&
      outX <= b.x + b.w + pad &&
      outY >= b.y - pad &&
      outY <= b.y + b.h + pad
    ) {
      // Nudge onto the fronting pavement side
      if (facing === 'north') {
        outY = b.y - pad - 4;
      } else {
        outY = b.y + b.h + pad + 4;
      }
    }
  }
  return { x: outX, y: outY };
}

function createNpc(
  id: string,
  archetype: CommunityNpcArchetype,
  x: number,
  y: number,
  angle: number,
  skinColor: string,
  outfitColor: string,
  secondaryColor: string,
  hatColor: string,
  hasHat: boolean,
  seated: boolean,
  animPhase: number,
  pairPartnerIdx = -1,
  partingDirX = 0,
  partingDirY = 0
): CommunityNpc {
  return {
    id,
    archetype,
    baseX: x,
    baseY: y,
    x,
    y,
    angle,
    skinColor,
    outfitColor,
    secondaryColor,
    hatColor,
    hasHat,
    seated,
    animPhase,
    pairPartnerIdx,
    partingDirX,
    partingDirY,
    speechText: null,
    speechTimer: 0,
  };
}

export class CommunityLandmarksManager {
  public landmarks: CommunityLandmark[] = [];

  public reset(map: MapData): void {
    this.landmarks = [];
    const buildings = map.buildings;

    // 1. RASTAS ON THE CORNER WITH BASHMENT & DANCING
    // Lively Crow Heath High Street north-side corner just east of the central roundabout clearance
    {
      const cx = 12490;
      const cy = 11982;
      const speakerX = cx;
      const speakerY = cy - 4;
      const rawNpcs: CommunityNpc[] = [
        createNpc('rasta_1', 'rasta', cx - 44, cy + 2, 0.2, '#4a2b18', '#14532d', '#facc15', '#15803d', true, false, 0.2),
        createNpc('rasta_2', 'rasta', cx - 20, cy + 8, -0.45, '#3b2112', '#1f2937', '#dc2626', '#111827', true, false, 1.4),
        createNpc('rasta_3', 'rasta', cx + 22, cy + 7, -2.55, '#5c3620', '#713f12', '#16a34a', '#b91c1c', true, false, 2.7),
        createNpc('rasta_4', 'rasta', cx + 46, cy + 1, 2.9, '#442615', '#111827', '#facc15', '#ca8a04', true, false, 3.8),
        createNpc('rasta_5', 'rasta', cx + 2, cy + 14, -Math.PI * 0.5, '#6b3e24', '#166534', '#dc2626', '#15803d', true, false, 5.1),
      ];
      for (const n of rawNpcs) {
        const safe = nudgeOutsideBuildings(n.baseX, n.baseY, buildings, 'south');
        n.baseX = safe.x;
        n.baseY = safe.y;
        n.x = safe.x;
        n.y = safe.y;
      }
      this.landmarks.push({
        id: 'rastas_corner_highstreet',
        kind: 'rastas_corner',
        name: 'IRIE CORNER SOUND',
        subtitle: 'BASHMENT & ROOTS',
        x: cx,
        y: cy,
        facing: 'south',
        facadeX: cx - 76,
        facadeY: cy - 30,
        facadeW: 152,
        facadeH: 26,
        speakerX,
        speakerY,
        parkedCars: [],
        npcs: rawNpcs,
        dialogueLines: [
          'Run dat riddim again!',
          'Big up di south side crew!',
          'Pure irie vibes on di corner',
          'Turn up di bassline bredrin!',
          'South London nicest corner, seen!',
        ],
        dialogueCooldown: 1.4,
        lastSpeakerIdx: -1,
        activeTime: 0,
        active: false,
      });
    }

    // 2. ALBANIANS AT A COFFEE SHOP TALKING BUSINESS ("BESA CAFÉ")
    // Crow Heath High Street north parade west of central roundabout with 2 sleek parked saloons at the kerb
    {
      const cx = 11520;
      const cy = 11978;
      const rawNpcs: CommunityNpc[] = [
        createNpc('alb_1', 'albanian_business', cx - 54, cy + 4, 0.15, '#e6be9a', '#111827', '#f8fafc', '#111827', false, true, 0.4, 1),
        createNpc('alb_2', 'albanian_business', cx - 18, cy + 4, Math.PI - 0.15, '#ddb18b', '#1e293b', '#111827', '#111827', false, true, 1.8, 0),
        createNpc('alb_3', 'albanian_business', cx + 22, cy + 5, 0.25, '#e8c4a2', '#0f172a', '#e2e8f0', '#0f172a', false, true, 2.9, 3),
        createNpc('alb_4', 'albanian_business', cx + 56, cy + 4, Math.PI - 0.2, '#d9ab84', '#27272a', '#f8fafc', '#18181b', false, true, 4.1, 2),
        createNpc('alb_5', 'albanian_business', cx + 2, cy - 4, Math.PI * 0.5, '#e2ba96', '#18181b', '#cbd5e1', '#111827', false, false, 5.2),
      ];
      for (const n of rawNpcs) {
        const safe = nudgeOutsideBuildings(n.baseX, n.baseY, buildings, 'south');
        n.baseX = safe.x;
        n.baseY = safe.y;
        n.x = safe.x;
        n.y = safe.y;
      }
      this.landmarks.push({
        id: 'besa_cafe_highstreet',
        kind: 'albanian_cafe',
        name: 'BESA CAFÉ',
        subtitle: 'ESPRESSO · MACCHIATO',
        x: cx,
        y: cy,
        facing: 'south',
        facadeX: cx - 96,
        facadeY: cy - 30,
        facadeW: 192,
        facadeH: 34,
        parkedCars: [
          {
            x: cx - 58,
            y: 12013,
            angle: 0,
            length: 68,
            width: 30,
            bodyColor: '#0f172a',
            roofColor: '#1e293b',
            accentColor: '#94a3b8',
            modelId: 'parked_saloon',
          },
          {
            x: cx + 52,
            y: 12013,
            angle: 0,
            length: 68,
            width: 30,
            bodyColor: '#cbd5e1',
            roofColor: '#94a3b8',
            accentColor: '#334155',
            modelId: 'parked_saloon',
          },
        ],
        npcs: rawNpcs,
        dialogueLines: [
          'Keep the whole deal strictly cash',
          'Tell him the shipment lands tonight',
          'Two double espressos, no rush',
          "My cousin's bringing the keys at nine",
          'Stay quiet, we talk numbers inside',
        ],
        dialogueCooldown: 1.8,
        lastSpeakerIdx: -1,
        activeTime: 0,
        active: false,
      });
    }

    // 3. NEIGHBOURHOOD MOSQUE WITH MUSLIMS STANDING OUTSIDE ("MASJID AL-NOOR")
    // Main High Street East avenue frontage (between Crown Cutz and General Hospital)
    {
      const cx = 13520;
      const cy = 12214;
      const rawNpcs: CommunityNpc[] = [
        createNpc('muslim_1', 'muslim_congregant', cx - 102, cy - 2, 0.3, '#c89b72', '#f8fafc', '#1e293b', '#f8fafc', true, false, 0.3, 1),
        createNpc('muslim_2', 'muslim_congregant', cx - 76, cy - 1, Math.PI - 0.3, '#a97952', '#e2e8f0', '#0f172a', '#e2e8f0', true, false, 1.1, 0),
        createNpc('muslim_3', 'muslim_congregant', cx - 44, cy + 2, -0.35, '#8a5a3a', '#f1f5f9', '#14532d', '#f8fafc', true, false, 1.9, 3),
        createNpc('muslim_4', 'muslim_congregant', cx - 18, cy + 1, Math.PI + 0.25, '#c69970', '#1f2937', '#f8fafc', '#f1f5f9', true, false, 2.6, 2),
        createNpc('muslim_5', 'muslim_congregant', cx + 10, cy - 3, 0.15, '#7c4d30', '#f8fafc', '#334155', '#ffffff', true, false, 3.2, 5),
        createNpc('muslim_6', 'muslim_congregant', cx + 36, cy - 2, Math.PI - 0.15, '#bd8e66', '#d6d3d1', '#1e293b', '#f8fafc', true, false, 4.0, 4),
        createNpc('muslim_7', 'muslim_congregant', cx + 68, cy + 2, 0.4, '#9b6b48', '#f8fafc', '#1e3a8a', '#e2e8f0', true, false, 4.7, 7),
        createNpc('muslim_8', 'muslim_congregant', cx + 96, cy + 1, Math.PI - 0.35, '#b6855d', '#334155', '#f8fafc', '#f8fafc', true, false, 5.4, 6),
        createNpc('muslim_9', 'muslim_congregant', cx - 58, cy - 9, 1.2, '#693f24', '#e5e7eb', '#111827', '#ffffff', true, false, 0.8),
        createNpc('muslim_10', 'muslim_congregant', cx + 52, cy - 9, 1.9, '#c29269', '#f8fafc', '#065f46', '#f8fafc', true, false, 2.3),
      ];
      for (const n of rawNpcs) {
        const safe = nudgeOutsideBuildings(n.baseX, n.baseY, buildings, 'north');
        n.baseX = safe.x;
        n.baseY = safe.y;
        n.x = safe.x;
        n.y = safe.y;
      }
      this.landmarks.push({
        id: 'masjid_al_noor',
        kind: 'neighbourhood_mosque',
        name: 'CROW HEATH CENTRAL MOSQUE',
        subtitle: 'COMMUNITY MOSQUE · DAILY PRAYERS',
        x: cx,
        y: cy,
        facing: 'north',
        facadeX: cx - 122,
        facadeY: cy + 16,
        facadeW: 244,
        facadeH: 130,
        parkedCars: [],
        npcs: rawNpcs,
        dialogueLines: [
          'As-salamu alaykum akhi',
          'Good seeing you at prayer brother',
          'Heading to the halal spot after?',
          "Wa alaykum as-salam, how's the family?",
          'Jummah was packed today, Alhamdulillah',
          'See you at Maghrib brother',
        ],
        dialogueCooldown: 1.5,
        lastSpeakerIdx: -1,
        activeTime: 0,
        active: false,
      });
    }

    // 4. POSH TERRACE CHURCH WITH WHITE PEOPLE IN SUITS ("ST. JUDE'S PARISH")
    // Quiet Victorian residential terrace avenue south of High Street (row 14, col 13, east of Kestrel House)
    {
      const cx = 13656;
      const cy = 14154;
      const rawNpcs: CommunityNpc[] = [
        createNpc('posh_1', 'posh_suit', cx - 96, cy - 2, 0.25, '#f1ccb0', '#1e3a5f', '#e2e8f0', '#334155', false, false, 0.4, 1),
        createNpc('posh_2', 'posh_suit', cx - 68, cy - 1, Math.PI - 0.2, '#f5d4bc', '#374151', '#f8fafc', '#1f2937', false, false, 1.3, 0),
        createNpc('posh_3', 'posh_suit', cx - 34, cy + 2, 0.1, '#ecc2a3', '#1f2937', '#991b1b', '#111827', false, false, 2.1, 3),
        createNpc('posh_4', 'posh_suit', cx - 6, cy + 2, Math.PI - 0.15, '#f4d2ba', '#78350f', '#fef3c7', '#451a03', true, false, 2.8, 2),
        createNpc('posh_5', 'posh_suit', cx + 26, cy - 2, 0.3, '#e8bc9d', '#0f172a', '#cbd5e1', '#0f172a', false, false, 3.6, 5),
        createNpc('posh_6', 'posh_suit', cx + 54, cy - 1, Math.PI - 0.25, '#f2ceb4', '#334155', '#e0f2fe', '#1e293b', false, false, 4.4, 4),
        createNpc('posh_7', 'posh_suit', cx + 84, cy + 2, 2.8, '#edd0b8', '#1e293b', '#f1f5f9', '#334155', false, false, 5.1),
        createNpc('posh_8', 'posh_suit', cx - 50, cy - 9, 0.9, '#f6d8c3', '#4b5563', '#f8fafc', '#374151', true, false, 1.6),
        createNpc('posh_9', 'posh_suit', cx + 38, cy - 9, 2.1, '#ebc1a2', '#172554', '#e2e8f0', '#1e3a8a', false, false, 3.9),
      ];
      for (const n of rawNpcs) {
        const safe = nudgeOutsideBuildings(n.baseX, n.baseY, buildings, 'north');
        n.baseX = safe.x;
        n.baseY = safe.y;
        n.x = safe.x;
        n.y = safe.y;
      }
      this.landmarks.push({
        id: 'st_judes_parish_church',
        kind: 'posh_church',
        name: "ST. JUDE'S PARISH",
        subtitle: 'EST. 1874 · SUNDAY SERVICE',
        x: cx,
        y: cy,
        facing: 'north',
        facadeX: 13554,
        facadeY: 14210,
        facadeW: 204,
        facadeH: 144,
        parkedCars: [],
        npcs: rawNpcs,
        dialogueLines: [
          'Canary Wharf train was delayed again',
          'Service finished early today',
          'House prices on this terrace are madness',
          'Lovely organ voluntary this morning',
          'Shall we grab flat whites up the hill?',
          'Did you see the planning notice on the corner?',
        ],
        dialogueCooldown: 1.7,
        lastSpeakerIdx: -1,
        activeTime: 0,
        active: false,
      });
    }

    // 5. BLACK CHURCH NEAR THE HIGH STREET / ESTATE WITH CROWD PARTING ("GRACE TABERNACLE")
    // High Street north pavement opposite Masjid Al-Noor, leading straight up into Crow Heath Estate
    {
      const cx = 13500;
      const cy = 11982;
      const rawNpcs: CommunityNpc[] = [
        createNpc('bc_1', 'black_church_suit', cx - 102, cy + 2, 0.2, '#4a2b18', '#1e1b4b', '#f8fafc', '#1e1b4b', false, false, 0.2, 1, -1, 0),
        createNpc('bc_2', 'black_church_dress', cx - 78, cy + 2, Math.PI - 0.2, '#5c3620', '#db2777', '#fde047', '#ec4899', true, false, 0.9, 0, -0.5, 0),
        createNpc('bc_3', 'black_church_suit', cx - 44, cy + 5, 0.15, '#3b2112', '#7f1d1d', '#fef3c7', '#450a0a', false, false, 1.8, 3, 0, 0),
        createNpc('bc_4', 'black_church_dress', cx - 22, cy + 5, Math.PI - 0.15, '#663c22', '#059669', '#fef08a', '#10b981', true, false, 2.3, 2, 0, 0),
        createNpc('bc_5', 'black_church_dress', cx + 10, cy + 2, 0.25, '#4f2e1a', '#7e22ce', '#facc15', '#a855f7', true, false, 3.1, 5, 0, 0),
        createNpc('bc_6', 'black_church_suit', cx + 32, cy + 2, Math.PI - 0.25, '#3e2313', '#0f172a', '#e2e8f0', '#0f172a', false, false, 3.7, 4, 0, 0),
        createNpc('bc_7', 'black_church_dress', cx + 64, cy + 4, 0.15, '#59331d', '#d97706', '#fef9c3', '#f59e0b', true, false, 4.3, 7, 0.6, 0),
        createNpc('bc_8', 'black_church_suit', cx + 90, cy + 4, Math.PI - 0.2, '#442615', '#f5f5f4', '#7e22ce', '#d6d3d1', false, false, 5.0, 6, 1, 0),
        createNpc('bc_9', 'black_church_dress', cx - 60, cy - 6, -1.2, '#6b3e24', '#2563eb', '#fef08a', '#3b82f6', true, false, 1.4, -1, -0.8, 0),
        createNpc('bc_10', 'black_church_suit', cx + 52, cy - 6, -1.8, '#462816', '#312e81', '#facc15', '#1e1b4b', false, false, 4.6, -1, 0.8, 0),
      ];
      for (const n of rawNpcs) {
        const safe = nudgeOutsideBuildings(n.baseX, n.baseY, buildings, 'south');
        n.baseX = safe.x;
        n.baseY = safe.y;
        n.x = safe.x;
        n.y = safe.y;
      }
      this.landmarks.push({
        id: 'grace_tabernacle_church',
        kind: 'black_church',
        name: 'GRACE TABERNACLE',
        subtitle: 'PENTECOSTAL FELLOWSHIP · ALL WELCOME',
        x: cx,
        y: cy,
        facing: 'south',
        facadeX: 13376,
        facadeY: 11818,
        facadeW: 248,
        facadeH: 146,
        parkedCars: [],
        npcs: rawNpcs,
        dialogueLines: [
          'God bless you sister, get home safe!',
          'See you at Wednesday night service!',
          'Have a blessed week family!',
          'That choir lifted the roof today!',
          "Tell Auntie I'm bringing the rice and peas!",
          'Walk with grace brother, see you Sunday!',
        ],
        dialogueCooldown: 1.5,
        lastSpeakerIdx: -1,
        activeTime: 0,
        active: false,
      });
    }

    // 6. SOUTH LONDON GANG TURF HANGOUTS (3 Estate Corners: C-Side, B-Block, Ashfield Yard)
    const gangSpots = [
      {
        id: 'gang_turf_cside',
        name: 'C-SIDE CORNER',
        subtitle: 'CROW HEATH ESTATE TURF',
        turfTag: 'C-SIDE SE25',
        turfColor: '#f59e0b',
        x: 10760,
        y: 11982,
        carY: 12018,
        carColor: '#111827',
        carRoof: '#1f2937',
        carModel: 'hatchback',
        outfitPrimary: '#111827',
        outfitAccent: '#f59e0b',
      },
      {
        id: 'gang_turf_bblock',
        name: 'B-BLOCK STRIP',
        subtitle: 'BLACKTHORN TOWERS TURF',
        turfTag: 'B-BLOCK',
        turfColor: '#ef4444',
        x: 17480,
        y: 10982,
        carY: 11018,
        carColor: '#1f2937',
        carRoof: '#0f172a',
        carModel: 'german_saloon',
        outfitPrimary: '#18181b',
        outfitAccent: '#ef4444',
      },
      {
        id: 'gang_turf_ashfield',
        name: 'ASHFIELD YARD',
        subtitle: 'ASHFIELD BRICK ESTATE TURF',
        turfTag: 'ASHFIELD W1',
        turfColor: '#38bdf8',
        x: 5480,
        y: 10982,
        carY: 11018,
        carColor: '#0f172a',
        carRoof: '#1e293b',
        carModel: 'hatchback',
        outfitPrimary: '#0f172a',
        outfitAccent: '#38bdf8',
      },
    ];

    for (const spot of gangSpots) {
      const rawNpcs: CommunityNpc[] = [
        createNpc(`${spot.id}_1`, 'gang_mandem', spot.x - 56, spot.y + 4, 0.35, '#4a2b18', spot.outfitPrimary, spot.outfitAccent, '#09090b', true, false, 0.5, 1),
        createNpc(`${spot.id}_2`, 'gang_mandem', spot.x - 26, spot.y + 6, Math.PI - 0.35, '#6b3e24', '#1f2937', spot.outfitAccent, '#111827', true, false, 1.7, 0),
        createNpc(`${spot.id}_3`, 'gang_mandem', spot.x + 6, spot.y + 2, 1.3, '#52301b', '#09090b', '#374151', '#09090b', true, false, 2.8),
        createNpc(`${spot.id}_4`, 'gang_mandem', spot.x + 34, spot.y + 6, 2.6, '#7c4d30', spot.outfitPrimary, '#e2e8f0', '#18181b', true, false, 3.9, 4),
        createNpc(`${spot.id}_5`, 'gang_mandem', spot.x + 60, spot.y + 3, Math.PI - 0.25, '#3b2112', '#27272a', spot.outfitAccent, '#09090b', true, false, 5.1, 3),
      ];
      for (const n of rawNpcs) {
        const safe = nudgeOutsideBuildings(n.baseX, n.baseY, buildings, 'south');
        n.baseX = safe.x;
        n.baseY = safe.y;
        n.x = safe.x;
        n.y = safe.y;
      }
      this.landmarks.push({
        id: spot.id,
        kind: 'gang_hangout',
        name: spot.name,
        subtitle: spot.subtitle,
        x: spot.x,
        y: spot.y,
        facing: 'south',
        facadeX: spot.x - 86,
        facadeY: spot.y - 26,
        facadeW: 172,
        facadeH: 24,
        turfTag: spot.turfTag,
        turfColor: spot.turfColor,
        parkedCars: [
          {
            x: spot.x - 6,
            y: spot.carY,
            angle: 0,
            length: 66,
            width: 32,
            bodyColor: spot.carColor,
            roofColor: spot.carRoof,
            accentColor: spot.turfColor,
            modelId: (spot.carModel === 'rival_car' ? 'rival_car' : 'parked_saloon') as VehicleModelId,
          },
        ],
        npcs: rawNpcs,
        dialogueLines: [
          "Man's posted on the block all night",
          "Keep it stepping if you ain't from round here",
          'Bare feds cruising the High Street today',
          "Phone's ringing off the hook fam",
          "Watch who's pulling up round the corner",
        ],
        armedWarningLines: [
          'Oi! Put that blade away on our strip!',
          "You're moving mad on this block!",
          'Wrong ends to flash steel fam!',
        ],
        dialogueCooldown: 2.0,
        lastSpeakerIdx: -1,
        activeTime: 0,
        active: false,
      });
    }
  }

  /**
   * Distance-gated update: ONLY animates and cycles dialogue for landmarks within 1,300px of Devon.
   * Returns distance to the nearest active bashment speaker for spatial Web Audio.
   */
  public update(
    dt: number,
    simTime: number,
    playerX: number,
    playerY: number,
    playerArmed: boolean
  ): { nearestBashmentDist: number } {
    let nearestBashmentDist = Infinity;
    const beat = computeBashmentBeatPulse(simTime);

    for (let i = 0; i < this.landmarks.length; i++) {
      const lm = this.landmarks[i];
      const inRange = isWithinActivationRadius(lm.x, lm.y, playerX, playerY, COMMUNITY_ACTIVE_RADIUS);
      lm.active = inRange;
      if (!inRange) {
        continue;
      }

      lm.activeTime += dt;

      if (lm.kind === 'rastas_corner' && lm.speakerX !== undefined && lm.speakerY !== undefined) {
        const dSpeaker = Math.hypot(lm.speakerX - playerX, lm.speakerY - playerY);
        if (dSpeaker < nearestBashmentDist) {
          nearestBashmentDist = dSpeaker;
        }
      }

      // Animate NPCs inside this active landmark
      for (let j = 0; j < lm.npcs.length; j++) {
        const npc = lm.npcs[j];
        if (npc.speechTimer > 0) {
          npc.speechTimer = Math.max(0, npc.speechTimer - dt);
          if (npc.speechTimer <= 0) {
            npc.speechText = null;
          }
        }

        if (lm.kind === 'rastas_corner') {
          // Skanking side-to-side groove synced to the 104 BPM dancehall riddim
          const sway = Math.sin(simTime * (BASHMENT_BPM / 60) * Math.PI + npc.animPhase) * 3.8;
          const stepY = (beat.skankBob - 0.5) * 2.6;
          npc.x = npc.baseX + sway;
          npc.y = npc.baseY + stepY;
          if (lm.speakerX !== undefined && lm.speakerY !== undefined) {
            npc.angle =
              Math.atan2(lm.speakerY - npc.y, lm.speakerX - npc.x) +
              Math.sin(simTime * 5.2 + npc.animPhase) * 0.22;
          }
        } else if (lm.kind === 'black_church') {
          // Gentle hugging sway for greeting pairs + slow parting ways wave for outer congregants
          if (npc.pairPartnerIdx >= 0 && npc.partingDirX === 0) {
            const partner = lm.npcs[npc.pairPartnerIdx];
            const hugCycle = Math.max(0, Math.sin(lm.activeTime * 0.65 + npc.animPhase));
            const dx = partner.baseX - npc.baseX;
            const dy = partner.baseY - npc.baseY;
            npc.x = npc.baseX + dx * hugCycle * 0.16;
            npc.y = npc.baseY + dy * hugCycle * 0.16;
            npc.angle = Math.atan2(dy, dx);
          } else if (npc.partingDirX !== 0) {
            const drift = Math.sin(lm.activeTime * 0.45 + npc.animPhase) * 14;
            npc.x = npc.baseX + npc.partingDirX * drift;
            npc.y = npc.baseY + Math.cos(lm.activeTime * 0.9 + npc.animPhase) * 1.5;
          }
        } else if (lm.kind === 'posh_church' || lm.kind === 'neighbourhood_mosque') {
          // Subtle polite mingling & conversational nod
          npc.x = npc.baseX + Math.sin(lm.activeTime * 0.8 + npc.animPhase) * 2.2;
          npc.y = npc.baseY + Math.cos(lm.activeTime * 0.65 + npc.animPhase) * 1.4;
        } else if (lm.kind === 'gang_hangout') {
          // Mandem shifting weight / eyeing Devon if he walks close
          const distP = Math.hypot(playerX - npc.baseX, playerY - npc.baseY);
          if (distP < 240) {
            npc.angle = Math.atan2(playerY - npc.y, playerX - npc.x);
          }
          npc.x = npc.baseX + Math.sin(lm.activeTime * 1.1 + npc.animPhase) * 1.8;
          npc.y = npc.baseY + Math.cos(lm.activeTime * 0.9 + npc.animPhase) * 1.2;
        }
      }

      // Periodic authentic speech bubble rotation (max 1 speaker at a time per landmark so HUD stays clean)
      lm.dialogueCooldown -= dt;
      if (lm.dialogueCooldown <= 0 && lm.npcs.length > 0) {
        const distToPlayer = Math.hypot(lm.x - playerX, lm.y - playerY);
        const isArmedWarning =
          lm.kind === 'gang_hangout' &&
          playerArmed &&
          distToPlayer < 250 &&
          lm.armedWarningLines &&
          lm.armedWarningLines.length > 0;

        // Clear any lingering bubble on this landmark before starting the next line
        for (let j = 0; j < lm.npcs.length; j++) {
          lm.npcs[j].speechText = null;
          lm.npcs[j].speechTimer = 0;
        }

        const nextIdx = (lm.lastSpeakerIdx + 1) % lm.npcs.length;
        lm.lastSpeakerIdx = nextIdx;
        const pool = isArmedWarning ? lm.armedWarningLines! : lm.dialogueLines;
        const lineIdx = Math.floor(lm.activeTime * 1.3 + nextIdx) % pool.length;
        lm.npcs[nextIdx].speechText = pool[lineIdx];
        lm.npcs[nextIdx].speechTimer = isArmedWarning ? 3.0 : 3.6;
        lm.dialogueCooldown = isArmedWarning ? 3.2 : 4.2 + (nextIdx % 3) * 0.55;
      }
    }

    return { nearestBashmentDist };
  }

  /**
   * LAYER 1 (Ground / Forecourts / Café Tables / Kerbside Saloons / Manicured Verges).
   * Strictly gated to <= 1,300px from Devon AND camera frustum.
   */
  public drawGroundLayer(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number,
    playerX: number,
    playerY: number
  ): void {
    const left = camX - viewW * 0.5 - 260;
    const right = camX + viewW * 0.5 + 260;
    const top = camY - viewH * 0.5 - 260;
    const bottom = camY + viewH * 0.5 + 260;

    for (let i = 0; i < this.landmarks.length; i++) {
      const lm = this.landmarks[i];
      if (!isWithinActivationRadius(lm.x, lm.y, playerX, playerY, COMMUNITY_ACTIVE_RADIUS)) {
        continue;
      }
      if (lm.x + 220 < left || lm.x - 220 > right || lm.y + 220 < top || lm.y - 220 > bottom) {
        continue;
      }

      if (lm.kind === 'rastas_corner') {
        this.drawRastasGround(ctx, lm, time);
      } else if (lm.kind === 'albanian_cafe') {
        this.drawAlbanianCafeGround(ctx, lm);
      } else if (lm.kind === 'neighbourhood_mosque') {
        this.drawMosqueGround(ctx, lm);
      } else if (lm.kind === 'posh_church') {
        this.drawPoshChurchGround(ctx, lm);
      } else if (lm.kind === 'black_church') {
        this.drawBlackChurchGround(ctx, lm);
      } else if (lm.kind === 'gang_hangout') {
        this.drawGangTurfGround(ctx, lm);
      }

      // Kerbside parked vehicles (Albanian café saloons + Gang hangout whips)
      for (let c = 0; c < lm.parkedCars.length; c++) {
        const car = lm.parkedCars[c];
        drawSculptedVehicle25D(ctx, {
          x: car.x,
          y: car.y,
          angle: car.angle,
          length: car.length,
          width: car.width,
          bodyColor: car.bodyColor,
          roofColor: car.roofColor,
          accentColor: car.accentColor,
          modelId: car.modelId,
          ldx: 0,
          ldy: -4,
          lightsOn: false,
          braking: false,
          hazardsOn: (car.hp ?? 100) < (car.maxHp ?? 100),
          hitFlash: (car.hitFlashTimer ?? 0) > 0,
          wrecked: (car.hp ?? 100) <= 0,
          smashDamage: car.smashDamage,
          time,
        });
      }
    }
  }

  /**
   * Integrates handbrake friction for any rammed Besa Café or Gang Hangout parked cars.
   */
  public stepParkedCarPhysics(
    dt: number,
    playerX: number,
    playerY: number,
    map: MapData,
    viaductPiers: Array<{ x: number; y: number; w: number; h: number }>
  ): void {
    for (let i = 0; i < this.landmarks.length; i++) {
      const lm = this.landmarks[i];
      if (lm.parkedCars.length === 0) continue;
      if (!isWithinActivationRadius(lm.x, lm.y, playerX, playerY, COMMUNITY_ACTIVE_RADIUS + 180)) {
        continue;
      }
      for (let c = 0; c < lm.parkedCars.length; c++) {
        stepRestingVehicleFriction(lm.parkedCars[c], dt, map, viaductPiers);
      }
    }
  }

  /**
   * Registers every active Besa Café saloon & Gang Turf Hangout car into the Unified Solid Vehicle Pool.
   */
  public collectSolidVehicles(
    refX: number,
    refY: number,
    maxDist: number,
    out: SolidVehiclePoolEntry[]
  ): void {
    for (let i = 0; i < this.landmarks.length; i++) {
      const lm = this.landmarks[i];
      if (lm.parkedCars.length === 0) continue;
      if (!isWithinActivationRadius(lm.x, lm.y, refX, refY, Math.min(COMMUNITY_ACTIVE_RADIUS + 150, maxDist))) {
        continue;
      }
      for (let c = 0; c < lm.parkedCars.length; c++) {
        const car = lm.parkedCars[c];
        if (car.maxHp === undefined) car.maxHp = 115;
        if (car.hp === undefined) car.hp = car.maxHp;
        out.push({
          id: `lm_car_${lm.id}_${c}`,
          category: 'landmark',
          x: car.x,
          y: car.y,
          vx: car.vx ?? 0,
          vy: car.vy ?? 0,
          angle: car.angle,
          angularVel: car.angularVel ?? 0,
          length: car.length,
          width: car.width,
          mass: 1.45,
          stationary: true,
          writeBack: (nx, ny, nvx, nvy, nAngle, nAngVel) => {
            car.x = nx;
            car.y = ny;
            car.vx = nvx;
            car.vy = nvy;
            car.angle = nAngle;
            car.angularVel = nAngVel;
          },
          onImpact: (impact, damageTaken) => {
            if (impact.intensity >= 0.1 || damageTaken > 0) {
              car.hp = Math.max(0, (car.hp ?? 115) - Math.max(damageTaken, Math.round(impact.intensity * 18)));
              car.hitFlashTimer = 0.14;
              car.smashDamage = applyDirectionalSmashDamage(
                car.smashDamage,
                car.angle,
                impact.contactX - car.x,
                impact.contactY - car.y,
                Math.max(0.24, impact.intensity),
                { isBike: false, length: car.length, width: car.width }
              ).damage;

              // Alarmed NPC reaction from café businessmen or gang mandem!
              if (lm.npcs.length > 0) {
                const reactor = lm.npcs[c % lm.npcs.length];
                reactor.speechText =
                  lm.kind === 'albanian_cafe'
                    ? 'OI!! YOU JUST SMASHED MY MERC!!'
                    : 'ARE YOU MAD?! WATCH THE WHIP!!';
                reactor.speechTimer = 3.2;
                lm.dialogueCooldown = Math.max(lm.dialogueCooldown, 3.0);
              }
            }
          },
        });
      }
    }
  }

  /**
   * LAYER 2 (Street Crowds, Boombox, Expressive Outfits/Headwear, Overhead Speech Bubbles).
   * Strictly gated to <= 1,300px from Devon AND camera frustum.
   */
  public drawActorsLayer(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number,
    playerX: number,
    playerY: number
  ): void {
    const left = camX - viewW * 0.5 - 220;
    const right = camX + viewW * 0.5 + 220;
    const top = camY - viewH * 0.5 - 220;
    const bottom = camY + viewH * 0.5 + 220;
    const beat = computeBashmentBeatPulse(time);

    for (let i = 0; i < this.landmarks.length; i++) {
      const lm = this.landmarks[i];
      if (!isWithinActivationRadius(lm.x, lm.y, playerX, playerY, COMMUNITY_ACTIVE_RADIUS)) {
        continue;
      }
      if (lm.x + 220 < left || lm.x - 220 > right || lm.y + 220 < top || lm.y - 220 > bottom) {
        continue;
      }

      // Draw portable street speaker / boombox on Rastas Corner
      if (lm.kind === 'rastas_corner' && lm.speakerX !== undefined && lm.speakerY !== undefined) {
        this.drawBoombox(ctx, lm.speakerX, lm.speakerY, time, beat);
      }

      // Draw every NPC sorted back-to-front by Y
      const sorted = lm.npcs.slice().sort((a, b) => a.y - b.y);
      for (let j = 0; j < sorted.length; j++) {
        this.drawCommunityNpc(ctx, sorted[j], time, beat);
      }

      // Draw crisp speech bubbles on top so NPCs never occlude dialogue
      for (let j = 0; j < lm.npcs.length; j++) {
        const npc = lm.npcs[j];
        if (npc.speechText && npc.speechTimer > 0) {
          this.drawSpeechBubble(ctx, npc.x, npc.y - 22, npc.speechText, lm.kind);
        }
      }
    }
  }

  /**
   * LAYER 4.6 (2.5D Landmark Roofs, Mosque Dome + Minaret, Parish Bell Spire, Café Awning & Signboards).
   * Rendered after extruded city buildings so landmarks read unmistakably from street level.
   */
  public drawRoofLayer(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number,
    playerX: number,
    playerY: number
  ): void {
    const left = camX - viewW * 0.5 - 260;
    const right = camX + viewW * 0.5 + 260;
    const top = camY - viewH * 0.5 - 260;
    const bottom = camY + viewH * 0.5 + 260;

    for (let i = 0; i < this.landmarks.length; i++) {
      const lm = this.landmarks[i];
      if (!isWithinActivationRadius(lm.x, lm.y, playerX, playerY, COMMUNITY_ACTIVE_RADIUS)) {
        continue;
      }
      if (lm.x + 240 < left || lm.x - 240 > right || lm.y + 240 < top || lm.y - 240 > bottom) {
        continue;
      }

      if (lm.kind === 'albanian_cafe') {
        this.drawAlbanianCafeRoof(ctx, lm);
      }
      // Note: 'posh_church', 'black_church', and 'neighbourhood_mosque' render as full 2.5D
      // extruded landmark architecture (domes, minarets, spires, stained glass, golden lanterns)
      // directly inside drawBrickBuilding25D (environmentRenderer.ts) for true depth-sorting & parallax.
    }
  }

  // ==================== GROUND ARCHITECTURE HELPERS ====================

  private drawRastasGround(ctx: CanvasRenderingContext2D, lm: CommunityLandmark, time: number): void {
    ctx.save();
    // Subtle corner chalk/vinyl mat & speaker soundwave rings
    const beat = computeBashmentBeatPulse(time);
    const sx = lm.speakerX ?? lm.x;
    const sy = lm.speakerY ?? lm.y;

    // Warm streetlamp corner pool
    const grad = ctx.createRadialGradient(sx, sy, 8, sx, sy, 68);
    grad.addColorStop(0, 'rgba(250, 204, 21, 0.16)');
    grad.addColorStop(0.55, 'rgba(22, 163, 74, 0.08)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, 68, 0, Math.PI * 2);
    ctx.fill();

    // Expanding sound-system bass wave rings
    const ring1 = 16 + ((time * 42) % 46);
    const alpha1 = Math.max(0, 1 - (ring1 - 16) / 46) * (0.28 + beat.bassPulse * 0.25);
    ctx.strokeStyle = `rgba(250, 204, 21, ${alpha1.toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, ring1, 0, Math.PI * 2);
    ctx.stroke();

    // Red-gold-green painted corner kerb stripe
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(lm.x - 54, lm.y + 16, 36, 3.5);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(lm.x - 18, lm.y + 16, 36, 3.5);
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(lm.x + 18, lm.y + 16, 36, 3.5);
    ctx.restore();
  }

  private drawAlbanianCafeGround(ctx: CanvasRenderingContext2D, lm: CommunityLandmark): void {
    ctx.save();
    // Warm slate café terrace tiles along pavement
    ctx.fillStyle = 'rgba(41, 37, 36, 0.85)';
    ctx.fillRect(lm.x - 86, lm.y - 12, 172, 28);
    ctx.strokeStyle = 'rgba(214, 211, 209, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(lm.x - 86, lm.y - 12, 172, 28);

    // Subtle tile grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    for (let tx = lm.x - 70; tx <= lm.x + 70; tx += 18) {
      ctx.beginPath();
      ctx.moveTo(tx, lm.y - 12);
      ctx.lineTo(tx, lm.y + 16);
      ctx.stroke();
    }

    // Two wrought-iron bistro café tables with tiny white espresso cups & saucers
    const tableXs = [lm.x - 36, lm.x + 39];
    for (const tx of tableXs) {
      const ty = lm.y + 4;
      // Chairs left & right
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.arc(tx - 16, ty, 5.5, 0, Math.PI * 2);
      ctx.arc(tx + 16, ty, 5.5, 0, Math.PI * 2);
      ctx.fill();

      // Table shadow + marble top
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.arc(tx + 1.5, ty + 2, 10.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e7e5e4';
      ctx.beginPath();
      ctx.arc(tx, ty, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#78716c';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Tiny espresso saucers + dark coffee cups
      for (const offset of [-3.5, 3.5]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(tx + offset, ty - 1, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#451a03';
        ctx.beginPath();
        ctx.arc(tx + offset, ty - 1, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Potted boxwood planters flanking café terrace
    for (const px of [lm.x - 84, lm.x + 84]) {
      ctx.fillStyle = '#292524';
      ctx.fillRect(px - 6, lm.y + 4, 12, 10);
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.arc(px, lm.y + 8, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawMosqueGround(ctx: CanvasRenderingContext2D, lm: CommunityLandmark): void {
    ctx.save();
    // Wide clean marble-toned paved forecourt apron along the High Street sidewalk
    ctx.fillStyle = '#d6d3d1';
    ctx.fillRect(lm.x - 118, lm.y - 14, 236, 30);
    // Emerald & gold border runner along forecourt edge
    ctx.strokeStyle = '#047857';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(lm.x - 116, lm.y - 12, 232, 26);

    // Subtle geometric paving joints
    ctx.strokeStyle = 'rgba(4, 120, 87, 0.16)';
    ctx.lineWidth = 1;
    for (let x = lm.x - 96; x <= lm.x + 96; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, lm.y - 12);
      ctx.lineTo(x, lm.y + 14);
      ctx.stroke();
    }

    // Arched entrance welcome mat & warm golden doorway spill
    const glow = ctx.createRadialGradient(lm.x, lm.y + 14, 4, lm.x, lm.y + 10, 44);
    glow.addColorStop(0, 'rgba(250, 204, 21, 0.34)');
    glow.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lm.x, lm.y + 10, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#065f46';
    ctx.fillRect(lm.x - 24, lm.y + 4, 48, 12);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(lm.x - 22, lm.y + 6, 44, 8);
    ctx.restore();
  }

  private drawPoshChurchGround(ctx: CanvasRenderingContext2D, lm: CommunityLandmark): void {
    ctx.save();
    // Manicured emerald-green front verges flanking the stone parish path
    ctx.fillStyle = '#2d6a4f';
    ctx.fillRect(lm.x - 114, lm.y + 5, 84, 14);
    ctx.fillRect(lm.x + 30, lm.y + 5, 84, 14);

    // Subtle mowed lawn stripes
    ctx.fillStyle = 'rgba(82, 183, 136, 0.28)';
    for (let sx = lm.x - 108; sx < lm.x - 34; sx += 14) {
      ctx.fillRect(sx, lm.y + 6, 7, 12);
    }
    for (let sx = lm.x + 36; sx < lm.x + 110; sx += 14) {
      ctx.fillRect(sx, lm.y + 6, 7, 12);
    }

    // Central York-stone walkway into the church porch
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(lm.x - 30, lm.y - 12, 60, 32);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    ctx.strokeRect(lm.x - 30, lm.y - 12, 60, 32);

    // Classic Victorian black wrought-iron railings along the verge edge
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(lm.x - 114, lm.y + 5);
    ctx.lineTo(lm.x - 32, lm.y + 5);
    ctx.moveTo(lm.x + 32, lm.y + 5);
    ctx.lineTo(lm.x + 114, lm.y + 5);
    ctx.stroke();

    // Iron finial posts with brass tips
    for (let px = lm.x - 114; px <= lm.x + 114; px += 16) {
      if (px > lm.x - 30 && px < lm.x + 30) continue;
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(px, lm.y + 5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ca8a04';
      ctx.beginPath();
      ctx.arc(px, lm.y + 5, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Classic timber-framed Victorian church noticeboard beside the lychgate
    const nbX = lm.x + 48;
    const nbY = lm.y + 10;
    ctx.fillStyle = '#451a03';
    ctx.fillRect(nbX - 18, nbY - 4, 36, 9);
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(nbX - 15, nbY - 2, 30, 5);
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 1;
    ctx.strokeRect(nbX - 18, nbY - 4, 36, 9);
    ctx.restore();
  }

  private drawBlackChurchGround(ctx: CanvasRenderingContext2D, lm: CommunityLandmark): void {
    ctx.save();
    // Clean welcoming paved church plaza
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(lm.x - 114, lm.y - 14, 228, 28);
    ctx.strokeStyle = '#6b21a8';
    ctx.lineWidth = 2;
    ctx.strokeRect(lm.x - 114, lm.y - 14, 228, 28);

    // Burgundy welcome carpet rolling out from the open double doors
    ctx.fillStyle = '#881337';
    ctx.fillRect(lm.x - 24, lm.y - 14, 48, 24);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(lm.x - 21, lm.y - 12, 42, 20);

    // Warm welcoming double-door light spill
    const glow = ctx.createRadialGradient(lm.x, lm.y - 12, 4, lm.x, lm.y - 4, 48);
    glow.addColorStop(0, 'rgba(253, 224, 71, 0.32)');
    glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lm.x, lm.y - 4, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawGangTurfGround(ctx: CanvasRenderingContext2D, lm: CommunityLandmark): void {
    ctx.save();
    // Gritty estate concrete hangout patch + spray-painted turf tag
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.fillRect(lm.x - 78, lm.y - 10, 156, 24);

    if (lm.turfTag) {
      ctx.font = '900 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillText(lm.turfTag, lm.x + 1, lm.y + 3);
      ctx.fillStyle = lm.turfColor ?? '#f59e0b';
      ctx.globalAlpha = 0.72;
      ctx.fillText(lm.turfTag, lm.x, lm.y + 2);
      ctx.globalAlpha = 1;
    }

    // Concrete estate bollards flanking the turf strip
    for (const bx of [lm.x - 74, lm.x + 74]) {
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(bx, lm.y + 12, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  // ==================== ACTORS & PROPS HELPERS ====================

  private drawBoombox(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    time: number,
    beat: BashmentBeatPulse
  ): void {
    ctx.save();
    ctx.translate(x, y);
    const scale = 1 + beat.bassPulse * 0.1;
    ctx.scale(scale, scale);

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(-13, -5, 26, 13);

    // Classic chunky black street speaker chassis
    ctx.fillStyle = '#18181b';
    ctx.fillRect(-12, -7, 24, 12);
    ctx.strokeStyle = '#52525b';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-12, -7, 24, 12);

    // Top chrome handle
    ctx.strokeStyle = '#d4d4d8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-7, -7);
    ctx.lineTo(-7, -10.5);
    ctx.lineTo(7, -10.5);
    ctx.lineTo(7, -7);
    ctx.stroke();

    // Dual pulsing yellow-rimmed woofer cones
    const coneR = 3.6 + beat.bassPulse * 0.85;
    for (const cx of [-6.2, 6.2]) {
      ctx.fillStyle = '#27272a';
      ctx.beginPath();
      ctx.arc(cx, -1, coneR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(cx, -1, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center red/gold/green equalizer LED bars
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(-1.8, -5, 3.6, 1.5);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-1.8, -2.5, 3.6, 1.5);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-1.8, 0, 3.6, 1.5);

    ctx.restore();

    // Floating musical notes rising off the corner sound system
    ctx.save();
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let k = 0; k < 2; k++) {
      const phase = (time * 0.85 + k * 0.5) % 1;
      const ny = y - 14 - phase * 24;
      const nx = x + Math.sin(time * 3.2 + k * 3.1) * 11 + (k === 0 ? -6 : 7);
      ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.85;
      ctx.fillStyle = k === 0 ? '#facc15' : '#4ade80';
      ctx.fillText(k === 0 ? '♪' : '♫', nx, ny);
    }
    ctx.restore();
  }

  private drawCommunityNpc(
    ctx: CanvasRenderingContext2D,
    npc: CommunityNpc,
    time: number,
    beat: BashmentBeatPulse
  ): void {
    ctx.save();
    ctx.translate(npc.x, npc.y);

    // Subtle ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 4.5, 8.5, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Vertical groove bounce for dancing Rastas
    const bounceY = npc.archetype === 'rasta' ? -beat.skankBob * 2.8 : 0;
    ctx.translate(0, bounceY);

    // Rotate torso subtly toward facing direction while keeping readable 2.5D top-down silhouette
    const facingX = Math.cos(npc.angle);
    const facingY = Math.sin(npc.angle);

    // Arms / gestures
    const armSwing =
      npc.archetype === 'rasta'
        ? Math.sin(time * (BASHMENT_BPM / 60) * Math.PI * 2 + npc.animPhase) * 4.2
        : Math.sin(time * 2.6 + npc.animPhase) * 1.6;

    // 1. Outfit / Torso
    if (npc.archetype === 'muslim_congregant') {
      // Crisp full-length flowing thobe (wider oval drape + optional smart jacket collar)
      ctx.fillStyle = npc.outfitColor;
      ctx.beginPath();
      ctx.ellipse(0, 0.5, 8.2, 6.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Vertical thobe placket
      ctx.strokeStyle = npc.secondaryColor;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(facingX * 2, facingY * 2);
      ctx.lineTo(facingX * 6, facingY * 6);
      ctx.stroke();
    } else if (npc.archetype === 'black_church_dress') {
      // Vibrant flared Sunday dress silhouette with gold sash accent
      ctx.fillStyle = npc.outfitColor;
      ctx.beginPath();
      ctx.ellipse(0, 1, 9.2, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = npc.secondaryColor;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else if (npc.archetype === 'posh_suit' || npc.archetype === 'black_church_suit') {
      // Tailored suit shoulders + crisp shirt V-collar
      ctx.fillStyle = npc.outfitColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.6, 5.8, npc.angle + Math.PI * 0.5, 0, Math.PI * 2);
      ctx.fill();
      // Shirt & lapel accent
      ctx.fillStyle = npc.secondaryColor;
      ctx.beginPath();
      ctx.arc(facingX * 3.5, facingY * 3.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (npc.archetype === 'albanian_business') {
      // Sharp dark fitted jacket over crisp designer tee
      ctx.fillStyle = npc.outfitColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.4, 5.6, npc.angle + Math.PI * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = npc.secondaryColor;
      ctx.beginPath();
      ctx.arc(facingX * 3.2, facingY * 3.2, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (npc.archetype === 'gang_mandem') {
      // Puffer jacket / dark tracksuit with horizontal baffles + hood collar
      ctx.fillStyle = npc.outfitColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.8, 6.2, npc.angle + Math.PI * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = npc.secondaryColor;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    } else {
      // Rasta loose top / jacket with red-gold-green trim
      ctx.fillStyle = npc.outfitColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.4, 6.0, npc.angle + Math.PI * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = npc.secondaryColor;
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    // Animated hands / gesturing arms
    ctx.fillStyle = npc.skinColor;
    ctx.beginPath();
    ctx.arc(-facingY * 6.5 + facingX * (2 + armSwing * 0.45), facingX * 6.5 + facingY * (2 + armSwing * 0.45), 2.2, 0, Math.PI * 2);
    ctx.arc(facingY * 6.5 + facingX * (2 - armSwing * 0.45), -facingX * 6.5 + facingY * (2 - armSwing * 0.45), 2.2, 0, Math.PI * 2);
    ctx.fill();

    // 2. Head + Authentic Cultural Headwear / Hair
    ctx.fillStyle = npc.skinColor;
    ctx.beginPath();
    ctx.arc(0, -1.5, 4.9, 0, Math.PI * 2);
    ctx.fill();

    if (npc.archetype === 'rasta') {
      // Cascading dark dreadlocks fanning behind the head
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 1.9;
      for (let d = -2; d <= 2; d++) {
        const dAngle = npc.angle + Math.PI + d * 0.32;
        const swayLoc = Math.sin(time * 7 + npc.animPhase + d) * 1.1;
        ctx.beginPath();
        ctx.moveTo(Math.cos(dAngle) * 3, -1.5 + Math.sin(dAngle) * 3);
        ctx.lineTo(Math.cos(dAngle) * 9.5 + swayLoc, -1.5 + Math.sin(dAngle) * 9.5);
        ctx.stroke();
      }
      // Knitted Rasta tam with red, gold, green band
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(-facingX * 1.2, -2.5 - facingY * 1.2, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-facingX * 0.8, -2.3 - facingY * 0.8, 4.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(-facingX * 0.8, -2.3 - facingY * 0.8, 3.1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.arc(-facingX * 1.2, -2.5 - facingY * 1.2, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (npc.archetype === 'muslim_congregant') {
      // Crisp white/cream kufi prayer cap + neat dark beard outline
      ctx.fillStyle = npc.hatColor;
      ctx.beginPath();
      ctx.arc(0, -2.4, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      // Subtle gold embroidery dot on kufi
      ctx.fillStyle = '#ca8a04';
      ctx.beginPath();
      ctx.arc(0, -2.4, 1.0, 0, Math.PI * 2);
      ctx.fill();
    } else if (npc.archetype === 'black_church_dress' && npc.hasHat) {
      // Iconic wide-brim Sunday church hat with bright ribbon & bow!
      ctx.fillStyle = npc.hatColor;
      ctx.beginPath();
      ctx.ellipse(0, -2.8, 8.6, 6.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = npc.secondaryColor;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = npc.outfitColor;
      ctx.beginPath();
      ctx.arc(0, -3.0, 4.0, 0, Math.PI * 2);
      ctx.fill();
    } else if (npc.archetype === 'gang_mandem') {
      // Hood up / black beanie or balaclava
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(0, -2.2, 5.2, 0, Math.PI * 2);
      ctx.fill();
      // Narrow face/eye slit if balaclava
      ctx.fillStyle = npc.skinColor;
      ctx.beginPath();
      ctx.ellipse(facingX * 2.6, -1.6 + facingY * 2.4, 2.3, 1.0, npc.angle + Math.PI * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (npc.archetype === 'albanian_business') {
      // Sharp dark fade haircut
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(-facingX * 0.8, -2.2 - facingY * 0.8, 4.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (npc.archetype === 'posh_suit') {
      // Blonde / brown / silver tidy hair or formal hat
      ctx.fillStyle = npc.hasHat ? npc.hatColor : npc.animPhase > 3 ? '#d4d4d8' : '#78350f';
      ctx.beginPath();
      ctx.arc(0, -2.4, npc.hasHat ? 5.6 : 4.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Neat fade for Black church Sunday suit
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(0, -2.2, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawSpeechBubble(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    kind: CommunityLandmarkKind
  ): void {
    ctx.save();
    ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
    const textW = ctx.measureText(text).width;
    const padX = 8;
    const boxW = textW + padX * 2;
    const boxH = 20;
    const bx = x - boxW * 0.5;
    const by = y - boxH;

    let accent = '#facc15';
    if (kind === 'neighbourhood_mosque') accent = '#10b981';
    else if (kind === 'posh_church') accent = '#93c5fd';
    else if (kind === 'black_church') accent = '#e879f9';
    else if (kind === 'albanian_cafe') accent = '#f59e0b';
    else if (kind === 'gang_hangout') accent = '#ef4444';

    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 6);
    ctx.fill();
    ctx.stroke();

    // Pointer triangle
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.beginPath();
    ctx.moveTo(x - 4, by + boxH);
    ctx.lineTo(x + 4, by + boxH);
    ctx.lineTo(x, by + boxH + 5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, by + boxH * 0.5 + 0.5);
    ctx.restore();
  }

  // ==================== 2.5D ROOF & SIGNBOARD LAYER ====================

  private drawAlbanianCafeRoof(ctx: CanvasRenderingContext2D, lm: CommunityLandmark): void {
    ctx.save();
    // Striped espresso café awning projecting cleanly over the pavement tables
    const ax = lm.x - 86;
    const ay = lm.y - 26;
    const aw = 172;
    const ah = 18;

    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(ax + 3, ay + 4, aw, ah);

    const stripes = 10;
    const sw = aw / stripes;
    for (let s = 0; s < stripes; s++) {
      ctx.fillStyle = s % 2 === 0 ? '#1c1917' : '#b45309';
      ctx.fillRect(ax + s * sw, ay, sw + 0.5, ah);
    }
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(ax, ay, aw, ah);

    // Crisp illuminated café fascia board
    this.drawLandmarkSignboard(ctx, lm.x, ay - 10, 'BESA CAFÉ · ESPRESSO', '#1c1917', '#fef3c7', '#f59e0b');
    ctx.restore();
  }

  private drawMosqueRoof(ctx: CanvasRenderingContext2D, lm: CommunityLandmark, time: number): void {
    ctx.save();
    const rx = lm.facadeX;
    const ry = lm.facadeY;
    const rw = lm.facadeW;
    const rh = lm.facadeH;

    // Clean stone/cream mosque roof terrace base
    ctx.fillStyle = '#e7e5e4';
    ctx.fillRect(rx + 6, ry + 6, rw - 12, rh - 12);
    ctx.strokeStyle = '#047857';
    ctx.lineWidth = 3;
    ctx.strokeRect(rx + 6, ry + 6, rw - 12, rh - 12);

    // Modest ribbed teal-green central dome
    const domeCx = lm.x;
    const domeCy = ry + rh * 0.48;
    const domeR = 34;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.arc(domeCx + 5, domeCy + 6, domeR, 0, Math.PI * 2);
    ctx.fill();

    const domeGrad = ctx.createRadialGradient(domeCx - 10, domeCy - 10, 4, domeCx, domeCy, domeR);
    domeGrad.addColorStop(0, '#34d399');
    domeGrad.addColorStop(0.55, '#047857');
    domeGrad.addColorStop(1, '#064e3b');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(domeCx, domeCy, domeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Subtle dome ribs
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.lineWidth = 1;
    for (let a = 0; a < Math.PI; a += Math.PI / 4) {
      ctx.beginPath();
      ctx.moveTo(domeCx - Math.cos(a) * domeR, domeCy - Math.sin(a) * domeR);
      ctx.lineTo(domeCx + Math.cos(a) * domeR, domeCy + Math.sin(a) * domeR);
      ctx.stroke();
    }

    // Gold crescent finial on dome apex
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(domeCx, domeCy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#047857';
    ctx.beginPath();
    ctx.arc(domeCx + 2, domeCy - 1, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Slender corner minaret tower (top-left corner of mosque)
    const minX = rx + 28;
    const minY = ry + 28;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.arc(minX + 5, minY + 6, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5f5f4';
    ctx.beginPath();
    ctx.arc(minX, minY, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#047857';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#059669';
    ctx.beginPath();
    ctx.arc(minX, minY, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(minX, minY, 2.5 + Math.sin(time * 2) * 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Green-and-gold frontage signboard facing the High Street
    this.drawLandmarkSignboard(ctx, lm.x, ry + 2, 'MASJID AL-NOOR · MOSQUE', '#064e3b', '#fef08a', '#fbbf24');
    ctx.restore();
  }

  private drawLandmarkSignboard(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    label: string,
    bgColor: string,
    textColor: string,
    borderColor: string
  ): void {
    ctx.save();
    ctx.font = '800 10.5px system-ui, -apple-system, sans-serif';
    const w = Math.max(132, ctx.measureText(label).width + 20);
    const h = 20;
    const x = cx - w * 0.5;
    const y = cy - h * 0.5;

    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 3, w, h, 4);
    ctx.fill();

    ctx.fillStyle = bgColor;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + 0.5);
    ctx.restore();
  }
}
