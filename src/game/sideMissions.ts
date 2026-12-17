import {
  MapData,
  SideMissionHudState,
  SideMissionId,
  VehicleId,
} from './types';
import { isInViewportFrustum, resolveWorldCollisions, VIEWPORT_CULL_MARGIN } from './physics';
import { getIronworksChopShopPoint } from './storyEngine';
import {
  enforceMissionDoorwayClearance,
  MIN_BLADE_SHOP_CLEARANCE,
  MIN_MISSION_DOORWAY_CLEARANCE,
} from './interiors';

// ============================================================================
// REPEATABLE FREE-ROAM SIDE MISSIONS (GLOWING CYAN MARKERS + BURNER PHONE APP)
// ============================================================================

export interface SideMissionSpec {
  id: SideMissionId;
  title: string;
  shortTitle: string;
  locationName: string;
  rewardCash: number;
  timeLimitSec: number | null;
  tagline: string;
  description: string;
}

export const SIDE_MISSIONS: readonly SideMissionSpec[] = [
  {
    id: 'chop_shop_boost',
    title: 'Chop Shop Whip Boost',
    shortTitle: 'WHIP BOOST',
    locationName: 'Blackthorn Estate Car Park',
    rewardCash: 380,
    timeLimitSec: 75,
    tagline: '75s Boost · £380 Cash',
    description:
      'Steal a marked sports hatch/coupe parked inside a rival estate and deliver it to Ironworks Chop Shop within 75s.',
  },
  {
    id: 'bblock_corner_sweep',
    title: 'B-Block Corner Sweep',
    shortTitle: 'CORNER SWEEP',
    locationName: 'Ashfield Estate Courtyard',
    rewardCash: 340,
    timeLimitSec: null,
    tagline: '4 Heavy Blade Guards · £340 Cash',
    description:
      'Storm a marked rival courtyard in Blackthorn or Ashfield Estate and eliminate 4 heavy B-Block blade enforcers.',
  },
  {
    id: 'alley_pack_run',
    title: 'Alley Pack Run',
    shortTitle: 'ALLEY PACK RUN',
    locationName: 'Crow Heath Towers Alleys',
    rewardCash: 260,
    timeLimitSec: 60,
    tagline: '60s E-Bike / Foot · £260 Cash',
    description:
      'Hit 4 tight estate alley & bollard drop-off checkpoints within 60s using an e-bike, Lime scooter, Sur-Ron, or on foot.',
  },
  {
    id: 'muga_pit_fight',
    title: 'MUGA Cage Pit Fight',
    shortTitle: 'MUGA PIT FIGHT',
    locationName: 'Millbrook Court MUGA Cage',
    rewardCash: 420,
    timeLimitSec: null,
    tagline: '3 Hardcore Challengers · £420 Cash',
    description:
      "Enter Millbrook Court's fenced MUGA pitch and defeat 3 tough parrying bare-knuckle and machete challengers.",
  },
];

export interface SideMissionStartPoint {
  id: SideMissionId;
  title: string;
  locationName: string;
  rewardCash: number;
  x: number;
  y: number;
  radius: number;
}

export interface BoostTargetCar {
  x: number;
  y: number;
  angle: number;
  vehicleId: VehicleId;
  label: string;
  bodyColor: string;
  roofColor: string;
  stolenByPlayer: boolean;
}

export interface SideMissionEnemySpawn {
  tag: string;
  x: number;
  y: number;
  weapon: 'fists' | 'rusty' | 'serrated' | 'tactical' | 'shotgun';
  hp: number;
  outfitColor: string;
  accentColor: string;
  shoutText?: string;
  isShotgunner?: boolean;
}

export interface SideMissionCallbacks {
  onGrantBankedCash: (amount: number, reason: string) => void;
  onToast: (text: string, tone: 'cash' | 'heat' | 'spray' | 'info') => void;
  onSetGpsTo: (x: number, y: number, label: string, subtitle?: string) => void;
  onClearGps: () => void;
  onSpawnSideEnemy: (spec: SideMissionEnemySpawn) => void;
  onCountAliveSideEnemies: (tagPrefix: string) => number;
  onFindNearestAliveSideEnemy?: (tagPrefix: string) => { x: number; y: number } | null;
  onClearSideEnemies: () => void;
  onMountBoostCar: (car: BoostTargetCar) => void;
  onPlayCash: () => void;
}

export interface SideMissionPlayerContext {
  x: number;
  y: number;
  mode: 'driving' | 'onfoot';
  ridingTwoWheeler: boolean;
  storyActive: boolean;
}

function findClearSidePoint(x: number, y: number, radius: number, map: MapData): { x: number; y: number } {
  const probe = { x, y, vx: 0, vy: 0 };
  const c0 = resolveWorldCollisions(probe, radius, map, [], true);
  if (!c0.hitWall && !c0.hitBollard) return { x, y };
  for (let r = 28; r <= 240; r += 28) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const tx = Math.max(220, Math.min(map.worldSize - 220, x + Math.cos(a) * r));
      const ty = Math.max(220, Math.min(map.worldSize - 220, y + Math.sin(a) * r));
      const p = { x: tx, y: ty, vx: 0, vy: 0 };
      const col = resolveWorldCollisions(p, radius, map, [], true);
      if (!col.hitWall && !col.hitBollard) return { x: tx, y: ty };
    }
  }
  return { x, y };
}

/**
 * Returns the exact center of Millbrook Court's fenced MUGA pitch (near row 8, col 13).
 */
export function getMillbrookMugaCenter(map: MapData): { x: number; y: number } {
  const targetX = 13500;
  const targetY = 8500;
  let best: { x: number; y: number } | null = null;
  let bestDist = Infinity;
  for (let i = 0; i < map.courts.length; i++) {
    const c = map.courts[i];
    const cx = c.x + c.w * 0.5;
    const cy = c.y + c.h * 0.5;
    const d = Math.hypot(cx - targetX, cy - targetY);
    if (d < bestDist) {
      bestDist = d;
      best = { x: cx, y: cy };
    }
  }
  if (best && bestDist < 2200) {
    return best;
  }
  return findClearSidePoint(13480, 8560, 26, map);
}

/**
 * Computes the 4 glowing PURPLE free-roam side-job start markers on the 24,000x24,000 Crow Heath map,
 * enforcing >=350px clearance from Viaduct Blades and >=250px from every shop/interior doorway.
 */
export function getSideMissionStartPoints(map: MapData): SideMissionStartPoint[] {
  const rawBoost = findClearSidePoint(15320, 6540, 28, map); // Blackthorn Estate forecourt
  const rawSweep = findClearSidePoint(8420, 6460, 28, map); // Ashfield Estate courtyard
  const rawAlley = findClearSidePoint(12360, 14240, 24, map); // Crow Heath Towers alleys
  const rawMuga = getMillbrookMugaCenter(map); // Millbrook Court fenced MUGA pitch

  const boostSpot = enforceMissionDoorwayClearance(rawBoost.x, rawBoost.y, map, MIN_MISSION_DOORWAY_CLEARANCE, MIN_BLADE_SHOP_CLEARANCE);
  const sweepSpot = enforceMissionDoorwayClearance(rawSweep.x, rawSweep.y, map, MIN_MISSION_DOORWAY_CLEARANCE, MIN_BLADE_SHOP_CLEARANCE);
  const alleySpot = enforceMissionDoorwayClearance(rawAlley.x, rawAlley.y, map, MIN_MISSION_DOORWAY_CLEARANCE, MIN_BLADE_SHOP_CLEARANCE);
  const mugaSpot = enforceMissionDoorwayClearance(rawMuga.x, rawMuga.y, map, MIN_MISSION_DOORWAY_CLEARANCE, MIN_BLADE_SHOP_CLEARANCE);

  return [
    {
      id: 'chop_shop_boost',
      title: 'CHOP SHOP WHIP BOOST',
      locationName: 'Blackthorn Estate',
      rewardCash: 380,
      x: boostSpot.x,
      y: boostSpot.y,
      radius: 54,
    },
    {
      id: 'bblock_corner_sweep',
      title: 'B-BLOCK CORNER SWEEP',
      locationName: 'Ashfield Estate',
      rewardCash: 340,
      x: sweepSpot.x,
      y: sweepSpot.y,
      radius: 54,
    },
    {
      id: 'alley_pack_run',
      title: 'ALLEY PACK RUN',
      locationName: 'Crow Heath Alleys',
      rewardCash: 260,
      x: alleySpot.x,
      y: alleySpot.y,
      radius: 52,
    },
    {
      id: 'muga_pit_fight',
      title: 'MUGA CAGE PIT FIGHT',
      locationName: 'Millbrook Court MUGA',
      rewardCash: 420,
      x: mugaSpot.x,
      y: mugaSpot.y,
      radius: 58,
    },
  ];
}

export class SideMissionEngine {
  public activeId: SideMissionId | null = null;
  public stage = 0;
  public timerSeconds: number | null = null;
  public objectiveText = '';
  public progressLabel = '';
  public boostCar: BoostTargetCar | null = null;
  public checkpoints: Array<{ x: number; y: number; label: string; done: boolean }> = [];
  public activeMarker: { x: number; y: number; radius: number; label: string } | null = null;
  public completedCount = 0;
  public startCooldown = 0;
  private rotationCount = 0;
  private pitWave = 0; // 1..3
  private cachedStartPoints: SideMissionStartPoint[] | null = null;

  public reset(): void {
    this.activeId = null;
    this.stage = 0;
    this.timerSeconds = null;
    this.objectiveText = '';
    this.progressLabel = '';
    this.boostCar = null;
    this.checkpoints = [];
    this.activeMarker = null;
    this.startCooldown = 0;
    this.pitWave = 0;
    this.cachedStartPoints = null;
  }

  public isActive(): boolean {
    return this.activeId !== null;
  }

  public getStartPoints(map: MapData): SideMissionStartPoint[] {
    if (!this.cachedStartPoints) {
      this.cachedStartPoints = getSideMissionStartPoints(map);
    }
    return this.cachedStartPoints;
  }

  public getSpec(id: SideMissionId): SideMissionSpec {
    return SIDE_MISSIONS.find((m) => m.id === id) ?? SIDE_MISSIONS[0];
  }

  public abandon(cb: SideMissionCallbacks, silent = false): void {
    if (!this.activeId) return;
    cb.onClearSideEnemies();
    this.activeId = null;
    this.stage = 0;
    this.timerSeconds = null;
    this.objectiveText = '';
    this.progressLabel = '';
    this.boostCar = null;
    this.checkpoints = [];
    this.activeMarker = null;
    this.pitWave = 0;
    this.startCooldown = 4.0;
    if (!silent) {
      cb.onToast('SIDE JOB CANCELLED', 'info');
    }
  }

  public startSideMission(
    id: SideMissionId,
    map: MapData,
    cb: SideMissionCallbacks,
    storyActive = false
  ): boolean {
    if (storyActive) {
      cb.onToast('FINISH ACTIVE STORY MISSION BEFORE STARTING A SIDE JOB', 'info');
      return false;
    }
    if (this.activeId) {
      this.abandon(cb, true);
    }

    const spec = this.getSpec(id);
    this.activeId = id;
    this.stage = 0;
    this.timerSeconds = null;
    this.boostCar = null;
    this.checkpoints = [];
    this.activeMarker = null;
    this.pitWave = 0;
    this.rotationCount++;

    switch (id) {
      case 'chop_shop_boost': {
        const useBlackthorn = this.rotationCount % 2 === 1;
        const spot = useBlackthorn
          ? findClearSidePoint(15360, 6540, 32, map)
          : findClearSidePoint(8420, 6460, 32, map);
        const vehiclePool: Array<{ id: VehicleId; label: string; body: string; roof: string }> = [
          { id: 'rs3', label: 'MARKED AUDI RS3', body: '#06b6d4', roof: '#0f172a' },
          { id: 'm4', label: 'MARKED BMW M4', body: '#38bdf8', roof: '#09090b' },
          { id: 'gti', label: 'MARKED GOLF GTI', body: '#22d3ee', roof: '#111827' },
        ];
        const picked = vehiclePool[this.rotationCount % vehiclePool.length];
        this.boostCar = {
          x: spot.x,
          y: spot.y,
          angle: 0,
          vehicleId: picked.id,
          label: picked.label,
          bodyColor: picked.body,
          roofColor: picked.roof,
          stolenByPlayer: false,
        };
        this.timerSeconds = 75;
        this.objectiveText = `STEAL ${picked.label} IN ${useBlackthorn ? 'BLACKTHORN' : 'ASHFIELD'}`;
        this.progressLabel = 'STEP 1/2 · BOOST WHIP';
        this.activeMarker = {
          x: spot.x,
          y: spot.y,
          radius: 72,
          label: picked.label,
        };
        cb.onSetGpsTo(spot.x, spot.y, `SIDE JOB · ${picked.label}`, 'Steal & deliver to Ironworks Chop Shop (75s)');
        cb.onToast(`SIDE JOB: ${spec.title.toUpperCase()} · STEAL MARKED WHIP (£${spec.rewardCash})`, 'spray');
        break;
      }

      case 'bblock_corner_sweep': {
        const useBlackthorn = this.rotationCount % 2 === 0;
        const center = useBlackthorn
          ? findClearSidePoint(15320, 6520, 30, map)
          : findClearSidePoint(8420, 6460, 30, map);
        const districtLabel = useBlackthorn ? 'BLACKTHORN COURTYARD' : 'ASHFIELD COURTYARD';
        this.objectiveText = `STORM ${districtLabel} & CLEAR B-BLOCK GUARDS (0/4)`;
        this.progressLabel = '0/4 GUARDS';
        this.activeMarker = {
          x: center.x,
          y: center.y,
          radius: 110,
          label: districtLabel,
        };
        cb.onSetGpsTo(center.x, center.y, `SIDE JOB · ${districtLabel}`, 'Eliminate 4 armed B-Block corner guards');
        cb.onToast(`SIDE JOB: ${spec.title.toUpperCase()} · CLEAR 4 GUARDS (£${spec.rewardCash})`, 'spray');
        break;
      }

      case 'alley_pack_run': {
        const pts = [
          { ...findClearSidePoint(12360, 14240, 20, map), label: 'ALLEY DROP 1 · TOWERS BOLLARDS' },
          { ...findClearSidePoint(12580, 14560, 20, map), label: 'ALLEY DROP 2 · BIN SHED CUT' },
          { ...findClearSidePoint(11960, 14680, 20, map), label: 'ALLEY DROP 3 · WALKWAY ARCH' },
          { ...findClearSidePoint(11480, 14320, 20, map), label: 'ALLEY DROP 4 · BACK COURT' },
        ];
        this.checkpoints = pts.map((p) => ({ ...p, done: false }));
        this.timerSeconds = 60;
        this.objectiveText = 'HIT 4 ALLEY DROPS ON E-BIKE / SCOOTER / FOOT (0/4)';
        this.progressLabel = '0/4 DROPS';
        this.activeMarker = {
          x: pts[0].x,
          y: pts[0].y,
          radius: 56,
          label: pts[0].label,
        };
        cb.onSetGpsTo(pts[0].x, pts[0].y, pts[0].label, '60s · Use E-Bike, Lime, Sur-Ron or Foot');
        cb.onToast(`SIDE JOB: ${spec.title.toUpperCase()} · 4 ALLEY DROPS IN 60S (£${spec.rewardCash})`, 'spray');
        break;
      }

      case 'muga_pit_fight': {
        const muga = getMillbrookMugaCenter(map);
        this.pitWave = 0;
        this.objectiveText = 'ENTER MILLBROOK COURT MUGA CAGE FOR PIT FIGHT';
        this.progressLabel = '0/3 CHALLENGERS';
        this.activeMarker = {
          x: muga.x,
          y: muga.y,
          radius: 95,
          label: 'MILLBROOK MUGA PIT',
        };
        cb.onSetGpsTo(muga.x, muga.y, 'SIDE JOB · MILLBROOK MUGA PIT', 'Defeat 3 hardcore challengers (£420)');
        cb.onToast(`SIDE JOB: ${spec.title.toUpperCase()} · 3 CHALLENGERS (£${spec.rewardCash})`, 'spray');
        break;
      }
    }

    return true;
  }

  public update(
    dt: number,
    player: SideMissionPlayerContext,
    map: MapData,
    cb: SideMissionCallbacks
  ): void {
    if (this.startCooldown > 0) {
      this.startCooldown = Math.max(0, this.startCooldown - dt);
    }

    // If a Story Mission starts while free-roaming, automatically cancel any side job
    if (player.storyActive) {
      if (this.activeId) {
        this.abandon(cb, true);
      }
      return;
    }

    // Check if Devon stepped/drove onto one of the 4 glowing CYAN side-job start markers
    if (!this.activeId) {
      if (this.startCooldown <= 0) {
        const starts = this.getStartPoints(map);
        for (let i = 0; i < starts.length; i++) {
          const sp = starts[i];
          if (Math.hypot(player.x - sp.x, player.y - sp.y) <= sp.radius) {
            this.startSideMission(sp.id, map, cb, false);
            break;
          }
        }
      }
      return;
    }

    // Countdown timer check
    if (this.timerSeconds !== null) {
      this.timerSeconds = Math.max(0, this.timerSeconds - dt);
      if (this.timerSeconds <= 0) {
        this.fail('TIME EXPIRED — SIDE JOB FAILED', cb);
        return;
      }
    }

    switch (this.activeId) {
      case 'chop_shop_boost':
        this.updateChopShopBoost(player, map, cb);
        break;
      case 'bblock_corner_sweep':
        this.updateCornerSweep(player, map, cb);
        break;
      case 'alley_pack_run':
        this.updateAlleyPackRun(player, cb);
        break;
      case 'muga_pit_fight':
        this.updateMugaPitFight(player, map, cb);
        break;
    }
  }

  private updateChopShopBoost(
    player: SideMissionPlayerContext,
    map: MapData,
    cb: SideMissionCallbacks
  ): void {
    const bc = this.boostCar;
    if (!bc) return;

    if (this.stage === 0) {
      // Waiting for Devon to get close to the marked sports hatch/coupe to boost it
      if (Math.hypot(player.x - bc.x, player.y - bc.y) <= 68) {
        bc.stolenByPlayer = true;
        this.stage = 1;
        cb.onMountBoostCar(bc);
        const chop = getIronworksChopShopPoint(map);
        this.objectiveText = 'DELIVER BOOSTED WHIP TO IRONWORKS CHOP SHOP';
        this.progressLabel = 'STEP 2/2 · DELIVER TO IRONWORKS';
        this.activeMarker = {
          x: chop.x,
          y: chop.y,
          radius: 95,
          label: 'IRONWORKS CHOP SHOP',
        };
        cb.onSetGpsTo(chop.x, chop.y, 'IRONWORKS CHOP SHOP', 'Deliver boosted whip before timer hits 0!');
        cb.onToast('WHIP BOOSTED! FLOOR IT TO IRONWORKS CHOP SHOP!', 'spray');
      }
    } else if (this.stage === 1) {
      const chop = getIronworksChopShopPoint(map);
      if (player.mode === 'driving' && Math.hypot(player.x - chop.x, player.y - chop.y) <= 105) {
        this.complete(cb);
      }
    }
  }

  private updateCornerSweep(
    player: SideMissionPlayerContext,
    map: MapData,
    cb: SideMissionCallbacks
  ): void {
    const marker = this.activeMarker;
    if (!marker) return;

    if (this.stage === 0) {
      if (Math.hypot(player.x - marker.x, player.y - marker.y) <= 460) {
        this.stage = 1;
        const offsets: Array<[number, number, SideMissionEnemySpawn['weapon'], boolean]> = [
          [-58, -42, 'serrated', false],
          [62, -38, 'tactical', false],
          [-52, 54, 'serrated', false],
          [58, 48, 'tactical', false],
        ];
        offsets.forEach(([ox, oy, weapon, isShotgunner], idx) => {
          const p = findClearSidePoint(marker.x + ox, marker.y + oy, 20, map);
          cb.onSpawnSideEnemy({
            tag: 'side_bblock_guard',
            x: p.x,
            y: p.y,
            weapon,
            hp: idx === 3 ? 115 : 88,
            outfitColor: idx === 3 ? '#09090b' : idx % 2 === 0 ? '#18181b' : '#111827',
            accentColor: idx === 3 ? '#f59e0b' : '#ef4444',
            shoutText:
              idx === 3
                ? 'Heavy steel! Back off our courtyard!'
                : idx === 0
                ? 'B-Block courtyard! Rush him!'
                : undefined,
            isShotgunner,
          });
        });
        this.objectiveText = 'ELIMINATE ALL 4 B-BLOCK CORNER GUARDS (0/4)';
        this.progressLabel = '0/4 GUARDS';
      }
    } else if (this.stage === 1) {
      const alive = cb.onCountAliveSideEnemies('side_bblock_guard');
      const eliminated = Math.max(0, 4 - alive);
      this.objectiveText = `ELIMINATE B-BLOCK CORNER GUARDS (${eliminated}/4)`;
      this.progressLabel = `${eliminated}/4 GUARDS`;
      const nearest = cb.onFindNearestAliveSideEnemy?.('side_bblock_guard');
      if (nearest) {
        this.activeMarker = { x: nearest.x, y: nearest.y, radius: 55, label: 'B-BLOCK GUARD' };
      }
      if (alive === 0) {
        this.complete(cb);
      }
    }
  }

  private updateAlleyPackRun(player: SideMissionPlayerContext, cb: SideMissionCallbacks): void {
    const nextIdx = this.checkpoints.findIndex((c) => !c.done);
    if (nextIdx === -1) {
      this.complete(cb);
      return;
    }
    const target = this.checkpoints[nextIdx];
    this.activeMarker = { x: target.x, y: target.y, radius: 56, label: target.label };
    const dist = Math.hypot(player.x - target.x, player.y - target.y);

    if (dist <= 62) {
      // Must be on foot or riding a two-wheeler (e-bike, Lime scooter, Sur-Ron, moped) — NOT inside a car!
      if (player.mode === 'driving') {
        this.objectiveText = 'EXIT CAR! USE E-BIKE, SCOOTER, SUR-RON OR FOOT FOR ALLEY DROP';
        return;
      }
      target.done = true;
      const doneCount = this.checkpoints.filter((c) => c.done).length;
      this.progressLabel = `${doneCount}/${this.checkpoints.length} DROPS`;
      if (doneCount >= this.checkpoints.length) {
        this.complete(cb);
      } else {
        const nextPt = this.checkpoints[doneCount];
        this.objectiveText = `ALLEY PACK RUN (${doneCount}/4) · NEXT: ${nextPt.label}`;
        this.activeMarker = { x: nextPt.x, y: nextPt.y, radius: 56, label: nextPt.label };
        cb.onSetGpsTo(nextPt.x, nextPt.y, nextPt.label, `${doneCount}/4 Drops Done`);
        cb.onToast(`PACK DROPPED (${doneCount}/4)!`, 'spray');
      }
    }
  }

  private updateMugaPitFight(
    player: SideMissionPlayerContext,
    map: MapData,
    cb: SideMissionCallbacks
  ): void {
    const muga = getMillbrookMugaCenter(map);

    if (this.stage === 0) {
      // Wait for Devon to step into the Millbrook Court MUGA cage on foot
      if (player.mode === 'onfoot' && Math.hypot(player.x - muga.x, player.y - muga.y) <= 135) {
        this.stage = 1;
        this.spawnPitWave(1, muga, map, cb);
      }
      return;
    }

    if (this.stage === 1) {
      const alive = cb.onCountAliveSideEnemies('side_muga_challenger');
      const nearest = cb.onFindNearestAliveSideEnemy?.('side_muga_challenger');
      if (nearest) {
        this.activeMarker = {
          x: nearest.x,
          y: nearest.y,
          radius: 52,
          label: `CHALLENGER ${this.pitWave}/3`,
        };
      }
      if (alive === 0) {
        if (this.pitWave < 3) {
          this.spawnPitWave(this.pitWave + 1, muga, map, cb);
        } else {
          this.complete(cb);
        }
      }
    }
  }

  private spawnPitWave(
    wave: number,
    muga: { x: number; y: number },
    map: MapData,
    cb: SideMissionCallbacks
  ): void {
    this.pitWave = wave;
    const configs: Array<{ weapon: SideMissionEnemySpawn['weapon']; hp: number; shout: string; outfit: string }> = [
      { weapon: 'fists', hp: 95, shout: 'Round 1! Hands up in the cage!', outfit: '#1e293b' },
      { weapon: 'serrated', hp: 115, shout: 'Round 2! Bringing sharp steel to Millbrook!', outfit: '#7f1d1d' },
      { weapon: 'tactical', hp: 138, shout: 'Final Round! Nobody leaves my MUGA standing!', outfit: '#09090b' },
    ];
    const cfg = configs[Math.min(configs.length - 1, wave - 1)];
    const sp = findClearSidePoint(muga.x + (wave % 2 === 0 ? -42 : 42), muga.y, 18, map);
    cb.onSpawnSideEnemy({
      tag: 'side_muga_challenger',
      x: sp.x,
      y: sp.y,
      weapon: cfg.weapon,
      hp: cfg.hp,
      outfitColor: cfg.outfit,
      accentColor: '#22d3ee',
      shoutText: cfg.shout,
    });
    this.objectiveText = `MUGA PIT FIGHT · DEFEAT CHALLENGER ${wave}/3`;
    this.progressLabel = `ROUND ${wave}/3`;
    this.activeMarker = { x: sp.x, y: sp.y, radius: 55, label: `CHALLENGER ${wave}/3` };
    cb.onToast(`MUGA PIT FIGHT — ROUND ${wave}/3!`, 'heat');
  }

  private complete(cb: SideMissionCallbacks): void {
    if (!this.activeId) return;
    const spec = this.getSpec(this.activeId);
    cb.onClearSideEnemies();
    cb.onGrantBankedCash(spec.rewardCash, spec.title);
    cb.onPlayCash();
    cb.onClearGps();
    cb.onToast(
      `SIDE JOB COMPLETE: ${spec.title.toUpperCase()} · +£${spec.rewardCash} BANKED!`,
      'cash'
    );
    this.completedCount++;
    this.activeId = null;
    this.stage = 0;
    this.timerSeconds = null;
    this.objectiveText = '';
    this.progressLabel = '';
    this.boostCar = null;
    this.checkpoints = [];
    this.activeMarker = null;
    this.pitWave = 0;
    this.startCooldown = 5.0;
  }

  private fail(reason: string, cb: SideMissionCallbacks): void {
    cb.onClearSideEnemies();
    cb.onClearGps();
    cb.onToast(reason, 'heat');
    this.activeId = null;
    this.stage = 0;
    this.timerSeconds = null;
    this.objectiveText = '';
    this.progressLabel = '';
    this.boostCar = null;
    this.checkpoints = [];
    this.activeMarker = null;
    this.pitWave = 0;
    this.startCooldown = 4.0;
  }

  public getHudSnapshot(): SideMissionHudState | null {
    if (!this.activeId) return null;
    const spec = this.getSpec(this.activeId);
    return {
      id: this.activeId,
      title: spec.title,
      objectiveText: this.objectiveText,
      rewardCash: spec.rewardCash,
      timerSeconds: this.timerSeconds !== null ? Math.ceil(this.timerSeconds) : null,
      progressLabel: this.progressLabel || undefined,
    };
  }

  /**
   * Renders glowing CYAN side-job start rings (when free-roaming) and active CYAN objective rings / boost whip.
   */
  public drawWorldMarkers(
    ctx: CanvasRenderingContext2D,
    map: MapData,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number,
    storyActive: boolean
  ): void {
    if (storyActive) return;

    const pulse = 0.65 + 0.35 * Math.sin(time * 5.2);

    // 1. Free-roam PURPLE start markers when no side job is active
    if (!this.activeId) {
      const starts = this.getStartPoints(map);
      for (let i = 0; i < starts.length; i++) {
        const sp = starts[i];
        if (!isInViewportFrustum(sp.x, sp.y, 110, 110, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
          continue;
        }
        ctx.save();
        ctx.fillStyle = `rgba(168, 85, 247, ${0.15 + 0.1 * pulse})`;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.radius * 0.72, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.radius * 0.72 + pulse * 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(24, 10, 42, 0.94)';
        ctx.fillRect(sp.x - 76, sp.y - 12, 152, 24);
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sp.x - 76, sp.y - 12, 152, 24);
        ctx.fillStyle = '#e9d5ff';
        ctx.font = '900 8.5px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`SIDE MISSION · £${sp.rewardCash}`, sp.x, sp.y - 3);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '800 7.5px ui-monospace, Menlo, monospace';
        ctx.fillText(sp.title, sp.x, sp.y + 6);
        ctx.restore();
      }
      return;
    }

    // 2. Active PURPLE objective marker ring
    if (this.activeMarker) {
      const m = this.activeMarker;
      if (isInViewportFrustum(m.x, m.y, 140, 140, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        ctx.save();
        ctx.fillStyle = `rgba(168, 85, 247, ${0.16 + 0.12 * pulse})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.radius * 0.75, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.radius * 0.75 + pulse * 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#2e1065';
        ctx.fillRect(m.x - 74, m.y - m.radius * 0.75 - 22, 148, 18);
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(m.x - 74, m.y - m.radius * 0.75 - 22, 148, 18);
        ctx.fillStyle = '#f3e8ff';
        ctx.font = '900 8.5px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.label, m.x, m.y - m.radius * 0.75 - 13);
        ctx.restore();
      }
    }

    // 3. Parked boost sports hatch/coupe (when not yet stolen)
    if (this.boostCar && !this.boostCar.stolenByPlayer) {
      const bc = this.boostCar;
      if (isInViewportFrustum(bc.x, bc.y, 90, 90, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        ctx.save();
        ctx.translate(bc.x, bc.y);
        ctx.rotate(bc.angle);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.roundRect(-34, -18, 70, 38, 7);
        ctx.fill();
        ctx.fillStyle = bc.bodyColor;
        ctx.beginPath();
        ctx.roundRect(-32, -16, 64, 32, 6);
        ctx.fill();
        ctx.strokeStyle = '#cffafe';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = bc.roofColor;
        ctx.beginPath();
        ctx.roundRect(-14, -12, 26, 24, 4);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(29, -12, 3, 7);
        ctx.fillRect(29, 5, 3, 7);
        ctx.restore();
      }
    }
  }
}
