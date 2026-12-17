import {
  MapData,
  TrafficVehicle,
} from './types';
import {
  canSeePlayer,
  isInViewportFrustum,
  resolveCircleCircle,
  resolveWorldCollisions,
} from './physics';
import { isPointClearOfBuildings } from './streetLife';
import {
  AI_BORDER_DESPAWN_MARGIN,
  AI_STUCK_WATCHDOG_SECONDS,
  getLanePosition,
  isSafeInteriorTrafficNode,
  isWithinBorderDespawnZone,
  pickNextTrafficNode,
} from './traffic';
import { speakLine } from './londonLife';
import { drawSculptedVehicle25D } from './vehicleRenderer';
import {
  applyDirectionalSmashDamage,
  drawBikeSmashOverlay,
  evaluateBikeCrashFallOff,
  VehicleSmashDamage,
} from './crashDamage';
import {
  SolidVehiclePoolEntry,
  stepRestingVehicleFriction,
} from './vehiclePhysics';

const VIEWPORT_CULL_MARGIN = 260;

/** Max car speed (px/s) where peds, gang enemies, or police can yank Devon out (< 10 MPH; 10 / 0.16 = 62.5 px/s). */
export const DOOR_PULLOUT_MAX_SPEED_PX = 62.5;
/** Crisp stumble duration when Devon is dragged out of his slow-moving car onto the tarmac. */
export const DOOR_PULLOUT_STUMBLE_SECONDS = 0.6;
/** Max distance from Devon on foot to mount a TfL bike, Lime scooter, delivery moped, or dropped Sur-Ron. */
export const MICRO_RIDE_MOUNT_RADIUS = 72;

/** Sur-Ron riders are genuinely RARE encounters across South London estates */
export const SURRON_MAX_ACTIVE = 1;
export const SURRON_SPAWN_INTERVAL_MIN = 45;
export const SURRON_SPAWN_INTERVAL_MAX = 75;
export const SURRON_SPAWN_CHANCE = 0.25;

/** Rare B-Block Estate Hangout Groups (chilling around parked cars & occasional Sur-Ron) */
export const ESTATE_HANGOUT_MAX_ACTIVE = 1;
export const ESTATE_HANGOUT_INTERVAL_MIN = 50;
export const ESTATE_HANGOUT_INTERVAL_MAX = 80;
export const ESTATE_HANGOUT_SPAWN_CHANCE = 0.28;

export type MicroVehicleKind = 'tfl_bike' | 'lime_scooter' | 'delivery_moped' | 'surron';

export interface MicroVehicleSpec {
  kind: MicroVehicleKind;
  label: string;
  actionVerb: string;
  topSpeed: number;
  sprintSpeed: number;
  accel: number;
  silent: boolean;
  fitsBollards: boolean;
  collisionRadius: number;
}

export const MICRO_VEHICLE_SPECS: Record<MicroVehicleKind, MicroVehicleSpec> = {
  tfl_bike: {
    kind: 'tfl_bike',
    label: 'TFL BIKE',
    actionVerb: 'RIDE TFL BIKE',
    topSpeed: 265,
    sprintSpeed: 315,
    accel: 9.2,
    silent: true,
    fitsBollards: true,
    collisionRadius: 9.5,
  },
  lime_scooter: {
    kind: 'lime_scooter',
    label: 'LIME SCOOTER',
    actionVerb: 'RIDE LIME SCOOTER',
    topSpeed: 285,
    sprintSpeed: 340,
    accel: 10.5,
    silent: true,
    fitsBollards: true,
    collisionRadius: 9.0,
  },
  delivery_moped: {
    kind: 'delivery_moped',
    label: 'DELIVERY MOPED',
    actionVerb: 'JACK DELIVERY MOPED',
    topSpeed: 345,
    sprintSpeed: 400,
    accel: 9.0,
    silent: false,
    fitsBollards: true,
    collisionRadius: 11.0,
  },
  surron: {
    kind: 'surron',
    label: 'SUR-RON',
    actionVerb: 'STEAL SUR-RON',
    topSpeed: 410,
    sprintSpeed: 470,
    accel: 12.0,
    silent: true,
    fitsBollards: true,
    collisionRadius: 10.0,
  },
};

export interface TflDockingRack {
  id: number;
  x: number;
  y: number;
  angle: number;
  slots: number;
  label: string;
}

export interface ParkedMicroVehicle {
  id: number;
  kind: MicroVehicleKind;
  x: number;
  y: number;
  angle: number;
  inUse: boolean;
  /** Optional thermal bag color for parked/jacked delivery mopeds */
  bagColor?: string;
  /** Optional dock rack id for TfL bikes */
  rackId?: number;
  /** Brief tarmac skid momentum when dropped/knocked over in a crash */
  vx?: number;
  vy?: number;
  spinVel?: number;
  /** Visible bike crash scrapes, bent bars & tipped-on-side state */
  smashDamage?: VehicleSmashDamage;
}

export interface StreetBikeRider {
  id: number;
  kind: 'tfl_bike' | 'lime_scooter';
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  speed: number;
  maxSpeed: number;
  fromNodeId: number;
  toNodeId: number;
  jacketColor: string;
  helmetColor: string;
  skinTone: string;
  laneWeavePhase: number;
  pedalPhase: number;
  stuckWatchdog: number;
  hitFlashTimer: number;
}

export interface FallenBikeRider {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  jacketColor: string;
  helmetColor: string;
  hasHelmet: boolean;
  bagColor?: string;
  timer: number;
  maxTimer: number;
  shoutText?: string;
}

export interface DeliveryMopedRider {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  speed: number;
  maxSpeed: number;
  fromNodeId: number;
  toNodeId: number;
  bagColor: string;
  bagLabel: 'UBER' | 'ROO' | 'EATS';
  helmetColor: string;
  bodyColor: string;
  laneWeavePhase: number;
  stuckWatchdog: number;
  hitFlashTimer: number;
  knockedOff: boolean;
}

export interface SurronRival {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  speed: number;
  hp: number;
  maxHp: number;
  weapon: 'machete' | 'pistol';
  aggro: boolean;
  attackCooldown: number;
  slashAnimTimer: number;
  muzzleFlashTimer: number;
  hitFlashTimer: number;
  patrolTargetX: number;
  patrolTargetY: number;
  orbitSign: number;
  stuckWatchdog: number;
  shoutCooldown: number;
  chatText?: string;
  chatTimer?: number;
}

export interface BusStopCommuter {
  offsetX: number;
  offsetY: number;
  jacketColor: string;
  skinTone: string;
  facingAngle: number;
  hasUmbrella: boolean;
}

export interface LondonBusStop {
  id: number;
  x: number;
  y: number;
  roadX: number;
  roadY: number;
  angle: number;
  stopCode: string;
  stopName: string;
  routes: string;
  nextMins: number;
  commuters: BusStopCommuter[];
  chatText?: string;
  chatTimer: number;
  chatCooldown: number;
  busPauseCooldown: number;
  pausedBusId: number | null;
  busPauseTimer: number;
}

export interface EstateHangoutCar {
  id: number;
  x: number;
  y: number;
  angle: number;
  bodyColor: string;
  roofColor: string;
  accentColor: string;
  length: number;
  width: number;
  collisionRadius: number;
  hazardsOn: boolean;
  stolen: boolean;
  vx?: number;
  vy?: number;
  angularVel?: number;
  hp?: number;
  maxHp?: number;
  hitFlashTimer?: number;
  smashDamage?: VehicleSmashDamage;
}

export interface EstateHangoutGroup {
  id: number;
  estateName: string;
  centerX: number;
  centerY: number;
  cars: EstateHangoutCar[];
  parkedSurronId: number | null;
  alerted: boolean;
}

export interface PoliceCyclist {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  speed: number;
  hp: number;
  maxHp: number;
  strobePhase: number;
  patrolTargetX: number;
  patrolTargetY: number;
  attackCooldown: number;
  hitFlashTimer: number;
  stuckWatchdog: number;
  shoutCooldown: number;
  pedalPhase: number;
  pulloutCooldown: number;
}

export interface DoorPulloutAnim {
  timer: number;
  maxTimer: number;
  carX: number;
  carY: number;
  carAngle: number;
  doorSide: -1 | 1;
  attackerKind: 'road_rage' | 'rival' | 'police';
  label: string;
}

export interface MicroMobilityStepCallbacks {
  onDamageDevonOnFoot: (amount: number, source: 'rival' | 'police') => void;
  onDamageDevonCar: (amount: number, impactStrength: number) => void;
  onFireEnemyBullet: (
    x: number,
    y: number,
    angle: number,
    range: number,
    damage: number,
    carDamage: number,
    color: string,
    source: 'rival' | 'police'
  ) => void;
  onSpawnParticles: (
    x: number,
    y: number,
    count: number,
    color: string,
    minSpeed: number,
    maxSpeed: number,
    minSize: number,
    maxSize: number,
    minLife: number,
    maxLife: number
  ) => void;
  onToast: (text: string, tone: 'cash' | 'heat' | 'spray' | 'info', duration?: number) => void;
  onPlayImpact: (intensity: number) => void;
  onPlaySlash: () => void;
  onPlayGunshot: () => void;
  onPlayBikeBell: () => void;
  onPinningTick: () => void;
  onTriggerDoorPullout: (
    attackerKind: 'road_rage' | 'rival' | 'police',
    attackerX: number,
    attackerY: number
  ) => boolean;
  onSpawnEstateHangoutCrew?: (
    groupId: number,
    estateName: string,
    centerX: number,
    centerY: number,
    memberSpots: Array<{ x: number; y: number; angle: number }>
  ) => void;
  onDespawnEstateHangoutCrew?: (groupId: number) => void;
}

export interface RideTargetCandidate {
  source: 'parked' | 'moped_rider';
  id: number;
  kind: MicroVehicleKind;
  x: number;
  y: number;
  angle: number;
  dist: number;
  label: string;
  bagColor?: string;
}

const DELIVERY_BAG_THEMES: Array<{ color: string; label: 'UBER' | 'ROO' | 'EATS'; body: string }> = [
  { color: '#10b981', label: 'UBER', body: '#1f2937' },
  { color: '#06b6d4', label: 'ROO', body: '#0f172a' },
  { color: '#18181b', label: 'EATS', body: '#374151' },
  { color: '#22c55e', label: 'UBER', body: '#111827' },
];

const SURRON_ESTATE_PATROL_ZONES: Array<{ x: number; y: number; name: string }> = [
  { x: 15200, y: 5200, name: 'Crow Heath Towers' },
  { x: 18600, y: 9200, name: 'Blackthorn Estate' },
  { x: 5800, y: 4800, name: 'Ashfield Estate' },
  { x: 3800, y: 11200, name: 'Moorland Walk-Ups' },
  { x: 12100, y: 12220, name: 'Crow Heath High Street' },
  { x: 11800, y: 7650, name: 'Viaduct Arches' },
];

const ESTATE_HANGOUT_COURTS: Array<{
  x: number;
  y: number;
  estateName: string;
  carLayout: Array<{ dx: number; dy: number; angle: number; body: string; accent: string }>;
}> = [
  {
    x: 15240,
    y: 5260,
    estateName: 'Crow Heath Towers',
    carLayout: [
      { dx: -52, dy: -28, angle: 0.08, body: '#111318', accent: '#ef4444' },
      { dx: 54, dy: -24, angle: Math.PI - 0.12, body: '#1e293b', accent: '#f59e0b' },
    ],
  },
  {
    x: 18540,
    y: 9260,
    estateName: 'Blackthorn Estate',
    carLayout: [
      { dx: -50, dy: -26, angle: 0.15, body: '#0f172a', accent: '#dc2626' },
      { dx: 52, dy: 28, angle: Math.PI + 0.06, body: '#27272a', accent: '#38bdf8' },
    ],
  },
  {
    x: 5540,
    y: 4260,
    estateName: 'Ashfield Brick Estate',
    carLayout: [
      { dx: -48, dy: -24, angle: -0.05, body: '#18181b', accent: '#eab308' },
      { dx: 54, dy: -20, angle: Math.PI, body: '#334155', accent: '#ef4444' },
    ],
  },
  {
    x: 3540,
    y: 11260,
    estateName: 'Moorland Walk-Ups',
    carLayout: [
      { dx: -50, dy: 26, angle: 0.05, body: '#111827', accent: '#f97316' },
    ],
  },
  {
    x: 13480,
    y: 11520,
    estateName: 'Cedar Close',
    carLayout: [
      { dx: -46, dy: -22, angle: 0.1, body: '#18181b', accent: '#ef4444' },
      { dx: 48, dy: -22, angle: Math.PI - 0.08, body: '#1f2937', accent: '#22c55e' },
    ],
  },
  {
    x: 13440,
    y: 14560,
    estateName: 'Crow Heath Estate',
    carLayout: [
      { dx: -48, dy: 24, angle: 0.02, body: '#09090b', accent: '#f59e0b' },
    ],
  },
];

export const RIVAL_TURF_WARN_LINES: readonly string[] = [
  'Wrong postcode fam, turn around now!',
  'You got bare nerve stepping on Blackthorn!',
  "Oi! Ain't that Devon from Crow Heath?!",
  'Yo, wrong block bruv — bounce right now!',
  'What ends you from?! Back out!',
  "He's on our strip! Get onto him!",
  'Man came to the wrong estate today!',
  'Oi lads, look who crept onto B-Block!',
  'You lost or something bruv?! Step off!',
  'Drez said tax anyone from Crow Heath!',
  'Not a single yard past them bollards, fam!',
  'Run what you got right now or get chinged!',
  'Check his pockets — man looks shook!',
  'Big mistake walking down this walkway blud!',
];

export const RIVAL_COMBAT_LINES: readonly string[] = [
  "Drop your guard and you're finished!",
  'Watch that blade work, fam!',
  "Keep swinging, he's getting tired!",
  "Man's swinging fresh air! Come closer!",
  'Hold that steel bruv!',
  "You can't parry both of us!",
  "Thought you had hands?! Show me then!",
  'Step in again and get poked up!',
  'B-Block run the steel round here!',
  "Your guard's slipping, Devon!",
  'Wait till Drez hears we boxed you up!',
  "That little blade ain't saving you!",
  'Swing again and see what happens!',
  "Man's puffing already! Press him lads!",
  'Keep him off balance — slice low!',
  'Ain’t no gym boxing on these blocks!',
];

export const RIVAL_CHASE_LINES: readonly string[] = [
  "Don't run now, hold that!",
  'Cut him off through the estate!',
  'Where you sprinting to fam?! Come back!',
  'Box him in by the bin sheds!',
  'Jump the wall, cut across the arches!',
  "He's heading for High Street — rush him!",
  'Keep up lads, his legs are gone!',
  "Don't let him reach a whip!",
  'Caught him slipping — chase him down!',
  'No hiding under the viaduct today!',
  'Spin the corner! Trap him in the alley!',
  'Shout the mandem on the Sur-Rons!',
];

export const RIVAL_LOW_HP_LINES: readonly string[] = [
  'Allow it bro, chill!',
  'Rah, man actually caught me—back up!',
  'Yo, lads! Help me out over here!',
  "I'm leaking bro — cover me!",
  'Easy! Easy! Put the rambo down!',
  'Nah man’s moving mad today—fall back!',
  'Someone rush him before he drops me!',
  'My shoulder’s done—hold him off!',
  "B-Block backup! He's pressing me!",
  "Alright fam, chill out—I'm cooked!",
];

export const ALL_RIVAL_DIALOGUE_LINES: readonly string[] = [
  ...RIVAL_TURF_WARN_LINES,
  ...RIVAL_COMBAT_LINES,
  ...RIVAL_CHASE_LINES,
  ...RIVAL_LOW_HP_LINES,
];

export const RIVAL_SPOT_LINES: readonly string[] = [
  ...RIVAL_TURF_WARN_LINES,
  ...RIVAL_COMBAT_LINES.slice(0, 6),
];

export const SURRON_SPOT_LINES: readonly string[] = [
  "Skrrt! Look who's on the strip!",
  'B-Block on the Sur-Ron! Run him down!',
  "Don't even try run on foot!",
  'Caught him lacking! Spin back!',
  'Yo, its Devon! Cut him off!',
  'B-Block coming through! Rush him!',
];

export const HANGOUT_CHILL_LINES: readonly string[] = [
  'Pass the lighter bro',
  "New Sur-Ron's rapid still",
  'Feds were down High Street earlier',
  "Who's got the wing box?",
  "Don't block the residents bay",
  "Rain's proper dead today man",
  'Seen the new whip on Whipz?',
  "Stay sharp, estate's hot tonight",
  "Man's phone is on 3% again",
  "Swear that's an unmarked Astra",
];

export const HANGOUT_ALERT_LINES: readonly string[] = [
  "Oi lads! Devon's right there!",
  'Leave the whips, rush him!',
  'Yo boys, look who crept on the estate!',
  'Get off our block! All of us on him!',
  "He's solo! Box him in!",
  'Mandem up! Get him now!',
];

export const POLICE_PATROL_STOP_LINES: readonly string[] = [
  'Afternoon mate, Met Police — quick word',
  'Keep your hands out of your pockets',
  'Section 1 search, stand still for me',
  'Hold on there — PACE Section 1 stop and search',
  'You match a description from High Street, mate',
  'Body-worn video is recording — stay calm',
  'Anything sharp on you I should know about?',
  'Step back from the kerb and show your hands',
  'Just routine patrols on the estate tonight',
  'Give me two minutes and you can be on your way',
  'Where you heading in such a rush, son?',
  'Stop right there — Metropolitan Police',
  'Keep your hoodie down so I can see you clearly',
  'Wait there mate, running a quick check on radio',
  'No sudden moves — this will only take a second',
];

export const POLICE_PURSUIT_LINES: readonly string[] = [
  'Control, suspect making off on foot!',
  'Met Police! Drop the blade immediately!',
  'Box him in at the roundabout!',
  'Stand still — Taser deployed! Taser, Taser!',
  'Control, requesting urgent backup on Crow Heath!',
  'Suspect heading south past the viaduct arches!',
  'Met Police! Stop running — you are surrounded!',
  'Drop the weapon on the pavement right now!',
  'Unit 4 cutting him off by the High Street!',
  'Foot chase in progress — male in dark tracksuit!',
  'Armed response alerted — get on the ground!',
  'Stay back! Clear the pavement! Police pursuit!',
  'Control, suspect sighted ducking through the estate!',
  'Put your hands in the air and step away!',
  'Do not make me deploy the Taser, stop now!',
  'He is heading for a vehicle — block the lane!',
  'Met Police! Halt! Nowhere left to run!',
];

export const POLICE_ARREST_LINES: readonly string[] = [
  "You're under arrest, hands behind your back",
  'Watch your head getting in the van',
  'You do not have to say anything — caution given',
  'Cuffs are on — straight to Crow Heath Custody',
  'Blade recovered! Take him to the custody suite!',
  'Control, one in custody — en route to the nick',
  'Stop resisting or we add obstructing police',
  'Book him into Cell 2 with the Custody Sergeant',
  'Possession of an offensive weapon — you are nicked',
  'Into the cage mate, mind the step',
  'All pockets emptied at the booking desk',
  'Custody suite advised — prisoner arriving now',
];

export const ALL_POLICE_DIALOGUE_LINES: readonly string[] = [
  ...POLICE_PATROL_STOP_LINES,
  ...POLICE_PURSUIT_LINES,
  ...POLICE_ARREST_LINES,
];

export const POLICE_SPOT_LINES: readonly string[] = [
  ...POLICE_PURSUIT_LINES,
];

export const BUS_STOP_WAIT_LINES: readonly string[] = [
  "Where's the 176 man...",
  '14 mins late again, typical TfL',
  'Watch two come at once now',
  'Driver better not sail past',
  'Always raining at this stop',
  'Countdown board been stuck on 2m',
];

export type EnemyDialogueCategory =
  | 'rival'
  | 'rival_turf'
  | 'rival_combat'
  | 'rival_chase'
  | 'rival_low_hp'
  | 'surron'
  | 'hangout_chill'
  | 'hangout_alert'
  | 'police'
  | 'police_stop'
  | 'police_pursuit'
  | 'police_arrest';

export function pickEnemySpotLine(
  category: EnemyDialogueCategory,
  seed: number
): string {
  const pool =
    category === 'rival_turf'
      ? RIVAL_TURF_WARN_LINES
      : category === 'rival_combat'
      ? RIVAL_COMBAT_LINES
      : category === 'rival_chase'
      ? RIVAL_CHASE_LINES
      : category === 'rival_low_hp'
      ? RIVAL_LOW_HP_LINES
      : category === 'surron'
      ? SURRON_SPOT_LINES
      : category === 'hangout_chill'
      ? HANGOUT_CHILL_LINES
      : category === 'hangout_alert'
      ? HANGOUT_ALERT_LINES
      : category === 'police_stop'
      ? POLICE_PATROL_STOP_LINES
      : category === 'police_pursuit' || category === 'police'
      ? POLICE_PURSUIT_LINES
      : category === 'police_arrest'
      ? POLICE_ARREST_LINES
      : RIVAL_SPOT_LINES;
  return pool[Math.abs(Math.floor(seed)) % pool.length];
}

export const PULLOUT_LINES: Record<'road_rage' | 'rival' | 'police', readonly string[]> = {
  road_rage: [
    'Get out the whip! Look what you done!',
    'Oi! Out the car right now mate!',
    'Come out the motor bruv, you blind?!',
  ],
  rival: [
    'Get out the whip bruv!',
    'Step out the car right now!',
    'Out the whip — run the keys!',
  ],
  police: [
    'Out of the car now! Met Police!',
    'Step out of the vehicle immediately!',
    'Out of the car now! Hands up!',
  ],
};

function drawMiniSpeechTag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  accent: string
): void {
  ctx.save();
  ctx.font = '800 9px ui-monospace, Menlo, monospace';
  const w = Math.max(54, ctx.measureText(text).width + 12);
  ctx.fillStyle = 'rgba(10, 14, 22, 0.86)';
  ctx.beginPath();
  ctx.roundRect(x - w * 0.5, y - 9, w, 17, 4);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - 0.2);
  ctx.restore();
}

export class MicroMobilityManager {
  public tflRacks: TflDockingRack[] = [];
  public parkedVehicles: ParkedMicroVehicle[] = [];
  public deliveryRiders: DeliveryMopedRider[] = [];
  public streetBikeRiders: StreetBikeRider[] = [];
  public fallenRiders: FallenBikeRider[] = [];
  public surronRivals: SurronRival[] = [];
  public policeCyclists: PoliceCyclist[] = [];
  public busStops: LondonBusStop[] = [];
  public activeHangout: EstateHangoutGroup | null = null;
  public doorPulloutAnim: DoorPulloutAnim | null = null;

  public activeRide: {
    id: number;
    kind: MicroVehicleKind;
    bagColor?: string;
  } | null = null;

  private nextId = 1000;
  private spawnTick = 0;
  private surronSpawnCooldown = 32;
  private hangoutSpawnCooldown = 38;

  constructor(map?: MapData) {
    if (map) {
      this.reset(map);
    }
  }

  public reset(map: MapData): void {
    this.tflRacks = [];
    this.parkedVehicles = [];
    this.deliveryRiders = [];
    this.streetBikeRiders = [];
    this.fallenRiders = [];
    this.surronRivals = [];
    this.policeCyclists = [];
    this.busStops = [];
    this.activeHangout = null;
    this.doorPulloutAnim = null;
    this.activeRide = null;
    this.nextId = 1000;
    this.spawnTick = 0;
    this.surronSpawnCooldown = 32;
    this.hangoutSpawnCooldown = 38;

    // 0. Authentic South London TfL Bus Stops along major bus routes (High St, Hospital, Sainsburies & Estates)
    this.initLondonBusStops(map);

    // 1. Red TfL Santander Cycle Docking Racks outside High Street junctions, Sainsburies, Hospital & Estates
    const rackDefs: Array<{ x: number; y: number; angle: number; label: string }> = [
      { x: 11880, y: 12214, angle: 0, label: 'CROW HEATH HIGH ST' },
      { x: 12560, y: 12214, angle: 0, label: 'CENTRAL ROUNDABOUT' },
      { x: 13840, y: 12214, angle: 0, label: 'HIGH ROAD EAST' },
      { x: 10240, y: 12214, angle: 0, label: 'HIGH ROAD WEST' },
      { x: 15240, y: 5214, angle: 0, label: 'CROW HEATH TOWERS' },
      { x: 18240, y: 9214, angle: 0, label: 'BLACKTHORN ESTATE' },
      { x: 5240, y: 4214, angle: 0, label: 'ASHFIELD ESTATE' },
      { x: 3240, y: 11214, angle: 0, label: 'MOORLAND ESTATE' },
      { x: map.supermarket.entryX - 90, y: map.supermarket.entryY + 34, angle: 0, label: 'SAINSBURIES' },
      { x: map.hospital.doorX + 75, y: map.hospital.doorY + 26, angle: 0, label: 'CROW HEATH HOSPITAL' },
      { x: map.safeHouse.doorX + 64, y: map.safeHouse.doorY + 14, angle: 0, label: 'ESTATE SQUARE' },
    ];

    for (let i = 0; i < rackDefs.length; i++) {
      const rd = rackDefs[i];
      const rackId = i + 1;
      const slots = 4;
      this.tflRacks.push({
        id: rackId,
        x: rd.x,
        y: rd.y,
        angle: rd.angle,
        slots,
        label: rd.label,
      });
      // Populate 3 docked red TfL Santander bikes per rack
      for (let s = 0; s < 3; s++) {
        this.parkedVehicles.push({
          id: this.nextId++,
          kind: 'tfl_bike',
          x: rd.x - 24 + s * 22,
          y: rd.y,
          angle: rd.angle - Math.PI * 0.5,
          inUse: false,
          rackId,
        });
      }
    }

    // 2. Green-and-White Lime E-Scooters parked along High Street pavements & estate corners
    const limeCoords: Array<[number, number, number]> = [
      [12020, 12212, 0.25],
      [12046, 12215, 0.1],
      [11520, 12212, -0.2],
      [12780, 12212, 0.15],
      [13320, 12212, -0.15],
      [14420, 12212, 0.3],
      [10820, 12212, -0.1],
      [12215, 11420, 1.4],
      [12215, 12840, -1.3],
      [15420, 5212, 0.2],
      [18420, 9212, -0.2],
      [5420, 4212, 0.15],
      [3420, 11212, -0.25],
      [map.safeHouse.doorX - 48, map.safeHouse.doorY + 12, 0.2],
      [map.supermarket.entryX + 75, map.supermarket.entryY + 26, -0.18],
    ];
    for (const [lx, ly, lang] of limeCoords) {
      this.parkedVehicles.push({
        id: this.nextId++,
        kind: 'lime_scooter',
        x: lx,
        y: ly,
        angle: lang,
        inUse: false,
      });
    }

    // 3. Initial ambient 125cc food-delivery moped riders filtering through London traffic
    this.spawnInitialDeliveryRiders(map, 14);

    // 4. Active South London street cyclists (TfL Bikes) & Lime e-scooter commuters riding on the roads!
    this.spawnInitialStreetBikeRiders(map, 12);

    // Police cyclists intentionally disabled (removed per gameplay tuning)
    this.policeCyclists = [];
  }

  private initLondonBusStops(map: MapData): void {
    const jackets = ['#1e293b', '#334155', '#7f1d1d', '#14532d', '#1e3a8a', '#4c1d95', '#3f3f46'];
    const skins = ['#6b3e1f', '#8d5524', '#c68642', '#e0ac69', '#f1c27d'];
    // High Street (row 12: y=12000..12196), Row 8 (y=8000..8136), Row 16 (y=16000..16136), Col 12 (x=12000..12196)
    const rawStops: Array<{
      x: number;
      y: number;
      roadX: number;
      roadY: number;
      angle: number;
      code: string;
      name: string;
      routes: string;
    }> = [
      // Crow Heath High Street (both directions!)
      { x: 11440, y: 11986, roadX: 11440, roadY: 12034, angle: 0, code: 'A', name: 'Crow Heath High St', routes: '176 · 185 · 363' },
      { x: 11720, y: 12212, roadX: 11720, roadY: 12162, angle: Math.PI, code: 'B', name: 'Crow Heath High St', routes: '176 · 185 · P4' },
      { x: 12560, y: 11986, roadX: 12560, roadY: 12034, angle: 0, code: 'C', name: 'Whipz / High St', routes: '176 · 363 · 450' },
      { x: 12860, y: 12212, roadX: 12860, roadY: 12162, angle: Math.PI, code: 'D', name: 'Crow Heath Parade', routes: '176 · 185 · N176' },
      { x: 13580, y: 11986, roadX: 13580, roadY: 12034, angle: 0, code: 'E', name: 'Cedar Close', routes: '176 · 185 · 363' },
      { x: 14460, y: 12212, roadX: 14460, roadY: 12162, angle: Math.PI, code: 'F', name: 'Crow Heath Hospital', routes: '176 · 185 · P4' },
      { x: 15540, y: 11986, roadX: 15540, roadY: 12034, angle: 0, code: 'G', name: 'Sainsburies Superstore', routes: '176 · 363 · 450' },
      { x: 16560, y: 12212, roadX: 16560, roadY: 12162, angle: Math.PI, code: 'H', name: 'East Market', routes: '176 · 450' },
      { x: 10440, y: 12212, roadX: 10440, roadY: 12162, angle: Math.PI, code: 'J', name: 'West High Street', routes: '185 · 363' },
      { x: 9440, y: 11986, roadX: 9440, roadY: 12034, angle: 0, code: 'K', name: 'Moorland Junction', routes: '185 · P4' },
      // North-South Central Spine (Col 12)
      { x: 11984, y: 10520, roadX: 12034, roadY: 10520, angle: -Math.PI * 0.5, code: 'L', name: 'Viaduct South', routes: '185 · 363' },
      { x: 12212, y: 13520, roadX: 12162, roadY: 13520, angle: Math.PI * 0.5, code: 'M', name: 'Crow Heath Estate', routes: '176 · P4' },
      { x: 11984, y: 14560, roadX: 12034, roadY: 14560, angle: -Math.PI * 0.5, code: 'N', name: 'Heron House', routes: '176 · P4' },
      // Estate Bus Routes (Row 8 & Row 16)
      { x: 15460, y: 7984, roadX: 15460, roadY: 8032, angle: 0, code: 'P', name: 'Crow Heath Towers', routes: '363 · 450' },
      { x: 18460, y: 8152, roadX: 18460, roadY: 8104, angle: Math.PI, code: 'Q', name: 'Blackthorn Estate', routes: '363 · 450' },
      { x: 5540, y: 7984, roadX: 5540, roadY: 8032, angle: 0, code: 'R', name: 'Ashfield Estate', routes: '185 · P4' },
      { x: 12540, y: 16152, roadX: 12540, roadY: 16104, angle: Math.PI, code: 'S', name: 'Southgate Road', routes: '176 · N176' },
      { x: 8540, y: 15984, roadX: 8540, roadY: 16032, angle: 0, code: 'T', name: 'Ironworks Yard', routes: 'P4 · 450' },
    ];

    for (let i = 0; i < rawStops.length; i++) {
      const s = rawStops[i];
      let sx = s.x;
      let sy = s.y;
      if (!isPointClearOfBuildings(sx, sy, 14, map)) {
        // Nudge cleanly along the kerb toward the roadway edge if a building façade is close
        sx = sx + (s.roadX - sx) * 0.28;
        sy = sy + (s.roadY - sy) * 0.28;
      }
      const commuterCount = 1 + (i % 3);
      const commuters: BusStopCommuter[] = [];
      for (let c = 0; c < commuterCount; c++) {
        commuters.push({
          offsetX: -16 + c * 15,
          offsetY: 2 + (c % 2) * 3,
          jacketColor: jackets[(i * 3 + c) % jackets.length],
          skinTone: skins[(i + c * 2) % skins.length],
          facingAngle: Math.PI * 0.5 + (c - 1) * 0.15,
          hasUmbrella: (i + c) % 4 === 0,
        });
      }
      this.busStops.push({
        id: this.nextId++,
        x: sx,
        y: sy,
        roadX: s.roadX,
        roadY: s.roadY,
        angle: s.angle,
        stopCode: s.code,
        stopName: s.name,
        routes: s.routes,
        nextMins: 1 + ((i * 3) % 8),
        commuters,
        chatText: undefined,
        chatTimer: 0,
        chatCooldown: 4 + (i % 6) * 2,
        busPauseCooldown: 0,
        pausedBusId: null,
        busPauseTimer: 0,
      });
    }
  }

  /**
   * Finds a nearby parked Estate Hangout Car that Devon can hijack on foot!
   */
  public findNearestHangoutCar(
    devonX: number,
    devonY: number,
    maxDist = 88
  ): EstateHangoutCar | null {
    if (!this.activeHangout) return null;
    let best: EstateHangoutCar | null = null;
    let bestDist = maxDist;
    for (let i = 0; i < this.activeHangout.cars.length; i++) {
      const car = this.activeHangout.cars[i];
      if (car.stolen) continue;
      const d = Math.hypot(car.x - devonX, car.y - devonY);
      if (d < bestDist) {
        bestDist = d;
        best = car;
      }
    }
    return best;
  }

  public stealHangoutCar(carId: number): EstateHangoutCar | null {
    if (!this.activeHangout) return null;
    const car = this.activeHangout.cars.find((c) => c.id === carId && !c.stolen);
    if (!car) return null;
    car.stolen = true;
    return car;
  }

  /**
   * Advances handbrake resting friction for any jolted Estate Hangout parked cars.
   */
  public stepHangoutCarPhysics(
    dt: number,
    map: MapData,
    viaductPiers: Array<{ x: number; y: number; w: number; h: number }>
  ): void {
    if (!this.activeHangout) return;
    for (let i = 0; i < this.activeHangout.cars.length; i++) {
      const car = this.activeHangout.cars[i];
      if (car.stolen) continue;
      stepRestingVehicleFriction(car, dt, map, viaductPiers);
    }
  }

  /**
   * Registers Estate Hangout parked cars & active AI moped/Sur-Ron riders into the
   * Unified Solid Vehicle Physics Pool so zero cars/bikes can ghost through each other.
   */
  public collectSolidVehicles(
    refX: number,
    refY: number,
    maxDist: number,
    out: SolidVehiclePoolEntry[]
  ): void {
    const maxDistSq = maxDist * maxDist;

    if (this.activeHangout) {
      const hangout = this.activeHangout;
      for (let i = 0; i < hangout.cars.length; i++) {
        const car = hangout.cars[i];
        if (car.stolen) continue;
        const dx = car.x - refX;
        const dy = car.y - refY;
        if (dx * dx + dy * dy > maxDistSq) continue;
        out.push({
          id: `hangout_car_${hangout.id}_${car.id}`,
          category: 'hangout',
          x: car.x,
          y: car.y,
          vx: car.vx ?? 0,
          vy: car.vy ?? 0,
          angle: car.angle,
          angularVel: car.angularVel ?? 0,
          length: car.length,
          width: car.width,
          mass: 1.38,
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
            if (impact.intensity < 0.06) return;
            const maxHp = car.maxHp ?? 110;
            car.maxHp = maxHp;
            car.hp = Math.max(0, (car.hp ?? maxHp) - Math.max(damageTaken, Math.round(impact.intensity * 26)));
            car.hitFlashTimer = 0.24;
            car.hazardsOn = true;
            car.smashDamage = applyDirectionalSmashDamage(
              car.smashDamage,
              car.angle,
              impact.contactX - car.x,
              impact.contactY - car.y,
              Math.max(0.22, impact.intensity),
              { isBike: false, length: car.length, width: car.width }
            ).damage;
            hangout.alerted = true;
          },
        });
      }
    }

    // Active AI delivery mopeds (solid against parked/event/landmark cars)
    for (let i = 0; i < this.deliveryRiders.length; i++) {
      const r = this.deliveryRiders[i];
      const dx = r.x - refX;
      const dy = r.y - refY;
      if (dx * dx + dy * dy > maxDistSq) continue;
      out.push({
        id: `micro_delivery_${r.id}`,
        category: 'micromobility',
        x: r.x,
        y: r.y,
        vx: Math.cos(r.angle) * r.speed,
        vy: Math.sin(r.angle) * r.speed,
        angle: r.angle,
        angularVel: 0,
        length: 30,
        width: 14,
        mass: 0.32,
        stationary: false,
        skipPairWith: ['player', 'traffic', 'police', 'rival', 'ambulance', 'micromobility'],
        writeBack: (nx, ny, nvx, nvy, nAngle) => {
          r.x = nx;
          r.y = ny;
          r.angle = nAngle;
          r.speed = Math.hypot(nvx, nvy) * 0.55;
        },
      });
    }

    // Active AI street bike & Sur-Ron riders
    for (let i = 0; i < this.streetBikeRiders.length; i++) {
      const r = this.streetBikeRiders[i];
      const dx = r.x - refX;
      const dy = r.y - refY;
      if (dx * dx + dy * dy > maxDistSq) continue;
      out.push({
        id: `micro_streetbike_${r.id}`,
        category: 'micromobility',
        x: r.x,
        y: r.y,
        vx: Math.cos(r.angle) * r.speed,
        vy: Math.sin(r.angle) * r.speed,
        angle: r.angle,
        angularVel: 0,
        length: 30,
        width: 14,
        mass: 0.34,
        stationary: false,
        skipPairWith: ['player', 'traffic', 'police', 'rival', 'ambulance', 'micromobility'],
        writeBack: (nx, ny, nvx, nvy, nAngle) => {
          r.x = nx;
          r.y = ny;
          r.angle = nAngle;
          r.speed = Math.hypot(nvx, nvy) * 0.55;
        },
      });
    }
  }

  /**
   * Spawns a rare B-Block Estate Hangout Group (3–4 rivals chilling around 1–2 parked cars & optional Sur-Ron).
   */
  public spawnRareEstateHangoutAt(
    map: MapData,
    spotIndex: number,
    cb: Pick<MicroMobilityStepCallbacks, 'onSpawnEstateHangoutCrew'>,
    forceSurron?: boolean
  ): EstateHangoutGroup | null {
    if (this.activeHangout) return null;
    const spot = ESTATE_HANGOUT_COURTS[Math.abs(spotIndex) % ESTATE_HANGOUT_COURTS.length];
    if (!spot) return null;

    // Find a guaranteed building-clear courtyard anchor near the estate spot (multi-ring search)
    let cx = spot.x;
    let cy = spot.y;
    if (!isPointClearOfBuildings(cx, cy, 42, map)) {
      let found = false;
      const radii = [75, 130, 190, 260, 340, 420];
      for (const radius of radii) {
        for (let step = 0; step < 16; step++) {
          const ang = (step / 16) * Math.PI * 2;
          const tx = spot.x + Math.cos(ang) * radius;
          const ty = spot.y + Math.sin(ang) * radius;
          if (isPointClearOfBuildings(tx, ty, 38, map)) {
            cx = tx;
            cy = ty;
            found = true;
            break;
          }
        }
        if (found) break;
      }
      if (!found) return null;
    }

    const groupId = this.nextId++;
    const cars: EstateHangoutCar[] = [];
    for (let i = 0; i < spot.carLayout.length; i++) {
      const cl = spot.carLayout[i];
      let carX = cx + cl.dx;
      let carY = cy + cl.dy;
      if (!isPointClearOfBuildings(carX, carY, 20, map)) {
        // Nudge car onto a nearby clear bay edge around the courtyard center
        let placed = false;
        for (let step = 0; step < 8; step++) {
          const ang = (step / 8) * Math.PI * 2 + i * 0.9;
          const tx = cx + Math.cos(ang) * 44;
          const ty = cy + Math.sin(ang) * 44;
          if (isPointClearOfBuildings(tx, ty, 18, map)) {
            carX = tx;
            carY = ty;
            placed = true;
            break;
          }
        }
        if (!placed) continue;
      }
      cars.push({
        id: this.nextId++,
        x: carX,
        y: carY,
        angle: cl.angle,
        bodyColor: cl.body,
        roofColor: '#1f2937',
        accentColor: cl.accent,
        length: 62,
        width: 34,
        collisionRadius: 19,
        hazardsOn: i === 0,
        stolen: false,
      });
    }

    // ~50% chance (or forced in test) to park a matte-black stealable Sur-Ron right next to the chilling crew!
    let parkedSurronId: number | null = null;
    const includeSurron = forceSurron !== undefined ? forceSurron : Math.random() < 0.5;
    if (includeSurron) {
      let sX = cx + 24;
      let sY = cy + 28;
      if (!isPointClearOfBuildings(sX, sY, 12, map)) {
        sX = cx;
        sY = cy + 22;
      }
      if (isPointClearOfBuildings(sX, sY, 10, map)) {
        parkedSurronId = this.nextId++;
        this.parkedVehicles.push({
          id: parkedSurronId,
          kind: 'surron',
          x: sX,
          y: sY,
          angle: 0.45,
          inUse: false,
        });
      }
    }

    const memberCount = 3 + (groupId % 2); // 3 or 4 chilling rivals
    const memberSpots: Array<{ x: number; y: number; angle: number }> = [];
    for (let m = 0; m < memberCount; m++) {
      const ringAng = (m / memberCount) * Math.PI * 2 + 0.3;
      const mx = cx + Math.cos(ringAng) * 24;
      const my = cy + Math.sin(ringAng) * 24;
      memberSpots.push({
        x: mx,
        y: my,
        angle: ringAng + Math.PI, // Facing inward toward each other while chilling!
      });
    }

    const group: EstateHangoutGroup = {
      id: groupId,
      estateName: spot.estateName,
      centerX: cx,
      centerY: cy,
      cars,
      parkedSurronId,
      alerted: false,
    };
    this.activeHangout = group;

    if (cb.onSpawnEstateHangoutCrew) {
      cb.onSpawnEstateHangoutCrew(groupId, spot.estateName, cx, cy, memberSpots);
    }
    return group;
  }

  public isRiding(): boolean {
    return this.activeRide !== null;
  }

  public getActiveRideSpec(): MicroVehicleSpec | null {
    return this.activeRide ? MICRO_VEHICLE_SPECS[this.activeRide.kind] : null;
  }

  public getActiveRideLabel(): string | null {
    return this.activeRide ? MICRO_VEHICLE_SPECS[this.activeRide.kind].label : null;
  }

  /**
   * Finds the closest rideable TfL bike, Lime scooter, parked/dropped Sur-Ron, or slow/nearby delivery moped.
   */
  public findNearestRideTarget(
    devonX: number,
    devonY: number
  ): RideTargetCandidate | null {
    let best: RideTargetCandidate | null = null;

    for (let i = 0; i < this.parkedVehicles.length; i++) {
      const pv = this.parkedVehicles[i];
      if (pv.inUse) continue;
      const d = Math.hypot(pv.x - devonX, pv.y - devonY);
      if (d <= MICRO_RIDE_MOUNT_RADIUS && (!best || d < best.dist)) {
        const spec = MICRO_VEHICLE_SPECS[pv.kind];
        best = {
          source: 'parked',
          id: pv.id,
          kind: pv.kind,
          x: pv.x,
          y: pv.y,
          angle: pv.angle,
          dist: d,
          label: spec.actionVerb,
          bagColor: pv.bagColor,
        };
      }
    }

    // Also allow jacking live ambient delivery moped riders when Devon gets close!
    for (let i = 0; i < this.deliveryRiders.length; i++) {
      const dr = this.deliveryRiders[i];
      if (dr.knockedOff) continue;
      const d = Math.hypot(dr.x - devonX, dr.y - devonY);
      if (d <= MICRO_RIDE_MOUNT_RADIUS + 18 && dr.speed <= 220 && (!best || d < best.dist)) {
        best = {
          source: 'moped_rider',
          id: dr.id,
          kind: 'delivery_moped',
          x: dr.x,
          y: dr.y,
          angle: dr.angle,
          dist: d,
          label: MICRO_VEHICLE_SPECS.delivery_moped.actionVerb,
          bagColor: dr.bagColor,
        };
      }
    }

    return best;
  }

  /**
   * Mounts a TfL bike, Lime scooter, stolen Sur-Ron, or jacks a live delivery moped rider!
   */
  public mountTarget(
    target: RideTargetCandidate
  ): { mounted: boolean; kind: MicroVehicleKind; x: number; y: number; angle: number; jackedRider: boolean } {
    if (target.source === 'parked') {
      const pv = this.parkedVehicles.find((p) => p.id === target.id && !p.inUse);
      if (!pv) {
        return { mounted: false, kind: target.kind, x: target.x, y: target.y, angle: target.angle, jackedRider: false };
      }
      pv.inUse = true;
      pv.vx = 0;
      pv.vy = 0;
      pv.spinVel = 0;
      if (pv.smashDamage) {
        pv.smashDamage.tippedOnSide = false;
      }
      this.activeRide = {
        id: pv.id,
        kind: pv.kind,
        bagColor: pv.bagColor,
      };
      return { mounted: true, kind: pv.kind, x: pv.x, y: pv.y, angle: pv.angle, jackedRider: false };
    }

    // Jack a live delivery moped rider off their 125cc scooter!
    const idx = this.deliveryRiders.findIndex((r) => r.id === target.id);
    if (idx < 0) {
      return { mounted: false, kind: 'delivery_moped', x: target.x, y: target.y, angle: target.angle, jackedRider: false };
    }
    const rider = this.deliveryRiders[idx];
    this.deliveryRiders.splice(idx, 1);

    const newId = this.nextId++;
    this.parkedVehicles.push({
      id: newId,
      kind: 'delivery_moped',
      x: rider.x,
      y: rider.y,
      angle: rider.angle,
      inUse: true,
      bagColor: rider.bagColor,
    });
    this.activeRide = {
      id: newId,
      kind: 'delivery_moped',
      bagColor: rider.bagColor,
    };
    speakLine('Oi! My delivery order! Give back my ped!', 'civilian', false);
    return {
      mounted: true,
      kind: 'delivery_moped',
      x: rider.x,
      y: rider.y,
      angle: rider.angle,
      jackedRider: true,
    };
  }

  public dismountActiveRide(px: number, py: number, angle: number): MicroVehicleKind | null {
    if (!this.activeRide) return null;
    const prevKind = this.activeRide.kind;
    const pv = this.parkedVehicles.find((p) => p.id === this.activeRide!.id);
    if (pv) {
      pv.inUse = false;
      pv.x = px;
      pv.y = py;
      pv.angle = angle;
      pv.vx = 0;
      pv.vy = 0;
      pv.spinVel = 0;
    }
    this.activeRide = null;
    return prevKind;
  }

  /**
   * Ejects Devon's active two-wheeler onto its side on the tarmac with visible smash damage & skid momentum.
   */
  public crashEjectActiveRide(
    px: number,
    py: number,
    angle: number,
    skidVx: number,
    skidVy: number,
    tipDir: -1 | 1,
    impactStrength: number,
    contactRelX: number,
    contactRelY: number
  ): MicroVehicleKind | null {
    if (!this.activeRide) return null;
    const prevKind = this.activeRide.kind;
    const pv = this.parkedVehicles.find((p) => p.id === this.activeRide!.id);
    if (pv) {
      pv.inUse = false;
      pv.x = px;
      pv.y = py;
      pv.angle = angle;
      pv.vx = skidVx;
      pv.vy = skidVy;
      pv.spinVel = tipDir * (4.2 + Math.min(3.2, impactStrength * 3.5));
      const res = applyDirectionalSmashDamage(
        pv.smashDamage,
        angle,
        contactRelX,
        contactRelY,
        Math.max(0.32, impactStrength),
        { isBike: true, length: 28, width: 12 }
      );
      res.damage.tippedOnSide = true;
      res.damage.tippedSideDir = tipDir;
      pv.smashDamage = res.damage;
    }
    this.activeRide = null;
    return prevKind;
  }

  /**
   * Triggers the visual GTA-style door-yank animation when an enemy, road-rage ped, or officer pulls Devon out.
   */
  public startDoorPulloutAnim(
    carX: number,
    carY: number,
    carAngle: number,
    attackerKind: 'road_rage' | 'rival' | 'police',
    doorSide: -1 | 1 = -1
  ): void {
    const label =
      attackerKind === 'police'
        ? 'MET DOOR YANK!'
        : attackerKind === 'rival'
        ? 'B-BLOCK CARJACK!'
        : 'ROAD RAGE PULL-OUT!';
    this.doorPulloutAnim = {
      timer: DOOR_PULLOUT_STUMBLE_SECONDS,
      maxTimer: DOOR_PULLOUT_STUMBLE_SECONDS,
      carX,
      carY,
      carAngle,
      doorSide,
      attackerKind,
      label,
    };
  }

  /**
   * Applies player melee/gunshot damage to nearby Sur-Ron rivals or Met Police cyclists.
   * Knocking off a B-Block Sur-Ron rider drops their black Sur-Ron on the tarmac so Devon can steal it!
   */
  public handlePlayerAttack(
    attackX: number,
    attackY: number,
    radius: number,
    damage: number,
    knockbackX: number,
    knockbackY: number,
    cb: Pick<MicroMobilityStepCallbacks, 'onSpawnParticles' | 'onToast' | 'onPlayImpact'>
  ): { hitSurron: boolean; droppedSurron: boolean; hitPoliceCyclist: boolean } {
    let hitSurron = false;
    let droppedSurron = false;
    let hitPoliceCyclist = false;

    for (let i = this.surronRivals.length - 1; i >= 0; i--) {
      const sr = this.surronRivals[i];
      if (Math.hypot(sr.x - attackX, sr.y - attackY) <= radius + 16) {
        hitSurron = true;
        sr.hp -= damage;
        sr.hitFlashTimer = 0.14;
        sr.aggro = true;
        sr.vx += knockbackX * 0.6;
        sr.vy += knockbackY * 0.6;
        cb.onSpawnParticles(sr.x, sr.y, 10, '#f97316', 45, 170, 2, 4.5, 0.16, 0.38);
        cb.onPlayImpact(0.45);
        if (sr.hp <= 0) {
          this.knockOffSurronRider(i, cb);
          droppedSurron = true;
        }
      }
    }

    for (let i = this.policeCyclists.length - 1; i >= 0; i--) {
      const pc = this.policeCyclists[i];
      if (Math.hypot(pc.x - attackX, pc.y - attackY) <= radius + 15) {
        hitPoliceCyclist = true;
        pc.hp -= damage;
        pc.hitFlashTimer = 0.14;
        pc.vx += knockbackX * 0.55;
        pc.vy += knockbackY * 0.55;
        cb.onSpawnParticles(pc.x, pc.y, 9, '#38bdf8', 45, 165, 2, 4.5, 0.16, 0.36);
        cb.onPlayImpact(0.45);
        if (pc.hp <= 0) {
          this.policeCyclists.splice(i, 1);
          cb.onToast('KNOCKED MET CYCLIST OFF BIKE!', 'heat', 2.0);
        }
      }
    }

    // Also allow knocking off ambient delivery moped riders so their moped drops ready to ride
    for (let i = this.deliveryRiders.length - 1; i >= 0; i--) {
      const dr = this.deliveryRiders[i];
      if (Math.hypot(dr.x - attackX, dr.y - attackY) <= radius + 15) {
        this.dropDeliveryMopedFromRider(i, cb);
      }
    }

    return { hitSurron, droppedSurron, hitPoliceCyclist };
  }

  private knockOffSurronRider(
    idx: number,
    cb: Pick<MicroMobilityStepCallbacks, 'onSpawnParticles' | 'onToast' | 'onPlayImpact'>,
    pushNx = 1,
    pushNy = 0,
    closingSpeed = 165
  ): void {
    const sr = this.surronRivals[idx];
    if (!sr) return;
    this.surronRivals.splice(idx, 1);
    const fall = evaluateBikeCrashFallOff({
      bikeSpeedPx: sr.speed,
      closingSpeedPx: Math.max(closingSpeed, 120),
      isStruckByCar: true,
      riderAngle: sr.angle,
      riderVx: sr.vx,
      riderVy: sr.vy,
      pushNormalX: pushNx,
      pushNormalY: pushNy,
    });
    const dmg = applyDirectionalSmashDamage(undefined, sr.angle, -pushNx * 10, -pushNy * 10, 0.55, {
      isBike: true,
    }).damage;
    dmg.tippedOnSide = true;
    dmg.tippedSideDir = fall.bikeTipDir;

    // Drop a stealable matte-black Sur-Ron skidding on its side right where the rider fell!
    this.parkedVehicles.push({
      id: this.nextId++,
      kind: 'surron',
      x: sr.x,
      y: sr.y,
      angle: sr.angle,
      inUse: false,
      vx: fall.bikeSkidVx,
      vy: fall.bikeSkidVy,
      spinVel: fall.bikeTipDir * 4.6,
      smashDamage: dmg,
    });
    this.fallenRiders.push({
      id: this.nextId++,
      x: sr.x + pushNx * 6,
      y: sr.y + pushNy * 6,
      vx: fall.launchVx,
      vy: fall.launchVy,
      angle: Math.atan2(fall.launchVy, fall.launchVx),
      jacketColor: '#09090b',
      helmetColor: '#111827',
      hasHelmet: true,
      timer: 9.5,
      maxTimer: 9.5,
      shoutText: 'ARGH! MY SUR-RON!',
    });
    cb.onSpawnParticles(sr.x, sr.y, 16, '#facc15', 55, 200, 2.5, 5.5, 0.18, 0.48);
    cb.onToast('KNOCKED B-BLOCK OFF SUR-RON! TAP ENTER / RIDE TO STEAL IT', 'cash', 3.0);
  }

  private dropDeliveryMopedFromRider(
    idx: number,
    cb: Pick<MicroMobilityStepCallbacks, 'onSpawnParticles' | 'onToast' | 'onPlayImpact'>,
    pushNx = 1,
    pushNy = 0,
    closingSpeed = 155,
    notifyPlayer = true
  ): void {
    const dr = this.deliveryRiders[idx];
    if (!dr) return;
    this.deliveryRiders.splice(idx, 1);
    const fall = evaluateBikeCrashFallOff({
      bikeSpeedPx: dr.speed,
      closingSpeedPx: Math.max(closingSpeed, 115),
      isStruckByCar: true,
      riderAngle: dr.angle,
      riderVx: dr.vx,
      riderVy: dr.vy,
      pushNormalX: pushNx,
      pushNormalY: pushNy,
    });
    const dmg = applyDirectionalSmashDamage(undefined, dr.angle, -pushNx * 10, -pushNy * 10, 0.5, {
      isBike: true,
    }).damage;
    dmg.tippedOnSide = true;
    dmg.tippedSideDir = fall.bikeTipDir;

    this.parkedVehicles.push({
      id: this.nextId++,
      kind: 'delivery_moped',
      x: dr.x,
      y: dr.y,
      angle: dr.angle,
      inUse: false,
      bagColor: dr.bagColor,
      vx: fall.bikeSkidVx,
      vy: fall.bikeSkidVy,
      spinVel: fall.bikeTipDir * 4.2,
      smashDamage: dmg,
    });
    this.fallenRiders.push({
      id: this.nextId++,
      x: dr.x + pushNx * 6,
      y: dr.y + pushNy * 6,
      vx: fall.launchVx,
      vy: fall.launchVy,
      angle: Math.atan2(fall.launchVy, fall.launchVx),
      jacketColor: dr.bodyColor,
      helmetColor: dr.helmetColor,
      hasHelmet: true,
      bagColor: dr.bagColor,
      timer: 9.5,
      maxTimer: 9.5,
      shoutText: 'OI! MY DELIVERY PED!!',
    });
    cb.onSpawnParticles(dr.x, dr.y, 12, dr.bagColor, 40, 165, 2, 4.5, 0.16, 0.38);
    if (notifyPlayer) {
      cb.onToast('KNOCKED DELIVERY RIDER OFF! TAP ENTER / RIDE TO JACK IT', 'info', 2.2);
    }
  }

  private knockOffStreetBikeRider(
    idx: number,
    cb: Pick<MicroMobilityStepCallbacks, 'onSpawnParticles' | 'onToast' | 'onPlayImpact'>,
    pushNx: number,
    pushNy: number,
    closingSpeed: number,
    notifyPlayer: boolean
  ): void {
    const sr = this.streetBikeRiders[idx];
    if (!sr) return;
    this.streetBikeRiders.splice(idx, 1);
    const fall = evaluateBikeCrashFallOff({
      bikeSpeedPx: sr.speed,
      closingSpeedPx: Math.max(closingSpeed, 110),
      isStruckByCar: true,
      riderAngle: sr.angle,
      riderVx: sr.vx,
      riderVy: sr.vy,
      pushNormalX: pushNx,
      pushNormalY: pushNy,
    });
    const dmg = applyDirectionalSmashDamage(undefined, sr.angle, -pushNx * 10, -pushNy * 10, 0.48, {
      isBike: true,
    }).damage;
    dmg.tippedOnSide = true;
    dmg.tippedSideDir = fall.bikeTipDir;

    this.parkedVehicles.push({
      id: this.nextId++,
      kind: sr.kind,
      x: sr.x,
      y: sr.y,
      angle: sr.angle,
      inUse: false,
      vx: fall.bikeSkidVx,
      vy: fall.bikeSkidVy,
      spinVel: fall.bikeTipDir * 4.8,
      smashDamage: dmg,
    });
    this.fallenRiders.push({
      id: this.nextId++,
      x: sr.x + pushNx * 6,
      y: sr.y + pushNy * 6,
      vx: fall.launchVx,
      vy: fall.launchVy,
      angle: Math.atan2(fall.launchVy, fall.launchVx),
      jacketColor: sr.jacketColor,
      helmetColor: sr.helmetColor,
      hasHelmet: sr.kind === 'tfl_bike',
      timer: 9.0,
      maxTimer: 9.0,
      shoutText: sr.kind === 'tfl_bike' ? 'OI! MY BIKE!!' : 'WATCH WHERE YOU GOING!!',
    });
    cb.onSpawnParticles(sr.x, sr.y, 11, sr.kind === 'tfl_bike' ? '#ef4444' : '#84cc16', 45, 165, 2, 4.5, 0.16, 0.36);
    if (notifyPlayer) {
      cb.onToast(
        sr.kind === 'tfl_bike' ? 'KNOCKED CYCLIST OFF BIKE!' : 'KNOCKED SCOOTER RIDER OFF!',
        'info',
        2.0
      );
    }
  }

  private spawnInitialDeliveryRiders(map: MapData, count: number): void {
    const nodes = map.trafficNodes;
    const safeEdges: Array<{ from: number; to: number }> = [];
    for (const n of nodes) {
      if (!isSafeInteriorTrafficNode(n, map.worldSize)) continue;
      if (Math.hypot(n.x - map.spawn.x, n.y - map.spawn.y) > 3600) continue;
      for (const nb of n.neighbors) {
        if (isSafeInteriorTrafficNode(nodes[nb], map.worldSize)) {
          safeEdges.push({ from: n.id, to: nb });
        }
      }
    }
    if (safeEdges.length === 0) return;

    // Guarantee 2 visible delivery moped riders right along High Street near spawn
    const highStEdges = safeEdges.filter((e) => {
      const a = nodes[e.from];
      const b = nodes[e.to];
      return Math.hypot((a.x + b.x) * 0.5 - map.spawn.x, (a.y + b.y) * 0.5 - map.spawn.y) < 1200;
    });

    for (let i = 0; i < count; i++) {
      const edge =
        i < 2 && highStEdges.length > 0
          ? highStEdges[i % highStEdges.length]
          : safeEdges[(i * 7 + 5) % safeEdges.length];
      const from = nodes[edge.from];
      const to = nodes[edge.to];
      const pos = getLanePosition(from, to, 0.3 + ((i * 19) % 50) / 100, map);
      const theme = DELIVERY_BAG_THEMES[i % DELIVERY_BAG_THEMES.length];
      const maxSpeed = 235 + (i % 4) * 14;
      this.deliveryRiders.push({
        id: this.nextId++,
        x: pos.x,
        y: pos.y,
        vx: Math.cos(pos.angle) * maxSpeed * 0.7,
        vy: Math.sin(pos.angle) * maxSpeed * 0.7,
        angle: pos.angle,
        speed: maxSpeed * 0.7,
        maxSpeed,
        fromNodeId: from.id,
        toNodeId: to.id,
        bagColor: theme.color,
        bagLabel: theme.label,
        helmetColor: i % 2 === 0 ? '#111827' : '#f8fafc',
        bodyColor: theme.body,
        laneWeavePhase: i * 1.4,
        stuckWatchdog: 0,
        hitFlashTimer: 0,
        knockedOff: false,
      });
    }
  }

  private spawnInitialStreetBikeRiders(map: MapData, count: number): void {
    const nodes = map.trafficNodes;
    const safeEdges: Array<{ from: number; to: number }> = [];
    for (const n of nodes) {
      if (!isSafeInteriorTrafficNode(n, map.worldSize)) continue;
      if (Math.hypot(n.x - map.spawn.x, n.y - map.spawn.y) > 3400) continue;
      for (const nb of n.neighbors) {
        if (isSafeInteriorTrafficNode(nodes[nb], map.worldSize)) {
          safeEdges.push({ from: n.id, to: nb });
        }
      }
    }
    if (safeEdges.length === 0) return;

    const nearSpawnEdges = safeEdges.filter((e) => {
      const a = nodes[e.from];
      const b = nodes[e.to];
      return Math.hypot((a.x + b.x) * 0.5 - map.spawn.x, (a.y + b.y) * 0.5 - map.spawn.y) < 1150;
    });

    const jackets = ['#1d4ed8', '#be123c', '#0f766e', '#334155', '#7c2d12', '#4c1d95', '#15803d', '#1e293b'];
    const helmets = ['#f8fafc', '#18181b', '#facc15', '#38bdf8', '#ef4444'];
    const skins = ['#6b3e1f', '#8d5524', '#c68642', '#e0ac69', '#f1c27d'];

    for (let i = 0; i < count; i++) {
      const edge =
        i < 3 && nearSpawnEdges.length > 0
          ? nearSpawnEdges[(i * 2) % nearSpawnEdges.length]
          : safeEdges[(i * 11 + 3) % safeEdges.length];
      const from = nodes[edge.from];
      const to = nodes[edge.to];
      const pos = getLanePosition(from, to, 0.24 + ((i * 23) % 58) / 100, map);
      const kind: 'tfl_bike' | 'lime_scooter' = i % 3 === 2 ? 'lime_scooter' : 'tfl_bike';
      const maxSpeed = kind === 'lime_scooter' ? 168 + (i % 3) * 14 : 152 + (i % 4) * 14;
      this.streetBikeRiders.push({
        id: this.nextId++,
        kind,
        x: pos.x,
        y: pos.y,
        vx: Math.cos(pos.angle) * maxSpeed * 0.72,
        vy: Math.sin(pos.angle) * maxSpeed * 0.72,
        angle: pos.angle,
        speed: maxSpeed * 0.72,
        maxSpeed,
        fromNodeId: from.id,
        toNodeId: to.id,
        jacketColor: jackets[i % jackets.length],
        helmetColor: helmets[i % helmets.length],
        skinTone: skins[i % skins.length],
        laneWeavePhase: i * 1.9,
        pedalPhase: i * 0.8,
        stuckWatchdog: 0,
        hitFlashTimer: 0,
      });
    }
  }

  public spawnSurronRivalNear(map: MapData, nearX: number, nearY: number): boolean {
    if (this.surronRivals.length >= SURRON_MAX_ACTIVE) return false;
    for (let attempt = 0; attempt < 10; attempt++) {
      const ang = (attempt * 0.85 + this.nextId * 0.7) % (Math.PI * 2);
      const dist = 460 + (attempt % 4) * 110;
      const sx = Math.max(600, Math.min(map.worldSize - 600, nearX + Math.cos(ang) * dist));
      const sy = Math.max(600, Math.min(map.worldSize - 600, nearY + Math.sin(ang) * dist));
      if (!isPointClearOfBuildings(sx, sy, 18, map)) continue;
      const zone = SURRON_ESTATE_PATROL_ZONES[this.nextId % SURRON_ESTATE_PATROL_ZONES.length];
      this.surronRivals.push({
        id: this.nextId++,
        x: sx,
        y: sy,
        vx: 0,
        vy: 0,
        angle: ang,
        speed: 0,
        hp: 65,
        maxHp: 65,
        weapon: this.nextId % 3 === 0 ? 'pistol' : 'machete',
        aggro: false,
        attackCooldown: 0.9,
        slashAnimTimer: 0,
        muzzleFlashTimer: 0,
        hitFlashTimer: 0,
        patrolTargetX: zone.x + (Math.random() - 0.5) * 320,
        patrolTargetY: zone.y + (Math.random() - 0.5) * 320,
        orbitSign: this.nextId % 2 === 0 ? 1 : -1,
        stuckWatchdog: 0,
        shoutCooldown: 0,
        chatText: undefined,
        chatTimer: 0,
      });
      return true;
    }
    return false;
  }

  private spawnPoliceCyclistNear(map: MapData, nearX: number, nearY: number): boolean {
    if (this.policeCyclists.length >= 4) return false;
    for (let attempt = 0; attempt < 10; attempt++) {
      const ang = (attempt * 0.9 + this.nextId * 0.5) % (Math.PI * 2);
      const dist = 360 + (attempt % 4) * 95;
      const sx = Math.max(600, Math.min(map.worldSize - 600, nearX + Math.cos(ang) * dist));
      const sy = Math.max(600, Math.min(map.worldSize - 600, nearY + Math.sin(ang) * dist));
      if (!isPointClearOfBuildings(sx, sy, 16, map)) continue;
      this.policeCyclists.push({
        id: this.nextId++,
        x: sx,
        y: sy,
        vx: 0,
        vy: 0,
        angle: ang,
        speed: 0,
        hp: 55,
        maxHp: 55,
        strobePhase: Math.random() * 6,
        patrolTargetX: sx + Math.cos(ang + 1.1) * 320,
        patrolTargetY: sy + Math.sin(ang + 1.1) * 320,
        attackCooldown: 0.8,
        hitFlashTimer: 0,
        stuckWatchdog: 0,
        shoutCooldown: 0,
        pedalPhase: Math.random() * 6,
        pulloutCooldown: 0,
      });
      return true;
    }
    return false;
  }

  public update(
    dt: number,
    simTime: number,
    map: MapData,
    viaductPiers: Array<{ x: number; y: number; w: number; h: number }>,
    playerPos: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      angle: number;
      speed: number;
      radius: number;
      mode: 'driving' | 'onfoot';
      underArch: boolean;
    },
    wantedStars: number,
    traffic: TrafficVehicle[],
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    cb: MicroMobilityStepCallbacks
  ): void {
    // 0. Step Door Pull-Out Animation timer
    if (this.doorPulloutAnim) {
      this.doorPulloutAnim.timer -= dt;
      if (this.doorPulloutAnim.timer <= 0) {
        this.doorPulloutAnim = null;
      }
    }

    // Keep active ride synced to Devon
    if (this.activeRide) {
      const pv = this.parkedVehicles.find((p) => p.id === this.activeRide!.id);
      if (pv) {
        pv.x = playerPos.x;
        pv.y = playerPos.y;
        pv.angle = playerPos.angle;
      }
    }

    // Police cyclists intentionally disabled (keep array empty)
    if (this.policeCyclists.length > 0) {
      this.policeCyclists = [];
    }

    // RARE B-Block Sur-Ron roll (45-75s cooldown, 25% chance, max 1 active!)
    this.surronSpawnCooldown -= dt;
    if (this.surronSpawnCooldown <= 0) {
      this.surronSpawnCooldown =
        SURRON_SPAWN_INTERVAL_MIN +
        Math.random() * (SURRON_SPAWN_INTERVAL_MAX - SURRON_SPAWN_INTERVAL_MIN);
      if (this.surronRivals.length < SURRON_MAX_ACTIVE && Math.random() < SURRON_SPAWN_CHANCE) {
        this.spawnSurronRivalNear(map, camX, camY);
      }
    }

    // RARE Estate Gang Hangout Group roll (50-80s cooldown, 28% chance when near an estate court, max 1 active!)
    if (this.activeHangout) {
      const distHangout = Math.hypot(
        this.activeHangout.centerX - camX,
        this.activeHangout.centerY - camY
      );
      if (distHangout > 2350) {
        const oldId = this.activeHangout.id;
        if (this.activeHangout.parkedSurronId !== null) {
          const sIdx = this.parkedVehicles.findIndex(
            (p) => p.id === this.activeHangout!.parkedSurronId && !p.inUse
          );
          if (sIdx >= 0) this.parkedVehicles.splice(sIdx, 1);
        }
        this.activeHangout = null;
        cb.onDespawnEstateHangoutCrew?.(oldId);
      }
    } else {
      this.hangoutSpawnCooldown -= dt;
      if (this.hangoutSpawnCooldown <= 0) {
        this.hangoutSpawnCooldown =
          ESTATE_HANGOUT_INTERVAL_MIN +
          Math.random() * (ESTATE_HANGOUT_INTERVAL_MAX - ESTATE_HANGOUT_INTERVAL_MIN);
        if (Math.random() < ESTATE_HANGOUT_SPAWN_CHANCE) {
          let bestIdx = -1;
          let bestDist = Infinity;
          for (let ci = 0; ci < ESTATE_HANGOUT_COURTS.length; ci++) {
            const court = ESTATE_HANGOUT_COURTS[ci];
            const d = Math.hypot(court.x - camX, court.y - camY);
            if (d >= 580 && d <= 1850 && d < bestDist) {
              bestDist = d;
              bestIdx = ci;
            }
          }
          if (bestIdx >= 0) {
            this.spawnRareEstateHangoutAt(map, bestIdx, cb);
          }
        }
      }
    }

    // Step skidding dropped/smashed bikes & tumbled knocked-off riders
    this.updateSkiddingBikesAndFallenRiders(dt, map, viaductPiers);

    this.updateBusStops(dt, simTime, traffic, camX, camY);
    this.updateDeliveryRiders(dt, simTime, map, playerPos, traffic, camX, camY, viewW, viewH, cb);
    this.updateStreetBikeRiders(dt, simTime, map, playerPos, traffic, camX, camY, viewW, viewH, cb);
    this.updateSurronRivals(dt, simTime, map, viaductPiers, playerPos, camX, camY, cb);
  }

  private updateSkiddingBikesAndFallenRiders(
    dt: number,
    map: MapData,
    viaductPiers: Array<{ x: number; y: number; w: number; h: number }>
  ): void {
    for (let i = 0; i < this.parkedVehicles.length; i++) {
      const pv = this.parkedVehicles[i];
      if (pv.inUse) continue;
      if (pv.vx || pv.vy || pv.spinVel) {
        const vx = (pv.vx ?? 0) * Math.exp(-4.4 * dt);
        const vy = (pv.vy ?? 0) * Math.exp(-4.4 * dt);
        pv.x += vx * dt;
        pv.y += vy * dt;
        const body = { x: pv.x, y: pv.y, vx, vy };
        resolveWorldCollisions(body, 10, map, viaductPiers, true);
        pv.x = body.x;
        pv.y = body.y;
        pv.vx = Math.hypot(body.vx, body.vy) < 4 ? 0 : body.vx;
        pv.vy = Math.hypot(body.vx, body.vy) < 4 ? 0 : body.vy;
        if (pv.spinVel) {
          pv.angle += pv.spinVel * dt;
          pv.spinVel *= Math.exp(-4.6 * dt);
          if (Math.abs(pv.spinVel) < 0.08) pv.spinVel = 0;
        }
      }
    }

    for (let i = this.fallenRiders.length - 1; i >= 0; i--) {
      const fr = this.fallenRiders[i];
      fr.timer -= dt;
      fr.vx *= Math.exp(-5.0 * dt);
      fr.vy *= Math.exp(-5.0 * dt);
      fr.x += fr.vx * dt;
      fr.y += fr.vy * dt;
      const body = { x: fr.x, y: fr.y, vx: fr.vx, vy: fr.vy };
      resolveWorldCollisions(body, 9, map, viaductPiers, true);
      fr.x = body.x;
      fr.y = body.y;
      fr.vx = body.vx;
      fr.vy = body.vy;
      if (fr.timer <= 0) {
        this.fallenRiders.splice(i, 1);
      }
    }
  }

  private updateBusStops(
    dt: number,
    simTime: number,
    traffic: TrafficVehicle[],
    camX: number,
    camY: number
  ): void {
    for (let i = 0; i < this.busStops.length; i++) {
      const stop = this.busStops[i];
      if (stop.busPauseCooldown > 0) stop.busPauseCooldown = Math.max(0, stop.busPauseCooldown - dt);
      if (stop.chatTimer > 0) stop.chatTimer = Math.max(0, stop.chatTimer - dt);
      if (stop.chatCooldown > 0) stop.chatCooldown = Math.max(0, stop.chatCooldown - dt);

      const distCam = Math.hypot(stop.x - camX, stop.y - camY);
      if (distCam > 1100) continue;

      // Occasional waiting commuter chatter bubble near player
      if (distCam < 440 && stop.chatCooldown <= 0 && stop.chatTimer <= 0) {
        stop.chatText =
          BUS_STOP_WAIT_LINES[(stop.id + Math.floor(simTime)) % BUS_STOP_WAIT_LINES.length];
        stop.chatTimer = 3.2;
        stop.chatCooldown = 12 + (stop.id % 5) * 3;
      }

      // Let passing AI Red Double-Decker Buses pause briefly (~2.3s) at the Bus Stop cage to pick up commuters!
      if (stop.pausedBusId !== null) {
        const bus = traffic.find((tv) => tv.id === stop.pausedBusId);
        stop.busPauseTimer -= dt;
        if (!bus || stop.busPauseTimer <= 0 || (bus.panicTimer ?? 0) > 0 || (bus.crashedTimer ?? 0) > 0) {
          if (bus) {
            bus.waitingAtRedLight = false;
            bus.busStopPauseTimer = 0;
          }
          stop.pausedBusId = null;
          stop.busPauseCooldown = 14;
        } else {
          bus.speed *= Math.exp(-8 * dt);
          bus.vx *= Math.exp(-8 * dt);
          bus.vy *= Math.exp(-8 * dt);
          bus.waitingAtRedLight = true; // Prevent anti-freeze watchdog from flagging legitimate bus pickup!
          bus.busStopPauseTimer = Math.max(0.15, stop.busPauseTimer);
        }
      } else if (stop.busPauseCooldown <= 0) {
        for (let t = 0; t < traffic.length; t++) {
          const tv = traffic[t];
          if (tv.kind !== 'double_decker_bus' || (tv.panicTimer ?? 0) > 0 || (tv.crashedTimer ?? 0) > 0) continue;
          if (Math.hypot(tv.x - stop.roadX, tv.y - stop.roadY) < 58) {
            stop.pausedBusId = tv.id;
            stop.busPauseTimer = 2.3;
            tv.waitingAtRedLight = true;
            tv.busStopPauseTimer = 2.3;
            stop.nextMins = 4 + (stop.id % 6);
            break;
          }
        }
      }
    }
  }

  private updateDeliveryRiders(
    dt: number,
    simTime: number,
    map: MapData,
    playerPos: { x: number; y: number; speed: number; radius: number; mode: 'driving' | 'onfoot' },
    traffic: TrafficVehicle[],
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    cb: MicroMobilityStepCallbacks
  ): void {
    const nodes = map.trafficNodes;
    const nodeCols = map.gridCols + 1;
    const activeHalfW = viewW * 0.5 + 340;
    const activeHalfH = viewH * 0.5 + 340;

    for (let i = this.deliveryRiders.length - 1; i >= 0; i--) {
      const dr = this.deliveryRiders[i];
      if (dr.hitFlashTimer > 0) dr.hitFlashTimer = Math.max(0, dr.hitFlashTimer - dt);

      const nearCam = Math.abs(dr.x - camX) <= activeHalfW && Math.abs(dr.y - camY) <= activeHalfH;

      // Border recycle (>= 350px) & distance recycle around camera
      const distCam = Math.hypot(dr.x - camX, dr.y - camY);
      if (
        (!nearCam && isWithinBorderDespawnZone(dr.x, dr.y, map.worldSize)) ||
        distCam > 2400
      ) {
        const camC = Math.max(1, Math.min(map.gridCols - 1, Math.round(camX / map.blockSize)));
        const camR = Math.max(1, Math.min(map.gridRows - 1, Math.round(camY / map.blockSize)));
        const offsets: Array<[number, number]> = [
          [-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, 1], [-1, 1], [1, -1],
        ];
        const pick = offsets[(dr.id + Math.floor(simTime * 3)) % offsets.length];
        const rr = Math.max(1, Math.min(map.gridRows - 1, camR + pick[0]));
        const rc = Math.max(1, Math.min(map.gridCols - 1, camC + pick[1]));
        const rFrom = nodes[rr * nodeCols + rc];
        if (isSafeInteriorTrafficNode(rFrom, map.worldSize) && rFrom.neighbors.length > 0) {
          const safeN = rFrom.neighbors.filter((nid) => isSafeInteriorTrafficNode(nodes[nid], map.worldSize));
          const rTo = nodes[safeN[dr.id % Math.max(1, safeN.length)]];
          if (rTo) {
            const p = getLanePosition(rFrom, rTo, 0.4, map);
            dr.fromNodeId = rFrom.id;
            dr.toNodeId = rTo.id;
            dr.x = p.x;
            dr.y = p.y;
            dr.angle = p.angle;
            dr.speed = dr.maxSpeed * 0.75;
            dr.vx = Math.cos(p.angle) * dr.speed;
            dr.vy = Math.sin(p.angle) * dr.speed;
            dr.stuckWatchdog = 0;
            continue;
          }
        }
      }

      let fromNode = nodes[dr.fromNodeId];
      let toNode = nodes[dr.toNodeId];
      if (!fromNode || !toNode || toNode.isBorderEdge) {
        if (fromNode && !fromNode.isBorderEdge) {
          dr.toNodeId = pickNextTrafficNode(fromNode, dr.fromNodeId, nodes, 'hatchback', dr.id + Math.floor(simTime));
          toNode = nodes[dr.toNodeId];
        }
      }
      if (!fromNode || !toNode) continue;

      const lanePos = getLanePosition(fromNode, toNode, 1, map);
      // Stay cleanly in the UK left lane (nx = sin(a), ny = -cos(a) points toward the UK left kerb)
      const filterOffset = 6 + Math.sin(simTime * 2.0 + dr.laneWeavePhase) * 7;
      const leftKerbX = Math.sin(lanePos.angle);
      const leftKerbY = -Math.cos(lanePos.angle);
      let targetX = lanePos.x + leftKerbX * filterOffset;
      let targetY = lanePos.y + leftKerbY * filterOffset;

      // Curve smoothly clockwise around roundabout hubs and release cleanly onto the exit arm!
      let insideRoundabout = false;
      for (let r = 0; r < map.roundabouts.length; r++) {
        const rb = map.roundabouts[r];
        const dHub = Math.hypot(dr.x - rb.cx, dr.y - rb.cy);
        if (dHub < rb.outerRadius + 40) {
          insideRoundabout = true;
          // If still targeting the roundabout hub node itself, advance onto an exit arm immediately!
          if (Math.hypot(toNode.x - rb.cx, toNode.y - rb.cy) < 60 && dHub < rb.outerRadius + 16) {
            const nextId = pickNextTrafficNode(
              toNode,
              dr.fromNodeId,
              nodes,
              'hatchback',
              Math.floor(simTime * 11 + dr.id * 29)
            );
            dr.fromNodeId = dr.toNodeId;
            dr.toNodeId = nextId;
            fromNode = nodes[dr.fromNodeId];
            toNode = nodes[dr.toNodeId];
            if (fromNode && toNode) {
              const exitLane = getLanePosition(fromNode, toNode, 1, map);
              targetX = exitLane.x + Math.sin(exitLane.angle) * filterOffset;
              targetY = exitLane.y - Math.cos(exitLane.angle) * filterOffset;
            }
          }
          const radialA = Math.atan2(dr.y - rb.cy, dr.x - rb.cx);
          let alignedWithExit = false;
          if (toNode && Math.hypot(toNode.x - rb.cx, toNode.y - rb.cy) > rb.outerRadius) {
            const exitArmA = Math.atan2(toNode.y - rb.cy, toNode.x - rb.cx);
            let cwDelta = exitArmA - radialA;
            while (cwDelta < -Math.PI) cwDelta += Math.PI * 2;
            while (cwDelta > Math.PI) cwDelta -= Math.PI * 2;
            if (cwDelta >= -0.25 && cwDelta <= 0.72) {
              alignedWithExit = true;
            }
          }
          if (!alignedWithExit) {
            const orbitR = rb.innerRadius + 48;
            targetX = rb.cx + Math.cos(radialA + 0.55) * orbitR;
            targetY = rb.cy + Math.sin(radialA + 0.55) * orbitR;
          }
          break;
        }
      }
      if (!fromNode || !toNode) continue;

      const dx = targetX - dr.x;
      const dy = targetY - dr.y;
      const distToNode = Math.hypot(toNode.x - dr.x, toNode.y - dr.y);
      if (distToNode < 105) {
        const nextId = pickNextTrafficNode(
          toNode,
          dr.fromNodeId,
          nodes,
          'hatchback',
          Math.floor(simTime * 11 + dr.id * 29)
        );
        dr.fromNodeId = dr.toNodeId;
        dr.toNodeId = nextId;
      }

      const desiredAngle = Math.atan2(dy, dx);
      let diff = desiredAngle - dr.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      dr.angle += Math.max(-5.2 * dt, Math.min(5.2 * dt, diff * 6.0 * dt));

      let desiredSpeed = dr.maxSpeed;
      if (Math.abs(diff) > 0.4) desiredSpeed *= 0.58;
      if (insideRoundabout) desiredSpeed = Math.min(desiredSpeed, 95);

      let yieldingTraffic = false;

      // Respect synchronized traffic lights at non-roundabout junctions (with 1.8s all-red clearance)
      const isRoundaboutNode = map.roundabouts.some(
        (rb) => Math.hypot(toNode.x - rb.cx, toNode.y - rb.cy) < 60
      );
      if (!isRoundaboutNode && distToNode > 118 && distToNode < 235) {
        const segHoriz = Math.abs(toNode.x - fromNode.x) >= Math.abs(toNode.y - fromNode.y);
        const signalCycle = (simTime + (toNode.id % 4) * 3.5) % 16.0;
        const isGreen = segHoriz ? signalCycle < 6.2 : signalCycle >= 8.0 && signalCycle < 14.2;
        if (!isGreen) {
          desiredSpeed = distToNode < 165 ? 0 : Math.min(desiredSpeed, 30);
          yieldingTraffic = true;
        }
      }

      // Brake smoothly down to 0 behind stopped, slower, or crossing vehicles (on- AND off-camera!)
      const cos = Math.cos(dr.angle);
      const sin = Math.sin(dr.angle);
      const lookDist = 115 + dr.speed * 0.48;
      for (let t = 0; t < traffic.length; t++) {
        const tv = traffic[t];
        const odx = tv.x - dr.x;
        const ody = tv.y - dr.y;
        const maxRange = lookDist + tv.length * 0.5 + 24;
        if (Math.abs(odx) > maxRange || Math.abs(ody) > maxRange) continue;
        const fwd = odx * cos + ody * sin;
        const lat = Math.abs(-odx * sin + ody * cos);
        const headingDot = cos * Math.cos(tv.angle) + sin * Math.sin(tv.angle);
        if (headingDot > 0.5) {
          const minGap = tv.length * 0.5 + 32;
          if (fwd > 4 && fwd < lookDist + tv.length * 0.5 && lat < tv.width * 0.55 + 11) {
            yieldingTraffic = true;
            if (fwd < minGap) {
              desiredSpeed = 0;
            } else {
              desiredSpeed = Math.min(desiredSpeed, Math.max(0, tv.speed) * 0.85);
            }
          }
        } else if (headingDot > -0.75) {
          const crossCorridor = Math.max(tv.width, tv.length) * 0.54 + 14;
          if (fwd > 2 && fwd < tv.length * 0.5 + 88 && lat < crossCorridor) {
            yieldingTraffic = true;
            desiredSpeed = fwd < tv.length * 0.5 + 52 ? 0 : Math.min(desiredSpeed, 24);
          }
        }
      }

      const accel = desiredSpeed < dr.speed ? 460 : 185;
      dr.speed =
        dr.speed < desiredSpeed
          ? Math.min(desiredSpeed, dr.speed + accel * dt)
          : Math.max(desiredSpeed, dr.speed - accel * dt);

      dr.vx = Math.cos(dr.angle) * dr.speed;
      dr.vy = Math.sin(dr.angle) * dr.speed;
      dr.x += dr.vx * dt;
      dr.y += dr.vy * dt;

      // 2.5s anti-freeze watchdog (only when genuinely stuck, NOT while yielding to traffic/red light!)
      if (dr.speed < 12 && !yieldingTraffic) {
        dr.stuckWatchdog += dt;
        if (dr.stuckWatchdog >= AI_STUCK_WATCHDOG_SECONDS) {
          dr.stuckWatchdog = 0;
          dr.speed = dr.maxSpeed * 0.65;
        }
      } else {
        dr.stuckWatchdog = 0;
      }

      // Player car OR bike vs delivery moped collision -> knocks rider off & leaves damaged moped stealable!
      const hitPlayer = resolveCircleCircle(
        playerPos.x,
        playerPos.y,
        playerPos.mode === 'driving' ? playerPos.radius : this.activeRide ? 13 : 0,
        dr.x,
        dr.y,
        12
      );
      if (hitPlayer.hit && (playerPos.mode === 'driving' || this.activeRide)) {
        const closing = Math.hypot(playerPos.speed * Math.cos(dr.angle) - dr.vx, playerPos.speed * Math.sin(dr.angle) - dr.vy);
        if (playerPos.speed > 75 || closing > 95) {
          this.dropDeliveryMopedFromRider(i, cb, -hitPlayer.nx, -hitPlayer.ny, Math.max(playerPos.speed, closing), true);
          cb.onPlayImpact(0.48);
          continue;
        } else {
          dr.x -= hitPlayer.nx * hitPlayer.overlap;
          dr.y -= hitPlayer.ny * hitPlayer.overlap;
          dr.speed *= 0.35;
        }
      }

      // AI traffic car/bus/van colliding with delivery moped rider -> knocks rider off & dents the car!
      if (nearCam) {
        let knockedByTraffic = false;
        for (let t = 0; t < traffic.length; t++) {
          const tv = traffic[t];
          if (tv.abandoned && tv.speed < 45) continue;
          const dist = Math.hypot(tv.x - dr.x, tv.y - dr.y);
          const minR = tv.collisionRadius * 0.8 + 11;
          if (dist < minR && dist > 0.01) {
            const relSpd = Math.hypot(tv.vx - dr.vx, tv.vy - dr.vy);
            if (relSpd >= 85 && tv.speed >= 65) {
              const pnx = (dr.x - tv.x) / dist;
              const pny = (dr.y - tv.y) / dist;
              tv.smashDamage = applyDirectionalSmashDamage(
                tv.smashDamage,
                tv.angle,
                dr.x - tv.x,
                dr.y - tv.y,
                Math.min(0.6, relSpd / 280),
                { isBike: tv.kind === 'moped', length: tv.length, width: tv.width }
              ).damage;
              this.dropDeliveryMopedFromRider(i, cb, pnx, pny, relSpd, false);
              cb.onPlayImpact(0.36);
              knockedByTraffic = true;
              break;
            }
          }
        }
        if (knockedByTraffic) continue;
      }
    }
  }

  private updateStreetBikeRiders(
    dt: number,
    simTime: number,
    map: MapData,
    playerPos: { x: number; y: number; speed: number; radius: number; mode: 'driving' | 'onfoot' },
    traffic: TrafficVehicle[],
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    cb: MicroMobilityStepCallbacks
  ): void {
    const nodes = map.trafficNodes;
    const nodeCols = map.gridCols + 1;
    const activeHalfW = viewW * 0.5 + 340;
    const activeHalfH = viewH * 0.5 + 340;

    // Maintain a lively pool of active street cyclists / e-scooter commuters
    if (this.streetBikeRiders.length < 8 && nodes.length > 2) {
      const camC = Math.max(1, Math.min(map.gridCols - 1, Math.round(camX / map.blockSize)));
      const camR = Math.max(1, Math.min(map.gridRows - 1, Math.round(camY / map.blockSize)));
      const rFrom = nodes[Math.min(nodes.length - 1, camR * nodeCols + camC)];
      if (rFrom && isSafeInteriorTrafficNode(rFrom, map.worldSize) && rFrom.neighbors.length > 0) {
        const safeN = rFrom.neighbors.filter((nid) => isSafeInteriorTrafficNode(nodes[nid], map.worldSize));
        const rTo = nodes[safeN[this.nextId % Math.max(1, safeN.length)]];
        if (rTo) {
          const p = getLanePosition(rFrom, rTo, 0.55, map);
          if (Math.hypot(p.x - camX, p.y - camY) > 420) {
            const kind: 'tfl_bike' | 'lime_scooter' = this.nextId % 3 === 0 ? 'lime_scooter' : 'tfl_bike';
            const maxSpeed = kind === 'lime_scooter' ? 175 : 158;
            this.streetBikeRiders.push({
              id: this.nextId++,
              kind,
              x: p.x,
              y: p.y,
              vx: Math.cos(p.angle) * maxSpeed * 0.7,
              vy: Math.sin(p.angle) * maxSpeed * 0.7,
              angle: p.angle,
              speed: maxSpeed * 0.7,
              maxSpeed,
              fromNodeId: rFrom.id,
              toNodeId: rTo.id,
              jacketColor: ['#1d4ed8', '#be123c', '#0f766e', '#334155', '#15803d'][this.nextId % 5],
              helmetColor: this.nextId % 2 === 0 ? '#f8fafc' : '#18181b',
              skinTone: '#c68642',
              laneWeavePhase: this.nextId * 1.1,
              pedalPhase: 0,
              stuckWatchdog: 0,
              hitFlashTimer: 0,
            });
          }
        }
      }
    }

    for (let i = this.streetBikeRiders.length - 1; i >= 0; i--) {
      const sr = this.streetBikeRiders[i];
      if (sr.hitFlashTimer > 0) sr.hitFlashTimer = Math.max(0, sr.hitFlashTimer - dt);

      const nearCam = Math.abs(sr.x - camX) <= activeHalfW && Math.abs(sr.y - camY) <= activeHalfH;
      const distCam = Math.hypot(sr.x - camX, sr.y - camY);
      if ((!nearCam && isWithinBorderDespawnZone(sr.x, sr.y, map.worldSize)) || distCam > 2400) {
        const camC = Math.max(1, Math.min(map.gridCols - 1, Math.round(camX / map.blockSize)));
        const camR = Math.max(1, Math.min(map.gridRows - 1, Math.round(camY / map.blockSize)));
        const offsets: Array<[number, number]> = [
          [-1, 0], [1, 0], [0, -1], [0, 1], [-2, 0], [2, 0], [0, -2], [0, 2],
        ];
        const pick = offsets[(sr.id + Math.floor(simTime * 2)) % offsets.length];
        const rr = Math.max(1, Math.min(map.gridRows - 1, camR + pick[0]));
        const rc = Math.max(1, Math.min(map.gridCols - 1, camC + pick[1]));
        const rFrom = nodes[rr * nodeCols + rc];
        if (rFrom && isSafeInteriorTrafficNode(rFrom, map.worldSize) && rFrom.neighbors.length > 0) {
          const safeN = rFrom.neighbors.filter((nid) => isSafeInteriorTrafficNode(nodes[nid], map.worldSize));
          const rTo = nodes[safeN[sr.id % Math.max(1, safeN.length)]];
          if (rTo) {
            const p = getLanePosition(rFrom, rTo, 0.35, map);
            sr.fromNodeId = rFrom.id;
            sr.toNodeId = rTo.id;
            sr.x = p.x;
            sr.y = p.y;
            sr.angle = p.angle;
            sr.speed = sr.maxSpeed * 0.72;
            sr.vx = Math.cos(p.angle) * sr.speed;
            sr.vy = Math.sin(p.angle) * sr.speed;
            sr.stuckWatchdog = 0;
            continue;
          }
        }
      }

      let fromNode = nodes[sr.fromNodeId];
      let toNode = nodes[sr.toNodeId];
      if (!fromNode || !toNode || toNode.isBorderEdge) {
        if (fromNode && !fromNode.isBorderEdge) {
          sr.toNodeId = pickNextTrafficNode(fromNode, sr.fromNodeId, nodes, 'hatchback', sr.id + Math.floor(simTime));
          toNode = nodes[sr.toNodeId];
        }
      }
      if (!fromNode || !toNode) continue;

      // Ride neatly along the authentic UK LEFT kerb-side cycle strip (nx = sin(a), ny = -cos(a))!
      const lanePos = getLanePosition(fromNode, toNode, 1, map);
      const kerbShift = 18 + Math.sin(simTime * 1.8 + sr.laneWeavePhase) * 5;
      const leftKerbX = Math.sin(lanePos.angle);
      const leftKerbY = -Math.cos(lanePos.angle);
      let targetX = lanePos.x + leftKerbX * kerbShift;
      let targetY = lanePos.y + leftKerbY * kerbShift;

      let insideRoundabout = false;
      for (let r = 0; r < map.roundabouts.length; r++) {
        const rb = map.roundabouts[r];
        const dHub = Math.hypot(sr.x - rb.cx, sr.y - rb.cy);
        if (dHub < rb.outerRadius + 40) {
          insideRoundabout = true;
          if (Math.hypot(toNode.x - rb.cx, toNode.y - rb.cy) < 60 && dHub < rb.outerRadius + 16) {
            const nextId = pickNextTrafficNode(toNode, sr.fromNodeId, nodes, 'hatchback', Math.floor(simTime * 7 + sr.id * 17));
            sr.fromNodeId = sr.toNodeId;
            sr.toNodeId = nextId;
            fromNode = nodes[sr.fromNodeId];
            toNode = nodes[sr.toNodeId];
            if (fromNode && toNode) {
              const exitLane = getLanePosition(fromNode, toNode, 1, map);
              targetX = exitLane.x + Math.sin(exitLane.angle) * kerbShift;
              targetY = exitLane.y - Math.cos(exitLane.angle) * kerbShift;
            }
          }
          const radialA = Math.atan2(sr.y - rb.cy, sr.x - rb.cx);
          let alignedWithExit = false;
          if (toNode && Math.hypot(toNode.x - rb.cx, toNode.y - rb.cy) > rb.outerRadius) {
            const exitArmA = Math.atan2(toNode.y - rb.cy, toNode.x - rb.cx);
            let cwDelta = exitArmA - radialA;
            while (cwDelta < -Math.PI) cwDelta += Math.PI * 2;
            while (cwDelta > Math.PI) cwDelta -= Math.PI * 2;
            if (cwDelta >= -0.25 && cwDelta <= 0.72) {
              alignedWithExit = true;
            }
          }
          if (!alignedWithExit) {
            const orbitR = rb.innerRadius + 58;
            targetX = rb.cx + Math.cos(radialA + 0.55) * orbitR;
            targetY = rb.cy + Math.sin(radialA + 0.55) * orbitR;
          }
          break;
        }
      }
      if (!fromNode || !toNode) continue;

      const dx = targetX - sr.x;
      const dy = targetY - sr.y;
      const distToNode = Math.hypot(toNode.x - sr.x, toNode.y - sr.y);
      if (distToNode < 105) {
        const nextId = pickNextTrafficNode(toNode, sr.fromNodeId, nodes, 'hatchback', Math.floor(simTime * 7 + sr.id * 17));
        sr.fromNodeId = sr.toNodeId;
        sr.toNodeId = nextId;
      }

      const desiredAngle = Math.atan2(dy, dx);
      let diff = desiredAngle - sr.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      sr.angle += Math.max(-5.0 * dt, Math.min(5.0 * dt, diff * 5.8 * dt));

      let desiredSpeed = sr.maxSpeed;
      if (Math.abs(diff) > 0.45) desiredSpeed *= 0.6;
      if (insideRoundabout) desiredSpeed = Math.min(desiredSpeed, 86);

      let yieldingTraffic = false;

      // Stop cleanly at red lights at non-roundabout intersections
      const isRoundaboutNode = map.roundabouts.some(
        (rb) => Math.hypot(toNode.x - rb.cx, toNode.y - rb.cy) < 60
      );
      if (!isRoundaboutNode && distToNode > 118 && distToNode < 225) {
        const segHoriz = Math.abs(toNode.x - fromNode.x) >= Math.abs(toNode.y - fromNode.y);
        const signalCycle = (simTime + (toNode.id % 4) * 3.5) % 16.0;
        const isGreen = segHoriz ? signalCycle < 6.2 : signalCycle >= 8.0 && signalCycle < 14.2;
        if (!isGreen) {
          desiredSpeed = distToNode < 160 ? 0 : Math.min(desiredSpeed, 25);
          yieldingTraffic = true;
        }
      }

      // Smoothly brake down to 0 behind slower, stopped, or crossing vehicles ahead
      const cos = Math.cos(sr.angle);
      const sin = Math.sin(sr.angle);
      const lookDist = 100 + sr.speed * 0.45;
      for (let t = 0; t < traffic.length; t++) {
        const tv = traffic[t];
        const odx = tv.x - sr.x;
        const ody = tv.y - sr.y;
        const maxRange = lookDist + tv.length * 0.5 + 22;
        if (Math.abs(odx) > maxRange || Math.abs(ody) > maxRange) continue;
        const fwd = odx * cos + ody * sin;
        const lat = Math.abs(-odx * sin + ody * cos);
        const headingDot = cos * Math.cos(tv.angle) + sin * Math.sin(tv.angle);
        if (headingDot > 0.5) {
          const minGap = tv.length * 0.5 + 28;
          if (fwd > 4 && fwd < lookDist + tv.length * 0.5 && lat < tv.width * 0.54 + 10) {
            yieldingTraffic = true;
            if (fwd < minGap) {
              desiredSpeed = 0;
            } else {
              desiredSpeed = Math.min(desiredSpeed, Math.max(0, tv.speed) * 0.85);
            }
          }
        } else if (headingDot > -0.75) {
          const crossCorridor = Math.max(tv.width, tv.length) * 0.54 + 12;
          if (fwd > 2 && fwd < tv.length * 0.5 + 80 && lat < crossCorridor) {
            yieldingTraffic = true;
            desiredSpeed = fwd < tv.length * 0.5 + 48 ? 0 : Math.min(desiredSpeed, 20);
          }
        }
      }

      const accel = desiredSpeed < sr.speed ? 420 : 145;
      sr.speed =
        sr.speed < desiredSpeed
          ? Math.min(desiredSpeed, sr.speed + accel * dt)
          : Math.max(desiredSpeed, sr.speed - accel * dt);

      sr.vx = Math.cos(sr.angle) * sr.speed;
      sr.vy = Math.sin(sr.angle) * sr.speed;
      sr.x += sr.vx * dt;
      sr.y += sr.vy * dt;
      sr.pedalPhase += sr.speed * dt * 0.085;

      if (sr.speed < 12 && !yieldingTraffic) {
        sr.stuckWatchdog += dt;
        if (sr.stuckWatchdog >= AI_STUCK_WATCHDOG_SECONDS) {
          sr.stuckWatchdog = 0;
          sr.speed = sr.maxSpeed * 0.65;
        }
      } else {
        sr.stuckWatchdog = 0;
      }

      // Player car OR player bike colliding with street cyclist/e-scooter -> knocks AI rider off!
      if (playerPos.mode === 'driving' || this.activeRide) {
        const hitP = resolveCircleCircle(
          playerPos.x,
          playerPos.y,
          playerPos.mode === 'driving' ? playerPos.radius : 12,
          sr.x,
          sr.y,
          10.5
        );
        if (hitP.hit) {
          const closing = Math.max(playerPos.speed, Math.hypot(sr.vx, sr.vy));
          if (closing >= 72) {
            this.knockOffStreetBikeRider(i, cb, -hitP.nx, -hitP.ny, closing, true);
            cb.onPlayImpact(0.42);
            continue;
          } else {
            sr.x -= hitP.nx * hitP.overlap;
            sr.y -= hitP.ny * hitP.overlap;
            sr.speed *= 0.35;
          }
        }
      }

      // AI traffic car/van/bus hitting a street cyclist/e-scooter -> knocks AI rider off & dents the car!
      if (nearCam) {
        let hitByAi = false;
        for (let t = 0; t < traffic.length; t++) {
          const tv = traffic[t];
          if (tv.abandoned && tv.speed < 45) continue;
          const dist = Math.hypot(tv.x - sr.x, tv.y - sr.y);
          const minR = tv.collisionRadius * 0.78 + 10;
          if (dist < minR && dist > 0.01) {
            const relSpd = Math.hypot(tv.vx - sr.vx, tv.vy - sr.vy);
            if (relSpd >= 80 && tv.speed >= 60) {
              const pnx = (sr.x - tv.x) / dist;
              const pny = (sr.y - tv.y) / dist;
              tv.smashDamage = applyDirectionalSmashDamage(
                tv.smashDamage,
                tv.angle,
                sr.x - tv.x,
                sr.y - tv.y,
                Math.min(0.5, relSpd / 280),
                { isBike: tv.kind === 'moped', length: tv.length, width: tv.width }
              ).damage;
              this.knockOffStreetBikeRider(i, cb, pnx, pny, relSpd, false);
              cb.onPlayImpact(0.32);
              hitByAi = true;
              break;
            }
          }
        }
        if (hitByAi) continue;
      }
    }
  }

  private updateSurronRivals(
    dt: number,
    simTime: number,
    map: MapData,
    viaductPiers: Array<{ x: number; y: number; w: number; h: number }>,
    playerPos: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      angle: number;
      speed: number;
      radius: number;
      mode: 'driving' | 'onfoot';
      underArch: boolean;
    },
    camX: number,
    camY: number,
    cb: MicroMobilityStepCallbacks
  ): void {
    for (let i = this.surronRivals.length - 1; i >= 0; i--) {
      const sr = this.surronRivals[i];
      if (sr.hitFlashTimer > 0) sr.hitFlashTimer = Math.max(0, sr.hitFlashTimer - dt);
      if (sr.attackCooldown > 0) sr.attackCooldown = Math.max(0, sr.attackCooldown - dt);
      if (sr.slashAnimTimer > 0) sr.slashAnimTimer = Math.max(0, sr.slashAnimTimer - dt);
      if (sr.muzzleFlashTimer > 0) sr.muzzleFlashTimer = Math.max(0, sr.muzzleFlashTimer - dt);
      if (sr.shoutCooldown > 0) sr.shoutCooldown = Math.max(0, sr.shoutCooldown - dt);
      if ((sr.chatTimer ?? 0) > 0) sr.chatTimer = Math.max(0, (sr.chatTimer ?? 0) - dt);

      const distCam = Math.hypot(sr.x - camX, sr.y - camY);
      if (distCam > 1900 || isWithinBorderDespawnZone(sr.x, sr.y, map.worldSize)) {
        this.surronRivals.splice(i, 1);
        continue;
      }

      const distToPlayer = Math.hypot(playerPos.x - sr.x, playerPos.y - sr.y);
      if (!sr.aggro && distToPlayer < 250 && !playerPos.underArch) {
        sr.aggro = true;
        if (sr.shoutCooldown <= 0) {
          sr.shoutCooldown = 9;
          const line = pickEnemySpotLine('surron', sr.id + Math.floor(simTime));
          sr.chatText = line;
          sr.chatTimer = 3.4;
          speakLine(line, 'gang', false);
        }
      } else if (sr.aggro && distToPlayer > 680) {
        sr.aggro = false;
      }

      let targetX = sr.patrolTargetX;
      let targetY = sr.patrolTargetY;
      let desiredSpeed = 230;

      if (sr.aggro) {
        // High-speed swooping drive-by orbit through alleys & estate bollards!
        const angToPlayer = Math.atan2(playerPos.y - sr.y, playerPos.x - sr.x);
        if (sr.weapon === 'machete') {
          // Swoop close past Devon's flank to slash, then arc away
          const passDist = sr.attackCooldown > 0.35 ? 118 : 26;
          const tangent = angToPlayer + sr.orbitSign * (sr.attackCooldown > 0.35 ? 1.15 : 0.25);
          targetX = playerPos.x + Math.cos(tangent) * passDist;
          targetY = playerPos.y + Math.sin(tangent) * passDist;
          desiredSpeed = 355;
        } else {
          // Pistol Sur-Ron rider orbits at 140..220px popping drive-by shots
          const perp = angToPlayer + sr.orbitSign * (Math.PI * 0.45);
          targetX = playerPos.x + Math.cos(perp) * 165;
          targetY = playerPos.y + Math.sin(perp) * 165;
          desiredSpeed = 320;
        }
      } else if (Math.hypot(targetX - sr.x, targetY - sr.y) < 120) {
        const z = SURRON_ESTATE_PATROL_ZONES[(sr.id + Math.floor(simTime)) % SURRON_ESTATE_PATROL_ZONES.length];
        sr.patrolTargetX = Math.max(650, Math.min(map.worldSize - 650, z.x + (Math.random() - 0.5) * 420));
        sr.patrolTargetY = Math.max(650, Math.min(map.worldSize - 650, z.y + (Math.random() - 0.5) * 420));
      }

      // 3-ray building avoidance (Sur-Rons IGNORE bollards so they cut straight through estate bollard alleys!)
      let desiredAngle = Math.atan2(targetY - sr.y, targetX - sr.x);
      const probeDist = 56;
      if (!isPointClearOfBuildings(sr.x + Math.cos(desiredAngle) * probeDist, sr.y + Math.sin(desiredAngle) * probeDist, 14, map)) {
        const offsets = [0.65, -0.65, 1.25, -1.25, Math.PI];
        for (const off of offsets) {
          const cand = desiredAngle + off;
          if (isPointClearOfBuildings(sr.x + Math.cos(cand) * probeDist, sr.y + Math.sin(cand) * probeDist, 14, map)) {
            desiredAngle = cand;
            break;
          }
        }
      }

      let diff = desiredAngle - sr.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      sr.angle += Math.max(-5.8 * dt, Math.min(5.8 * dt, diff * 7.0 * dt));

      const accel = desiredSpeed > sr.speed ? 420 : 320;
      sr.speed =
        sr.speed < desiredSpeed
          ? Math.min(desiredSpeed, sr.speed + accel * dt)
          : Math.max(desiredSpeed, sr.speed - accel * dt);

      sr.vx = Math.cos(sr.angle) * sr.speed;
      sr.vy = Math.sin(sr.angle) * sr.speed;
      sr.x += sr.vx * dt;
      sr.y += sr.vy * dt;

      // Pass isPedestrian=true + narrow radius 10 so Sur-Rons weave cleanly through estate bollards!
      const wall = resolveWorldCollisions(sr, 10, map, viaductPiers, true);
      if (wall.hitWall) {
        sr.orbitSign = -sr.orbitSign;
      }

      // 2.5s anti-freeze watchdog
      if (sr.speed < 15) {
        sr.stuckWatchdog += dt;
        if (sr.stuckWatchdog >= AI_STUCK_WATCHDOG_SECONDS) {
          sr.stuckWatchdog = 0;
          sr.angle += Math.PI * 0.75;
          sr.speed = 180;
        }
      } else {
        sr.stuckWatchdog = 0;
      }

      // Drive-by Machete Slash or Pistol Shot!
      if (sr.aggro && sr.attackCooldown <= 0) {
        if (sr.weapon === 'machete' && distToPlayer <= 66) {
          sr.attackCooldown = 1.45;
          sr.slashAnimTimer = 0.24;
          cb.onPlaySlash();
          if (playerPos.mode === 'onfoot') {
            cb.onDamageDevonOnFoot(9, 'rival');
            cb.onSpawnParticles(playerPos.x, playerPos.y, 10, '#f87171', 50, 175, 2, 4.5, 0.14, 0.32);
          } else {
            cb.onDamageDevonCar(8, 0.28);
            cb.onSpawnParticles(playerPos.x, playerPos.y, 8, '#fbbf24', 45, 160, 2, 4, 0.14, 0.3);
          }
        } else if (sr.weapon === 'pistol' && distToPlayer >= 75 && distToPlayer <= 290) {
          sr.attackCooldown = 1.65;
          sr.muzzleFlashTimer = 0.12;
          const aimAng = Math.atan2(playerPos.y - sr.y, playerPos.x - sr.x) + (Math.random() - 0.5) * 0.14;
          cb.onFireEnemyBullet(
            sr.x + Math.cos(aimAng) * 16,
            sr.y + Math.sin(aimAng) * 16,
            aimAng,
            310,
            11,
            8,
            '#fde047',
            'rival'
          );
          cb.onPlayGunshot();
        }
      }

      // Player car ramming a B-Block Sur-Ron knocks the rider off -> stealable Sur-Ron!
      if (playerPos.mode === 'driving') {
        const hit = resolveCircleCircle(
          playerPos.x,
          playerPos.y,
          playerPos.radius,
          sr.x,
          sr.y,
          12
        );
        if (hit.hit) {
          if (playerPos.speed > 80) {
            cb.onPlayImpact(0.55);
            this.knockOffSurronRider(i, cb, -hit.nx, -hit.ny, playerPos.speed);
            continue;
          } else {
            sr.x -= hit.nx * hit.overlap;
            sr.y -= hit.ny * hit.overlap;
          }
        }
      }
    }
  }

  private updatePoliceCyclists(
    dt: number,
    simTime: number,
    map: MapData,
    viaductPiers: Array<{ x: number; y: number; w: number; h: number }>,
    playerPos: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      angle: number;
      speed: number;
      radius: number;
      mode: 'driving' | 'onfoot';
      underArch: boolean;
    },
    wantedStars: number,
    camX: number,
    camY: number,
    cb: MicroMobilityStepCallbacks
  ): void {
    for (let i = this.policeCyclists.length - 1; i >= 0; i--) {
      const pc = this.policeCyclists[i];
      if (pc.hitFlashTimer > 0) pc.hitFlashTimer = Math.max(0, pc.hitFlashTimer - dt);
      if (pc.attackCooldown > 0) pc.attackCooldown = Math.max(0, pc.attackCooldown - dt);
      if (pc.shoutCooldown > 0) pc.shoutCooldown = Math.max(0, pc.shoutCooldown - dt);
      if (pc.pulloutCooldown > 0) pc.pulloutCooldown = Math.max(0, pc.pulloutCooldown - dt);
      pc.strobePhase += dt * (wantedStars > 0 ? 11 : 3.2);

      const distCam = Math.hypot(pc.x - camX, pc.y - camY);
      if (distCam > 1750 || isWithinBorderDespawnZone(pc.x, pc.y, map.worldSize)) {
        this.policeCyclists.splice(i, 1);
        continue;
      }

      const distToPlayer = Math.hypot(playerPos.x - pc.x, playerPos.y - pc.y);
      const hasVisual =
        wantedStars > 0 &&
        canSeePlayer(
          { x: pc.x, y: pc.y, angle: pc.angle, maxRange: 440, visionHalfCone: 1.35, closeAwarenessDist: 110 },
          { x: playerPos.x, y: playerPos.y, underArch: playerPos.underArch },
          map,
          viaductPiers
        );

      let targetX = pc.patrolTargetX;
      let targetY = pc.patrolTargetY;
      let desiredSpeed = hasVisual ? 265 : wantedStars > 0 ? 195 : 128;

      if (hasVisual) {
        pc.patrolTargetX = playerPos.x;
        pc.patrolTargetY = playerPos.y;
        targetX = playerPos.x;
        targetY = playerPos.y;
        if (pc.shoutCooldown <= 0 && distToPlayer < 260) {
          pc.shoutCooldown = 8.5;
          cb.onPlayBikeBell();
          speakLine('Met Police! Stop right there!', 'police', false);
        }
      } else if (wantedStars > 0) {
        // Search around frozen Last Known Position (patrolTarget) instead of tracking through walls
        if (Math.hypot(targetX - pc.x, targetY - pc.y) < 75) {
          const sweepAng = simTime * 1.1 + pc.id * 1.4;
          targetX = pc.patrolTargetX + Math.cos(sweepAng) * 110;
          targetY = pc.patrolTargetY + Math.sin(sweepAng) * 110;
        }
      } else if (Math.hypot(targetX - pc.x, targetY - pc.y) < 95) {
        const ang = (pc.id * 1.7 + simTime * 0.5) % (Math.PI * 2);
        pc.patrolTargetX = Math.max(650, Math.min(map.worldSize - 650, camX + Math.cos(ang) * 460));
        pc.patrolTargetY = Math.max(650, Math.min(map.worldSize - 650, camY + Math.sin(ang) * 460));
      }

      // 3-ray building avoidance (Police cyclists fit right through estate bollards & pedestrian alleys!)
      let desiredAngle = Math.atan2(targetY - pc.y, targetX - pc.x);
      const probeDist = 48;
      if (!isPointClearOfBuildings(pc.x + Math.cos(desiredAngle) * probeDist, pc.y + Math.sin(desiredAngle) * probeDist, 12, map)) {
        const offsets = [0.65, -0.65, 1.3, -1.3, Math.PI];
        for (const off of offsets) {
          const cand = desiredAngle + off;
          if (isPointClearOfBuildings(pc.x + Math.cos(cand) * probeDist, pc.y + Math.sin(cand) * probeDist, 12, map)) {
            desiredAngle = cand;
            break;
          }
        }
      }

      let diff = desiredAngle - pc.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      pc.angle += Math.max(-6.0 * dt, Math.min(6.0 * dt, diff * 7.5 * dt));

      const accel = desiredSpeed > pc.speed ? 340 : 280;
      pc.speed =
        pc.speed < desiredSpeed
          ? Math.min(desiredSpeed, pc.speed + accel * dt)
          : Math.max(desiredSpeed, pc.speed - accel * dt);

      pc.vx = Math.cos(pc.angle) * pc.speed;
      pc.vy = Math.sin(pc.angle) * pc.speed;
      pc.x += pc.vx * dt;
      pc.y += pc.vy * dt;
      pc.pedalPhase += pc.speed * dt * 0.08;

      // Narrow radius 9.5 + isPedestrian=true lets police cyclists chase Devon straight through estate bollards!
      resolveWorldCollisions(pc, 9.5, map, viaductPiers, true);

      // 2.5s anti-freeze watchdog
      if (pc.speed < 12) {
        pc.stuckWatchdog += dt;
        if (pc.stuckWatchdog >= AI_STUCK_WATCHDOG_SECONDS) {
          pc.stuckWatchdog = 0;
          pc.angle += Math.PI * 0.7;
          pc.speed = 140;
        }
      } else {
        pc.stuckWatchdog = 0;
      }

      if (hasVisual) {
        if (playerPos.mode === 'onfoot' && distToPlayer < 48) {
          cb.onPinningTick();
          if (pc.attackCooldown <= 0) {
            pc.attackCooldown = 1.1;
            cb.onDamageDevonOnFoot(9, 'police');
            cb.onPlayImpact(0.32);
          }
        } else if (
          playerPos.mode === 'driving' &&
          playerPos.speed < DOOR_PULLOUT_MAX_SPEED_PX &&
          distToPlayer < playerPos.radius + 26 &&
          pc.pulloutCooldown <= 0
        ) {
          // Pursuing police cyclist reaches slow car driver's door -> yanks Devon out!
          if (cb.onTriggerDoorPullout('police', pc.x, pc.y)) {
            pc.pulloutCooldown = 4.0;
          }
        }
      }

      // Fast car hits police cyclist
      if (playerPos.mode === 'driving') {
        const hit = resolveCircleCircle(
          playerPos.x,
          playerPos.y,
          playerPos.radius,
          pc.x,
          pc.y,
          11
        );
        if (hit.hit) {
          if (playerPos.speed > 95) {
            cb.onPlayImpact(0.45);
            cb.onSpawnParticles(pc.x, pc.y, 11, '#38bdf8', 45, 175, 2, 4.5, 0.16, 0.36);
            this.policeCyclists.splice(i, 1);
            continue;
          } else {
            pc.x -= hit.nx * hit.overlap;
            pc.y -= hit.ny * hit.overlap;
          }
        }
      }
    }
  }

  /**
   * Renders TfL docking racks and parked bikes, Lime scooters, delivery mopeds, and dropped Sur-Rons.
   */
  public drawGroundLayer(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number,
    highlightTarget: RideTargetCandidate | null
  ): void {
    // 0. Authentic South London TfL Bus Stops (Yellow Road Cages + Glass/Steel Shelters + Red Roundel Flag)
    this.drawBusStopsGround(ctx, camX, camY, viewW, viewH, time);

    // 1. Red TfL Santander Cycle Docking Stations
    for (let i = 0; i < this.tflRacks.length; i++) {
      const rack = this.tflRacks[i];
      if (!isInViewportFrustum(rack.x, rack.y, 110, 50, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      ctx.save();
      ctx.translate(rack.x, rack.y);
      ctx.rotate(rack.angle);
      // Concrete tarmac base plate
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.roundRect(-48, -12, 96, 24, 3);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Metal docking slots
      for (let s = 0; s < rack.slots; s++) {
        const sx = -32 + s * 22;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(sx - 3, -9, 6, 10);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(sx - 2, -8, 4, 3);
      }

      // Authentic TfL Cycle Hire terminal totem with red/blue roundel
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-46, -11, 8, 22);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(-42, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(-46, -1.1, 8, 2.2);
      ctx.restore();
    }

    // 2. Parked / Dropped Micro-Vehicles
    for (let i = 0; i < this.parkedVehicles.length; i++) {
      const pv = this.parkedVehicles[i];
      if (pv.inUse) continue;
      if (!isInViewportFrustum(pv.x, pv.y, 50, 50, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      const isHighlighted = highlightTarget?.source === 'parked' && highlightTarget.id === pv.id;
      if (isHighlighted) {
        const pulse = 0.55 + Math.sin(time * 7) * 0.25;
        ctx.save();
        ctx.strokeStyle =
          pv.kind === 'surron'
            ? `rgba(250, 204, 21, ${pulse})`
            : pv.kind === 'tfl_bike'
            ? `rgba(239, 68, 68, ${pulse})`
            : `rgba(74, 222, 128, ${pulse})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pv.x, pv.y, 20, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      this.drawMicroVehicleSprite(ctx, pv.kind, pv.x, pv.y, pv.angle, time, false, pv.bagColor, pv.smashDamage);
    }
  }

  /**
   * Renders Devon's currently mounted two-wheeler, live delivery moped riders, B-Block Sur-Rons,
   * Met Police cyclists, and the active GTA door-yank animation!
   */
  public drawActorsLayer(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number,
    nightFactor: number,
    playerX: number,
    playerY: number,
    playerAngle: number,
    wantedStars: number,
    highlightTarget: RideTargetCandidate | null
  ): void {
    // 1. Devon's currently mounted TfL bike / Lime scooter / Delivery Moped / Sur-Ron
    if (this.activeRide) {
      const activePv = this.parkedVehicles.find((p) => p.id === this.activeRide!.id);
      this.drawMicroVehicleSprite(
        ctx,
        this.activeRide.kind,
        playerX,
        playerY,
        playerAngle,
        time,
        nightFactor > 0.25,
        this.activeRide.bagColor,
        activePv?.smashDamage
      );
    }

    // 1.2 Waiting London Bus Stop Commuters & Parked Rare Estate Hangout Cars
    this.drawBusStopCommuters(ctx, camX, camY, viewW, viewH);
    if (this.activeHangout) {
      this.drawEstateHangoutCars(ctx, camX, camY, viewW, viewH, time, nightFactor);
    }

    // 1.5 Knocked-off / tumbled AI bike & moped riders on the tarmac
    for (let i = 0; i < this.fallenRiders.length; i++) {
      const fr = this.fallenRiders[i];
      if (!isInViewportFrustum(fr.x, fr.y, 60, 60, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      this.drawFallenBikeRider(ctx, fr);
    }

    // 2. Ambient 125cc Food Delivery Moped Riders
    for (let i = 0; i < this.deliveryRiders.length; i++) {
      const dr = this.deliveryRiders[i];
      if (!isInViewportFrustum(dr.x, dr.y, 60, 60, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      const isHighlight = highlightTarget?.source === 'moped_rider' && highlightTarget.id === dr.id;
      if (isHighlight) {
        ctx.save();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(dr.x, dr.y, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      this.drawDeliveryMopedWithRider(ctx, dr, time, nightFactor > 0.25);
    }

    // 2.5 Active Street Cyclists & Lime E-Scooter Commuters
    for (let i = 0; i < this.streetBikeRiders.length; i++) {
      const sb = this.streetBikeRiders[i];
      if (!isInViewportFrustum(sb.x, sb.y, 60, 60, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      this.drawStreetBikeWithRider(ctx, sb, time, nightFactor > 0.25);
    }

    // 3. B-Block Enemies on Black Electric Sur-Rons
    for (let i = 0; i < this.surronRivals.length; i++) {
      const sr = this.surronRivals[i];
      if (!isInViewportFrustum(sr.x, sr.y, 80, 80, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      this.drawSurronWithRival(ctx, sr, time, nightFactor > 0.2);
    }

    // 4. Met Police Safer Neighbourhood Cyclists
    for (let i = 0; i < this.policeCyclists.length; i++) {
      const pc = this.policeCyclists[i];
      if (!isInViewportFrustum(pc.x, pc.y, 70, 70, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      this.drawPoliceCyclist(ctx, pc, time, wantedStars > 0);
    }

    // 5. GTA-Style Swinging Driver Door Yank Animation!
    if (this.doorPulloutAnim) {
      const a = this.doorPulloutAnim;
      const progress = 1 - a.timer / a.maxTimer; // 0 -> 1
      const swing = Math.sin(Math.min(1, progress * 1.6) * Math.PI * 0.5) * 1.15;
      ctx.save();
      ctx.translate(a.carX, a.carY);
      ctx.rotate(a.carAngle);
      const side = a.doorSide;
      const hingeX = 6;
      const hingeY = side * 16;
      ctx.save();
      ctx.translate(hingeX, hingeY);
      ctx.rotate(side * swing);
      // Swinging car door panel
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-16, -2.2, 16, 4.4);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-16, -2.2, 16, 4.4);
      ctx.restore();

      // Dramatic grab burst ring right beside open door
      const ringAlpha = Math.max(0, 1 - progress);
      ctx.strokeStyle =
        a.attackerKind === 'police'
          ? `rgba(56, 189, 248, ${ringAlpha})`
          : `rgba(251, 146, 60, ${ringAlpha})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, side * 24, 12 + progress * 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      drawMiniSpeechTag(
        ctx,
        a.carX,
        a.carY - 34,
        a.label,
        a.attackerKind === 'police' ? '#38bdf8' : '#fb923c'
      );
    }
  }

  private drawMicroVehicleSprite(
    ctx: CanvasRenderingContext2D,
    kind: MicroVehicleKind,
    x: number,
    y: number,
    angle: number,
    time: number,
    headlightOn: boolean,
    bagColor?: string,
    smashDamage?: VehicleSmashDamage
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const tipped = Boolean(smashDamage?.tippedOnSide);
    if (tipped) {
      // Tipped flat onto its side on the tarmac after a crash
      ctx.transform(1, 0, (smashDamage?.tippedSideDir ?? 1) * 0.34, 0.84, 0, 2.5);
    }

    // Grounded contact shadow
    ctx.fillStyle = tipped ? 'rgba(0, 0, 0, 0.44)' : 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(
      0,
      tipped ? 3.5 : 2,
      kind === 'delivery_moped' ? 16 : 13,
      tipped ? (kind === 'delivery_moped' ? 9.5 : 7.5) : kind === 'delivery_moped' ? 6.5 : 4.6,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    if (kind === 'tfl_bike') {
      // Iconic Red TfL Santander Cycle: chunky tyres, bright red step-through frame, front basket, white logo stripe
      ctx.fillStyle = '#111827';
      ctx.fillRect(-13, -2, 8, 4);
      ctx.fillRect(6, -2, 8, 4);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(9, 0);
      ctx.stroke();
      // White Santander side flash + front wire luggage rack
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-3, -1.2, 6, 2.4);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(7, -4.8, 5, 9.6);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(7, -6.5);
      ctx.lineTo(7, 6.5);
      ctx.stroke();
      // Black saddle
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.ellipse(-5, 0, 3.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'lime_scooter') {
      // Green-and-white Lime E-Scooter: slim lime footboard, white front stem/bars, tiny green LED
      ctx.fillStyle = '#111827';
      ctx.fillRect(-11, -1.6, 5.5, 3.2);
      ctx.fillRect(6, -1.6, 5.5, 3.2);
      // Lime green standing deck
      ctx.fillStyle = '#84cc16';
      ctx.beginPath();
      ctx.roundRect(-8, -3.2, 16, 6.4, 2);
      ctx.fill();
      ctx.fillStyle = '#14532d';
      ctx.fillRect(-6, -2, 11, 4);
      // White stem & handlebars
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(7.5, -6.5);
      ctx.lineTo(7.5, 6.5);
      ctx.stroke();
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(6.5, -2.5, 2.4, 5);
      // Blinking ready LED
      ctx.fillStyle = Math.sin(time * 5) > 0 ? '#a3e635' : '#22c55e';
      ctx.beginPath();
      ctx.arc(9.5, 0, 1.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'delivery_moped') {
      // 125cc London Delivery Scooter + red 'L' plate + rear thermal delivery rack
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-15, -2.8, 9, 5.6);
      ctx.fillRect(7, -2.8, 9, 5.6);
      // Scooter fairing & leg shield
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-12, -5.2, 24, 10.4, 4);
      ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.roundRect(6, -4.4, 7, 8.8, 3);
      ctx.fill();
      // Handlebars & mirrors
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(8, -7.5);
      ctx.lineTo(8, 7.5);
      ctx.stroke();
      // Rear thermal rack box (if parked with bag)
      ctx.fillStyle = bagColor ?? '#10b981';
      ctx.fillRect(-13.5, -4.8, 8.5, 9.6);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(-13.5, -4.8, 8.5, 9.6);
      // Tiny white UK 'L' learner plate on rear mudguard
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-16.2, -2.2, 2.4, 4.4);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-15.6, -1.2, 1.2, 2.4);
    } else {
      // SUR-RON: aggressive matte-black electric dirt bike with chunky knobby tyres & bright LED headlight
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-15.5, -2.7, 9.5, 5.4);
      ctx.fillRect(7, -2.7, 9.5, 5.4);
      // Matte black tubular frame + battery pack
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.roundRect(-11, -4.2, 22, 8.4, 2.5);
      ctx.fill();
      ctx.strokeStyle = '#52525b';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Gold/amber inverted fork accents + wide moto handlebars
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(6, -4.6, 3.2, 9.2);
      ctx.strokeStyle = '#e4e4e7';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(8, -8.5);
      ctx.lineTo(8, 8.5);
      ctx.stroke();
      // Crisp bright white LED headlight pod
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(11.5, -2.2, 2.5, 4.4);
    }

    if ((headlightOn || kind === 'surron') && !smashDamage?.tippedOnSide && !smashDamage?.headlightLeftBroken) {
      const beamGrad = ctx.createLinearGradient(12, 0, 72, 0);
      beamGrad.addColorStop(0, kind === 'surron' ? 'rgba(248, 250, 252, 0.34)' : 'rgba(254, 249, 195, 0.28)');
      beamGrad.addColorStop(1, 'rgba(248, 250, 252, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(12, -3);
      ctx.lineTo(72, -16);
      ctx.lineTo(72, 16);
      ctx.lineTo(12, 3);
      ctx.closePath();
      ctx.fill();
    }

    if (smashDamage) {
      drawBikeSmashOverlay(
        ctx,
        smashDamage,
        kind === 'delivery_moped' || kind === 'surron' ? 15 : 12,
        kind === 'delivery_moped' ? 6.5 : 4.8
      );
    }

    ctx.restore();
  }

  private drawStreetBikeWithRider(
    ctx: CanvasRenderingContext2D,
    sb: StreetBikeRider,
    time: number,
    headlightOn: boolean
  ): void {
    this.drawMicroVehicleSprite(ctx, sb.kind, sb.x, sb.y, sb.angle, time, headlightOn);
    ctx.save();
    ctx.translate(sb.x, sb.y);
    ctx.rotate(sb.angle);

    const pedalBob = sb.kind === 'tfl_bike' ? Math.sin(sb.pedalPhase) * 1.4 : 0;
    // Jacket shoulders & arms gripping handlebars
    ctx.fillStyle = sb.hitFlashTimer > 0 ? '#ffffff' : sb.jacketColor;
    ctx.beginPath();
    ctx.roundRect(-5.5, -6.2 + pedalBob * 0.3, 9.2, 12.4, 3.8);
    ctx.fill();

    ctx.strokeStyle = sb.jacketColor;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(1.5, -5.2);
    ctx.lineTo(7.5, -6.2);
    ctx.moveTo(1.5, 5.2);
    ctx.lineTo(7.5, 6.2);
    ctx.stroke();

    // Helmet (cyclist) or commuter hair/hood (Lime scooter)
    if (sb.kind === 'tfl_bike') {
      ctx.fillStyle = sb.helmetColor;
      ctx.beginPath();
      ctx.arc(1.2, pedalBob * 0.25, 4.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0.2, -1.6 + pedalBob * 0.25, 3.2, 3.2);
    } else {
      ctx.fillStyle = sb.skinTone;
      ctx.beginPath();
      ctx.arc(0.4, 0, 4.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(-0.3, 0, 3.8, Math.PI * 0.45, Math.PI * 1.55);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFallenBikeRider(ctx: CanvasRenderingContext2D, fr: FallenBikeRider): void {
    const fade = Math.min(1, fr.timer / 1.4);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(fr.x, fr.y);
    ctx.rotate(fr.angle);

    // Sprawled ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 14, 6.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sprawled legs on tarmac
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-2, -2);
    ctx.lineTo(-11, -5.5);
    ctx.moveTo(-2, 2);
    ctx.lineTo(-12, 4.2);
    ctx.stroke();

    // Torso/jacket flat on ground
    ctx.fillStyle = fr.jacketColor;
    ctx.beginPath();
    ctx.roundRect(-4, -5.2, 11, 10.4, 3.5);
    ctx.fill();

    if (fr.bagColor) {
      ctx.fillStyle = fr.bagColor;
      ctx.fillRect(-5.5, -4.5, 6.5, 9);
    }

    // Outstretched arms
    ctx.strokeStyle = fr.jacketColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(4, -4.5);
    ctx.lineTo(10, -8.5);
    ctx.moveTo(4, 4.5);
    ctx.lineTo(10, 8.2);
    ctx.stroke();

    // Head/helmet on ground
    ctx.fillStyle = fr.hasHelmet ? fr.helmetColor : '#c68642';
    ctx.beginPath();
    ctx.arc(9.5, 0, 4.3, 0, Math.PI * 2);
    ctx.fill();
    if (fr.hasHelmet) {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(11.6, -2.6, 2.1, 5.2);
    }
    ctx.restore();

    if (fr.shoutText && fr.timer > fr.maxTimer - 3.6) {
      drawMiniSpeechTag(ctx, fr.x, fr.y - 22, fr.shoutText, '#f97316');
    }
  }

  private drawDeliveryMopedWithRider(
    ctx: CanvasRenderingContext2D,
    dr: DeliveryMopedRider,
    time: number,
    headlightOn: boolean
  ): void {
    this.drawMicroVehicleSprite(ctx, 'delivery_moped', dr.x, dr.y, dr.angle, time, headlightOn, dr.bagColor);
    ctx.save();
    ctx.translate(dr.x, dr.y);
    ctx.rotate(dr.angle);

    // Rider jacket shoulders
    ctx.fillStyle = dr.hitFlashTimer > 0 ? '#ffffff' : dr.bodyColor;
    ctx.beginPath();
    ctx.roundRect(-4, -7.2, 10, 14.4, 4);
    ctx.fill();

    // Insulated square Uber Eats / Deliveroo thermal delivery backpack on rider's back!
    ctx.fillStyle = dr.bagColor;
    ctx.beginPath();
    ctx.roundRect(-13, -6.2, 10.5, 12.4, 1.8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.78)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Helmeted head with dark visor
    ctx.fillStyle = dr.helmetColor;
    ctx.beginPath();
    ctx.arc(2.5, 0, 4.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#09090b';
    ctx.fillRect(5.2, -3.2, 2.4, 6.4);
    ctx.restore();
  }

  private drawSurronWithRival(
    ctx: CanvasRenderingContext2D,
    sr: SurronRival,
    time: number,
    headlightOn: boolean
  ): void {
    this.drawMicroVehicleSprite(ctx, 'surron', sr.x, sr.y, sr.angle, time, headlightOn);
    ctx.save();
    ctx.translate(sr.x, sr.y);
    ctx.rotate(sr.angle);

    // B-Block rider in black tracksuit + subtle crimson trim + full black balaclava
    ctx.fillStyle = sr.hitFlashTimer > 0 ? '#ffffff' : '#09090b';
    ctx.beginPath();
    ctx.roundRect(-6.5, -7.8, 12, 15.6, 4.5);
    ctx.fill();
    // Tracksuit reflective side stripes
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-3, -7.6, 5.5, 1.5);
    ctx.fillRect(-3, 6.1, 5.5, 1.5);

    // Balaclava head (matte black ski mask + narrow eye slit)
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(1.5, 0, 5.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8d5524';
    ctx.fillRect(4.2, -2.5, 1.8, 5.0);

    // Visible machete or handgun on right side!
    if (sr.weapon === 'machete') {
      const swing = sr.slashAnimTimer > 0 ? -1.1 + (0.24 - sr.slashAnimTimer) * 9.5 : 0.25;
      ctx.save();
      ctx.translate(4, 6.5);
      ctx.rotate(swing);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, -1.2, 15, 2.6);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(2, -1.3, 13, 0.9);
      ctx.restore();
      if (sr.slashAnimTimer > 0) {
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.82)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(4, 2, 22, -0.85, 0.95);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(5, 5.5, 8, 2.6);
      if (sr.muzzleFlashTimer > 0) {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(15, 6.8, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    if (sr.chatText && (sr.chatTimer ?? 0) > 0) {
      drawMiniSpeechTag(ctx, sr.x, sr.y - 26, sr.chatText, '#ef4444');
    } else if (sr.aggro) {
      drawMiniSpeechTag(ctx, sr.x, sr.y - 22, 'B-BLOCK SUR-RON', '#ef4444');
    }
  }

  private drawBusStopsGround(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number
  ): void {
    for (let i = 0; i < this.busStops.length; i++) {
      const stop = this.busStops[i];
      if (!isInViewportFrustum(stop.x, stop.y, 150, 90, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }

      // 1. Yellow London "BUS STOP" Road Cage painted on tarmac beside the kerb
      ctx.save();
      ctx.translate(stop.roadX, stop.roadY);
      ctx.rotate(stop.angle);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
      ctx.lineWidth = 2.0;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(-56, -15, 112, 30);
      ctx.setLineDash([]);
      // Bold thick yellow kerb clearway bar
      ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.fillRect(-56, -16.5, 112, 3);
      ctx.font = '800 10px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = 'rgba(250, 204, 21, 0.82)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BUS STOP', 0, 1);
      ctx.restore();

      // 2. 2.5D TfL Bus Shelter (dark slate steel frame, red waiting bench, illuminated advert panel, roundel post)
      ctx.save();
      ctx.translate(stop.x, stop.y);
      ctx.rotate(stop.angle);

      // Shelter ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.roundRect(-36, -10, 74, 22, 3);
      ctx.fill();

      // Concrete pavement plinth + red TfL passenger bench inside
      ctx.fillStyle = '#334155';
      ctx.fillRect(-34, -12, 68, 18);
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(-20, -10, 38, 5);

      // Cantilevered dark steel & smoked-glass TfL roof canopy
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-35, -13, 70, 19, 2.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.fillRect(-31, -10.5, 50, 14);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(-35, -13, 70, 19);

      // Illuminated side advert light-box panel (subtle warm glow)
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(22, -12, 11, 17);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(23.5, -10, 8, 5);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(23.5, -3.5, 8, 6.5);

      // Orange TfL Countdown digital arrival sign on canopy front
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-26, 2.2, 36, 4.2);
      ctx.fillStyle = Math.sin(time * 3 + stop.id) > -0.7 ? '#f59e0b' : '#b45309';
      ctx.fillRect(-24, 3.2, 16, 2.0);
      ctx.fillRect(-2, 3.2, 9, 2.0);

      // Iconic White & Red TfL Bus Stop Flag Pole right beside the shelter
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(39, -7, 4, 14);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(41, 0, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(36.4, -1.2, 9.2, 2.4);

      ctx.restore();

      // Upright stop letter & route tag
      ctx.save();
      ctx.font = '800 8px system-ui, -apple-system, sans-serif';
      const label = `BUS ${stop.stopCode} · ${stop.routes}`;
      const lw = ctx.measureText(label).width + 10;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.beginPath();
      ctx.roundRect(stop.x - lw * 0.5, stop.y - 25, lw, 13, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.9)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, stop.x, stop.y - 18.2);
      ctx.restore();
    }
  }

  private drawBusStopCommuters(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number
  ): void {
    for (let i = 0; i < this.busStops.length; i++) {
      const stop = this.busStops[i];
      if (!isInViewportFrustum(stop.x, stop.y, 120, 80, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      const cos = Math.cos(stop.angle);
      const sin = Math.sin(stop.angle);
      for (let c = 0; c < stop.commuters.length; c++) {
        const cm = stop.commuters[c];
        const wx = stop.x + cm.offsetX * cos - (cm.offsetY + 9) * sin;
        const wy = stop.y + cm.offsetX * sin + (cm.offsetY + 9) * cos;
        ctx.save();
        ctx.translate(wx, wy);
        ctx.rotate(stop.angle + cm.facingAngle);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(0, 2, 7.5, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = cm.jacketColor;
        ctx.beginPath();
        ctx.roundRect(-5.5, -7.5, 11, 15, 4);
        ctx.fill();
        ctx.fillStyle = cm.skinTone;
        ctx.beginPath();
        ctx.arc(1.2, 0, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (stop.chatText && stop.chatTimer > 0) {
        drawMiniSpeechTag(ctx, stop.x, stop.y - 36, stop.chatText, '#f59e0b');
      }
    }
  }

  private drawEstateHangoutCars(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number,
    nightFactor: number
  ): void {
    if (!this.activeHangout) return;
    for (let i = 0; i < this.activeHangout.cars.length; i++) {
      const car = this.activeHangout.cars[i];
      if (car.stolen) continue;
      if (!isInViewportFrustum(car.x, car.y, 90, 90, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      drawSculptedVehicle25D(ctx, {
        x: car.x,
        y: car.y,
        angle: car.angle,
        length: car.length,
        width: car.width,
        bodyColor: car.bodyColor,
        roofColor: car.roofColor,
        accentColor: car.accentColor,
        modelId: 'rival_car',
        steerAngle: 0,
        ldx: 0,
        ldy: -4,
        lightsOn: nightFactor > 0.2 || car.hazardsOn,
        braking: false,
        hazardsOn: car.hazardsOn,
        hitFlash: (car.hitFlashTimer ?? 0) > 0,
        wrecked: (car.hp ?? 100) <= 0,
        smashDamage: car.smashDamage,
        time,
      });
    }
  }

  private drawPoliceCyclist(
    ctx: CanvasRenderingContext2D,
    pc: PoliceCyclist,
    _time: number,
    pursuing: boolean
  ): void {
    ctx.save();
    ctx.translate(pc.x, pc.y);
    ctx.rotate(pc.angle);

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 14, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Police mountain bike tyres & black/white frame with POLICE markings
    ctx.fillStyle = '#09090b';
    ctx.fillRect(-14, -2.2, 8.5, 4.4);
    ctx.fillRect(6, -2.2, 8.5, 4.4);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
    // Blue-yellow Battenburg frame flash
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(-4, -1.6, 4.5, 3.2);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0.5, -1.6, 4.5, 3.2);

    // Mountain bike handlebars
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(8, -7.8);
    ctx.lineTo(8, 7.8);
    ctx.stroke();

    // Alternating Flashing Blue Handlebar Strobes!
    const leftBright = Math.sin(pc.strobePhase) > 0;
    const strobeAlpha = pursuing ? 0.95 : 0.45;
    ctx.fillStyle = leftBright ? `rgba(56, 189, 248, ${strobeAlpha})` : 'rgba(30, 58, 138, 0.6)';
    ctx.beginPath();
    ctx.arc(9.2, -5.2, pursuing ? 2.8 : 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = !leftBright ? `rgba(56, 189, 248, ${strobeAlpha})` : 'rgba(30, 58, 138, 0.6)';
    ctx.beginPath();
    ctx.arc(9.2, 5.2, pursuing ? 2.8 : 1.9, 0, Math.PI * 2);
    ctx.fill();

    if (pursuing) {
      const glowY = leftBright ? -5.2 : 5.2;
      const g = ctx.createRadialGradient(9.2, glowY, 1, 9.2, glowY, 18);
      g.addColorStop(0, 'rgba(56, 189, 248, 0.65)');
      g.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(9.2, glowY, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    // High-vis fluorescent yellow Met Safer Neighbourhood officer jacket
    const pedalLean = Math.sin(pc.pedalPhase) * 0.9;
    ctx.fillStyle = pc.hitFlashTimer > 0 ? '#ffffff' : '#d9f99d';
    ctx.beginPath();
    ctx.roundRect(-6.5, -7.6 + pedalLean * 0.4, 11.5, 15.2, 4);
    ctx.fill();
    // Reflective silver shoulder strips & dark navy chest vest
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-3.5, -5.5, 6.5, 11);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-5.8, -6.5, 1.8, 13);

    // High-vis yellow & black vented Met Police cycle helmet with Sillitoe chequered strip & forward peak
    ctx.fillStyle = '#090b10';
    ctx.beginPath();
    ctx.ellipse(2.6, 0, 5.4, 4.4, 0, -Math.PI * 0.48, Math.PI * 0.48);
    ctx.fill();
    ctx.fillStyle = '#d9f99d';
    ctx.beginPath();
    ctx.ellipse(1.5, 0, 5.6, 4.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // Aerodynamic dark cooling vents along helmet crown
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-1.8, -2.8, 5.4, 1.3);
    ctx.fillRect(-1.8, 1.5, 5.4, 1.3);
    // Crisp black-and-white Sillitoe tartan police band across rear-side rim
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-2.6, -4.1, 1.8, 8.2);
    ctx.fillStyle = '#0f172a';
    for (let cy = -3.8; cy < 3.6; cy += 2.2) {
      ctx.fillRect(-2.6, cy, 1.8, 1.1);
    }

    ctx.restore();

    if (pursuing) {
      drawMiniSpeechTag(ctx, pc.x, pc.y - 22, 'MET CYCLIST', '#38bdf8');
    }
  }
}
