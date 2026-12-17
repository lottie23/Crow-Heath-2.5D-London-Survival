import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLondonMap } from './mapData';
import {
  buildWorldMapPois,
  computeRoadGpsRoute,
  findNearestPoiByCategory,
  hasArrivedAtGps,
  poiToWaypoint,
} from './gps';

test('computeRoadGpsRoute snaps long routes onto Crow Heath orthogonal road grid', () => {
  const route = computeRoadGpsRoute(4220, 4180, 12780, 11840, 1000, 24, 24);
  assert.ok(route.points.length >= 3, 'Route across city must follow road turns');
  assert.equal(route.points[0].x, 4220);
  assert.equal(route.points[0].y, 4180);
  assert.equal(route.points[route.points.length - 1].x, 12780);
  assert.equal(route.points[route.points.length - 1].y, 11840);
  assert.ok(route.distanceMeters > 4000, 'Distance in meters should reflect full city trip');

  // Verify intermediate road segments lie cleanly on road lines (multiples of 1000)
  let foundGridCorner = false;
  for (let i = 1; i < route.points.length - 1; i++) {
    const p = route.points[i];
    if (p.x % 1000 === 0 || p.y % 1000 === 0) {
      foundGridCorner = true;
    }
  }
  assert.ok(foundGridCorner, 'Intermediate route waypoints must snap to road grid lines');
});

test('computeRoadGpsRoute returns short direct path when close to destination', () => {
  const route = computeRoadGpsRoute(12000, 12000, 12120, 12040);
  assert.equal(route.points.length, 2);
  assert.ok(route.distanceMeters > 0 && route.distanceMeters < 100);
});

test('buildWorldMapPois exposes all map landmarks, spray shops, robbable shops & expanded food shops', () => {
  const map = buildLondonMap();
  const pois = buildWorldMapPois(map, 0);

  const foodPois = pois.filter((p) => p.category === 'food');
  const sprayPois = pois.filter((p) => p.category === 'spray');
  const shopPois = pois.filter((p) => p.category === 'shop');

  assert.ok(foodPois.length >= 16, `Expected >= 16 food shops across Crow Heath, got ${foodPois.length}`);
  assert.equal(sprayPois.length, 10, 'All 10 Spray Lock-Ups must appear on full map');
  assert.ok(shopPois.length >= 30, 'All robbable shops must appear on full map');
  assert.ok(pois.some((p) => p.category === 'safe_house'));
  assert.ok(pois.some((p) => p.category === 'grow_house'));
  assert.ok(pois.some((p) => p.category === 'blade_shop'));
  assert.ok(pois.some((p) => p.category === 'whipz'));
  assert.ok(pois.some((p) => p.category === 'supermarket'));
  assert.ok(pois.some((p) => p.category === 'police'));

  const nearestFood = findNearestPoiByCategory(pois, 'food', map.spawn.x, map.spawn.y);
  assert.ok(nearestFood, 'Nearest food shop finder should locate a nearby takeaway');
  const wp = poiToWaypoint(nearestFood);
  assert.equal(hasArrivedAtGps(wp.x, wp.y, wp), true);
  assert.equal(hasArrivedAtGps(wp.x + 500, wp.y + 500, wp), false);
});
