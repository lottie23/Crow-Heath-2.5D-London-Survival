import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { buildLondonMap } from './mapData';
import { CommunityLandmarksManager } from './communityLandmarks';
import {
  SoundEngine,
  THUNDER_SFX_COOLDOWN_MS,
  VEHICLE_IMPACT_SFX_COOLDOWN_MS,
} from './audio';
import { drawVehicleHeadlightBeams } from './vehicleRenderer';
import { drawAtmosphericDuskAndRain } from './environmentRenderer';
import { computeAtmosphereState } from './atmosphere';
import {
  InteriorManager,
  SUPERMARKET_INTERIOR_TITLE,
  POLICE_STATION_STAFF,
  HOSPITAL_STAFF,
} from './interiors';
import {
  MINICAB_FARE,
  HUSTLE_GPS_COLOR,
  MINICAB_DESTINATIONS,
  resolveMinicabDestinationCoords,
  shouldSuppressDuplicateHudBanner,
} from './releasePolish';
import { spawnInitialTraffic } from './traffic';
import { LondonLifeManager } from './londonLife';
import { isPointOnStreetRoadway } from './streetLife';

describe('Final Upgrade Pass — Mosque, Audio, Phone, Traffic, Dog Walkers & Interior Bugfixes', () => {
  it('renders CROW HEATH CENTRAL MOSQUE as dedicated central_mosque architecture with no overlapping square box', () => {
    const map = buildLondonMap();
    const allBuildings = map.cityGrid.flatMap((row) => row.flatMap((cell) => cell.buildings));
    const mosque = allBuildings.find((b) => b.id === 'crow_heath_central_mosque_bldg');
    assert.ok(mosque, 'crow_heath_central_mosque_bldg must exist on the map');
    assert.equal(mosque.style, 'central_mosque');
    assert.equal(mosque.blockName, 'CROW HEATH CENTRAL MOSQUE');

    // Ensure no generic building overlaps the mosque footprint
    const overlapping = allBuildings.filter(
      (b) =>
        b.id !== mosque.id &&
        b.x < mosque.x + mosque.w &&
        b.x + b.w > mosque.x &&
        b.y < mosque.y + mosque.h &&
        b.y + b.h > mosque.y
    );
    assert.equal(
      overlapping.length,
      0,
      `Expected zero overlapping generic buildings on mosque footprint, found: ${overlapping.map((b) => b.id).join(', ')}`
    );

    // Ensure CommunityLandmarksManager populates the mosque forecourt with Muslim congregants off-road
    const clm = new CommunityLandmarksManager();
    clm.reset(map);
    const mosqueLm = clm.landmarks.find((l) => l.kind === 'neighbourhood_mosque');
    assert.ok(mosqueLm, 'Mosque community landmark must exist');
    assert.equal(mosqueLm.name, 'CROW HEATH CENTRAL MOSQUE');
    assert.ok(mosqueLm.npcs.length >= 8, 'Expected at least 8 congregants outside the mosque');
    for (const npc of mosqueLm.npcs) {
      assert.equal(
        isPointOnStreetRoadway(npc.x, npc.y, map, 4),
        false,
        `Mosque congregant at (${npc.x}, ${npc.y}) must stay off road asphalt`
      );
    }
  });

  it('enforces a strict 1.0-second global cooldown on softened vehicle impact audio', () => {
    assert.equal(VEHICLE_IMPACT_SFX_COOLDOWN_MS, 1000);
    const sfx = new SoundEngine();
    assert.equal(sfx.tryConsumeVehicleImpactCooldown(1000), true, 'First collision impact should fire');
    assert.equal(sfx.tryConsumeVehicleImpactCooldown(1200), false, 'Impact 200ms later must be blocked');
    assert.equal(sfx.tryConsumeVehicleImpactCooldown(1999), false, 'Impact 999ms later must be blocked');
    assert.equal(sfx.tryConsumeVehicleImpactCooldown(2000), true, 'Impact 1000ms later should be allowed');
    assert.equal(sfx.tryConsumeVehicleImpactCooldown(2450), false, 'Immediate pileup bump must be blocked');
  });

  it('always displays SUPERMARKET — 24H CCTV RECORDING when entering a supermarket, never neighbouring shop names', () => {
    assert.equal(SUPERMARKET_INTERIOR_TITLE, 'SUPERMARKET — 24H CCTV RECORDING');
    const mgr = new InteriorManager();
    mgr.enter(
      'supermarket',
      { x: 12410, y: 12214, angle: 0 },
      {
        shopId: 'fadez_adjacent_test',
        shopName: 'FADEZ HAIR & BARBERS',
      }
    );
    assert.equal(mgr.shopTitle, 'SUPERMARKET — 24H CCTV RECORDING');
    assert.notEqual(mgr.shopTitle, 'FADEZ HAIR & BARBERS');
  });

  it('deduplicates ARRESTED, PROCESSED & BAILED, and HOSPITALIZED HUD banners without blocking unrelated toasts', () => {
    assert.equal(
      shouldSuppressDuplicateHudBanner('ARRESTED — ESCORTED TO CROW HEATH CUSTODY', [
        'ARRESTED — PROCESSED & BAILED',
      ]),
      true
    );
    assert.equal(
      shouldSuppressDuplicateHudBanner('PROCESSED & BAILED — £200 FINE', [
        'CROW HEATH POLICE STATION — PROCESSED & BAILED',
      ]),
      true
    );
    assert.equal(
      shouldSuppressDuplicateHudBanner('HOSPITALIZED — CROW HEATH GENERAL', [
        'HOSPITALIZED — DISCHARGED FROM A&E',
      ]),
      true
    );
    assert.equal(
      shouldSuppressDuplicateHudBanner('MINICAB ARRIVED — £25 FARE PAID', [
        'HOSPITALIZED — CROW HEATH GENERAL',
      ]),
      false
    );
    assert.equal(
      shouldSuppressDuplicateHudBanner('ARRESTED — ESCORTED TO CROW HEATH CUSTODY', [null]),
      false
    );
  });

  it('populates Police Station with Custody Sergeant behind desk and Hospital with 2+ NHS Doctors & Nurses', () => {
    const sgt = POLICE_STATION_STAFF.find((s) => s.role === 'sergeant');
    assert.ok(sgt, 'POLICE_STATION_STAFF must include a Custody Sergeant');
    assert.ok(POLICE_STATION_STAFF.length >= 3, 'POLICE_STATION_STAFF should include sergeant + Met officers');

    const doctors = HOSPITAL_STAFF.filter((s) => s.role === 'doctor');
    const nurses = HOSPITAL_STAFF.filter((s) => s.role === 'nurse');
    assert.ok(doctors.length >= 2, `Expected >= 2 NHS Doctors, found ${doctors.length}`);
    assert.ok(nurses.length >= 2, `Expected >= 2 NHS Nurses, found ${nurses.length}`);
  });

  it('provides £25 Minicab destinations and vibrant Purple Hustle GPS routing', () => {
    const map = buildLondonMap();
    assert.equal(MINICAB_FARE, 25);
    assert.equal(HUSTLE_GPS_COLOR, '#a855f7');
    assert.ok(MINICAB_DESTINATIONS.length >= 5, 'Expected at least 5 key London Minicab districts');
    for (const dest of MINICAB_DESTINATIONS) {
      const coords = resolveMinicabDestinationCoords(dest.id, map);
      assert.ok(Number.isFinite(coords.x) && Number.isFinite(coords.y), `Valid coords for ${dest.id}`);
      assert.ok(coords.x > 100 && coords.x < map.worldSize - 100);
      assert.ok(coords.y > 100 && coords.y < map.worldSize - 100);
    }
  });

  it('spawns red double-decker buses, red Royal Mail vans near the roundabout, and off-road XL Bully / Staffy dog walkers', () => {
    const map = buildLondonMap();
    const vehicles = spawnInitialTraffic(map, 42);

    const buses = vehicles.filter((v) => v.kind === 'double_decker_bus');
    assert.ok(buses.length >= 1, 'Expected red double-decker London buses in traffic');

    const royalMailVans = vehicles.filter((v) => v.isRoyalMail === true);
    assert.ok(royalMailVans.length >= 2, `Expected >= 2 Royal Mail vans, found ${royalMailVans.length}`);
    for (const van of royalMailVans) {
      assert.equal(van.bodyColor, '#dc2626', 'Royal Mail vans must be pillar-box red (#dc2626)');
    }
    const nearRoundabout = royalMailVans.some((v) => Math.hypot(v.x - 12000, v.y - 12000) < 1600);
    assert.ok(nearRoundabout, 'At least one Royal Mail van should circulate near the post-box roundabout');

    const life = new LondonLifeManager();
    life.reset(map);
    assert.ok(life.dogWalkers.length >= 6, `Expected >= 6 estate dog walkers, found ${life.dogWalkers.length}`);
    const hasBully = life.dogWalkers.some((w) => w.dogBreed === 'xl_bully');
    const hasStaffy = life.dogWalkers.some((w) => w.dogBreed === 'staffy');
    assert.ok(hasBully && hasStaffy, 'Must include both XL Bully and Staffy dog walkers');

    for (const w of life.dogWalkers) {
      assert.equal(
        isPointOnStreetRoadway(w.x, w.y, map, 10),
        false,
        `Dog walker #${w.id} at (${w.x}, ${w.y}) must stay off road asphalt`
      );
      assert.equal(
        isPointOnStreetRoadway(w.dogX, w.dogY, map, 10),
        false,
        `Dog #${w.id} (${w.dogName}) at (${w.dogX}, ${w.dogY}) must stay off road asphalt`
      );
    }

    // Verify defensive barking triggers when a fight erupts nearby
    const sample = life.dogWalkers[0];
    life.triggerNearbyDogBarks(sample.dogX + 35, sample.dogY - 15, 220);
    assert.ok(sample.barkTimer > 0, 'Dog should start barking defensively during nearby fights');
    assert.ok(sample.barkText && sample.barkText.includes('WOOF'), 'Bark bubble text should include WOOF');
  });

  it('enforces an 8.0-second cooldown on distant storm thunder rumbles', () => {
    assert.equal(THUNDER_SFX_COOLDOWN_MS, 8000);
    const sfx = new SoundEngine();
    assert.equal(sfx.tryConsumeThunderCooldown(8000), true, 'First thunder rumble should trigger');
    assert.equal(sfx.tryConsumeThunderCooldown(11000), false, 'Thunder 3s later must be suppressed');
    assert.equal(sfx.tryConsumeThunderCooldown(15999), false, 'Thunder 7.999s later must be suppressed');
    assert.equal(sfx.tryConsumeThunderCooldown(16000), true, 'Thunder 8s later should trigger cleanly');
  });

  it('projects volumetric vehicle headlight cones at night/dusk and skips them in bright daylight', () => {
    let fillCalls = 0;
    const mockGrad = { addColorStop: () => {} };
    const mockCtx = {
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: () => {},
      createLinearGradient: () => mockGrad,
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      closePath: () => {},
      fill: () => {
        fillCalls++;
      },
      fillStyle: '',
    } as unknown as CanvasRenderingContext2D;

    // Bright daylight -> skips beams completely
    drawVehicleHeadlightBeams(mockCtx, 100, 100, 0, 56, 26, 0.05, false, false);
    assert.equal(fillCalls, 0, 'Should not draw headlight beams in bright daylight');

    // Dusk/Night -> draws left cone, right cone, and rear brake glow pool
    drawVehicleHeadlightBeams(mockCtx, 100, 100, 0.4, 56, 26, 0.85, true, true);
    assert.equal(fillCalls, 3, 'Should draw dual headlight cones + rear brake glow at night');
  });

  it('renders layered storm rain and high-speed peripheral motion streaks cleanly', () => {
    let strokeCalls = 0;
    const mockGrad = { addColorStop: () => {} };
    const mockCtx = {
      save: () => {},
      restore: () => {},
      createRadialGradient: () => mockGrad,
      fillRect: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      arc: () => {},
      stroke: () => {
        strokeCalls++;
      },
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
    } as unknown as CanvasRenderingContext2D;

    const atmo = computeAtmosphereState(90);
    atmo.rainIntensity = 0.85;
    atmo.lightningFlash = 0.4;
    drawAtmosphericDuskAndRain(mockCtx, 1280, 720, 12000, 12000, 14.5, atmo, 96);
    assert.ok(strokeCalls >= 3, 'Should draw far rain, near rain, ripples, and >58 MPH speed lines');
  });
});
