import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVehicleSpriteCacheKey,
  getVehicleVisualProfile,
  resolveVehicleVisualClass,
  traceSculptedBodySilhouette,
  VEHICLE_SPRITE_DPI,
  VehicleModelId,
  VehicleVisualClass,
} from './vehicleRenderer';
import { VEHICLE_LIST, VEHICLES } from './types';

test('all UK player, traffic, rival, and police models map to distinct sculpted vehicle visual classes', () => {
  assert.equal(VEHICLE_SPRITE_DPI, 2);

  // Sport Hatchbacks
  assert.equal(resolveVehicleVisualClass('corsa'), 'hatchback');
  assert.equal(resolveVehicleVisualClass('fiesta_st'), 'hatchback');
  assert.equal(resolveVehicleVisualClass('gti'), 'hatchback');
  assert.equal(resolveVehicleVisualClass('a45'), 'hatchback');
  assert.equal(resolveVehicleVisualClass('ai_hatchback'), 'hatchback');
  assert.equal(resolveVehicleVisualClass('police', 'panda'), 'hatchback');

  // Executive Saloons, Fastback Coupes, Supercars & Estates
  assert.equal(resolveVehicleVisualClass('bmw1'), 'fastback_coupe');
  assert.equal(resolveVehicleVisualClass('m4'), 'fastback_coupe');
  assert.equal(resolveVehicleVisualClass('huracan'), 'fastback_coupe');
  assert.equal(resolveVehicleVisualClass('rival_car'), 'fastback_coupe');
  assert.equal(resolveVehicleVisualClass('rs3'), 'saloon');
  assert.equal(resolveVehicleVisualClass('e63'), 'saloon');
  assert.equal(resolveVehicleVisualClass('ai_saloon'), 'saloon');
  assert.equal(resolveVehicleVisualClass('police', 'interceptor'), 'saloon');
  assert.equal(resolveVehicleVisualClass('police', 'tactical'), 'saloon');
  assert.equal(resolveVehicleVisualClass('c63'), 'estate');

  // Black Cabs, Vans, Box Trucks, Buses & Luxury/Armored SUVs
  assert.equal(resolveVehicleVisualClass('blackcab'), 'black_cab');
  assert.equal(resolveVehicleVisualClass('ai_blackcab'), 'black_cab');
  assert.equal(resolveVehicleVisualClass('transit_sport'), 'delivery_van');
  assert.equal(resolveVehicleVisualClass('ai_delivery_van'), 'delivery_van');
  assert.equal(resolveVehicleVisualClass('police', 'carrier'), 'delivery_van');
  assert.equal(resolveVehicleVisualClass('ai_box_truck'), 'box_truck');
  assert.equal(resolveVehicleVisualClass('parked_lorry'), 'box_truck');
  assert.equal(resolveVehicleVisualClass('ai_double_decker_bus'), 'double_decker_bus');
  assert.equal(resolveVehicleVisualClass('svr'), 'luxury_suv');
  assert.equal(resolveVehicleVisualClass('urus'), 'luxury_suv');
  assert.equal(resolveVehicleVisualClass('gwagon'), 'armored_suv');
  assert.equal(resolveVehicleVisualClass('police', 'swat_suv'), 'armored_suv');
});

test('every sculpted body silhouette uses bezierCurveTo contours rather than boxy roundRect shapes', () => {
  const classes: VehicleVisualClass[] = [
    'hatchback',
    'fastback_coupe',
    'saloon',
    'estate',
    'luxury_suv',
    'armored_suv',
    'black_cab',
    'delivery_van',
    'box_truck',
    'double_decker_bus',
  ];

  for (const vc of classes) {
    let bezierCount = 0;
    let roundRectCount = 0;
    let closed = false;

    const mockCtx = {
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      bezierCurveTo: () => {
        bezierCount++;
      },
      roundRect: () => {
        roundRectCount++;
      },
      closePath: () => {
        closed = true;
      },
    } as unknown as CanvasRenderingContext2D;

    traceSculptedBodySilhouette(mockCtx, 36, 18, vc);
    assert.ok(bezierCount >= 6, `${vc} should use >= 6 bezierCurveTo segments, got ${bezierCount}`);
    assert.equal(roundRectCount, 0, `${vc} must never fall back to boxy roundRect`);
    assert.equal(closed, true, `${vc} silhouette path must close cleanly`);
  }
});

test('starter Corsa has authentic beat-up banger profile and all playable WHIPZ models are visually distinct', () => {
  const corsa = getVehicleVisualProfile('corsa');
  assert.equal(corsa.beaterWeathering, true);
  assert.equal(corsa.paintFinish, 'beater_oxidized');
  assert.equal(corsa.headlightStyle, 'beater_asymmetric');
  assert.equal(corsa.hasFrontSplitter, false);
  assert.equal(corsa.spoilerStyle, 'none');
  assert.equal(corsa.exhaustStyle, 'single_rusty_crooked');
  assert.equal(corsa.hasSteelWheels, true);
  assert.equal(corsa.roofStyle, 'beater_peeling_whip');

  const playableIds: VehicleModelId[] = [...VEHICLE_LIST.map((v) => v.id), 'drez_coupe'];
  const fingerprints = new Set<string>();
  const roofStyles = new Set<string>();

  for (const id of playableIds) {
    const p = getVehicleVisualProfile(id);
    const sig = [
      p.visualClass,
      p.paintFinish,
      p.grilleStyle,
      p.headlightStyle,
      p.spoilerStyle,
      p.roofStyle,
      p.exhaustStyle,
      p.beaterWeathering,
      p.hasCarbonBonnet,
      p.hasMSportSlash,
      p.hasBullbar,
    ].join('|');
    assert.equal(fingerprints.has(sig), false, `Duplicate visual signature detected for ${id}`);
    fingerprints.add(sig);
    roofStyles.add(p.roofStyle);

    // Ensure model-specific silhouette tracing still uses sculpted bezier curves with zero roundRect
    let bezierCount = 0;
    let roundRectCount = 0;
    const mockCtx = {
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      bezierCurveTo: () => {
        bezierCount++;
      },
      roundRect: () => {
        roundRectCount++;
      },
      closePath: () => {},
    } as unknown as CanvasRenderingContext2D;
    traceSculptedBodySilhouette(mockCtx, 32, 16, p.visualClass, id);
    assert.ok(bezierCount >= 6, `${id} model silhouette should use >= 6 bezierCurveTo segments`);
    assert.equal(roundRectCount, 0, `${id} model silhouette must not use roundRect`);
  }

  assert.equal(fingerprints.size, playableIds.length, 'Every playable car must have a unique visual profile');
  assert.equal(roofStyles.size, playableIds.length, 'Every playable car must have a unique roof signature');
});

test('vehicle sprite cache keys distinguish paint colors, police archetypes, models, and wrecked state', () => {
  const corsaKey = buildVehicleSpriteCacheKey({
    modelId: 'corsa',
    length: VEHICLES.corsa.length,
    width: VEHICLES.corsa.width,
    bodyColor: VEHICLES.corsa.bodyColor,
    roofColor: VEHICLES.corsa.roofColor,
    accentColor: VEHICLES.corsa.accentColor,
    wrecked: false,
  });
  const corsaWrecked = buildVehicleSpriteCacheKey({
    modelId: 'corsa',
    length: VEHICLES.corsa.length,
    width: VEHICLES.corsa.width,
    bodyColor: VEHICLES.corsa.bodyColor,
    roofColor: VEHICLES.corsa.roofColor,
    accentColor: VEHICLES.corsa.accentColor,
    wrecked: true,
  });
  const pandaKey = buildVehicleSpriteCacheKey({
    modelId: 'police',
    policeArchetype: 'panda',
    length: 62,
    width: 34,
    bodyColor: '#e2e8f0',
    roofColor: '#f8fafc',
    wrecked: false,
  });
  const swatKey = buildVehicleSpriteCacheKey({
    modelId: 'police',
    policeArchetype: 'swat_suv',
    length: 84,
    width: 46,
    bodyColor: '#0f1218',
    roofColor: '#0a0d12',
    wrecked: false,
  });

  assert.notEqual(corsaKey, corsaWrecked);
  assert.notEqual(pandaKey, swatKey);
  assert.notEqual(corsaKey, pandaKey);
});

test('all 15 WHIPZ cars have distinct body colors, visible size contrast, and distinct silhouette contours', () => {
  assert.equal(VEHICLE_LIST.length, 15);
  const bodyColors = new Set(VEHICLE_LIST.map((v) => v.bodyColor.toLowerCase()));
  assert.equal(bodyColors.size, VEHICLE_LIST.length, 'Every WHIPZ car must have a distinct primary body color');

  // Visible physical size contrast between starter Corsa and large executive/SUV models
  assert.ok(VEHICLES.c63.length - VEHICLES.corsa.length >= 20, 'C63 Estate must be noticeably longer than Corsa');
  assert.ok(VEHICLES.gwagon.width - VEHICLES.corsa.width >= 12, 'G-Wagon must be noticeably wider than Corsa');
  assert.ok(VEHICLES.svr.width - VEHICLES.corsa.width >= 10, 'SVR must be noticeably wider than Corsa');

  // Distinct traced bezier silhouettes across key archetypes
  const traceSignature = (id: VehicleModelId) => {
    const ops: string[] = [];
    const mockCtx = {
      beginPath: () => {},
      moveTo: (x: number, y: number) => ops.push(`M${x.toFixed(1)},${y.toFixed(1)}`),
      lineTo: (x: number, y: number) => ops.push(`L${x.toFixed(1)},${y.toFixed(1)}`),
      bezierCurveTo: (c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number) =>
        ops.push(`C${c1x.toFixed(1)},${c1y.toFixed(1)},${c2x.toFixed(1)},${c2y.toFixed(1)},${x.toFixed(1)},${y.toFixed(1)}`),
      roundRect: () => ops.push('RR'),
      closePath: () => ops.push('Z'),
    } as unknown as CanvasRenderingContext2D;
    const spec = VEHICLES[id as keyof typeof VEHICLES];
    traceSculptedBodySilhouette(mockCtx, spec.length * 0.5, spec.width * 0.5, resolveVehicleVisualClass(id), id);
    return ops.join('|');
  };

  const silhouettes = new Set(VEHICLE_LIST.map((v) => traceSignature(v.id)));
  assert.equal(silhouettes.size, VEHICLE_LIST.length, 'Every WHIPZ car must trace a distinct top-down silhouette');
});

