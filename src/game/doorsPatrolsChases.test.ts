import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildLondonMap } from './mapData';
import {
  DOOR_MAX_OPEN_RAD,
  DOOR_TRANSITION_DURATION_SEC,
  drawDynamicHingedDoors,
  stepDoorOpenValue,
} from './vehicleRenderer';
import {
  NpcCrimeAndCrashManager,
  TARGET_AMBIENT_PATROL_CARS,
  TARGET_AMBIENT_POLICE_CYCLISTS,
} from './npcCrimeSystem';
import {
  LondonLifeCallbacks,
  LondonLifeManager,
  TWO_WHEELER_CHASE_DESPAWN_RADIUS,
  TWO_WHEELER_CHASE_MAX_ACTIVE,
} from './londonLife';
import { Pedestrian, TrafficVehicle } from './types';

function makeNoopCallbacks(): LondonLifeCallbacks {
  return {
    onToast: () => {},
    onAdjustCash: () => true,
    onHealPlayer: () => {},
    onDamagePlayer: () => {},
    onReduceWantedStars: () => {},
    onBuskerNote: () => {},
    onPigeonScatter: () => {},
    onBarberTrimSfx: () => {},
    onCrimeNearPedestrians: () => {},
  };
}

function makeMockTrafficVehicle(id: number, x: number, y: number, speed = 135): TrafficVehicle {
  return {
    id,
    kind: 'saloon',
    x,
    y,
    vx: speed,
    vy: 0,
    angle: 0,
    speed,
    targetSpeed: speed,
    maxSpeed: 210,
    width: 30,
    length: 60,
    collisionRadius: 20,
    bodyColor: '#334155',
    roofColor: '#475569',
    fromNodeId: 0,
    toNodeId: 1,
    hp: 100,
    maxHp: 100,
    hitFlashTimer: 0,
    stoppedTimer: 0,
    abandoned: false,
  };
}

function makeMockPed(id: number, x: number, y: number): Pedestrian {
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    angle: 0,
    radius: 10,
    walkCycle: 0,
    walkSpeed: 60,
    jacketColor: '#1e293b',
    pantsColor: '#0f172a',
    skinTone: '#8d5524',
    hasHat: false,
    hasBag: false,
    behavior: 'walking',
    behaviorTimer: 0,
    phonePersonality: 0.5,
    focusX: 0,
    focusY: 0,
    wanderAngle: 0,
    wanderTimer: 2,
    koTimer: 0,
    hitFlashTimer: 0,
  };
}

describe('Dynamic Hinged Vehicle Doors, Ambient Met Patrols, Hit-and-Run Chases & Moped/Sur-Ron Pursuits', () => {
  it('interpolates hinged doors smoothly over 0.25s and pivots outward by ±0.95 rad', () => {
    assert.equal(DOOR_TRANSITION_DURATION_SEC, 0.25);
    assert.equal(DOOR_MAX_OPEN_RAD, 0.95);

    let open = 0;
    open = stepDoorOpenValue(open, 1, 0.125);
    assert.ok(Math.abs(open - 0.5) < 1e-6, `Expected 0.5 halfway through 0.25s, got ${open}`);
    open = stepDoorOpenValue(open, 1, 0.125);
    assert.equal(open, 1);

    // Smooth close back down to 0 over 0.25s
    open = stepDoorOpenValue(open, 0, 0.125);
    assert.ok(Math.abs(open - 0.5) < 1e-6);
    open = stepDoorOpenValue(open, 0, 0.2);
    assert.equal(open, 0);

    // Verify hinge-pivot rotation calls on a mock 2D canvas context
    const rotations: number[] = [];
    const mockCtx = {
      save() {},
      restore() {},
      translate() {},
      rotate(r: number) {
        rotations.push(r);
      },
      beginPath() {},
      roundRect() {},
      fill() {},
      stroke() {},
      fillRect() {},
      strokeRect() {},
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
    } as unknown as CanvasRenderingContext2D;

    drawDynamicHingedDoors(mockCtx, 33, 17, 'saloon', '#f8fafc', '#facc15', {
      leftDoorOpen: 1,
      rightDoorOpen: 1,
      rearLeftDoorOpen: 0.5,
      rearRightDoorOpen: 0,
    });
    assert.equal(rotations.length, 3, 'Expected 3 open doors (FL, FR, RL) to pivot outward');
    assert.ok(Math.abs(rotations[0] - -0.95) < 1e-6);
    assert.ok(Math.abs(rotations[1] - 0.95) < 1e-6);
    assert.ok(Math.abs(rotations[2] - -0.475) < 1e-6);
  });

  it('maintains 3-5 ambient Met Police patrol cars and 1-2 cyclists cruising at 0 Wanted Stars', () => {
    const map = buildLondonMap();
    const mgr = new NpcCrimeAndCrashManager();
    const focusX = 12000;
    const focusY = 12000;

    for (let step = 0; step < 30; step++) {
      mgr.update(0.1, step * 0.1, [], [], map, undefined, focusX, focusY);
    }

    assert.ok(
      mgr.ambientPatrolCars.length >= 3 && mgr.ambientPatrolCars.length <= 5,
      `Expected 3-5 ambient Met patrol cars, got ${mgr.ambientPatrolCars.length}`
    );
    assert.equal(mgr.ambientPatrolCars.length, TARGET_AMBIENT_PATROL_CARS);
    assert.ok(
      mgr.ambientPoliceCyclists.length >= 1 && mgr.ambientPoliceCyclists.length <= 2,
      `Expected 1-2 ambient Met police cyclists, got ${mgr.ambientPoliceCyclists.length}`
    );
    assert.equal(mgr.ambientPoliceCyclists.length, TARGET_AMBIENT_POLICE_CYCLISTS);

    for (const pc of mgr.ambientPatrolCars) {
      assert.ok(Number.isFinite(pc.x) && Number.isFinite(pc.y));
      assert.ok(pc.speed > 0, 'Ambient Met patrol cars must actively drive');
    }
  });

  it('handles AI ped hit Stop & Police Questioning + UK Ambulance Pickup with swinging doors', () => {
    const map = buildLondonMap();
    const mgr = new NpcCrimeAndCrashManager();
    const londonLife = new LondonLifeManager();
    londonLife.reset(map);

    const car = makeMockTrafficVehicle(10, 12000, 12000, 140);
    const ped = makeMockPed(20, 12035, 12000);
    let ambulanceDispatches = 0;

    // Roll >= 0.5 => Stop & Police Questioning + Ambulance Pickup
    const reaction = mgr.handleAiVehicleHitPedestrian(
      car,
      ped,
      1.0,
      map,
      {
        onDispatchAmbulance: (ax, ay, skin, jacket) => {
          ambulanceDispatches++;
          londonLife.reportCasualty(ax, ay, map, skin, jacket);
        },
      },
      0.75
    );

    assert.equal(reaction, 'stop_and_check');
    assert.equal(ambulanceDispatches, 1, 'Expected boxy UK ambulance to be dispatched');
    assert.equal(londonLife.ambulances.length, 1);
    assert.equal(mgr.pedHitIncidents.length, 1);
    assert.equal(mgr.pedHitIncidents[0].speechText, "Oh no, I didn't see him!");

    // Advance simulation until driver door swings open and Met cruiser arrives & questions driver
    let sawQuestioning = false;
    let sawCarDoorOpen = false;
    let sawPoliceDoorOpen = false;
    for (let step = 0; step < 80; step++) {
      mgr.update(0.1, 1.0 + step * 0.1, [car], [], map, undefined, car.x, car.y);
      if ((car.leftDoorOpen ?? 0) > 0.8) sawCarDoorOpen = true;
      const inc = mgr.pedHitIncidents[0];
      if (inc && inc.stage === 'police_questioning') sawQuestioning = true;
      if (inc && inc.policeLeftDoorOpen > 0.8) sawPoliceDoorOpen = true;
    }

    assert.ok(sawCarDoorOpen, 'AI car driver door should swing open when driver exits to check');
    assert.ok(sawQuestioning, 'Responding Met Police officer should question driver at scene');
    assert.ok(sawPoliceDoorOpen, 'Responding Met Police cruiser doors should swing open');
  });

  it('handles AI ped hit Hit-and-Run Police Chase until Met cruiser boxes in and arrests fleeing driver', () => {
    const map = buildLondonMap();
    const mgr = new NpcCrimeAndCrashManager();
    const fleeingCar = makeMockTrafficVehicle(99, 12000, 12000, 145);
    const ped = makeMockPed(30, 12028, 12000);

    // Seed ambient patrol cars near the scene first so one diverts directly into the chase!
    mgr.update(0.1, 0.1, [fleeingCar], [], map, undefined, 12000, 12000);

    // Roll < 0.5 => Hit-and-Run Police Chase
    const reaction = mgr.handleAiVehicleHitPedestrian(fleeingCar, ped, 1.0, map, undefined, 0.15);
    assert.equal(reaction, 'hit_and_run');
    assert.equal(mgr.hitAndRunChases.length, 1);
    assert.equal(fleeingCar.roadRageText, "Nah I'm not getting nicked!");

    let sawBothDoorsOpen = false;
    let sawArrestStage = false;
    for (let step = 0; step < 260; step++) {
      // Move fleeing car while it is not locked by box-in
      if ((fleeingCar.incidentLockTimer ?? 0) <= 0) {
        fleeingCar.x += 12;
      }
      mgr.update(0.1, 1.0 + step * 0.1, [fleeingCar], [], map, undefined, fleeingCar.x, fleeingCar.y);
      const ch = mgr.hitAndRunChases[0];
      if (ch) {
        if (ch.stage === 'arresting' || ch.stage === 'escorting') sawArrestStage = true;
        if (ch.leftDoorOpen > 0.7 && (fleeingCar.leftDoorOpen ?? 0) > 0.7) {
          sawBothDoorsOpen = true;
        }
      }
    }

    assert.ok(sawArrestStage, 'Hit-and-run chase must progress to boxing in and arresting the fleeing driver');
    assert.ok(sawBothDoorsOpen, 'Both Met cruiser and fleeing car doors should swing open during arrest');
    assert.ok(mgr.totalArrestsCompleted >= 1, 'Completed hit-and-run arrest should be tallied');
  });

  it('spawns, updates, caps (max 2 within 1400px), and despawns (>1700px) ambient moped & Sur-Ron police chases', () => {
    const map = buildLondonMap();
    const ll = new LondonLifeManager();
    ll.reset(map);

    const chase1 = ll.spawnTwoWheelerPoliceChase(12000, 12000, map, 'moped', 'patrol_car');
    const chase2 = ll.spawnTwoWheelerPoliceChase(12000, 12000, map, 'surron', 'police_cyclists');
    const chase3 = ll.spawnTwoWheelerPoliceChase(12000, 12000, map, 'moped', 'patrol_car');

    assert.ok(chase1 !== null);
    assert.ok(chase2 !== null);
    assert.equal(chase3, null, `Must enforce max ${TWO_WHEELER_CHASE_MAX_ACTIVE} active chases`);
    assert.equal(ll.twoWheelerChases.length, 2);
    assert.equal(chase2!.cyclists.length, 2, 'Police cyclist pursuit should spawn 2 Met cyclists');
    assert.equal(ll.getTwoWheelerChaseSirens().length, 2);

    // Step simulation nearby and verify movement stays finite & non-NaN
    const cb = makeNoopCallbacks();
    const startX = chase1!.riderX;
    for (let s = 0; s < 20; s++) {
      ll.update(0.1, s * 0.1, 12000, 12000, 0, 0, 'onfoot', 0, 0, map, [], cb);
    }
    assert.ok(
      Math.hypot(chase1!.riderX - startX, chase1!.riderY - chase1!.riderY) >= 0 &&
        Number.isFinite(chase1!.policeCarX)
    );

    // Move Devon > 1,700px away and verify clean despawn
    ll.update(
      0.1,
      5.0,
      chase1!.riderX + TWO_WHEELER_CHASE_DESPAWN_RADIUS + 400,
      chase1!.riderY + TWO_WHEELER_CHASE_DESPAWN_RADIUS + 400,
      0,
      0,
      'onfoot',
      0,
      0,
      map,
      [],
      cb
    );
    assert.equal(ll.twoWheelerChases.length, 0, 'Chases must despawn cleanly when >1,700px from Devon');
  });
});
