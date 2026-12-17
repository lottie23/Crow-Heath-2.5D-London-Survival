import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeAtmosphereState,
  DAY_CYCLE_DURATION_SEC,
  DAY_CYCLE_START_HOUR,
  formatClockHours,
  WEATHER_STAGE_DURATION_SEC,
} from './atmosphere';
import { buildLondonMap } from './mapData';
import {
  applySpeedCameraFine,
  findActiveFoodShop,
  GATSO_FINE_AMOUNT,
  GATSO_SPEED_THRESHOLD,
  getZoneName,
  isInsideSafeHouseDriveway,
  purchaseTakeawayFood,
} from './physics';
import { SOUTH_LONDON_CONVERSATIONS } from './streetLife';

test('formatClockHours formats 24h UK clock strings cleanly', () => {
  assert.equal(formatClockHours(0), '00:00');
  assert.equal(formatClockHours(6.5), '06:30');
  assert.equal(formatClockHours(15.5), '15:30');
  assert.equal(formatClockHours(23.75), '23:45');
  assert.equal(formatClockHours(24.5), '00:30');
});

test('computeAtmosphereState transitions across DAY, DUSK, NIGHT, and DAWN', () => {
  const start = computeAtmosphereState(0);
  assert.equal(start.clockHours, DAY_CYCLE_START_HOUR);
  assert.equal(start.phase, 'DAY');
  assert.equal(start.clockText, '15:30');

  const midday = computeAtmosphereState(0, 13.0, 'CLEAR');
  assert.equal(midday.phase, 'DAY');
  assert.equal(midday.darkness, 0);
  assert.equal(midday.streetLightStrength, 0);
  assert.equal(midday.goldenHour, 0);

  const dusk = computeAtmosphereState(0, 18.75, 'CLEAR');
  assert.equal(dusk.phase, 'DUSK');
  assert.ok(dusk.goldenHour > 0.85, `Expected strong golden hour at dusk, got ${dusk.goldenHour}`);
  assert.ok(dusk.streetLightStrength > 0.2, 'Expected streetlights warming up at dusk');

  const night = computeAtmosphereState(0, 23.0, 'CLEAR');
  assert.equal(night.phase, 'NIGHT');
  assert.equal(night.darkness, 1);
  assert.equal(night.streetLightStrength, 1);

  const dawn = computeAtmosphereState(0, 6.25, 'CLEAR');
  assert.equal(dawn.phase, 'DAWN');
  assert.ok(dawn.goldenHour > 0.85, `Expected strong golden hour at dawn, got ${dawn.goldenHour}`);

  // Full 24h loop returns to starting hour
  const fullLoop = computeAtmosphereState(DAY_CYCLE_DURATION_SEC);
  assert.ok(Math.abs(fullLoop.clockHours - DAY_CYCLE_START_HOUR) < 0.001);
});

test('computeAtmosphereState cycles through all 5 UK weather types with rain & fog intensities', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 5; i++) {
    const state = computeAtmosphereState(i * WEATHER_STAGE_DURATION_SEC + 5);
    seen.add(state.weather);
  }
  assert.deepEqual(
    Array.from(seen).sort(),
    ['CLEAR', 'DRIZZLE', 'FOG', 'HEAVY_RAIN', 'OVERCAST']
  );

  const clear = computeAtmosphereState(10, 13.0, 'CLEAR');
  const drizzle = computeAtmosphereState(10, 13.0, 'DRIZZLE');
  const heavyRain = computeAtmosphereState(10, 13.0, 'HEAVY_RAIN');
  const fog = computeAtmosphereState(10, 13.0, 'FOG');

  assert.equal(clear.rainIntensity, 0);
  assert.ok(drizzle.rainIntensity > 0.3 && drizzle.rainIntensity < 0.7);
  assert.equal(heavyRain.rainIntensity, 1);
  assert.equal(heavyRain.weatherLabel, 'HEAVY RAIN');
  assert.ok(fog.fogIntensity > 0.75);
  assert.equal(fog.weatherLabel, 'LONDON FOG');
});

test('buildLondonMap relocates Devon Safe House into Crow Heath Estate with residents parking bay', () => {
  const map = buildLondonMap();
  const sh = map.safeHouse;

  assert.ok(
    sh.doorX >= 12000 && sh.doorX < 13000 && sh.doorY >= 14000 && sh.doorY < 15000,
    `Expected Safe House inside Crow Heath Estate (12000..13000, 14000..15000), got (${sh.doorX}, ${sh.doorY})`
  );
  assert.equal(getZoneName(sh.doorX, sh.doorY, map), 'CROW HEATH ESTATE');

  const bayCenterX = sh.drivewayX + sh.drivewayW * 0.5;
  const bayCenterY = sh.drivewayY + sh.drivewayH * 0.5;
  assert.equal(isInsideSafeHouseDriveway(bayCenterX, bayCenterY, map), true);
  assert.equal(isInsideSafeHouseDriveway(11520, 12056, map), false);
});

test('buildLondonMap contains cohesive South London council estates, curved roads, lawns, streetlights & graffiti', () => {
  const map = buildLondonMap();

  // Verify all 6 estate zones resolve via getZoneName
  assert.equal(getZoneName(12500, 14500, map), 'CROW HEATH ESTATE');
  assert.equal(getZoneName(13500, 11500, map), 'CEDAR CLOSE');
  assert.equal(getZoneName(13500, 8500, map), 'MILLBROOK COURT');
  assert.equal(getZoneName(3500, 10500, map), 'MOORLAND WALK-UPS');
  assert.equal(getZoneName(5500, 4500, map), 'ASHFIELD BRICK ESTATE');
  assert.equal(getZoneName(16500, 4500, map), 'BLACKTHORN ESTATE');

  // Verify all 5 cohesive South London architectural variants exist
  const variants = new Set(map.buildings.map((b) => b.estateVariant).filter(Boolean));
  assert.ok(variants.has('lcc_brick'), 'Missing Ashfield lcc_brick estate variant');
  assert.ok(variants.has('brutalist_dark'), 'Missing Blackthorn brutalist_dark estate variant');
  assert.ok(variants.has('modernist_white'), 'Missing Moorland modernist_white estate variant');
  assert.ok(variants.has('brick_deck_plinth'), 'Missing Crow Heath / Millbrook brick_deck_plinth variant');
  assert.ok(variants.has('cladded_terrace'), 'Missing Cedar Close cladded_terrace variant');

  // Verify cohesive monochrome estates: Blackthorn is 100% grey-on-grey, Moorland is 100% white-on-white!
  const blackthornVariants = new Set(
    map.buildings
      .filter((b) => b.estateVariant && getZoneName(b.x + b.w * 0.5, b.y + b.h * 0.5, map) === 'BLACKTHORN ESTATE')
      .map((b) => b.estateVariant)
  );
  assert.deepEqual(Array.from(blackthornVariants), ['brutalist_dark']);

  const moorlandVariants = new Set(
    map.buildings
      .filter((b) => b.estateVariant && getZoneName(b.x + b.w * 0.5, b.y + b.h * 0.5, map) === 'MOORLAND WALK-UPS')
      .map((b) => b.estateVariant)
  );
  assert.deepEqual(Array.from(moorlandVariants), ['modernist_white']);

  const ashfieldVariants = new Set(
    map.buildings
      .filter((b) => b.estateVariant && getZoneName(b.x + b.w * 0.5, b.y + b.h * 0.5, map) === 'ASHFIELD BRICK ESTATE')
      .map((b) => b.estateVariant)
  );
  assert.deepEqual(Array.from(ashfieldVariants), ['lcc_brick']);

  // Verify disconnected curved estate roads & floating sky-walkway roofs are removed, lawns remain, and plenty of food shops exist
  assert.equal(map.curvedRoads.length, 0, `Expected 0 disconnected curved estate roads, got ${map.curvedRoads.length}`);
  assert.equal(map.elevatedWalkways.length, 0, `Expected 0 floating mid-air walkways, got ${map.elevatedWalkways.length}`);
  assert.ok(map.foodShops.length >= 16, `Expected >= 16 walk-in food shops across Crow Heath, got ${map.foodShops.length}`);
  assert.ok(map.estateLawns.length >= 20, `Expected >= 20 estate green lawns, got ${map.estateLawns.length}`);
  assert.ok(
    map.estateLawns.some((l) => l.hasIronRailings),
    'Expected LCC wrought-iron courtyard lawn railings in Ashfield'
  );

  const styles = new Set(map.buildings.map((b) => b.style));
  assert.ok(styles.has('bin_shed'), 'Missing communal brick bin_shed style');
  assert.ok(styles.has('garages_en_bloc'), 'Missing garages_en_bloc style');

  const blockNames = new Set(map.buildings.map((b) => b.blockName).filter(Boolean));
  assert.ok(blockNames.has('HERON HOUSE'), 'Missing HERON HOUSE safe house tower');
  assert.ok(blockNames.has('KESTREL HOUSE'), 'Missing KESTREL HOUSE estate block');
  assert.ok(blockNames.has('MILLBROOK COURT'), 'Missing MILLBROOK COURT block');

  // Verify green 5-a-side MUGA cage exists
  const surfaces = new Set(map.courts.map((c) => c.surface ?? 'basketball_red'));
  assert.ok(surfaces.has('football_green'), 'Missing green tarmac 5-a-side MUGA cage');

  // Verify dense kerbside streetlights & rich graffiti murals
  assert.ok(
    map.streetLights.length >= 1500,
    `Expected >= 1500 kerbside streetlights across Crow Heath, got ${map.streetLights.length}`
  );
  assert.ok(
    map.graffiti.length >= 60,
    `Expected >= 60 spray-paint graffiti murals across estates & arches, got ${map.graffiti.length}`
  );

  // Verify iconic London street props & fly-tipped junk are all placed
  const propKinds = new Set(map.props.map((p) => p.kind));
  for (const requiredProp of [
    'post_box',
    'phone_box',
    'london_bin',
    'bus_stop_pole',
    'tipped_bin',
    'old_couch',
    'old_mattress',
    'old_fridge',
  ] as const) {
    assert.ok(propKinds.has(requiredProp), `Missing expected London street prop/junk: ${requiredProp}`);
  }
});

test('speed cameras only trigger when driving and issue a £10 fine with zero police heat', () => {
  // On foot: never triggers even at absurd speed
  const onFootRes = applySpeedCameraFine({
    mode: 'onfoot',
    speed: 600,
    bankedCash: 300,
    hotCash: 50,
  });
  assert.equal(onFootRes.triggered, false);
  assert.equal(onFootRes.finePaid, 0);
  assert.equal(onFootRes.bankedCash, 300);
  assert.equal(onFootRes.wantedDelta, 0);
  assert.equal(onFootRes.heatDelta, 0);

  // Driving below threshold: does not trigger
  const slowRes = applySpeedCameraFine({
    mode: 'driving',
    speed: GATSO_SPEED_THRESHOLD - 10,
    bankedCash: 300,
    hotCash: 50,
  });
  assert.equal(slowRes.triggered, false);

  // Driving fast: triggers £10 fine from Banked Cash, 0 wanted stars, 0 heat!
  const fastRes = applySpeedCameraFine({
    mode: 'driving',
    speed: GATSO_SPEED_THRESHOLD + 40,
    bankedCash: 300,
    hotCash: 50,
  });
  assert.equal(fastRes.triggered, true);
  assert.equal(fastRes.finePaid, GATSO_FINE_AMOUNT);
  assert.equal(fastRes.bankedCash, 290);
  assert.equal(fastRes.hotCash, 50);
  assert.equal(fastRes.wantedDelta, 0);
  assert.equal(fastRes.heatDelta, 0);

  // Falls back to Hot Cash when Banked Cash < £10
  const splitRes = applySpeedCameraFine({
    mode: 'driving',
    speed: GATSO_SPEED_THRESHOLD + 20,
    bankedCash: 4,
    hotCash: 25,
  });
  assert.equal(splitRes.triggered, true);
  assert.equal(splitRes.finePaid, 10);
  assert.equal(splitRes.bankedCash, 0);
  assert.equal(splitRes.hotCash, 19);
});

test('walk-in takeaway chicken & burger shops exist and restore health for Wings (£6), Chicken & Chips (£8), and Burger (£10)', () => {
  const map = buildLondonMap();
  assert.ok(map.foodShops.length >= 3, `Expected >= 3 takeaway food shops, got ${map.foodShops.length}`);

  const shop0 = map.foodShops[0];
  assert.equal(findActiveFoodShop(shop0.doorX, shop0.doorY, map)?.id, shop0.id);
  assert.equal(findActiveFoodShop(shop0.doorX + 200, shop0.doorY + 200, map), null);

  // Wings £6 -> +35 HP
  const wings = purchaseTakeawayFood({ bankedCash: 100, hotCash: 0, hp: 40, maxHp: 100 }, 'wings');
  assert.equal(wings.ok, true);
  assert.equal(wings.bankedCash, 94);
  assert.equal(wings.hp, 75);
  assert.equal(wings.healed, 35);

  // Chicken & Chips £8 -> +55 HP (clamped to maxHp)
  const cc = purchaseTakeawayFood({ bankedCash: 5, hotCash: 20, hp: 60, maxHp: 100 }, 'chicken_chips');
  assert.equal(cc.ok, true);
  assert.equal(cc.bankedCash, 0);
  assert.equal(cc.hotCash, 17);
  assert.equal(cc.hp, 100);
  assert.equal(cc.healed, 40);

  // Bossman Fillet Burger Meal £10 -> +85 HP
  const burger = purchaseTakeawayFood({ bankedCash: 50, hotCash: 0, hp: 10, maxHp: 100 }, 'burger');
  assert.equal(burger.ok, true);
  assert.equal(burger.bankedCash, 40);
  assert.equal(burger.hp, 95);
  assert.equal(burger.healed, 85);

  // Insufficient funds rejected cleanly
  const broke = purchaseTakeawayFood({ bankedCash: 2, hotCash: 3, hp: 20, maxHp: 100 }, 'burger');
  assert.equal(broke.ok, false);
  assert.equal(broke.hp, 20);
});

test('expanded South London AI conversations library has rich variety', () => {
  assert.ok(
    SOUTH_LONDON_CONVERSATIONS.length >= 30,
    `Expected >= 30 South London conversations, got ${SOUTH_LONDON_CONVERSATIONS.length}`
  );
  const uniqueFirstLines = new Set(SOUTH_LONDON_CONVERSATIONS.map(([a]) => a));
  assert.equal(uniqueFirstLines.size, SOUTH_LONDON_CONVERSATIONS.length);
});
