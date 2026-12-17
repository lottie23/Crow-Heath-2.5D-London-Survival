/**
 * Pure, decoupled South London Day/Night & Dynamic Weather Cycle for Crow Heath.
 *
 * Full day/night loop runs smoothly over DAY_CYCLE_DURATION_SEC (180s = 3 real minutes),
 * starting at 15:30 late afternoon daylight so players experience crisp daytime architecture,
 * golden hour sunset, moody neon-and-sodium South London night, misty dawn, and back to day.
 * Weather transitions organically across CLEAR, OVERCAST, DRIZZLE, HEAVY RAIN, and LONDON FOG.
 */

export type TimePhase = 'DAWN' | 'DAY' | 'DUSK' | 'NIGHT';

export type WeatherKind = 'CLEAR' | 'OVERCAST' | 'DRIZZLE' | 'HEAVY_RAIN' | 'FOG';

export interface AtmosphereState {
  /** Clock time in 0..24 hours (e.g. 15.5 = 15:30) */
  clockHours: number;
  /** Formatted HH:MM clock readout (24-hour UK time) */
  clockText: string;
  phase: TimePhase;
  weather: WeatherKind;
  weatherLabel: string;
  /** 0 = bright midday, 1 = deep midnight */
  darkness: number;
  /** 0 = streetlights off (day), 1 = streetlights + tower windows + headlights fully glowing */
  streetLightStrength: number;
  /** 0..1 warm golden sunset/sunrise wash */
  goldenHour: number;
  /** 0..1 rain drop & tarmac wetness intensity */
  rainIntensity: number;
  /** 0..1 London mist / fog veil intensity */
  fogIntensity: number;
  /** Brief lightning flash intensity (0..1) during heavy rain */
  lightningFlash: number;
  /** Directional sunlight/moonlight shadow offset multiplier */
  shadowDirX: number;
  shadowDirY: number;
}

export const DAY_CYCLE_DURATION_SEC = 180;
/** Start at 15:30 (late afternoon South London light) so buildings & estates pop immediately */
export const DAY_CYCLE_START_HOUR = 15.5;
/** Weather holds/transitions across a 5-stage deterministic 250-second South London cycle */
export const WEATHER_STAGE_DURATION_SEC = 50;

const WEATHER_SEQUENCE: readonly WeatherKind[] = [
  'OVERCAST',
  'DRIZZLE',
  'CLEAR',
  'HEAVY_RAIN',
  'FOG',
];

const WEATHER_LABELS: Record<WeatherKind, string> = {
  CLEAR: 'CLEAR',
  OVERCAST: 'OVERCAST',
  DRIZZLE: 'DRIZZLE',
  HEAVY_RAIN: 'HEAVY RAIN',
  FOG: 'LONDON FOG',
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function formatClockHours(hours: number): string {
  const wrapped = ((hours % 24) + 24) % 24;
  const hh = Math.floor(wrapped);
  const mm = Math.floor((wrapped - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Pure deterministic computation of time-of-day lighting, streetlight activation,
 * directional shadow angle, and dynamic UK weather from elapsed simulation time.
 */
export function computeAtmosphereState(
  simTime: number,
  overrideHour?: number | null,
  overrideWeather?: WeatherKind | null
): AtmosphereState {
  const rawHours =
    overrideHour !== undefined && overrideHour !== null
      ? overrideHour
      : DAY_CYCLE_START_HOUR + (simTime / DAY_CYCLE_DURATION_SEC) * 24;
  const clockHours = ((rawHours % 24) + 24) % 24;

  // Compute darkness curve:
  // 00:00..05:00 = deep night (1.0)
  // 05:00..07:30 = dawn transition (1.0 -> 0.0)
  // 07:30..17:30 = daytime (0.0)
  // 17:30..20:30 = golden dusk transition (0.0 -> 1.0)
  // 20:30..24:00 = night (1.0)
  let darkness = 0;
  if (clockHours < 5.0 || clockHours >= 20.5) {
    darkness = 1.0;
  } else if (clockHours < 7.5) {
    darkness = 1.0 - smoothstep(5.0, 7.5, clockHours);
  } else if (clockHours >= 17.5) {
    darkness = smoothstep(17.5, 20.5, clockHours);
  }

  // Golden hour warm glow peaks around 06:15 and 18:45
  const dawnPeak = 1 - clamp01(Math.abs(clockHours - 6.25) / 1.4);
  const duskPeak = 1 - clamp01(Math.abs(clockHours - 18.75) / 1.5);
  const goldenHour = Math.max(dawnPeak, duskPeak);

  let phase: TimePhase = 'DAY';
  if (clockHours >= 5.0 && clockHours < 7.5) phase = 'DAWN';
  else if (clockHours >= 7.5 && clockHours < 17.5) phase = 'DAY';
  else if (clockHours >= 17.5 && clockHours < 20.5) phase = 'DUSK';
  else phase = 'NIGHT';

  // Weather selection & smooth rain/fog interpolation
  const totalWeatherCycle = WEATHER_STAGE_DURATION_SEC * WEATHER_SEQUENCE.length;
  const wTime = ((simTime % totalWeatherCycle) + totalWeatherCycle) % totalWeatherCycle;
  const stageIdx = Math.floor(wTime / WEATHER_STAGE_DURATION_SEC) % WEATHER_SEQUENCE.length;
  const nextStageIdx = (stageIdx + 1) % WEATHER_SEQUENCE.length;
  const stageProgress = (wTime % WEATHER_STAGE_DURATION_SEC) / WEATHER_STAGE_DURATION_SEC;

  const weather: WeatherKind = overrideWeather ?? WEATHER_SEQUENCE[stageIdx];
  const nextWeather: WeatherKind = overrideWeather ?? WEATHER_SEQUENCE[nextStageIdx];

  const weatherTargets = (w: WeatherKind): { rain: number; fog: number; overcastDark: number } => {
    switch (w) {
      case 'CLEAR':
        return { rain: 0, fog: 0.04, overcastDark: 0 };
      case 'OVERCAST':
        return { rain: 0, fog: 0.14, overcastDark: 0.1 };
      case 'DRIZZLE':
        return { rain: 0.45, fog: 0.24, overcastDark: 0.16 };
      case 'HEAVY_RAIN':
        return { rain: 1.0, fog: 0.34, overcastDark: 0.24 };
      case 'FOG':
        return { rain: 0.12, fog: 0.82, overcastDark: 0.18 };
    }
  };

  const curT = weatherTargets(weather);
  const nextT = weatherTargets(nextWeather);
  // Smooth crossfade during the final 16% of each weather stage
  const blend = overrideWeather ? 0 : smoothstep(0.84, 1.0, stageProgress);

  const rainIntensity = curT.rain + (nextT.rain - curT.rain) * blend;
  const fogIntensity = curT.fog + (nextT.fog - curT.fog) * blend;
  const overcastDark = curT.overcastDark + (nextT.overcastDark - curT.overcastDark) * blend;

  // Streetlights switch on automatically as dusk deepens or heavy storm/fog settles
  const streetLightStrength = clamp01(darkness * 1.15 + overcastDark * 0.55 - 0.12);

  // Subtle distant storm lightning flash every ~14s during heavy rain
  let lightningFlash = 0;
  if (rainIntensity > 0.78) {
    const flashCycle = simTime % 14.3;
    if (flashCycle > 13.85 && flashCycle < 14.08) {
      lightningFlash = Math.sin(((flashCycle - 13.85) / 0.23) * Math.PI) * 0.42;
    }
  }

  // Sun angle shifts shadow gently west -> east through the day
  const sunProgress = clamp01((clockHours - 6) / 13);
  const shadowDirX = 0.55 + (sunProgress - 0.5) * 0.85;
  const shadowDirY = 0.95 + darkness * 0.25;

  return {
    clockHours,
    clockText: formatClockHours(clockHours),
    phase,
    weather,
    weatherLabel: WEATHER_LABELS[weather],
    darkness: clamp01(darkness + overcastDark * (1 - darkness) * 0.45),
    streetLightStrength,
    goldenHour,
    rainIntensity,
    fogIntensity,
    lightningFlash,
    shadowDirX,
    shadowDirY,
  };
}
