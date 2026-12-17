import {
  BarbershopZone,
  MapData,
  Pedestrian,
  PoliceUnit,
  ThrowableKind,
  TrafficVehicle,
} from './types';
import { applyDirectionalSmashDamage, VehicleSmashDamage } from './crashDamage';
import { drawMetPoliceCyclist, rollRoadRageWeapon, rollUcArgumentEscalation } from './npcCrimeSystem';
import { getVisibleGridBounds } from './mapData';
import {
  getViaductPierRects,
  isInViewportFrustum,
  resolveWorldCollisions,
  VIEWPORT_CULL_MARGIN,
} from './physics';
import { isPointOnStreetRoadway } from './streetLife';
import {
  computeVehicleLocalRoofLift,
  DOOR_MAX_OPEN_RAD,
  drawSculptedVehicle25D,
  stepDoorOpenValue,
  VehicleModelId,
} from './vehicleRenderer';
import {
  AMBULANCE_ATTEND_SEC,
  AMBULANCE_COLLISION_RADIUS,
  AMBULANCE_EMERGENCY_SPEED,
  AMBULANCE_LENGTH,
  AMBULANCE_LOAD_SEC,
  AMBULANCE_WIDTH,
  computeAmbulanceRoadPath,
  findNearestRoadNode,
  findNearestRoadStopPoint,
  resolveVehicleWallCollision,
  RoadWaypoint,
  senseForwardWalls,
  SolidVehiclePoolEntry,
  stepRestingVehicleFriction,
} from './vehiclePhysics';

// ============================================================================
// 1. ARCADE DIALOGUE & COMMS SFX ENGINE (DELEGATED TO src/game/voiceEngine.ts)
// ============================================================================

import {
  SPEECH_COOLDOWN_MS,
  SpeechPersona,
  SpeakLineOptions,
  SpeechAudioMode,
  unlockSpeechEngine,
  setSpeechMuted,
  stopSpeech,
  resetSpeechCooldownForTest,
  speakLine,
  speakBriefingLine,
} from './voiceEngine';

export {
  SPEECH_COOLDOWN_MS,
  unlockSpeechEngine,
  setSpeechMuted,
  stopSpeech,
  resetSpeechCooldownForTest,
  speakLine,
  speakBriefingLine,
};
export type { SpeechPersona, SpeakLineOptions, SpeechAudioMode };

// ============================================================================
// 2. TWO-WAY NPC-TO-NPC SOUTH LONDON PAVEMENT BANTER & ARGUMENTS (1.8s REPLY)
// ============================================================================

export type BanterCategory =
  | 'shoulder_bump'
  | 'estate_roast'
  | 'chicken_cost'
  | 'nosy_traffic'
  | 'uk_welfare_bills'
  | 'uk_insurance_cctv'
  | 'uk_football_ends';

export interface BanterExchange {
  category: BanterCategory;
  lineA: string;
  lineB: string;
  isArgument?: boolean;
}

export const BANTER_REPLY_DELAY_SEC = 1.8;

export const SOUTH_LONDON_BANTER_PAIRS: readonly BanterExchange[] = [
  // Pavement Shoulder-Bumps
  {
    category: 'shoulder_bump',
    lineA: "Watch where you're walking fam!",
    lineB: "Fix your eyes then bruv, pavement's massive!",
    isArgument: true,
  },
  {
    category: 'shoulder_bump',
    lineA: 'You nearly stepped on my fresh creps!',
    lineB: "Relax yourself, they're from the market anyway!",
    isArgument: true,
  },
  {
    category: 'shoulder_bump',
    lineA: 'Move out the way blud, you blind?!',
    lineB: 'Who you calling blud? Go round then!',
    isArgument: true,
  },
  {
    category: 'shoulder_bump',
    lineA: 'Allow barging my shoulder like that!',
    lineB: "You're walking dead slow on the High Road!",
    isArgument: true,
  },
  {
    category: 'shoulder_bump',
    lineA: 'Watch the shopping bag mate, got eggs in there!',
    lineB: "Well don't stop dead in the middle of the path!",
    isArgument: true,
  },
  {
    category: 'shoulder_bump',
    lineA: 'Bruv, check your blind spot before turning!',
    lineB: "Mate, this ain't the M25, chill out!",
    isArgument: true,
  },

  // Estate & Outfit Roasting + Reacting to Devon's Drip
  {
    category: 'estate_roast',
    lineA: "Look at what Darren's wearing today...",
    lineB: 'Pure dead trim and fake trackies, violate!',
  },
  {
    category: 'estate_roast',
    lineA: "Lift's broken in Heron House again!",
    lineB: 'Standard council ting, my legs are finished!',
  },
  {
    category: 'estate_roast',
    lineA: "Your hairline's retreating all the way to Croydon!",
    lineB: 'Peak violation! Go book a fade at Crown Cutz!',
  },
  {
    category: 'estate_roast',
    lineA: 'Why does your puffer look like a council bin bag?',
    lineB: "At least I'm warm while you're shivering fam!",
  },
  {
    category: 'estate_roast',
    lineA: 'Stairwell in Blackthorn smells wild today...',
    lineB: 'Someone spilled a whole curry pot on floor four!',
  },
  {
    category: 'estate_roast',
    lineA: 'Are them knock-off trainers from the arches?',
    lineB: "Thirty quid bargain, don't watch my pockets!",
  },
  {
    category: 'estate_roast',
    lineA: 'Look at Devon stepping past in that clean black puffer!',
    lineB: 'Man always keeps his fade sharp, rate the drip!',
  },
  {
    category: 'estate_roast',
    lineA: 'Did you see Devon pull up earlier? Whip sounded crazy!',
    lineB: 'Yeah bro, definitely not bought off Universal Credit!',
  },

  // Chicken Shop, Late 196 Buses & Morley's Wings vs Burgers
  {
    category: 'chicken_cost',
    lineA: 'Bossman charged me four pound for wings and chips!',
    lineB: 'Robbery in broad daylight, go Swallow Burger!',
  },
  {
    category: 'chicken_cost',
    lineA: 'Three 196 buses came at once again!',
    lineB: 'TfL are fully taking the mick today!',
  },
  {
    category: 'chicken_cost',
    lineA: 'Two fifty for a tin of Mirinda now?!',
    lineB: "Cost of living's got Bossman moving mad!",
  },
  {
    category: 'chicken_cost',
    lineA: 'Asked for extra bossman sauce and got taxed 50p!',
    lineB: "Nah that's criminal, boycott that chicken shop!",
  },
  {
    category: 'chicken_cost',
    lineA: 'Leccy meter ate twenty quid in two days!',
    lineB: "Turn off the big light then, we ain't rich!",
  },
  {
    category: 'chicken_cost',
    lineA: 'Sainsburies meal deal went up again bruv!',
    lineB: 'Might as well live off market plantain at this rate!',
  },
  {
    category: 'chicken_cost',
    lineA: "Morley's spicy wings clear any fillet burger easily!",
    lineB: "You're waffling fam, tower burger with hash brown wins!",
  },
  {
    category: 'chicken_cost',
    lineA: 'Been waiting forty minutes for the 196 in the rain!',
    lineB: 'Watch the next one say "Bus Terminates Here"!',
  },

  // Nosy Traffic Commentary & Sirens
  {
    category: 'nosy_traffic',
    lineA: 'Look at that whip driving like a maniac!',
    lineB: "Definitely hot, feds are gonna spin him!",
  },
  {
    category: 'nosy_traffic',
    lineA: 'He nearly mounted the whole kerb just now!',
    lineB: 'Zero licence, zero insurance, pure South London!',
  },
  {
    category: 'nosy_traffic',
    lineA: 'Did you hear that exhaust popping down High Road?',
    lineB: "Swear that's Devon tearing through Crow Heath!",
  },
  {
    category: 'nosy_traffic',
    lineA: "That driver's moving like he stole the car!",
    lineB: "Check the plate, guarantee it's cloned!",
  },
  {
    category: 'nosy_traffic',
    lineA: "Watch out, man's drifting round the roundabout!",
    lineB: 'Film it quick, going straight on Snapchat!',
  },
  {
    category: 'nosy_traffic',
    lineA: "Why's he flying past the Gatso speed camera?!",
    lineB: 'Three points and a hundred quid fine straight through his door!',
  },
  {
    category: 'nosy_traffic',
    lineA: 'Sirens ringing off down by the Viaduct again!',
    lineB: 'Standard Tuesday night in SE25 bruv!',
  },
  {
    category: 'nosy_traffic',
    lineA: 'Southern train is actually running on time for once!',
    lineB: "Don't jinx it, rail replacement bus incoming!",
  },

  // === DARK-HUMORED UK COST-OF-LIVING, PIP, UNIVERSAL CREDIT, FOOD BANKS & RENT ===
  {
    category: 'uk_welfare_bills',
    lineA: "Told PIP he can't walk and they still scored him zero points!",
    lineB: "They saw him blink once on the Zoom call and said he's Olympic ready!",
  },
  {
    category: 'uk_welfare_bills',
    lineA: 'Waiting on DWP money just to buy chicken and chips!',
    lineB: "Same bruv, refreshing my banking app at midnight like it's drop day!",
  },
  {
    category: 'uk_welfare_bills',
    lineA: 'Rent went up again, council don’t care!',
    lineB: 'Thousand quid a month for mould and a broken boiler, mad!',
  },
  {
    category: 'uk_welfare_bills',
    lineA: 'UC docked my payment because I was four minutes late to the Jobcentre!',
    lineB: 'My work coach told me to apply for astronaut with two GCSEs!',
  },
  {
    category: 'uk_welfare_bills',
    lineA: 'Queue outside the food bank was longer than the chicken shop today!',
    lineB: 'Whole country running on tinned beans and pure vibes right now!',
  },
  {
    category: 'uk_welfare_bills',
    lineA: 'PIP assessor asked if I can make a cup of tea... trap question!',
    lineB: 'Next thing you know they cut your claim and send you to warehouse shifts!',
  },
  {
    category: 'uk_welfare_bills',
    lineA: 'Put thirty quid on the prepaid electric key and it vanished by Friday!',
    lineB: 'Standing charge alone costs more than my whole weekly shop!',
  },
  {
    category: 'uk_welfare_bills',
    lineA: "Landlord raised the rent two hundred quid and painted over the damp!",
    lineB: 'Classic landlord special — gloss paint straight over a spider!',
  },
  {
    category: 'uk_welfare_bills',
    lineA: 'Got a PIP medical review letter and my knees started shaking immediately!',
    lineB: 'You could roll in on a hospital bed and DWP still say zero points!',
  },
  {
    category: 'uk_welfare_bills',
    lineA: 'Six quid for a tub of Lurpak in Sainsbury’s Local now!',
    lineB: 'They got security tags on the cheese and butter fam, end times!',
  },
  {
    category: 'uk_welfare_bills',
    lineA: 'Universal Credit hit at 12:01 and rent took ninety percent by 12:02!',
    lineB: 'Left with fourteen quid to survive till next month, dark days!',
  },
  {
    category: 'uk_welfare_bills',
    lineA: 'Council tax went up again and they still never fixed the potholes!',
    lineB: 'Man hit a crater on High Road and nearly met the Tube line!',
  },
  {
    category: 'uk_welfare_bills',
    lineA: 'Had to choose between heating the flat or eating hot food tonight!',
    lineB: 'Put two hoodies on bruv, gas company moving like loan sharks!',
  },
  {
    category: 'uk_welfare_bills',
    lineA: 'My nan waited four hours on hold to DWP just to get hung up on!',
    lineB: 'That hold music is actual psychological torture mate!',
  },
  {
    category: 'uk_welfare_bills',
    lineA: 'Even the charity shop wants twenty-five quid for a faded fleece!',
    lineB: 'Gentrification hit the thrift rail too, nowhere is safe!',
  },
  {
    category: 'uk_welfare_bills',
    lineA: 'Water bill doubled while raw sewage is floating down the Thames!',
    lineB: 'Paying premium rates for third-world plumbing, peak Britain!',
  },
  {
    category: 'uk_welfare_bills',
    lineA: 'Zero-hour contract gave me three hours this week then taxed me anyway!',
    lineB: 'HMRC faster than Met Police when it’s time to take your money!',
  },
  {
    category: 'uk_welfare_bills',
    lineA: 'Food bank gave me three tins of chickpeas and a box of dry oats!',
    lineB: 'Time to become Gordon Ramsay with a kettle and a microwave!',
  },

  // === RIDICULOUS UK CAR INSURANCE, CCTV, SPEED CAMERAS, SURVEILLANCE & GOVERNMENT LIES ===
  {
    category: 'uk_insurance_cctv',
    lineA: 'Man got quoted £4,500 insurance with a black box on a 1.0-litre!',
    lineB: "That's double what the Corsa's worth! Pure daylight robbery!",
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'Cameras on every lamppost watching man’s every move!',
    lineB: 'Can’t even sneeze in South London without ending up on four CCTV feeds!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'Black box threatened to cancel my policy for driving home at 11pm!',
    lineB: 'They expect you to pay four grand and still take the night bus!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'ULEZ camera fined me twelve fifty just to drive to Sainsbury’s!',
    lineB: 'Cost more to park and drive than the actual shopping basket!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'Politicians on telly promising "cost of living is easing" again!',
    lineB: 'Yeah easing straight out of our pockets into their mates’ contracts!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'Yellow Gatso camera flashed me doing 46 on an empty road at 3am!',
    lineB: 'They can’t catch phone snatchers but that camera never sleeps!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'Added my mum as named driver and insurance still asked for £3,800!',
    lineB: 'At this point cheaper to buy a horse and tie it outside the flat!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'Every time they cut youth clubs they put up six more CCTV poles!',
    lineB: 'Zero money for the ends, unlimited budget for cameras and fines!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'Government said trains are world-class while my Southern got cancelled!',
    lineB: 'Leaves on the line in June again, pure comedy!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'Got a £130 bus-lane fine for letting an ambulance squeeze past!',
    lineB: 'Council cameras got zero soul, automated daylight mugging!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'Renewed my car insurance with five years no-claims and it went UP £600!',
    lineB: 'Whole insurance game is a legal protection racket fam!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'ANPR vans parked on the roundabout scanning every single plate!',
    lineB: 'Tax, MOT, insurance — they catch you before you even hit second gear!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'MPs claiming heating expenses on their second house while we freeze!',
    lineB: 'Same circus, different coloured ties every five years!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'Face-scan van pulled up outside the Underground station yesterday!',
    lineB: 'Hood up, cap down, keep stepping — London turning into a prison yard!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'Paid £2,900 insurance then they asked for £850 excess when someone scraped me!',
    lineB: 'You pay them every month just so they can tell you "not covered"!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'Council spent two million on bike lanes nobody asked for while roofs leak!',
    lineB: 'Wait till election week, suddenly they remember Crow Heath exists!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'Central London is the only nice place left while the ends rot!',
    lineB: 'Shiny towers for billionaires in Zone 1, boarded shops out here!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'Walked through Mayfair once — not a single broken streetlamp or pothole!',
    lineB: 'Then you cross the river back south and the Underground smells like piss!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'They keep building luxury £700k flats right next to crumbling estates!',
    lineB: 'None of us can afford the deposit, they’re pushing everyone out!',
  },
  {
    category: 'uk_insurance_cctv',
    lineA: 'Central London gets gold-plated roads while our high street’s half shut!',
    lineB: 'Two completely different countries separated by one river bruv!',
  },

  // === FOOTBALL BANTER & SOUTH LONDON ENDS LIFE ===
  {
    category: 'uk_football_ends',
    lineA: 'Palace actually played decent football at Selhurst for once!',
    lineB: 'Give it till Saturday, they’ll bottle a two-nil lead in minute 90!',
  },
  {
    category: 'uk_football_ends',
    lineA: 'Arsenal fans talking about the title again in October!',
    lineB: 'Wait till April bruv, annual bottle job incoming like clockwork!',
  },
  {
    category: 'uk_football_ends',
    lineA: 'Chelsea signed forty-five wingers and still can’t finish a tap-in!',
    lineB: 'Billion pound squad playing like Sunday league down the park!',
  },
  {
    category: 'uk_football_ends',
    lineA: 'Millwall away fans marched past the station chanting at 11am!',
    lineB: 'Half the Met Police got pulled off Crow Heath just to escort them!',
  },
  {
    category: 'uk_football_ends',
    lineA: 'Five-a-side down the MUGA cage tonight? Loser buys wings!',
    lineB: 'Say less, bring your astro turfs because I’m megging everyone!',
  },
  {
    category: 'uk_football_ends',
    lineA: 'Urban fox outside my flat stared me dead in the eyes last night!',
    lineB: 'South London foxes don’t even run no more, they pay rent round here!',
  },
  {
    category: 'uk_football_ends',
    lineA: 'Underground entrance light’s been flickering since 2022!',
    lineB: 'TfL waiting for it to spark a fire before changing a £3 bulb!',
  },
  {
    category: 'uk_football_ends',
    lineA: 'Guy camped on the roundabout island got a better view than my flat!',
    lineB: 'No council tax, no landlord — honestly man might be onto something!',
  },
  {
    category: 'uk_football_ends',
    lineA: 'Heard drill bass rattling out of Blackthorn block at 2 in the morning!',
    lineB: 'Proper 808 slides echoing off the concrete, couldn’t even be mad!',
  },
  {
    category: 'uk_football_ends',
    lineA: 'Don’t leave your bike unlocked outside Sainsbury’s Local for ten seconds!',
    lineB: 'Cordless angle grinder crew will have it on Gumtree before you pay!',
  },
  {
    category: 'uk_football_ends',
    lineA: 'Every corner shop now sells vapes, prime and mystery chargers!',
    lineB: 'And Bossman still refuses card under five pound, respect the hustle!',
  },
  {
    category: 'uk_football_ends',
    lineA: 'Train fare went up again just to stand squashed in someone’s armpit!',
    lineB: 'Southern Rail charging first-class prices for cattle-class delays!',
  },
  {
    category: 'uk_football_ends',
    lineA: 'Heard somebody’s got heavy iron stashed down in Ironworks Yard...',
    lineB: 'Keep your voice down fam, only big names get near Container 09!',
  },
  {
    category: 'uk_football_ends',
    lineA: 'B-Block runners been moving edgy since Devon stepped up!',
    lineB: 'Good — they been taxing shopkeepers round here way too long!',
  },
];

export function pickBanterExchange(
  seed: number,
  preferredCategory?: BanterCategory
): BanterExchange {
  if (preferredCategory) {
    const filtered = SOUTH_LONDON_BANTER_PAIRS.filter((p) => p.category === preferredCategory);
    if (filtered.length > 0) {
      return filtered[Math.abs(seed) % filtered.length];
    }
  }
  return SOUTH_LONDON_BANTER_PAIRS[Math.abs(seed) % SOUTH_LONDON_BANTER_PAIRS.length];
}

/**
 * Initiates a staggered two-way South London NPC banter exchange:
 * NPC A speaks immediately (`chatDelay = 0`), and NPC B claps back exactly 1.8s later!
 */
export function startTwoWayBanter(
  pedA: Pedestrian,
  pedB: Pedestrian,
  seed: number,
  options?: {
    preferredCategory?: BanterCategory;
    nearPlayer?: boolean;
  }
): BanterExchange {
  const ex = pickBanterExchange(seed, options?.preferredCategory);
  const ang = Math.atan2(pedB.y - pedA.y, pedB.x - pedA.x);

  pedA.behavior = 'chatting';
  pedB.behavior = 'chatting';
  pedA.angle = ang;
  pedB.angle = ang + Math.PI;
  pedA.chatPartnerId = pedB.id;
  pedB.chatPartnerId = pedA.id;

  pedA.chatText = ex.lineA;
  pedA.chatDelay = 0;
  pedA.chatTimer = 4.6;
  pedA.chatSpoken = false;

  pedB.chatText = ex.lineB;
  pedB.chatDelay = BANTER_REPLY_DELAY_SEC;
  pedB.chatTimer = 4.4;
  pedB.chatSpoken = false;

  const kind = ex.isArgument ? 'argument' : 'street_chat';
  pedA.encounterKind = kind;
  pedB.encounterKind = kind;

  if (options?.nearPlayer) {
    pedA.chatSpoken = speakLine(ex.lineA, 'civilian', {
      urgent: false,
      npcId: pedA.id,
      partnerNpcId: pedB.id,
    });
  }
  return ex;
}

/**
 * Advances staggered two-way banter timers on a chatting pedestrian.
 * Returns true when the pedestrian has finished speaking and should resume walking.
 */
export function stepTwoWayBanter(
  ped: Pedestrian,
  dt: number,
  nearPlayer: boolean
): boolean {
  if ((ped.chatDelay ?? 0) > 0) {
    ped.chatDelay = Math.max(0, (ped.chatDelay ?? 0) - dt);
    if (ped.chatDelay <= 0 && nearPlayer && !ped.chatSpoken && ped.chatText) {
      ped.chatSpoken = speakLine(ped.chatText, 'civilian', {
        urgent: false,
        npcId: ped.id,
        partnerNpcId: ped.chatPartnerId,
      });
    }
    return false;
  }
  ped.chatTimer = (ped.chatTimer ?? 4.2) - dt;
  if (ped.chatTimer <= 0) {
    ped.behavior = 'walking';
    ped.chatText = undefined;
    ped.chatDelay = undefined;
    ped.chatSpoken = false;
    ped.chatPartnerId = undefined;
    ped.encounterKind = undefined;
    ped.chatCooldown = 2.4 + (ped.id % 3);
    return true;
  }
  return false;
}

// ============================================================================
// 3. REALISTIC WITNESS-BASED WANTED RULES (NO INSTANT COPS ON PEDESTRIANS)
// ============================================================================

export const WITNESS_CALL_DURATION = 5.0;
export const POLICE_DIRECT_WITNESS_DIST = 480;
export const CIVILIAN_WITNESS_DIST = 480;
export const WITNESS_LOS_BREAK_DIST = 540;

export const RECORDING_CAPTIONS = [
  'RECORDING THIS!',
  'SNAPCHAT GOING CRAZY!',
  'POSTING THIS NOW!',
  'LOOK AT THIS MADNESS!',
];

export interface WitnessEvaluationResult {
  mode: 'police_witnessed' | 'civilian_calling' | 'no_witness';
  witnessId?: number;
}

export type LineOfSightFn = (x1: number, y1: number, x2: number, y2: number) => boolean;

export function evaluatePedestrianCrimeWitness(
  crimeX: number,
  crimeY: number,
  policeUnits: ReadonlyArray<Pick<PoliceUnit, 'x' | 'y' | 'disabledTimer'>>,
  pedestrians: Pedestrian[],
  victimPedId?: number,
  hasLineOfSight?: LineOfSightFn
): WitnessEvaluationResult {
  const canSee = hasLineOfSight ?? (() => true);

  for (let i = 0; i < policeUnits.length; i++) {
    const cop = policeUnits[i];
    if (cop.disabledTimer > 0) continue;
    if (
      Math.hypot(cop.x - crimeX, cop.y - crimeY) <= POLICE_DIRECT_WITNESS_DIST &&
      canSee(cop.x, cop.y, crimeX, crimeY)
    ) {
      return { mode: 'police_witnessed' };
    }
  }

  for (let i = 0; i < pedestrians.length; i++) {
    const p = pedestrians[i];
    if (p.koTimer <= 0 && p.behavior === 'calling_999') {
      if (
        Math.hypot(p.x - crimeX, p.y - crimeY) <= CIVILIAN_WITNESS_DIST + 80 &&
        canSee(p.x, p.y, crimeX, crimeY)
      ) {
        return { mode: 'civilian_calling', witnessId: p.id };
      }
    }
  }

  let bestPed: Pedestrian | null = null;
  let bestDist = CIVILIAN_WITNESS_DIST;
  for (let i = 0; i < pedestrians.length; i++) {
    const p = pedestrians[i];
    if (p.id === victimPedId) continue;
    if (p.koTimer > 0) continue;
    if (p.behavior === 'calling_999') continue;
    const d = Math.hypot(p.x - crimeX, p.y - crimeY);
    if (d < bestDist && canSee(p.x, p.y, crimeX, crimeY)) {
      bestDist = d;
      bestPed = p;
    }
  }

  if (!bestPed) {
    return { mode: 'no_witness' };
  }

  bestPed.behavior = 'calling_999';
  bestPed.call999Timer = WITNESS_CALL_DURATION;
  bestPed.call999Max = WITNESS_CALL_DURATION;
  bestPed.vx = 0;
  bestPed.vy = 0;
  bestPed.angle = Math.atan2(crimeY - bestPed.y, crimeX - bestPed.x);
  bestPed.chatText = 'CALLING 999!';
  bestPed.chatDelay = 0;
  bestPed.chatTimer = WITNESS_CALL_DURATION + 0.5;
  bestPed.chatPartnerId = undefined;

  return { mode: 'civilian_calling', witnessId: bestPed.id };
}

export type WitnessTickOutcome = 'calling' | 'dispatched' | 'intimidated' | 'lost_los';

export function stepWitness999Call(
  ped: Pedestrian,
  dt: number,
  playerX: number,
  playerY: number,
  playerUnderArch: boolean,
  intimidateAction = false,
  hasLineOfSight?: LineOfSightFn
): WitnessTickOutcome {
  if (ped.behavior !== 'calling_999') return 'lost_los';

  const distToPlayer = Math.hypot(ped.x - playerX, ped.y - playerY);

  if (ped.koTimer > 0 || ped.hitFlashTimer > 0 || (intimidateAction && distToPlayer < 105)) {
    ped.call999Timer = 0;
    ped.behavior = 'fleeing';
    ped.behaviorTimer = 9;
    ped.chatText = 'ALRIGHT, I HANG UP!';
    ped.chatDelay = 0;
    ped.chatTimer = 2.4;
    return 'intimidated';
  }

  const wallBlocked = hasLineOfSight ? !hasLineOfSight(ped.x, ped.y, playerX, playerY) : false;
  if (playerUnderArch || distToPlayer > WITNESS_LOS_BREAK_DIST || wallBlocked) {
    ped.call999Timer = 0;
    ped.behavior = 'fleeing';
    ped.behaviorTimer = 5;
    ped.chatText = undefined;
    ped.chatTimer = 0;
    return 'lost_los';
  }

  ped.vx = 0;
  ped.vy = 0;
  ped.angle = Math.atan2(playerY - ped.y, playerX - ped.x);
  ped.call999Timer = Math.max(0, (ped.call999Timer ?? WITNESS_CALL_DURATION) - dt);
  ped.chatText = 'CALLING 999!';
  ped.chatDelay = 0;
  ped.chatTimer = 0.6;

  if (ped.call999Timer <= 0) {
    ped.behavior = 'fleeing';
    ped.behaviorTimer = 10;
    ped.chatText = 'POLICE ARE COMING!';
    ped.chatDelay = 0;
    ped.chatTimer = 2.5;
    return 'dispatched';
  }

  return 'calling';
}

// ============================================================================
// 4. LONDON AMBULANCE SERVICE (LAS) AI — NO CRIME SCENE TAPE
// ============================================================================

export type AmbulanceState = 'responding' | 'attending' | 'loading' | 'returning';

export interface ParamedicActor {
  x: number;
  y: number;
  angle: number;
  walkCycle: number;
}

export interface AmbulanceUnit {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  speed: number;
  length: number;
  width: number;
  collisionRadius: number;
  hp: number;
  maxHp: number;
  hitFlashTimer: number;
  state: AmbulanceState;
  stateTimer: number;
  targetX: number;
  targetY: number;
  stopX: number;
  stopY: number;
  homeX: number;
  homeY: number;
  waypoints: RoadWaypoint[];
  waypointIndex: number;
  victimSkin: string;
  victimJacket: string;
  victimLoaded: boolean;
  paramedics: [ParamedicActor, ParamedicActor];
  sirenPhase: number;
  /** Dynamic 0..1 hinged cab & rear double door openness (interpolated over 0.25s) */
  leftDoorOpen: number;
  rightDoorOpen: number;
  rearLeftDoorOpen: number;
  rearRightDoorOpen: number;
}

export type TwoWheelerChaseBikeKind = 'moped' | 'surron';
export type TwoWheelerChasePursuerKind = 'patrol_car' | 'police_cyclists';

export interface TwoWheelerPoliceChase {
  id: number;
  bikeKind: TwoWheelerChaseBikeKind;
  pursuerKind: TwoWheelerChasePursuerKind;
  riderX: number;
  riderY: number;
  riderAngle: number;
  riderSpeed: number;
  riderFromNodeId: number;
  riderToNodeId: number;
  weavePhase: number;
  riderHoodColor: string;
  riderSkin: string;
  bikeColor: string;
  riderSpeech: string;
  riderSpeechTimer: number;
  /** Pursuing Met Police patrol car (when pursuerKind === 'patrol_car') */
  policeCarX: number;
  policeCarY: number;
  policeCarAngle: number;
  policeCarSpeed: number;
  policeSteerAngle: number;
  sirenPhase: number;
  /** Two pursuing Met Police cyclists (when pursuerKind === 'police_cyclists') */
  cyclists: Array<{
    x: number;
    y: number;
    angle: number;
    pedalPhase: number;
    skinTone: string;
  }>;
  policeSpeech: string;
  policeSpeechTimer: number;
  age: number;
  maxAge: number;
}

export const TWO_WHEELER_CHASE_MAX_ACTIVE = 2;
export const TWO_WHEELER_CHASE_SPAWN_RADIUS = 1400;
export const TWO_WHEELER_CHASE_DESPAWN_RADIUS = 1700;

// ============================================================================
// 5. SOUTH LONDON STREET LIFE, URBAN FOXES, RANDOM EVENTS & JUNK MARKET TYPES
// ============================================================================

export interface TrumpetBusker {
  x: number;
  y: number;
  angle: number;
  noteIndex: number;
  noteTimer: number;
  tipCooldown: number;
  fleeTimer: number;
  robbedTimer: number;
  chatText: string;
  chatTimer: number;
}

export interface CornerHustler {
  id: number;
  x: number;
  y: number;
  angle: number;
  itemLabel: string;
  shoutLine: string;
  spokenLine: string;
  shoutTimer: number;
  jacketColor: string;
  skinTone: string;
  fleeTimer: number;
}

export interface RoughSleeper {
  id: number;
  x: number;
  y: number;
  angle: number;
  bagColor: string;
  tipCooldown: number;
  chatText: string;
  chatTimer: number;
  /** Cardboard lean-to / tarp shelter under Viaduct Arches or High Street doorways */
  hasCardboardShelter?: boolean;
  /** Optional hidden cash stash intel revealed when tipped £5 */
  hiddenStashCash?: number;
}

export interface CornerFiend {
  id: number;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  angle: number;
  twitchPhase: number;
  chatText: string;
  chatTimer: number;
  jacketColor: string;
  koTimer: number;
  state: 'pacing' | 'sprinting_cash' | 'fleeing_sirens';
  alleyEscapeX: number;
  alleyEscapeY: number;
  targetCashId: number | null;
  grabbedCashTotal: number;
}

export interface RentalEBike {
  id: number;
  x: number;
  y: number;
  angle: number;
  inUse: boolean;
}

export interface PigeonFlock {
  id: number;
  homeX: number;
  homeY: number;
  birds: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    altitude: number;
    wingPhase: number;
    scattered: boolean;
  }>;
  resetTimer: number;
}

export type FoxBehaviorState =
  | 'scavenging'
  | 'digging'
  | 'carrying_chicken'
  | 'headlight_freeze'
  | 'bolting'
  | 'raiding_bin';

export interface UrbanFox {
  id: number;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  angle: number;
  vx: number;
  vy: number;
  fleeTimer: number;
  stepPhase: number;
  state: FoxBehaviorState;
  /** Bold daytime scavenger (active in daylight too, whereas all foxes come out at dusk/night) */
  boldDaytime: boolean;
  /** True when fox stole a white/red takeaway chicken box in its jaws */
  hasChickenBox: boolean;
  /** Bright reflective yellow-green eye glow timer when car headlights shine on it */
  eyeGlowTimer: number;
  /** Freeze duration before bolting away from headlights */
  freezeTimer: number;
  /** Digging/scavenging phase timer */
  stateTimer: number;
  /** Optional target bin raid coordinates */
  raidTargetX?: number;
  raidTargetY?: number;
}

export interface FoxBinRaidEvent {
  active: boolean;
  x: number;
  y: number;
  tipped: boolean;
  timer: number;
  foxIds: number[];
}

export interface StinkyHomelessGuy {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  hp: number;
  maxHp: number;
  state: 'chasing' | 'tipped' | 'ko';
  stateTimer: number;
  attackCooldown: number;
  hitFlash: number;
  walkCycle: number;
  stinkPhase: number;
  lineTimer: number;
  chatText: string;
}

export interface OffLicenceBroomChaseEvent {
  active: boolean;
  originX: number;
  originY: number;
  fiendX: number;
  fiendY: number;
  keeperX: number;
  keeperY: number;
  angle: number;
  dir: 1 | -1;
  timer: number;
  swingPhase: number;
  spoken: boolean;
}

export interface AlleyEBikeHustleEvent {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  sellerX: number;
  sellerY: number;
  timer: number;
  soldToPlayer: boolean;
  shoutTimer: number;
  isSurron: boolean;
}

export interface MetStopAndSearchEvent {
  active: boolean;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  carAngle: number;
  angularVel?: number;
  hp?: number;
  maxHp?: number;
  hitFlashTimer?: number;
  smashDamage?: VehicleSmashDamage;
  alarmTimer?: number;
  officer1X: number;
  officer1Y: number;
  officer2X: number;
  officer2Y: number;
  pedX: number;
  pedY: number;
  timer: number;
  dialoguePhase: number;
}

export interface NightYardCarMeetEvent {
  active: boolean;
  x: number;
  y: number;
  alarmTimer?: number;
  cars: Array<{
    ox: number;
    oy: number;
    vx?: number;
    vy?: number;
    angle: number;
    angularVel?: number;
    bodyColor: string;
    underglowColor: string;
    revPhase: number;
    hp?: number;
    maxHp?: number;
    hitFlashTimer?: number;
    smashDamage?: VehicleSmashDamage;
  }>;
  spectators: Array<{
    ox: number;
    oy: number;
    angle: number;
    jacketColor: string;
    skinTone: string;
  }>;
}

export interface LooseCashDropRef {
  id: number;
  x: number;
  y: number;
  value: number;
  collected: boolean;
}

export interface RogueMobilityScooter {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  angle: number;
  dir: 1 | -1;
  shoutTimer: number;
  knockedTimer: number;
}

export interface ScrapFighter {
  x: number;
  y: number;
  angle: number;
  hp: number;
  maxHp: number;
  jacketColor: string;
  skinTone: string;
  punchTimer: number;
  hitFlash: number;
  ko: boolean;
  bountyDropped: boolean;
}

export interface PavementScrapEvent {
  active: boolean;
  x: number;
  y: number;
  timer: number;
  fighters: [ScrapFighter, ScrapFighter];
  spectators: Array<{
    x: number;
    y: number;
    angle: number;
    jacketColor: string;
    caption: string;
    hopPhase: number;
  }>;
  bountyCash: number;
  winnerClaimed: boolean;
}

export interface TrafficWardenEvent {
  active: boolean;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  carAngle: number;
  angularVel?: number;
  hp?: number;
  maxHp?: number;
  hitFlashTimer?: number;
  smashDamage?: VehicleSmashDamage;
  alarmTimer?: number;
  carColor: string;
  wardenX: number;
  wardenY: number;
  driverX: number;
  driverY: number;
  timer: number;
  ticketSlapped: boolean;
  dialoguePhase: number;
  spoken: boolean;
}

export interface MugaCypherGroup {
  id: number;
  x: number;
  y: number;
  barIndex: number;
  barTimer: number;
  members: Array<{
    ox: number;
    oy: number;
    angle: number;
    jacketColor: string;
    skinTone: string;
    nodPhase: number;
  }>;
}

export interface DodgyWhiteVanEvent {
  active: boolean;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  angle: number;
  angularVel?: number;
  hp?: number;
  maxHp?: number;
  hitFlashTimer?: number;
  smashDamage?: VehicleSmashDamage;
  alarmTimer?: number;
  traderX: number;
  traderY: number;
  timer: number;
  soldToPlayer: boolean;
  shoutTimer: number;
}

export interface RunawayTrolley {
  id: number;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  angle: number;
  spinVel: number;
  smashedTimer: number;
  slopeDirX: number;
  slopeDirY: number;
}

export interface MegaphonePreacher {
  x: number;
  y: number;
  angle: number;
  lineIndex: number;
  shoutTimer: number;
  fleeTimer: number;
  complainerX: number;
  complainerY: number;
  complainerLine: string;
}

export type JunkStallTheme =
  | 'electronics'
  | 'wigs_beauty'
  | 'fruit_bowls'
  | 'phone_cases'
  | 'clothes_rail';

export interface JunkMarketStall {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  theme: JunkStallTheme;
  tarpColor: string;
  striped: boolean;
  priceSign: string;
  shoutLine?: string;
  hasTrader: boolean;
  traderSkin: string;
  traderJacket: string;
  smashed: boolean;
  respawnTimer: number;
}

export interface FlyTipJunkPile {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  variant: 'mattress_sofa' | 'washer_trolley' | 'bin_bag_mountain';
  smashed: boolean;
  respawnTimer: number;
}

export interface BurntWreck {
  id: number;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  angle: number;
  angularVel?: number;
  hitFlashTimer?: number;
  kind: 'burnt_moped' | 'stripped_car_shell';
}

export interface BoardedShopUnit {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  orientation: 'h' | 'v';
  tagText: string;
  tagColor: string;
  posterColor: string;
}

export interface BurnBarrelSpot {
  id: number;
  x: number;
  y: number;
  underArch: boolean;
  warmerOffsets: Array<{ ox: number; oy: number; jacket: string; skin: string }>;
}

export interface HomelessTentCamp {
  id: number;
  x: number;
  y: number;
  angle: number;
  shape: 'dome' | 'tunnel';
  tentColor: string;
  bagColor: string;
  hasBackpack: boolean;
  canCount: number;
}

export interface MilkCrateCluster {
  id: number;
  x: number;
  y: number;
  angle: number;
  smashed: boolean;
  respawnTimer: number;
}

export interface TarmacLitterItem {
  x: number;
  y: number;
  angle: number;
  kind: 'can' | 'chicken_box' | 'newspaper' | 'rainbow_oil';
  color: string;
  size: number;
}

export interface ScatteredDebris {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  rotVel: number;
  w: number;
  h: number;
  color: string;
  ttl: number;
}

export type AmbientEventKind =
  | 'drill_video_shoot'
  | 'fake_sealed_box'
  | 'dog_chase'
  | 'delivery_intercom'
  | 'met_foot_chase'
  | 'wheel_clamper'
  | 'bus_vs_bin_lorry'
  | 'tripped_guard_case'
  | 'dropped_kebab_scrap'
  | 'dodgy_ticket_tout'
  | 'car_alarm_kick'
  | 'bus_stop_argument'
  | 'card_declined_walk'
  | 'dropped_wings_spill'
  | 'chicken_shop_playfight'
  | 'locked_out_flat'
  | 'uc_money_argument'
  | 'phone_snatch'
  | 'surron_wheelie_scatter'
  | 'tent_enforcement_arg'
  | 'estate_balcony_row'
  | 'back_alley_trainer_deal';

export interface AmbientEntity {
  id: string;
  role: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  hp: number;
  ko: boolean;
  jacketColor: string;
  skinTone: string;
  animPhase: number;
}

export interface LightweightAmbientEvent {
  kind: AmbientEventKind;
  x: number;
  y: number;
  angle: number;
  age: number;
  maxDuration: number;
  resolved: boolean;
  /** 2-4 lightweight entities max to keep mobile 60fps rock solid */
  entities: AmbientEntity[];
  /** Kind-specific minimal state */
  scattered?: boolean;
  dealOutcome?: 'pending' | 'buff' | 'scam_flee' | 'recovered';
  mopedStolen?: boolean;
  clampSmashed?: boolean;
  coupeStolen?: boolean;
  ownerTipTimer?: number;
  caseGrabbed?: boolean;
  caseTimeRemaining?: number;
  coupeBodyColor?: string;
  toutFlipped?: boolean;
  cashCollected?: boolean;
  alarmSilenced?: boolean;
  alarmBeepTimer?: number;
  /** Locked-out estate flat: thrown duffel/bin bag landing on the pavement */
  bagTossed?: boolean;
  bagX?: number;
  bagY?: number;
  bagVx?: number;
  bagVy?: number;
  /** Universal Credit / owed-money argument: 50% brawl escalation + police response flag */
  escalatedToFight?: boolean;
  fighterWeapon?: 'bat' | 'wrench' | 'crowbar' | 'knife' | null;
  policeNotified?: boolean;
  /** Unified solid vehicle physics state for event cars (drill Merc, clamped coupe, alarm Corsa, Met patrol) */
  carX?: number;
  carY?: number;
  carVx?: number;
  carVy?: number;
  carAngle?: number;
  carAngularVel?: number;
  carHp?: number;
  carMaxHp?: number;
  /** Phone Snatch interactive state: thief KO'd -> victim awaiting phone return or player pockets cash */
  phoneDropped?: boolean;
  phonePickedUp?: boolean;
  /** Police sirens flicked on to scatter Sur-Ron wheelie riders or back-alley trainer deal */
  policeSirenActive?: boolean;
  carHitFlashTimer?: number;
  carSmashDamage?: VehicleSmashDamage;
  carAlarmTimer?: number;
}

export const AMBIENT_EVENT_SPAWN_MAX_DIST = 950;
export const AMBIENT_EVENT_DESPAWN_DIST = 1400;
export const AMBIENT_EVENT_COOLDOWN_MIN = 25;
export const AMBIENT_EVENT_COOLDOWN_MAX = 40;

export interface ThrowablePickup {
  id: number;
  x: number;
  y: number;
  kind: ThrowableKind;
  collected: boolean;
  respawnTimer: number;
}

/**
 * Checks whether (x, y) is strictly on a valid pedestrian pavement/courtyard spot:
 * OFF all street road asphalt/intersections/roundabouts AND outside solid buildings.
 */
export function isValidPavementCampSpot(
  x: number,
  y: number,
  map: MapData,
  pad = 20
): boolean {
  if (x < 120 || x > map.worldSize - 120 || y < 120 || y > map.worldSize - 120) {
    return false;
  }
  if (isPointOnStreetRoadway(x, y, map, pad)) {
    return false;
  }
  const bs = map.blockSize || 1000;
  const col = Math.max(0, Math.min(map.gridCols - 1, Math.floor(x / bs)));
  const row = Math.max(0, Math.min(map.gridRows - 1, Math.floor(y / bs)));
  const r = 10;
  for (let rr = Math.max(0, row - 1); rr <= Math.min(map.gridRows - 1, row + 1); rr++) {
    const gridRow = map.cityGrid[rr];
    for (let cc = Math.max(0, col - 1); cc <= Math.min(map.gridCols - 1, col + 1); cc++) {
      const bldgs = gridRow[cc].buildings;
      for (let i = 0; i < bldgs.length; i++) {
        const b = bldgs[i];
        if (b.solid === false) continue;
        if (x + r > b.x && x - r < b.x + b.w && y + r > b.y && y - r < b.y + b.h) {
          return false;
        }
      }
    }
  }
  return true;
}

/**
 * Snaps any rough sleeper or burn barrel seed cleanly off active road asphalt onto
 * the nearest valid pavement/courtyard camp spot.
 */
export function snapSleeperToPavement(
  x: number,
  y: number,
  map: MapData,
  pad = 22
): { x: number; y: number } {
  if (isValidPavementCampSpot(x, y, map, pad)) {
    return { x, y };
  }
  for (let radius = 16; radius <= 360; radius += 16) {
    for (let step = 0; step < 16; step++) {
      const ang = (step / 16) * Math.PI * 2;
      const nx = x + Math.cos(ang) * radius;
      const ny = y + Math.sin(ang) * radius;
      if (isValidPavementCampSpot(nx, ny, map, pad)) {
        return { x: nx, y: ny };
      }
    }
  }
  return { x, y };
}
export const DRILL_SHOOT_CASH_MIN = 15;
export const DRILL_SHOOT_CASH_MAX = 30;
export const FAKE_BOX_COST = 40;
export const FAKE_BOX_SPRINT_BUFF_SEC = 25;
export const MET_CHASE_RUNNER_REWARD = 30;
export const CLAMPER_OWNER_TIP = 30;
export const GUARD_CASE_CASH = 180;
export const GUARD_CASE_DURATION_SEC = 8.0;

export interface StreetContextAction {
  id: string;
  kind:
    | 'busker_tip'
    | 'sleeper_tip'
    | 'stinky_guy_tip'
    | 'ebike_hustle_buy'
    | 'barber_trim'
    | 'ebike_mount'
    | 'ebike_dismount'
    | 'dodgy_tv_deal'
    | 'fake_box_buy'
    | 'steal_intercom_moped'
    | 'steal_freed_coupe'
    | 'grab_cash_case'
    | 'tout_ticket_flip'
    | 'return_snatched_phone'
    | 'pocket_snatched_phone';
  label: string;
  accent: 'emerald' | 'amber' | 'sky' | 'red';
  targetId?: number | string;
}

export interface LondonLifeCallbacks {
  onToast: (text: string, tone?: 'neutral' | 'cash' | 'heat' | 'spray') => void;
  onAdjustCash: (deltaHot: number, deltaBanked: number) => boolean;
  onHealPlayer: (amount: number) => void;
  onDamagePlayer: (amount: number, sourceLabel: string) => void;
  onReduceWantedStars: (dropBy: number) => void;
  onAddWantedStars?: (addBy: number) => void;
  onBuskerNote: (freq: number, dur: number, proximity: number) => void;
  onPigeonScatter: () => void;
  onBarberTrimSfx: () => void;
  onClownHonk?: () => void;
  onCrimeNearPedestrians: (x: number, y: number) => void;
  onSpawnHustleSurron?: (x: number, y: number, angle: number, isSurron: boolean) => void;
  onSpawnDeliveryMoped?: (x: number, y: number, angle: number) => void;
  onMountFreedCoupe?: (x: number, y: number, angle: number, bodyColor: string) => void;
  onGrantStashPack?: (packs: number, hotCashFallback: number) => void;
  onFiendGrabCash?: (dropId: number, value: number) => void;
  onCarAlarmBeep?: (proximity: number) => void;
  onNpcCrimeAlert?: (
    kind: 'street_fight' | 'uc_brawl' | 'weapon_pull',
    x: number,
    y: number,
    hasWeapon: boolean
  ) => void;
}

// Soulful South London jazz-brass trumpet phrase (Hz, beat seconds)
const BUSKER_TRUMPET_MELODY: Array<[number, number]> = [
  [392.0, 0.34],
  [466.16, 0.28],
  [523.25, 0.42],
  [587.33, 0.26],
  [523.25, 0.38],
  [466.16, 0.3],
  [392.0, 0.52],
  [0, 0.45],
  [349.23, 0.3],
  [392.0, 0.34],
  [466.16, 0.48],
  [523.25, 0.54],
  [0, 0.65],
];

const FIEND_LINES = [
  'Spare 50p fam?',
  'Anyone got loud?',
  'Spare 50p bruv?',
  'Got any change?',
  'Loan us a quid mate?',
  'Anyone got loud round ere?',
  'Need bus fare innit...',
];

const STINKY_GUY_LINES = [
  'Got a quid mate?!',
  'Give us a hug bruv!',
  'Got a quid mate?! Just a fiver!',
  'Give us a hug bruv! Come ere!',
];

const CYPHER_BARS = [
  'Yo, Crow Heath to the ends!',
  'Concrete jungle, hear the flow!',
  'Two pound wings and the bassline low!',
  'Brrap brrap! Reload that bar fam!',
  'SE25 towers never sleep at night!',
];

const PREACHER_LINES = [
  'REPENT! THE END IS NEAR!',
  'TURN AWAY FROM WICKED WAYS!',
  'JUDGEMENT COMETH TO CROW HEATH!',
  'PUT DOWN THE MACHETE AND PRAY!',
];

const PREACHER_COMPLAINTS = [
  'Too early for this bruv...',
  'My ears are bleeding mate!',
  'Every single Saturday man...',
];

const STALL_PRICE_SIGNS = [
  'EVERYTHING £2',
  '3 FOR £10',
  'BARGAIN BIN',
  '£2 A BOWL',
  'CASH ONLY!',
];

const STALL_SHOUTS: Record<JunkStallTheme, string[]> = {
  electronics: ['Come check the electronics!', 'Speakers £10, working mint!'],
  wigs_beauty: ['Fresh wigs & bundles £15!', 'Hair & beauty deals right here!'],
  fruit_bowls: ['Two pound a bowl! Fresh fruit!', 'Sweet plantain, £2 a bowl!'],
  phone_cases: ['Phone cases 3 for £10!', 'Chargers & screens, cheap deals!'],
  clothes_rail: ['Trackies £20, bargain rail!', 'Fresh trainers half price!'],
};

export const STINKY_GUY_COOLDOWN_SEC = 480; // Maximum once every 8 minutes
export const STINKY_GUY_DESPAWN_DIST = 950;
export const STINKY_GUY_TIP_COST = 5;
export const STINKY_GUY_KO_CASH = 12;
export const EBIKE_HUSTLE_COST = 120;
export const SCRAP_BOUNTY_MIN = 15;
export const SCRAP_BOUNTY_MAX = 30;
export const BARBER_TRIM_COST = 20;
export const BARBER_STAR_DROP = 2;
export const DODGY_TV_COST = 80;
export const DODGY_TV_FLIP_PAYOUT = 105;

function cellKey(row: number, col: number): number {
  return row * 32 + col;
}

function posToCellKey(x: number, y: number, blockSize: number, gridCols: number, gridRows: number): number {
  const col = Math.max(0, Math.min(gridCols - 1, Math.floor(x / blockSize)));
  const row = Math.max(0, Math.min(gridRows - 1, Math.floor(y / blockSize)));
  return cellKey(row, col);
}

export class LondonLifeManager {
  public ambulances: AmbulanceUnit[] = [];
  public busker!: TrumpetBusker;
  public hustlers: CornerHustler[] = [];
  public sleepers: RoughSleeper[] = [];
  public fiends: CornerFiend[] = [];
  public ebikes: RentalEBike[] = [];
  public pigeonFlocks: PigeonFlock[] = [];
  public foxes: UrbanFox[] = [];
  public dogWalkers: Array<{
    id: number;
    x: number;
    y: number;
    homeX: number;
    homeY: number;
    patrolAxis: 'x' | 'y';
    patrolSpan: number;
    patrolDir: 1 | -1;
    angle: number;
    walkPhase: number;
    ownerJacket: string;
    ownerSkin: string;
    dogBreed: 'xl_bully' | 'staffy';
    dogName: string;
    dogCoat: string;
    dogX: number;
    dogY: number;
    dogAngle: number;
    barkTimer: number;
    barkText: string | null;
    ownerText: string | null;
  }> = [];
  public foxBinRaid!: FoxBinRaidEvent;
  public stinkyGuy!: StinkyHomelessGuy;
  public mobilityScooter!: RogueMobilityScooter;

  // Chaotic South London random street events
  public pavementScrap!: PavementScrapEvent;
  public trafficWardenEvent!: TrafficWardenEvent;
  public mugaCyphers: MugaCypherGroup[] = [];
  public dodgyVan!: DodgyWhiteVanEvent;
  public runawayTrolleys: RunawayTrolley[] = [];
  public streetPreacher!: MegaphonePreacher;
  public broomChaseEvent!: OffLicenceBroomChaseEvent;
  public alleyEBikeHustle!: AlleyEBikeHustleEvent;
  public stopAndSearchEvent!: MetStopAndSearchEvent;
  public nightYardCarMeet!: NightYardCarMeetEvent;

  /**
   * Strict Single-Slot Lightweight Ambient Event Pool:
   * At most 1 everyday South London street encounter active within 1,100px of Devon,
   * max 2–4 lightweight entities, immediately despawned if Devon moves >1,400px away.
   */
  public activeAmbientEvent: LightweightAmbientEvent | null = null;
  public ambientEventCooldown = 9;
  private ambientEventRotation = 0;
  public sprintBuffTimer = 0;

  /** Ambient Police Chasing Mopeds & Sur-Rons (max 1–2 within 1,400px, despawns >1,700px away) */
  public twoWheelerChases: TwoWheelerPoliceChase[] = [];
  private twoWheelerChaseCooldown = 6;
  private nextTwoWheelerChaseId = 1;

  // Dense Peckham/Deptford junk markets, fly-tipping, burnt wrecks, boarded shops, burn barrels & tarmac litter
  public junkStalls: JunkMarketStall[] = [];
  public flyTipPiles: FlyTipJunkPile[] = [];
  public throwablePickups: ThrowablePickup[] = [];
  public burntWrecks: BurntWreck[] = [];
  public boardedUnits: BoardedShopUnit[] = [];
  public burnBarrels: BurnBarrelSpot[] = [];
  public homelessTents: HomelessTentCamp[] = [];
  public crateClusters: MilkCrateCluster[] = [];
  public tarmacLitter: TarmacLitterItem[] = [];
  public scatteredDebris: ScatteredDebris[] = [];

  // O(1) spatial buckets keyed by cityGrid cell for locked 60fps mobile rendering & car-smash lookup
  private stallBuckets = new Map<number, JunkMarketStall[]>();
  private flyTipBuckets = new Map<number, FlyTipJunkPile[]>();
  private wreckBuckets = new Map<number, BurntWreck[]>();
  private boardedBuckets = new Map<number, BoardedShopUnit[]>();
  private barrelBuckets = new Map<number, BurnBarrelSpot[]>();
  private tentBuckets = new Map<number, HomelessTentCamp[]>();
  private crateBuckets = new Map<number, MilkCrateCluster[]>();
  private litterBuckets = new Map<number, TarmacLitterItem[]>();

  public ridingEbikeId: number | null = null;
  public streetRep = 0;
  public activeContextAction: StreetContextAction | null = null;

  private nextAmbulanceId = 1;
  public stinkyGuyCooldown = STINKY_GUY_COOLDOWN_SEC * 0.5;
  private scooterCooldown = 14;
  private scrapCooldown = 9;
  private wardenCooldown = 15;
  private dodgyVanCooldown = 18;
  private broomChaseCooldown = 22;
  private ebikeHustleCooldown = 26;
  private stopSearchCooldown = 19;
  private foxRaidCooldown = 20;
  private busBrakeTimers = new Map<number, number>();
  private barbershops: BarbershopZone[] = [];
  private forcedFakeBoxOutcome: 'buff' | 'scam_flee' | null = null;

  public reset(map: MapData): void {
    this.ambulances = [];
    this.scatteredDebris = [];
    this.ridingEbikeId = null;
    this.activeContextAction = null;
    this.stinkyGuyCooldown = STINKY_GUY_COOLDOWN_SEC * 0.5;
    this.scooterCooldown = 12;
    this.scrapCooldown = 8;
    this.wardenCooldown = 14;
    this.dodgyVanCooldown = 16;
    this.broomChaseCooldown = 18;
    this.ebikeHustleCooldown = 22;
    this.stopSearchCooldown = 16;
    this.foxRaidCooldown = 18;
    this.activeAmbientEvent = null;
    this.ambientEventCooldown = 7;
    this.ambientEventRotation = 0;
    this.sprintBuffTimer = 0;
    this.twoWheelerChases = [];
    this.twoWheelerChaseCooldown = 5;
    this.nextTwoWheelerChaseId = 1;
    this.forcedFakeBoxOutcome = null;
    this.busBrakeTimers.clear();
    this.barbershops = map.barbershops ?? [];
    this.spawnDogWalkers(map);

    this.stallBuckets.clear();
    this.flyTipBuckets.clear();
    this.wreckBuckets.clear();
    this.boardedBuckets.clear();
    this.barrelBuckets.clear();
    this.tentBuckets.clear();
    this.crateBuckets.clear();
    this.litterBuckets.clear();

    // 1. High Road Trumpet Busker right on Crow Heath High Street pavement near spawn!
    this.busker = {
      x: 11780,
      y: 12214,
      angle: -Math.PI * 0.5,
      noteIndex: 0,
      noteTimer: 0.4,
      tipCooldown: 0,
      fleeTimer: 0,
      robbedTimer: 0,
      chatText: '🎺 LIVE HIGH ROAD BRASS',
      chatTimer: 4,
    };

    // 2. High Street Corner Hustlers selling knock-off gear beside stalls
    this.hustlers = [
      {
        id: 1,
        x: 10940,
        y: 12212,
        angle: -Math.PI * 0.5,
        itemLabel: 'TRAINERS £30',
        shoutLine: 'Fresh trainers £30!',
        spokenLine: 'Fresh trainers thirty pound!',
        shoutTimer: 2,
        jacketColor: '#1e293b',
        skinTone: '#8d5524',
        fleeTimer: 0,
      },
      {
        id: 2,
        x: 12520,
        y: 12212,
        angle: -Math.PI * 0.5,
        itemLabel: 'WATCHES ½ OFF',
        shoutLine: 'Designer watches, half price!',
        spokenLine: 'Designer watches half price bruv!',
        shoutTimer: 4.5,
        jacketColor: '#3f3f46',
        skinTone: '#b07d56',
        fleeTimer: 0,
      },
      {
        id: 3,
        x: 13380,
        y: 11960,
        angle: Math.PI * 0.5,
        itemLabel: 'PUFFERS £45',
        shoutLine: 'Fresh puffers straight off the van!',
        spokenLine: 'Fresh puffers forty five pound!',
        shoutTimer: 6,
        jacketColor: '#0f172a',
        skinTone: '#6f4222',
        fleeTimer: 0,
      },
      {
        id: 4,
        x: 9480,
        y: 12212,
        angle: -Math.PI * 0.5,
        itemLabel: 'AIRPODS £15',
        shoutLine: 'Earbuds £15, brand new box!',
        spokenLine: 'Brand new earbuds fifteen pound!',
        shoutTimer: 3.5,
        jacketColor: '#1e3a5f',
        skinTone: '#d4a373',
        fleeTimer: 0,
      },
    ];

    // 3. Expanded Strict-Pavement Rough Sleepers (High Street, Dirty Underground Station, Sainsbury's Local & Superstore, Viaduct Arches & Roundabout Island!)
    const viaductArchY = map.viaduct ? map.viaduct.y + map.viaduct.h - 14 : 8336;
    const ug = map.undergroundStation;
    const sl = map.sainsburysLocalDoor;
    const sm = map.supermarket;
    const sleeperSeeds: Array<[number, number, string, string, boolean, number]> = [
      // High Street shopfront doorways (strictly snapped to pavement!)
      [11380, 12224, '#1e3a8a', 'Spare a fiver lad?', true, 18],
      [13080, 12224, '#7c2d12', 'Got a tip if you got £5...', true, 25],
      [10310, 12224, '#374151', 'Feds just rolled past...', false, 0],
      [11520, 11960, '#14532d', 'Spare £5? Seen a hidden stash...', true, 22],
      [13780, 12224, '#3f3f46', 'Cold night on the High Road...', true, 20],
      [9640, 12224, '#4c1d95', 'Watch the panda cars east...', false, 0],
      // Dirty Crow Heath London Underground station entrance (3 rough sleepers with sleeping bags & cardboard shelters)
      [ug ? ug.x - 18 : 12322, ug ? ug.y + ug.h + 14 : 12278, '#1e293b', 'Tube smells wild tonight bruv...', true, 20],
      [ug ? ug.entranceX : 12396, ug ? ug.y + ug.h + 18 : 12282, '#7c2d12', 'Spare change for a hot tea lad?', true, 15],
      [ug ? ug.x + ug.w + 4 : 12456, ug ? ug.y + ug.h + 12 : 12276, '#14532d', 'Light keeps flickering all night...', true, 22],
      // Orange-and-maroon SAINSBURY'S LOCAL & SAINSBURIES SUPERSTORE pavement doorways (strictly off traffic & clear of e-bike dock!)
      [sl ? sl.x + 36 : 11676, sl ? sl.y + 8 : 12222, '#9a3412', 'Any spare coins outside Sainsbury’s?', true, 18],
      [sl ? sl.x + 92 : 11732, sl ? sl.y + 8 : 12222, '#334155', 'Even meal deals cost a fortune now...', true, 15],
      [sm ? sm.entryX + 24 : 10826, sm ? sm.entryY - 48 : 13418, '#1e3a8a', 'Got any spare quid for food mate?', true, 20],
      // Viaduct Arches rough sleeper camps (with cardboard shelters & burn barrels)
      [11420, viaductArchY, '#166534', 'Warm by the barrel under the arch...', true, 28],
      [11855, viaductArchY, '#1e40af', 'Cold under these arches...', true, 20],
      [12185, viaductArchY, '#166534', 'Got intel for a fiver bruv...', true, 30],
      [12310, viaductArchY + 6, '#713f12', 'Feds never check this arch...', true, 0],
      [12735, viaductArchY, '#334155', 'Spare £5 mate? Know a stash spot...', true, 26],
      [13180, viaductArchY, '#7f1d1d', 'Keep it low by the Viaduct...', true, 22],
      // Additional High Street shopfronts, underpasses & council estate walkways (all pavement-snapped!)
      [10660, 12224, '#1e293b', 'Spare any change mate? Cold out here...', true, 15],
      [11120, 11960, '#7c2d12', 'Got 50p for a hot cuppa bruv?', true, 12],
      [12640, 11960, '#334155', 'Spare coins for a bite to eat lad?', true, 18],
      [13490, 11960, '#14532d', 'Anything helps tonight mate...', true, 15],
      [14220, 12224, '#3f3f46', 'Sleeping rough since last winter...', true, 0],
      [12180, 14390, '#1e3a8a', 'Estate walkway keeps the rain off...', true, 20],
      [11490, 14560, '#4c1d95', 'Spare a couple quid fam?', true, 16],
      [8560, 6360, '#713f12', 'Ashfield stairs are freezing tonight...', true, 18],
      [15360, 6460, '#1e293b', 'Got any spare change bruv?', true, 15],
      [5520, 11380, '#166534', 'Moorland underpass pitch — spare a quid?', true, 20],
    ];
    this.sleepers = sleeperSeeds.map(([sx, sy, bagColor, chatText, hasShelter, stashCash], idx) => {
      const snapped = snapSleeperToPavement(sx, sy, map, 22);
      return {
        id: idx + 1,
        x: snapped.x,
        y: snapped.y,
        angle: 0,
        bagColor,
        tipCooldown: 0,
        chatText,
        chatTimer: 0,
        hasCardboardShelter: hasShelter,
        hiddenStashCash: stashCash > 0 ? stashCash : undefined,
      };
    });

    // 4. Expanded Erratic Corner Fiends ("Nittys") pacing around estate alleys, bin sheds, Tube station & High Street corners
    const fiendCoords: Array<[number, number]> = [
      [12460, 14320], // Crow Heath Estate alley
      [11320, 14680], // Crow Heath bin shed
      [12140, 14540], // Crow Heath Towers courtyard
      [12780, 14610], // Crow Heath Estate walkway
      [11820, 14380], // Crow Heath Estate stairwell
      [12580, 14760], // Crow Heath south block alley
      [8420, 6240], // Ashfield Estate alley
      [8760, 6580], // Ashfield bin shed
      [8180, 6460], // Ashfield stair entrance
      [8610, 6190], // Ashfield Estate corner
      [15450, 6340], // Blackthorn Estate alley
      [15190, 6720], // Blackthorn bin shed
      [15680, 6510], // Blackthorn courtyard
      [15310, 6220], // Blackthorn walkway
      [5420, 11260], // Moorland Estate walk-up
      [5760, 11580], // Moorland alley
      [5210, 11490], // Moorland bin shed
      [5590, 11180], // Moorland south cut
      [11840, 8450], // Viaduct Arches alley
      [12620, 8470], // Viaduct Arches side cut
      [11240, 8460], // Viaduct west arch corner
      [13420, 8580], // Millbrook Court alley
      [11680, 12232], // Outside High Street chicken shop / Sainsbury's Local
      [11560, 12224], // High Street Sainsbury's corner
      [12880, 12232], // High Street takeaway corner
      [13430, 12226], // Beside Dirty London Underground station
      [12480, 12244], // Tube station side cut
      [10820, 11966], // High Street off-licence corner
      [10440, 12224], // High Street betting shop corner
      [9820, 12224], // West High Street alley
      [13920, 12224], // East High Street cut
      [14460, 11966], // East High Street bin alley
      [8460, 18540], // Kestrel Court bin shed
      [8740, 18420], // Kestrel Court alley
      [9380, 16560], // Southgate alley near Crop House
      [9640, 16390], // Southgate back passage
      // Higher density South London corner fiends ("Nittys") around bin sheds, alleys, Underground & High Street corners
      [12340, 12266], // Outside Crow Heath Underground steps
      [12438, 12268], // Dirty Tube station east corner
      [11460, 8348], // Viaduct Arches west walkway
      [12190, 8348], // Viaduct Arches mid walkway
      [12840, 8348], // Viaduct Arches east walkway
      [11640, 14420], // Crow Heath bin shed cut
      [12310, 14680], // Crow Heath estate undercroft
      [11180, 14340], // Crow Heath west stairwell
      [8320, 6360], // Ashfield bin shed
      [8880, 6420], // Ashfield south walkway
      [15240, 6380], // Blackthorn east bin shed
      [15590, 6680], // Blackthorn back passage
      [5340, 11340], // Moorland walk-up bin shed
      [5680, 11460], // Moorland underpass cut
      [10180, 12224], // High Street pawn shop alley
      [13620, 11960], // High Street north alley
    ];
    // Also place a couple fiends directly near actual foodShops / chicken shops
    for (let i = 0; i < Math.min(3, map.foodShops.length); i++) {
      const fs = map.foodShops[i];
      fiendCoords.push([fs.doorX + 38, fs.doorY + 10]);
    }
    this.fiends = fiendCoords.map(([rawFx, rawFy], idx) => {
      // Strict Zero-Road Rule: snap every corner fiend onto valid off-road pavement/courtyard!
      const snapped = snapSleeperToPavement(rawFx, rawFy, map, 22);
      const fx = snapped.x;
      const fy = snapped.y;
      return {
        id: idx + 1,
        x: fx,
        y: fy,
        homeX: fx,
        homeY: fy,
        angle: (idx * 1.1) % (Math.PI * 2),
        twitchPhase: idx * 1.7,
        chatText: FIEND_LINES[idx % FIEND_LINES.length],
        chatTimer: 0,
        jacketColor: idx % 3 === 0 ? '#3f3f46' : idx % 3 === 1 ? '#44403c' : '#334155',
        koTimer: 0,
        state: 'pacing',
        alleyEscapeX: fx + (idx % 2 === 0 ? 150 : -150),
        alleyEscapeY: fy + (idx % 3 === 0 ? 130 : -130),
        targetCashId: null,
        grabbedCashTotal: 0,
      };
    });

    // 5. Dockless Mint-Lime Rental E-Bikes parked on High Street & estate corners
    const ebikeSpots: Array<[number, number, number]> = [
      [11610, 12210, 0.15],
      [12310, 12210, -0.1],
      [12490, 14210, 0],
      [14220, 12210, 0.2],
      [10440, 12210, -0.15],
      [8260, 6210, 0.05],
      [15240, 6210, -0.2],
      [5260, 11210, 0.1],
    ];
    this.ebikes = ebikeSpots.map(([bx, by, ang], idx) => ({
      id: idx + 1,
      x: bx,
      y: by,
      angle: ang,
      inUse: false,
    }));

    // 6. High Street & Estate Pigeon Flocks
    const flockSpots: Array<[number, number]> = [
      [11680, 12195],
      [12160, 11975],
      [12840, 12195],
      [13920, 12195],
      [12560, 14280],
      [10780, 12195],
    ];
    this.pigeonFlocks = flockSpots.map(([fx, fy], idx) => ({
      id: idx + 1,
      homeX: fx,
      homeY: fy,
      resetTimer: 0,
      birds: Array.from({ length: 6 }, (_, bi) => ({
        x: fx + Math.cos(bi * 1.1) * (10 + (bi % 3) * 6),
        y: fy + Math.sin(bi * 1.1) * (8 + (bi % 2) * 6),
        vx: 0,
        vy: 0,
        altitude: 0,
        wingPhase: bi * 0.9,
        scattered: false,
      })),
    }));

    // 7. Active London Urban Foxes (bin sheds, lock-up garages, park bushes & behind chicken shops)
    this.populateUrbanFoxes(map);
    this.foxBinRaid = {
      active: false,
      x: 11920,
      y: 12202,
      tipped: false,
      timer: 0,
      foxIds: [],
    };

    // 8. Rare "Stinky Homeless Guy" Encounter (max once every 8 min, despawns > 950px away)
    this.stinkyGuy = {
      active: false,
      x: 0,
      y: 0,
      angle: 0,
      hp: 65,
      maxHp: 65,
      state: 'chasing',
      stateTimer: 0,
      attackCooldown: 0,
      hitFlash: 0,
      walkCycle: 0,
      stinkPhase: 0,
      lineTimer: 0,
      chatText: 'Got a quid mate?!',
    };

    // 9. Rogue High-Speed Mobility Scooter
    this.mobilityScooter = {
      active: false,
      x: 11200,
      y: 12196,
      vx: 220,
      angle: 0,
      dir: 1,
      shoutTimer: 0,
      knockedTimer: 0,
    };

    // 10. New Chaotic South London Random Events
    this.pavementScrap = {
      active: false,
      x: 0,
      y: 0,
      timer: 0,
      fighters: [
        {
          x: 0,
          y: 0,
          angle: 0,
          hp: 65,
          maxHp: 65,
          jacketColor: '#1e293b',
          skinTone: '#8d5524',
          punchTimer: 0,
          hitFlash: 0,
          ko: false,
          bountyDropped: false,
        },
        {
          x: 0,
          y: 0,
          angle: Math.PI,
          hp: 65,
          maxHp: 65,
          jacketColor: '#991b1b',
          skinTone: '#c68642',
          punchTimer: 0.4,
          hitFlash: 0,
          ko: false,
          bountyDropped: false,
        },
      ],
      spectators: [],
      bountyCash: 90,
      winnerClaimed: false,
    };

    this.trafficWardenEvent = {
      active: false,
      x: 0,
      y: 0,
      carAngle: 0,
      carColor: '#2563eb',
      wardenX: 0,
      wardenY: 0,
      driverX: 0,
      driverY: 0,
      timer: 0,
      ticketSlapped: false,
      dialoguePhase: 0,
      spoken: false,
    };

    this.populateMugaCyphers(map);

    this.dodgyVan = {
      active: false,
      x: 0,
      y: 0,
      angle: 0,
      traderX: 0,
      traderY: 0,
      timer: 0,
      soldToPlayer: false,
      shoutTimer: 0,
    };

    this.populateRunawayTrolleys(map);

    this.streetPreacher = {
      x: 12040,
      y: 12214,
      angle: -Math.PI * 0.5,
      lineIndex: 0,
      shoutTimer: 2.5,
      fleeTimer: 0,
      complainerX: 12108,
      complainerY: 12206,
      complainerLine: PREACHER_COMPLAINTS[0],
    };

    // 10b. Four New South London Random Street Events
    this.broomChaseEvent = {
      active: false,
      originX: 11880,
      originY: 12218,
      fiendX: 11920,
      fiendY: 12218,
      keeperX: 11880,
      keeperY: 12218,
      angle: 0,
      dir: 1,
      timer: 0,
      swingPhase: 0,
      spoken: false,
    };

    this.alleyEBikeHustle = {
      active: false,
      x: 12120,
      y: 8324,
      angle: 0,
      sellerX: 12144,
      sellerY: 8324,
      timer: 0,
      soldToPlayer: false,
      shoutTimer: 0,
      isSurron: true,
    };

    this.stopAndSearchEvent = {
      active: false,
      x: 12360,
      y: 12182,
      carAngle: 0,
      officer1X: 12344,
      officer1Y: 12212,
      officer2X: 12382,
      officer2Y: 12212,
      pedX: 12364,
      pedY: 12224,
      timer: 0,
      dialoguePhase: 0,
    };

    const ironGarage = map.sprayGarages.find((g) => g.id === 'spray_ironworks');
    const yardX = ironGarage ? ironGarage.entryX + 185 : 4620;
    const yardY = ironGarage ? ironGarage.entryY - 40 : 19460;
    this.nightYardCarMeet = {
      active: false,
      x: yardX,
      y: yardY,
      cars: [
        { ox: -76, oy: -28, angle: 0.35, bodyColor: '#2563eb', underglowColor: '#38bdf8', revPhase: 0 },
        { ox: 0, oy: -52, angle: Math.PI * 0.5, bodyColor: '#dc2626', underglowColor: '#f43f5e', revPhase: 1.7 },
        { ox: 76, oy: -28, angle: Math.PI - 0.35, bodyColor: '#10b981', underglowColor: '#4ade80', revPhase: 3.1 },
        { ox: -52, oy: 42, angle: -0.4, bodyColor: '#7c3aed', underglowColor: '#c084fc', revPhase: 4.5 },
      ],
      spectators: [
        { ox: -36, oy: -4, angle: -0.5, jacketColor: '#18181b', skinTone: '#8d5524' },
        { ox: 34, oy: -6, angle: 2.6, jacketColor: '#1e3a8a', skinTone: '#c68642' },
        { ox: 6, oy: 24, angle: -1.5, jacketColor: '#374151', skinTone: '#6f4222' },
        { ox: 54, oy: 20, angle: -2.2, jacketColor: '#7f1d1d', skinTone: '#d4a373' },
      ],
    };

    // 11. Build Peckham/Deptford Junk Market Strips, Ghetto Estate Clutter, Burnt Wrecks,
    //     Boarded-Up High Street Units, Underpass Burn Barrels, Crate Clusters & Tarmac Litter!
    this.populateMarketsAndEstateGrit(map);
  }

  private populateUrbanFoxes(map: MapData): void {
    const spots: Array<[number, number]> = [
      [11840, 12242], // Behind High Street chicken shop near spawn
      [12380, 14410], // Crow Heath Estate bin shed
      [11460, 14260],
      [8320, 6310], // Ashfield Estate
      [15360, 6280], // Blackthorn Estate
      [5340, 11290], // Moorland Estate
      [13640, 12260], // Near High Street bin strip
      [11120, 12238], // Near Sainsburies / High Street
    ];

    // Add foxes beside real council estate bin sheds & lock-up garages from the 24,000 map
    let addedFromMap = 0;
    for (let i = 0; i < map.buildings.length && addedFromMap < 14; i += 3) {
      const b = map.buildings[i];
      if (b.style === 'bin_shed' || b.style === 'garages_en_bloc') {
        spots.push([b.x + b.w * 0.5, b.y + b.h + 18]);
        addedFromMap++;
      }
    }

    // Add foxes lurking behind High Street chicken shops
    for (let i = 0; i < map.foodShops.length && i < 6; i++) {
      const fs = map.foodShops[i];
      spots.push([fs.x + fs.w + 14, fs.y + fs.h * 0.5]);
    }

    this.foxes = spots.map(([fx, fy], idx) => ({
      id: idx + 1,
      x: fx,
      y: fy,
      homeX: fx,
      homeY: fy,
      angle: (idx * 1.4) % (Math.PI * 2),
      vx: 0,
      vy: 0,
      fleeTimer: 0,
      stepPhase: idx * 0.8,
      state: idx % 3 === 0 ? 'digging' : 'scavenging',
      boldDaytime: idx % 3 === 0, // ~33% bold daytime scavengers, 100% active at dusk/night!
      hasChickenBox: idx % 5 === 1,
      eyeGlowTimer: 0,
      freezeTimer: 0,
      stateTimer: 2 + (idx % 4),
    }));
  }

  private populateMugaCyphers(map: MapData): void {
    const jackets = ['#18181b', '#1e3a8a', '#7f1d1d', '#14532d', '#374151'];
    const skins = ['#8d5524', '#6f4222', '#b07d56', '#d4a373', '#5c3317'];
    this.mugaCyphers = [];
    const courts = map.courts ?? [];
    for (let i = 0; i < Math.min(6, courts.length); i++) {
      const c = courts[i];
      const cx = c.x + c.w * 0.5;
      const cy = c.y - 26;
      const count = 4 + (i % 2);
      const members = Array.from({ length: count }, (_, m) => {
        const a = (m / count) * Math.PI * 2;
        return {
          ox: Math.cos(a) * 20,
          oy: Math.sin(a) * 16,
          angle: a + Math.PI,
          jacketColor: jackets[(i + m) % jackets.length],
          skinTone: skins[(i + m) % skins.length],
          nodPhase: m * 1.1,
        };
      });
      this.mugaCyphers.push({
        id: i + 1,
        x: cx,
        y: cy,
        barIndex: i % CYPHER_BARS.length,
        barTimer: 2.2 + i * 0.5,
        members,
      });
    }
  }

  private populateRunawayTrolleys(map: MapData): void {
    const trolleySpots: Array<[number, number, number, number]> = [
      [11560, 12188, 1, 0.08], // High Street slope
      [12410, 14190, 0.12, 1], // Crow Heath Estate slope
      [15280, 6240, -1, 0.1], // Blackthorn Estate slope
    ];
    if (map.supermarket) {
      trolleySpots.push([
        map.supermarket.carparkX + 120,
        map.supermarket.carparkY + 140,
        1,
        0.15,
      ]);
    }
    this.runawayTrolleys = trolleySpots.map(([tx, ty, dx, dy], idx) => {
      const len = Math.hypot(dx, dy) || 1;
      return {
        id: idx + 1,
        x: tx,
        y: ty,
        homeX: tx,
        homeY: ty,
        vx: (dx / len) * 68,
        vy: (dy / len) * 68,
        angle: Math.atan2(dy, dx),
        spinVel: 0,
        smashedTimer: 0,
        slopeDirX: dx / len,
        slopeDirY: dy / len,
      };
    });
  }

  private populateMarketsAndEstateGrit(map: MapData): void {
    const bs = map.blockSize;
    const cols = map.gridCols;
    const rows = map.gridRows;

    const addToBucket = <T>(bucketMap: Map<number, T[]>, x: number, y: number, item: T) => {
      const key = posToCellKey(x, y, bs, cols, rows);
      let arr = bucketMap.get(key);
      if (!arr) {
        arr = [];
        bucketMap.set(key, arr);
      }
      arr.push(item);
    };

    // A. HUMAN-SCALE HIGH STREET FOLDING MARKET TABLES (strictly on wide High Street pavements — ZERO bridge/viaduct or estate stall blocks!)
    this.junkStalls = [];
    const themes: JunkStallTheme[] = [
      'electronics',
      'fruit_bowls',
      'clothes_rail',
      'wigs_beauty',
      'phone_cases',
    ];
    const tarpColors = ['#1e3a8a', '#991b1b', '#166534', '#0369a1', '#334155', '#854d0e'];
    const skins = ['#8d5524', '#6f4222', '#b07d56', '#d4a373'];
    const jackets = ['#1e293b', '#374151', '#7f1d1d', '#14532d'];
    let stallId = 1;

    // Wide Crow Heath High Street pavement strips only (human-scale ~54-62px folding tables, <= 75px, strictly off roads & bridges)
    const highStreetXStarts = [9340, 10280, 10680, 11340, 12280, 13260, 13840];
    for (let s = 0; s < highStreetXStarts.length; s++) {
      const baseX = highStreetXStarts[s];
      for (let k = 0; k < 4; k++) {
        const rawX = baseX + k * 72;
        const rawY = s % 2 === 0 ? 12224 : 11966;
        // Strict off-road pavement check so no stall ever touches asphalt or kerbs
        const spot = isValidPavementCampSpot(rawX, rawY, map, 24)
          ? { x: rawX, y: rawY }
          : snapSleeperToPavement(rawX, rawY, map, 24);
        const theme = themes[(stallId - 1) % themes.length];
        const stall: JunkMarketStall = {
          id: stallId++,
          x: spot.x,
          y: spot.y,
          w: 58, // realistic human-scale folding table (~2.3 pedestrians wide, strictly <= 75px)
          h: 22,
          angle: 0,
          theme,
          tarpColor: tarpColors[(stallId * 3) % tarpColors.length],
          striped: false,
          priceSign: STALL_PRICE_SIGNS[stallId % STALL_PRICE_SIGNS.length],
          shoutLine: k % 2 === 0 ? STALL_SHOUTS[theme][stallId % 2] : undefined,
          hasTrader: k % 2 === 0,
          traderSkin: skins[stallId % skins.length],
          traderJacket: jackets[stallId % jackets.length],
          smashed: false,
          respawnTimer: 0,
        };
        this.junkStalls.push(stall);
        addToBucket(this.stallBuckets, stall.x, stall.y, stall);
      }
    }

    // B. GHETTO ESTATE FLY-TIPPED JUNK PILES & BURNT-OUT MOPEDS / STRIPPED CAR SHELLS
    this.flyTipPiles = [];
    this.burntWrecks = [];
    const flyVariants: Array<FlyTipJunkPile['variant']> = [
      'mattress_sofa',
      'washer_trolley',
      'bin_bag_mountain',
    ];
    let flyId = 1;
    let wreckId = 1;

    for (let i = 0; i < map.buildings.length; i++) {
      const b = map.buildings[i];
      if (b.style === 'bin_shed') {
        const pile: FlyTipJunkPile = {
          id: flyId++,
          x: b.x + b.w + 22,
          y: b.y + b.h * 0.5,
          w: 44,
          h: 28,
          angle: ((flyId * 0.27) % 0.6) - 0.3,
          variant: flyVariants[flyId % flyVariants.length],
          smashed: false,
          respawnTimer: 0,
        };
        this.flyTipPiles.push(pile);
        addToBucket(this.flyTipBuckets, pile.x, pile.y, pile);
      } else if (b.style === 'garages_en_bloc') {
        // Fly-tip beside lock-up garages
        if (flyId % 2 === 0 || flyId < 12) {
          const pile: FlyTipJunkPile = {
            id: flyId++,
            x: b.x - 24,
            y: b.y + b.h - 14,
            w: 46,
            h: 26,
            angle: 0.14,
            variant: flyVariants[flyId % flyVariants.length],
            smashed: false,
            respawnTimer: 0,
          };
          this.flyTipPiles.push(pile);
          addToBucket(this.flyTipBuckets, pile.x, pile.y, pile);
        }
        // Burnt-out moped or bricked-up stripped car shell tucked behind estate lock-up garages!
        if (wreckId <= 24) {
          const wreck: BurntWreck = {
            id: wreckId++,
            x: b.x + b.w * 0.5,
            y: b.y - 20,
            angle: wreckId % 2 === 0 ? 0.18 : -0.25,
            kind: wreckId % 2 === 0 ? 'stripped_car_shell' : 'burnt_moped',
          };
          this.burntWrecks.push(wreck);
          addToBucket(this.wreckBuckets, wreck.x, wreck.y, wreck);
        }
      }
    }

    // Extra guaranteed iconic wrecks tucked behind Blackthorn, Moorland & under The Viaduct Arches
    const signatureWrecks: Array<[number, number, BurntWreck['kind']]> = [
      [15390, 6390, 'stripped_car_shell'],
      [15480, 6340, 'burnt_moped'],
      [5360, 11340, 'stripped_car_shell'],
      [5480, 11260, 'burnt_moped'],
      [11720, 8295, 'burnt_moped'],
      [12340, 8298, 'stripped_car_shell'],
      [12420, 14460, 'burnt_moped'],
    ];
    for (const [wx, wy, kind] of signatureWrecks) {
      const w: BurntWreck = { id: wreckId++, x: wx, y: wy, angle: 0.22, kind };
      this.burntWrecks.push(w);
      addToBucket(this.wreckBuckets, w.x, w.y, w);
    }

    // C. BOARDED-UP HIGH STREET SHOP UNITS (rusted corrugated steel, peeling gig posters & layered graffiti)
    this.boardedUnits = [];
    const boardTags = ['SE25', 'CROW', 'ENDS', 'LDN', 'GRIME', '999'];
    const boardColors = ['#facc15', '#ec4899', '#38bdf8', '#4ade80', '#fb923c'];
    const boardedCoords: Array<[number, number]> = [
      [10540, 12232],
      [11180, 12232],
      [11920, 11958],
      [12620, 12232],
      [13180, 12232],
      [13760, 11958],
      [9760, 12232],
    ];
    boardedCoords.forEach(([bx, by], idx) => {
      const unit: BoardedShopUnit = {
        id: idx + 1,
        x: bx,
        y: by,
        w: 64,
        h: 14,
        orientation: 'h',
        tagText: boardTags[idx % boardTags.length],
        tagColor: boardColors[idx % boardColors.length],
        posterColor: idx % 2 === 0 ? '#fde047' : '#f472b6',
      };
      this.boardedUnits.push(unit);
      addToBucket(this.boardedBuckets, unit.x, unit.y, unit);
    });

    // Populate fly-tipping street throwable pickups (bricks & glass bottles) beside junk piles
    this.throwablePickups = this.flyTipPiles.map((pile, idx) => ({
      id: idx + 1,
      x: pile.x + (idx % 2 === 0 ? 16 : -16),
      y: pile.y + (idx % 3 === 0 ? 12 : -10),
      kind: idx % 2 === 0 ? 'brick' : 'bottle',
      collected: false,
      respawnTimer: 0,
    }));

    // D. UNDERPASS & ESTATE FLICKERING BURN BARRELS (with hand-warming NPCs & Viaduct sleeper camps!)
    this.burnBarrels = [];
    const barrelCoords: Array<[number, number, boolean]> = [
      [11395, 8308, true], // Viaduct Arch Camp 1
      [11880, 8308, true], // Viaduct Arch Camp 2
      [12215, 8308, true], // Viaduct Arch Camp 3
      [12760, 8308, true], // Viaduct Arch Camp 4
      [13155, 8308, true], // Viaduct Arch Camp 5
      [10920, 8308, true], // Viaduct Arch West Camp
      [12490, 14390, false], // Crow Heath Estate corner
      [8380, 6290, false], // Ashfield Estate corner
      [15410, 6290, false], // Blackthorn Estate corner
      [5390, 11290, false], // Moorland Walk-ups
    ];
    barrelCoords.forEach(([bx, by, underArch], idx) => {
      const snapped = snapSleeperToPavement(bx, by, map, 18);
      const barrel: BurnBarrelSpot = {
        id: idx + 1,
        x: snapped.x,
        y: snapped.y,
        underArch,
        warmerOffsets: [
          { ox: -18, oy: 4, jacket: '#1e293b', skin: '#8d5524' },
          { ox: 17, oy: -5, jacket: '#3f3f46', skin: '#c68642' },
        ],
      };
      this.burnBarrels.push(barrel);
      addToBucket(this.barrelBuckets, barrel.x, barrel.y, barrel);
    });

    // D2. PAVEMENT HOMELESS TENTS & ROUGH-SLEEPER CAMPS (STRICT ZERO-ROAD RULE!)
    // Weathered pop-up dome & tunnel tents (dark green, navy, grey) paired with sleeping bags, cardboard mats,
    // backpacks & empty cans tucked strictly onto wide pavements, Viaduct walkways, Underground entrance & estate walls.
    this.homelessTents = [];
    const viaductArchY = map.viaduct ? map.viaduct.y + map.viaduct.h - 14 : 8336;
    const ug = map.undergroundStation;
    const tentColors = ['#166534', '#14532d', '#1e3a8a', '#1e293b', '#475569', '#52525b'];
    const tentBagColors = ['#1e3a8a', '#7c2d12', '#166534', '#334155', '#4c1d95'];
    const tentSeeds: Array<[number, number, number]> = [
      // Under The Viaduct Arches walkways
      [11360, viaductArchY + 2, 0.05],
      [11820, viaductArchY + 4, -0.08],
      [12150, viaductArchY + 2, 0.12],
      [12700, viaductArchY + 4, -0.06],
      [13140, viaductArchY + 2, 0.04],
      [10880, viaductArchY + 4, -0.1],
      // Outside the dirty Crow Heath Underground station entrance
      [ug ? ug.x - 24 : 12316, ug ? ug.y + ug.h + 18 : 12282, 0.08],
      [ug ? ug.x + ug.w + 18 : 12470, ug ? ug.y + ug.h + 16 : 12280, -0.12],
      [ug ? ug.entranceX + 44 : 12440, ug ? ug.y + ug.h + 20 : 12284, 0.04],
      // Wide Crow Heath High Street pavements (strictly off spawn roundabout & off asphalt)
      [10360, 12228, 0.02],
      [11340, 12228, -0.04],
      [12960, 12228, 0.06],
      [13740, 12228, -0.05],
      [11160, 11956, Math.PI + 0.04],
      [13520, 11956, Math.PI - 0.06],
      // Beside South London Council Estate walls & underpasses
      [12140, 14396, 0.1], // Crow Heath Estate wall
      [11460, 14568, -0.08], // Crow Heath Towers walkway
      [12620, 14640, 0.15], // Crow Heath south block wall
      [8520, 6368, 0.04], // Ashfield Brick Estate wall
      [8720, 6510, -0.12], // Ashfield side walkway
      [15320, 6468, 0.06], // Blackthorn Estate wall
      [5480, 11388, -0.05], // Moorland Estate underpass
      [8480, 18520, 0.08], // Kestrel Court wall
      [9420, 16520, -0.04], // Southgate wall
    ];
    let tentId = 1;
    for (let i = 0; i < tentSeeds.length; i++) {
      const [rawTx, rawTy, ang] = tentSeeds[i];
      const snapped = snapSleeperToPavement(rawTx, rawTy, map, 26);
      // Hard Zero-Road Rule verification: never place on roads, kerbs, lanes, or near main spawn roundabout
      if (isPointOnStreetRoadway(snapped.x, snapped.y, map, 26)) continue;
      if (Math.hypot(snapped.x - 12000, snapped.y - 12000) < 320) continue;
      const tent: HomelessTentCamp = {
        id: tentId++,
        x: snapped.x,
        y: snapped.y,
        angle: ang,
        shape: i % 2 === 0 ? 'dome' : 'tunnel',
        tentColor: tentColors[i % tentColors.length],
        bagColor: tentBagColors[i % tentBagColors.length],
        hasBackpack: i % 3 !== 0,
        canCount: 2 + (i % 3),
      };
      this.homelessTents.push(tent);
      addToBucket(this.tentBuckets, tent.x, tent.y, tent);
    }

    // E. UPTURNED MILK-CRATE CLUSTERS OUTSIDE CORNER OFF-LICENCES & CHICKEN SHOPS
    this.crateClusters = [];
    let crateId = 1;
    for (let i = 0; i < map.shops.length; i += 2) {
      const sh = map.shops[i];
      const cluster: MilkCrateCluster = {
        id: crateId++,
        x: sh.doorX + 34,
        y: sh.doorY + 6,
        angle: (crateId * 0.4) % 1.2,
        smashed: false,
        respawnTimer: 0,
      };
      this.crateClusters.push(cluster);
      addToBucket(this.crateBuckets, cluster.x, cluster.y, cluster);
    }

    // F. TARMAC LITTER & DARK RAINBOW OIL PUDDLES (High Street kerbs & estate roads)
    this.tarmacLitter = [];
    const litterKinds: Array<TarmacLitterItem['kind']> = [
      'can',
      'chicken_box',
      'newspaper',
      'rainbow_oil',
    ];
    const canColors = ['#dc2626', '#2563eb', '#16a34a', '#facc15'];
    // Scatter deterministically along High Street (row 12) + 4 major estates
    const litterZones: Array<[number, number, number, number, number]> = [
      [9200, 14600, 11960, 12235, 95], // Crow Heath High Street
      [10800, 13400, 14050, 15200, 48], // Crow Heath Estate
      [7800, 9600, 5800, 7100, 32], // Ashfield Estate
      [14800, 16600, 5800, 7100, 32], // Blackthorn Estate
      [4800, 6400, 10800, 12100, 30], // Moorland Estate
      [10600, 13400, 8220, 8390, 28], // Viaduct Arches
    ];
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    for (const [x0, x1, y0, y1, count] of litterZones) {
      for (let n = 0; n < count; n++) {
        const lx = x0 + nextRand() * (x1 - x0);
        const ly = y0 + nextRand() * (y1 - y0);
        const kind = litterKinds[Math.floor(nextRand() * litterKinds.length)];
        const item: TarmacLitterItem = {
          x: lx,
          y: ly,
          angle: nextRand() * Math.PI * 2,
          kind,
          color: canColors[Math.floor(nextRand() * canColors.length)],
          size: kind === 'rainbow_oil' ? 14 + nextRand() * 14 : 4 + nextRand() * 3,
        };
        this.tarmacLitter.push(item);
        addToBucket(this.litterBuckets, lx, ly, item);
      }
    }
  }

  /**
   * Spawns physics-driven debris pieces (crates, fruit, junk, foam, rubbish bags)
   * when cars plough through market stalls, fly-tipped piles, or foxes raid a bin!
   */
  public spawnDebrisBurst(
    x: number,
    y: number,
    impactVx: number,
    impactVy: number,
    colors: string[],
    count = 8
  ): void {
    const cap = 90;
    for (let i = 0; i < count; i++) {
      if (this.scatteredDebris.length >= cap) {
        this.scatteredDebris.shift();
      }
      const spread = ((i / Math.max(1, count)) - 0.5) * 2.4 + (Math.random() - 0.5) * 0.5;
      const baseAng = Math.atan2(impactVy || 1, impactVx || 1) + spread;
      const spd = Math.min(280, Math.hypot(impactVx, impactVy) * 0.55 + 60 + Math.random() * 90);
      this.scatteredDebris.push({
        x: x + (Math.random() - 0.5) * 22,
        y: y + (Math.random() - 0.5) * 16,
        vx: Math.cos(baseAng) * spd,
        vy: Math.sin(baseAng) * spd,
        angle: Math.random() * Math.PI * 2,
        rotVel: (Math.random() - 0.5) * 14,
        w: 4 + Math.random() * 6,
        h: 3 + Math.random() * 4.5,
        color: colors[i % colors.length],
        ttl: 11 + Math.random() * 6,
      });
    }
  }

  /**
   * Vehicle impact check against destructible Peckham/Deptford junk market stalls,
   * fly-tipped estate junk piles, milk-crate clusters, and runaway shopping trolleys!
   * Strictly O(1) via spatial bucket lookup around the vehicle's cell.
   */
  public handleVehicleImpact(
    vxPos: number,
    vyPos: number,
    vx: number,
    vy: number,
    carRadius: number,
    map: MapData,
    callbacks: LondonLifeCallbacks
  ): boolean {
    const speed = Math.hypot(vx, vy);
    if (speed < 35) return false;

    let smashedAny = false;
    const bs = map.blockSize;
    const cCol = Math.max(0, Math.min(map.gridCols - 1, Math.floor(vxPos / bs)));
    const cRow = Math.max(0, Math.min(map.gridRows - 1, Math.floor(vyPos / bs)));

    for (let r = Math.max(0, cRow - 1); r <= Math.min(map.gridRows - 1, cRow + 1); r++) {
      for (let c = Math.max(0, cCol - 1); c <= Math.min(map.gridCols - 1, cCol + 1); c++) {
        const key = cellKey(r, c);

        // 1. Destructible Junk Market Stalls -> send crates, fruit, speakers & clothes flying!
        const stalls = this.stallBuckets.get(key);
        if (stalls) {
          for (let i = 0; i < stalls.length; i++) {
            const st = stalls[i];
            if (st.smashed) continue;
            if (Math.hypot(st.x - vxPos, st.y - vyPos) < carRadius + 24) {
              st.smashed = true;
              st.respawnTimer = 42;
              smashedAny = true;
              const debrisColors =
                st.theme === 'fruit_bowls'
                  ? ['#f97316', '#84cc16', '#facc15', '#2563eb', '#78350f']
                  : st.theme === 'clothes_rail'
                  ? ['#ef4444', '#f8fafc', '#1e293b', '#94a3b8', st.tarpColor]
                  : st.theme === 'wigs_beauty'
                  ? ['#ec4899', '#a855f7', '#fde047', '#78350f', st.tarpColor]
                  : ['#334155', '#0f172a', '#78350f', '#facc15', st.tarpColor];
              this.spawnDebrisBurst(st.x, st.y, vx, vy, debrisColors, 9);
              if (st.hasTrader) {
                speakLine('Oy! My whole stall bruv!', 'vendor', { urgent: false, npcId: `stall_${st.id}` });
              }
              callbacks.onToast('SMASHED MARKET STALL — JUNK & CRATES FLYING!', 'neutral');
            }
          }
        }

        // 2. Destructible Fly-Tipped Estate Junk Piles (mattresses, sofas, washing machines, bin bags)
        const piles = this.flyTipBuckets.get(key);
        if (piles) {
          for (let i = 0; i < piles.length; i++) {
            const pile = piles[i];
            if (pile.smashed) continue;
            if (Math.hypot(pile.x - vxPos, pile.y - vyPos) < carRadius + 22) {
              pile.smashed = true;
              pile.respawnTimer = 50;
              smashedAny = true;
              this.spawnDebrisBurst(
                pile.x,
                pile.y,
                vx,
                vy,
                ['#d6d3d1', '#78350f', '#0f172a', '#eab308', '#94a3b8'],
                8
              );
            }
          }
        }

        // 3. Upturned Milk-Crate Clusters
        const crates = this.crateBuckets.get(key);
        if (crates) {
          for (let i = 0; i < crates.length; i++) {
            const cr = crates[i];
            if (cr.smashed) continue;
            if (Math.hypot(cr.x - vxPos, cr.y - vyPos) < carRadius + 14) {
              cr.smashed = true;
              cr.respawnTimer = 36;
              smashedAny = true;
              this.spawnDebrisBurst(cr.x, cr.y, vx, vy, ['#1d4ed8', '#15803d', '#e2e8f0'], 5);
            }
          }
        }
      }
    }

    // 4. Runaway Supermarket Trolleys go spinning wildly if clipped by a car!
    for (let i = 0; i < this.runawayTrolleys.length; i++) {
      const tr = this.runawayTrolleys[i];
      if (Math.hypot(tr.x - vxPos, tr.y - vyPos) < carRadius + 14) {
        tr.vx = vx * 1.15;
        tr.vy = vy * 1.15;
        tr.spinVel = (Math.random() < 0.5 ? 1 : -1) * 12;
        tr.smashedTimer = 3.5;
        smashedAny = true;
      }
    }

    // 5. Driving through a Drill Music Video Shoot scatters them and drops £50–£80 cash!
    if (
      this.activeAmbientEvent &&
      this.activeAmbientEvent.kind === 'drill_video_shoot' &&
      !this.activeAmbientEvent.scattered
    ) {
      if (Math.hypot(this.activeAmbientEvent.x - vxPos, this.activeAmbientEvent.y - vyPos) <= carRadius + 75) {
        this.scatterDrillVideoShoot(vxPos, vyPos, callbacks);
        smashedAny = true;
      }
    }

    return smashedAny;
  }

  public getSprintSpeedMultiplier(): number {
    return this.sprintBuffTimer > 0 ? 1.32 : 1.0;
  }

  /**
   * Car horn interaction (`[H]`): honking near a Drill Music Video Shoot scatters the crew
   * and drops £50–£80 cash!
   */
  public handlePlayerHorn(px: number, py: number, callbacks: LondonLifeCallbacks): boolean {
    const ev = this.activeAmbientEvent;
    if (ev && ev.kind === 'drill_video_shoot' && !ev.scattered) {
      if (Math.hypot(ev.x - px, ev.y - py) <= 220) {
        this.scatterDrillVideoShoot(px, py, callbacks);
        return true;
      }
    }
    return false;
  }

  private scatterDrillVideoShoot(fromX: number, fromY: number, callbacks: LondonLifeCallbacks): void {
    const ev = this.activeAmbientEvent;
    if (!ev || ev.kind !== 'drill_video_shoot' || ev.scattered) return;
    ev.scattered = true;
    ev.resolved = true;
    ev.maxDuration = Math.min(ev.maxDuration, ev.age + 4.5);
    const cashDrop =
      DRILL_SHOOT_CASH_MIN +
      Math.floor(Math.random() * (DRILL_SHOOT_CASH_MAX - DRILL_SHOOT_CASH_MIN + 1));
    callbacks.onAdjustCash(cashDrop, 0);
    callbacks.onToast(`DRILL VIDEO SHOOT SCATTERED! GRABBED £${cashDrop} HOT CASH`, 'cash');
    for (let i = 0; i < ev.entities.length; i++) {
      const ent = ev.entities[i];
      const ang = Math.atan2(ent.y - fromY, ent.x - fromX) + (i - 1.5) * 0.38;
      ent.angle = ang;
      ent.vx = Math.cos(ang) * 165;
      ent.vy = Math.sin(ang) * 165;
    }
  }

  /**
   * Dispatches a wide, boxy orange-and-yellow UK British box-body ambulance along
   * Crow Heath's actual road network (NEVER cutting across buildings) at fast emergency speed
   * to recover any knocked-out pedestrian or gang member and speed them back to Crow Heath General Hospital.
   * ZERO crime scene tape is ever spawned.
   */
  public reportCasualty(
    x: number,
    y: number,
    map: MapData,
    victimSkin = '#c68642',
    victimJacket = '#334155'
  ): AmbulanceUnit | null {
    if (this.ambulances.length >= 3) return null;

    for (let i = 0; i < this.ambulances.length; i++) {
      const a = this.ambulances[i];
      if (
        (a.state === 'responding' || a.state === 'attending') &&
        Math.hypot(a.targetX - x, a.targetY - y) < 85
      ) {
        return null;
      }
    }

    const hospital = map.hospital;
    const homeX = hospital ? hospital.bayX : 14500;
    const homeY = hospital ? hospital.bayY : 12160;

    // Snap dispatch origin cleanly onto Crow Heath's road network (hospital road bay or an interior road intersection ~750-1050px away)
    const distFromHospital = Math.hypot(x - homeX, y - homeY);
    let spawnX = homeX;
    let spawnY = homeY;
    if (distFromHospital > 1150) {
      const dirX = (homeX - x) / distFromHospital;
      const dirY = (homeY - y) / distFromHospital;
      const rawSpawnX = Math.max(520, Math.min(map.worldSize - 520, x + dirX * 920));
      const rawSpawnY = Math.max(520, Math.min(map.worldSize - 520, y + dirY * 920));
      const roadOrigin = findNearestRoadNode(rawSpawnX, rawSpawnY, map);
      if (roadOrigin) {
        spawnX = roadOrigin.x;
        spawnY = roadOrigin.y;
      } else {
        spawnX = rawSpawnX;
        spawnY = rawSpawnY;
      }
    } else {
      const hospRoad = findNearestRoadStopPoint(homeX, homeY, map);
      if (hospRoad) {
        spawnX = hospRoad.x;
        spawnY = hospRoad.y;
      }
    }

    const waypoints = computeAmbulanceRoadPath(spawnX, spawnY, x, y, map);
    const finalStop = waypoints[waypoints.length - 1] ?? { x, y };
    const firstWp = waypoints[0] ?? finalStop;
    const startAngle = Math.atan2(firstWp.y - spawnY, firstWp.x - spawnX);

    const unit: AmbulanceUnit = {
      id: this.nextAmbulanceId++,
      x: spawnX,
      y: spawnY,
      vx: Math.cos(startAngle) * 120,
      vy: Math.sin(startAngle) * 120,
      angle: startAngle,
      speed: 120,
      length: AMBULANCE_LENGTH,
      width: AMBULANCE_WIDTH,
      collisionRadius: AMBULANCE_COLLISION_RADIUS,
      hp: 260,
      maxHp: 260,
      hitFlashTimer: 0,
      state: 'responding',
      stateTimer: 0,
      targetX: x,
      targetY: y,
      stopX: finalStop.x,
      stopY: finalStop.y,
      homeX,
      homeY,
      waypoints,
      waypointIndex: 0,
      victimSkin,
      victimJacket,
      victimLoaded: false,
      paramedics: [
        { x: spawnX, y: spawnY, angle: startAngle, walkCycle: 0 },
        { x: spawnX, y: spawnY, angle: startAngle, walkCycle: 0 },
      ],
      sirenPhase: 0,
      leftDoorOpen: 0,
      rightDoorOpen: 0,
      rearLeftDoorOpen: 0,
      rearRightDoorOpen: 0,
    };

    this.ambulances.push(unit);
    return unit;
  }

  /**
   * Returns active siren world coordinates from ambient moped/Sur-Ron police chases.
   */
  public getTwoWheelerChaseSirens(): Array<{ x: number; y: number }> {
    const out: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < this.twoWheelerChases.length; i++) {
      const ch = this.twoWheelerChases[i];
      if (ch.pursuerKind === 'patrol_car') {
        out.push({ x: ch.policeCarX, y: ch.policeCarY });
      } else if (ch.cyclists.length > 0) {
        out.push({ x: ch.cyclists[0].x, y: ch.cyclists[0].y });
      }
    }
    return out;
  }

  /**
   * Spawns a sculpted ambient Met Police pursuit of a hooded moped or matte-black Sur-Ron rider
   * on a road node within 1,400px of (px, py).
   */
  public spawnTwoWheelerPoliceChase(
    px: number,
    py: number,
    map: MapData,
    forcedBikeKind?: TwoWheelerChaseBikeKind,
    forcedPursuerKind?: TwoWheelerChasePursuerKind
  ): TwoWheelerPoliceChase | null {
    if (this.twoWheelerChases.length >= TWO_WHEELER_CHASE_MAX_ACTIVE) return null;
    const nodes = map.trafficNodes;
    if (!nodes || nodes.length === 0) return null;

    let bestIdx = -1;
    let bestScore = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.isBorderEdge || !n.neighbors || n.neighbors.length === 0) continue;
      const d = Math.hypot(n.x - px, n.y - py);
      if (d < 460 || d > TWO_WHEELER_CHASE_SPAWN_RADIUS - 120) continue;
      const score = Math.abs(d - 820) + ((i * 29 + this.nextTwoWheelerChaseId * 17) % 120);
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    let fromNode = bestIdx >= 0 ? nodes[bestIdx] : null;
    if (!fromNode) {
      fromNode = findNearestRoadNode(px + 620, py + 120, map);
    }
    if (!fromNode || !fromNode.neighbors || fromNode.neighbors.length === 0) return null;
    const toNodeId = fromNode.neighbors[this.nextTwoWheelerChaseId % fromNode.neighbors.length];
    const toNode = nodes[toNodeId];
    if (!toNode) return null;

    const id = this.nextTwoWheelerChaseId++;
    const bikeKind: TwoWheelerChaseBikeKind =
      forcedBikeKind ?? (id % 2 === 0 ? 'surron' : 'moped');
    const pursuerKind: TwoWheelerChasePursuerKind =
      forcedPursuerKind ?? (id % 3 === 0 ? 'police_cyclists' : 'patrol_car');

    const ang = Math.atan2(toNode.y - fromNode.y, toNode.x - fromNode.x);
    const riderX = fromNode.x + Math.sin(ang) * 18;
    const riderY = fromNode.y - Math.cos(ang) * 18;
    const chaseOffset = pursuerKind === 'patrol_car' ? 128 : 96;
    const pX = riderX - Math.cos(ang) * chaseOffset;
    const pY = riderY - Math.sin(ang) * chaseOffset;

    const chase: TwoWheelerPoliceChase = {
      id,
      bikeKind,
      pursuerKind,
      riderX,
      riderY,
      riderAngle: ang,
      riderSpeed: bikeKind === 'surron' ? 238 : 214,
      riderFromNodeId: fromNode.id,
      riderToNodeId: toNode.id,
      weavePhase: id * 1.4,
      riderHoodColor: bikeKind === 'surron' ? '#09090b' : '#1e293b',
      riderSkin: id % 2 === 0 ? '#6f4222' : '#c68642',
      bikeColor: bikeKind === 'surron' ? '#111827' : id % 3 === 0 ? '#ef4444' : '#334155',
      riderSpeech: bikeKind === 'surron' ? "Feds can't catch a Sur-Ron!" : 'Catch man if you can!',
      riderSpeechTimer: 4.5,
      policeCarX: pX,
      policeCarY: pY,
      policeCarAngle: ang,
      policeCarSpeed: 218,
      policeSteerAngle: 0,
      sirenPhase: id * 1.7,
      cyclists:
        pursuerKind === 'police_cyclists'
          ? [
              {
                x: pX - Math.sin(ang) * 14,
                y: pY + Math.cos(ang) * 14,
                angle: ang,
                pedalPhase: 0,
                skinTone: '#d8a684',
              },
              {
                x: pX + Math.sin(ang) * 14 - Math.cos(ang) * 18,
                y: pY - Math.cos(ang) * 14 - Math.sin(ang) * 18,
                angle: ang,
                pedalPhase: 2.1,
                skinTone: '#8d5524',
              },
            ]
          : [],
      policeSpeech: 'Met Police, stop the bike!',
      policeSpeechTimer: 4.5,
      age: 0,
      maxAge: 28,
    };

    this.twoWheelerChases.push(chase);
    return chase;
  }

  /**
   * Returns active responding/returning ambulances so nearby AI traffic smoothly yields aside!
   */
  public getEmergencyAmbulanceVehicles(): Array<{ x: number; y: number; angle: number; speed: number }> {
    const out: Array<{ x: number; y: number; angle: number; speed: number }> = [];
    for (let i = 0; i < this.ambulances.length; i++) {
      const a = this.ambulances[i];
      if (a.state === 'responding' || a.state === 'returning') {
        out.push({ x: a.x, y: a.y, angle: a.angle, speed: a.speed });
      }
    }
    return out;
  }

  public getClosestAmbulanceDist(px: number, py: number): number {
    let best = Infinity;
    for (let i = 0; i < this.ambulances.length; i++) {
      const a = this.ambulances[i];
      if (a.state === 'responding' || a.state === 'returning') {
        const d = Math.hypot(a.x - px, a.y - py);
        if (d < best) best = d;
      }
    }
    return best;
  }

  /**
   * Steps resting handbrake friction & wall clamping for EVERY rammed random-event vehicle
   * (drill-video Merc, clamped coupe, car-meet cars, stop-and-search panda, traffic-warden hatch,
   * dodgy van, bus-vs-bin-lorry, car-alarm hatchback, and stripped shells).
   */
  public stepEventVehiclePhysics(
    dt: number,
    refX: number,
    refY: number,
    map: MapData,
    viaductPiers: Array<{ x: number; y: number; w: number; h: number }>
  ): void {
    const ss = this.stopAndSearchEvent;
    if (ss.active) {
      if (ss.alarmTimer && ss.alarmTimer > 0) ss.alarmTimer = Math.max(0, ss.alarmTimer - dt);
      const t = {
        x: ss.x,
        y: ss.y,
        vx: ss.vx ?? 0,
        vy: ss.vy ?? 0,
        angle: ss.carAngle,
        angularVel: ss.angularVel ?? 0,
        length: 66,
        width: 34,
        hitFlashTimer: ss.hitFlashTimer ?? 0,
      };
      stepRestingVehicleFriction(t, dt, map, viaductPiers);
      ss.x = t.x;
      ss.y = t.y;
      ss.vx = t.vx;
      ss.vy = t.vy;
      ss.carAngle = t.angle;
      ss.angularVel = t.angularVel;
      ss.hitFlashTimer = t.hitFlashTimer;
    }

    const tw = this.trafficWardenEvent;
    if (tw.active) {
      if (tw.alarmTimer && tw.alarmTimer > 0) tw.alarmTimer = Math.max(0, tw.alarmTimer - dt);
      const t = {
        x: tw.x,
        y: tw.y,
        vx: tw.vx ?? 0,
        vy: tw.vy ?? 0,
        angle: tw.carAngle,
        angularVel: tw.angularVel ?? 0,
        length: 62,
        width: 33,
        hitFlashTimer: tw.hitFlashTimer ?? 0,
      };
      stepRestingVehicleFriction(t, dt, map, viaductPiers);
      tw.x = t.x;
      tw.y = t.y;
      tw.vx = t.vx;
      tw.vy = t.vy;
      tw.carAngle = t.angle;
      tw.angularVel = t.angularVel;
      tw.hitFlashTimer = t.hitFlashTimer;
    }

    const dv = this.dodgyVan;
    if (dv.active) {
      if (dv.alarmTimer && dv.alarmTimer > 0) dv.alarmTimer = Math.max(0, dv.alarmTimer - dt);
      const t = {
        x: dv.x,
        y: dv.y,
        vx: dv.vx ?? 0,
        vy: dv.vy ?? 0,
        angle: dv.angle,
        angularVel: dv.angularVel ?? 0,
        length: 78,
        width: 38,
        hitFlashTimer: dv.hitFlashTimer ?? 0,
      };
      stepRestingVehicleFriction(t, dt, map, viaductPiers);
      dv.x = t.x;
      dv.y = t.y;
      dv.vx = t.vx;
      dv.vy = t.vy;
      dv.angle = t.angle;
      dv.angularVel = t.angularVel;
      dv.hitFlashTimer = t.hitFlashTimer;
    }

    const cm = this.nightYardCarMeet;
    if (cm.active) {
      if (cm.alarmTimer && cm.alarmTimer > 0) cm.alarmTimer = Math.max(0, cm.alarmTimer - dt);
      for (let i = 0; i < cm.cars.length; i++) {
        const c = cm.cars[i];
        const t = {
          x: cm.x + c.ox,
          y: cm.y + c.oy,
          vx: c.vx ?? 0,
          vy: c.vy ?? 0,
          angle: c.angle,
          angularVel: c.angularVel ?? 0,
          length: 66,
          width: 34,
          hitFlashTimer: c.hitFlashTimer ?? 0,
        };
        stepRestingVehicleFriction(t, dt, map, viaductPiers);
        c.ox = t.x - cm.x;
        c.oy = t.y - cm.y;
        c.vx = t.vx;
        c.vy = t.vy;
        c.angle = t.angle;
        c.angularVel = t.angularVel;
        c.hitFlashTimer = t.hitFlashTimer;
      }
    }

    const ev = this.activeAmbientEvent;
    if (ev) {
      if (ev.carAlarmTimer && ev.carAlarmTimer > 0) {
        ev.carAlarmTimer = Math.max(0, ev.carAlarmTimer - dt);
      }
      if (
        ev.kind === 'drill_video_shoot' ||
        (ev.kind === 'wheel_clamper' && !ev.coupeStolen) ||
        ev.kind === 'car_alarm_kick' ||
        (ev.kind === 'delivery_intercom' && !ev.mopedStolen)
      ) {
        const defaultY = ev.kind === 'drill_video_shoot' ? ev.y - 16 : ev.y;
        const t = {
          x: ev.carX ?? ev.x,
          y: ev.carY ?? defaultY,
          vx: ev.carVx ?? 0,
          vy: ev.carVy ?? 0,
          angle: ev.carAngle ?? 0,
          angularVel: ev.carAngularVel ?? 0,
          length: ev.kind === 'delivery_intercom' ? 38 : ev.kind === 'drill_video_shoot' ? 72 : ev.kind === 'wheel_clamper' ? 70 : 62,
          width: ev.kind === 'delivery_intercom' ? 18 : ev.kind === 'drill_video_shoot' ? 36 : ev.kind === 'wheel_clamper' ? 35 : 32,
          hitFlashTimer: ev.carHitFlashTimer ?? 0,
        };
        stepRestingVehicleFriction(t, dt, map, viaductPiers);
        ev.carX = t.x;
        ev.carY = t.y;
        ev.carVx = t.vx;
        ev.carVy = t.vy;
        ev.carAngle = t.angle;
        ev.carAngularVel = t.angularVel;
        ev.carHitFlashTimer = t.hitFlashTimer;
      } else if (ev.kind === 'bus_vs_bin_lorry') {
        for (let idx = 0; idx < ev.entities.length; idx++) {
          const ent = ev.entities[idx];
          const t = {
            x: ent.x,
            y: ent.y,
            vx: ent.vx,
            vy: ent.vy,
            angle: ent.angle,
            angularVel: 0,
            length: idx === 0 ? 112 : 96,
            width: idx === 0 ? 44 : 42,
            hitFlashTimer: 0,
          };
          stepRestingVehicleFriction(t, dt, map, viaductPiers);
          ent.x = t.x;
          ent.y = t.y;
          ent.vx = t.vx;
          ent.vy = t.vy;
        }
      }
    }

    // Stripped car shells near camera
    for (let i = 0; i < this.burntWrecks.length; i++) {
      const w = this.burntWrecks[i];
      if (w.kind !== 'stripped_car_shell') continue;
      if (Math.abs(w.x - refX) > 1500 || Math.abs(w.y - refY) > 1500) continue;
      const t = {
        x: w.x,
        y: w.y,
        vx: w.vx ?? 0,
        vy: w.vy ?? 0,
        angle: w.angle,
        angularVel: w.angularVel ?? 0,
        length: 60,
        width: 32,
        hitFlashTimer: w.hitFlashTimer ?? 0,
      };
      stepRestingVehicleFriction(t, dt, map, viaductPiers);
      w.x = t.x;
      w.y = t.y;
      w.vx = t.vx;
      w.vy = t.vy;
      w.angle = t.angle;
      w.angularVel = t.angularVel;
      w.hitFlashTimer = t.hitFlashTimer;
    }
  }

  /**
   * Registers EVERY active londonLife event vehicle into the Unified Solid Vehicle Physics Pool
   * so ZERO event cars ever ghost through Devon, AI traffic, police cruisers, or ambulances!
   */
  public collectSolidVehicles(
    refX: number,
    refY: number,
    maxDist: number,
    out: SolidVehiclePoolEntry[]
  ): void {
    const within = (x: number, y: number) =>
      Math.abs(x - refX) <= maxDist && Math.abs(y - refY) <= maxDist;

    // 1. Single-slot ambient event cars (Drill Video Merc, Wheel-Clamper Coupe, Bus vs Bin Lorry, Car Alarm Corsa, Delivery Moped)
    const ev = this.activeAmbientEvent;
    if (ev && within(ev.x, ev.y)) {
      if (ev.kind === 'drill_video_shoot') {
        if (ev.carX === undefined) ev.carX = ev.x;
        if (ev.carY === undefined) ev.carY = ev.y - 16;
        if (ev.carAngle === undefined) ev.carAngle = 0;
        if (ev.carMaxHp === undefined) ev.carMaxHp = 135;
        if (ev.carHp === undefined) ev.carHp = ev.carMaxHp;
        out.push({
          id: 'ev_drill_merc',
          category: 'event',
          x: ev.carX,
          y: ev.carY,
          vx: ev.carVx ?? 0,
          vy: ev.carVy ?? 0,
          angle: ev.carAngle,
          angularVel: ev.carAngularVel ?? 0,
          length: 72,
          width: 36,
          mass: 1.5,
          stationary: true,
          writeBack: (nx, ny, nvx, nvy, nAng, nAngVel) => {
            ev.carX = nx;
            ev.carY = ny;
            ev.carVx = nvx;
            ev.carVy = nvy;
            ev.carAngle = nAng;
            ev.carAngularVel = nAngVel;
          },
          onImpact: (impact, dmg) => {
            if (impact.intensity >= 0.08 || dmg > 0) {
              ev.carHp = Math.max(0, (ev.carHp ?? 135) - Math.max(dmg, Math.round(impact.intensity * 18)));
              ev.carHitFlashTimer = 0.14;
              ev.carAlarmTimer = 4.0;
              ev.scattered = true;
              ev.carSmashDamage = applyDirectionalSmashDamage(
                ev.carSmashDamage,
                ev.carAngle ?? 0,
                impact.contactX - (ev.carX ?? ev.x),
                impact.contactY - (ev.carY ?? ev.y),
                Math.max(0.24, impact.intensity),
                { isBike: false, length: 72, width: 36 }
              ).damage;
            }
          },
        });
      } else if (ev.kind === 'wheel_clamper' && !ev.coupeStolen) {
        if (ev.carX === undefined) ev.carX = ev.x;
        if (ev.carY === undefined) ev.carY = ev.y;
        if (ev.carAngle === undefined) ev.carAngle = 0;
        if (ev.carMaxHp === undefined) ev.carMaxHp = 125;
        if (ev.carHp === undefined) ev.carHp = ev.carMaxHp;
        out.push({
          id: 'ev_clamped_coupe',
          category: 'event',
          x: ev.carX,
          y: ev.carY,
          vx: ev.carVx ?? 0,
          vy: ev.carVy ?? 0,
          angle: ev.carAngle,
          angularVel: ev.carAngularVel ?? 0,
          length: 70,
          width: 35,
          mass: 1.35,
          stationary: true,
          writeBack: (nx, ny, nvx, nvy, nAng, nAngVel) => {
            ev.carX = nx;
            ev.carY = ny;
            ev.carVx = nvx;
            ev.carVy = nvy;
            ev.carAngle = nAng;
            ev.carAngularVel = nAngVel;
            ev.x = nx;
            ev.y = ny;
          },
          onImpact: (impact, dmg) => {
            if (impact.intensity >= 0.08 || dmg > 0) {
              ev.carHp = Math.max(0, (ev.carHp ?? 125) - Math.max(dmg, Math.round(impact.intensity * 18)));
              ev.carHitFlashTimer = 0.14;
              ev.carAlarmTimer = 4.0;
              ev.carSmashDamage = applyDirectionalSmashDamage(
                ev.carSmashDamage,
                ev.carAngle ?? 0,
                impact.contactX - (ev.carX ?? ev.x),
                impact.contactY - (ev.carY ?? ev.y),
                Math.max(0.24, impact.intensity),
                { isBike: false, length: 70, width: 35 }
              ).damage;
            }
          },
        });
      } else if (ev.kind === 'car_alarm_kick') {
        if (ev.carX === undefined) ev.carX = ev.x;
        if (ev.carY === undefined) ev.carY = ev.y;
        if (ev.carAngle === undefined) ev.carAngle = 0;
        if (ev.carMaxHp === undefined) ev.carMaxHp = 100;
        if (ev.carHp === undefined) ev.carHp = ev.carMaxHp;
        out.push({
          id: 'ev_alarm_corsa',
          category: 'event',
          x: ev.carX,
          y: ev.carY,
          vx: ev.carVx ?? 0,
          vy: ev.carVy ?? 0,
          angle: ev.carAngle,
          angularVel: ev.carAngularVel ?? 0,
          length: 62,
          width: 32,
          mass: 1.05,
          stationary: true,
          writeBack: (nx, ny, nvx, nvy, nAng, nAngVel) => {
            ev.carX = nx;
            ev.carY = ny;
            ev.carVx = nvx;
            ev.carVy = nvy;
            ev.carAngle = nAng;
            ev.carAngularVel = nAngVel;
            ev.x = nx;
            ev.y = ny;
          },
          onImpact: (impact, dmg) => {
            if (impact.intensity >= 0.08 || dmg > 0) {
              ev.carHp = Math.max(0, (ev.carHp ?? 100) - Math.max(dmg, Math.round(impact.intensity * 18)));
              ev.carHitFlashTimer = 0.14;
              ev.carAlarmTimer = 4.0;
              ev.carSmashDamage = applyDirectionalSmashDamage(
                ev.carSmashDamage,
                ev.carAngle ?? 0,
                impact.contactX - (ev.carX ?? ev.x),
                impact.contactY - (ev.carY ?? ev.y),
                Math.max(0.24, impact.intensity),
                { isBike: false, length: 62, width: 32 }
              ).damage;
            }
          },
        });
      } else if (ev.kind === 'delivery_intercom' && !ev.mopedStolen) {
        if (ev.carX === undefined) ev.carX = ev.x;
        if (ev.carY === undefined) ev.carY = ev.y;
        if (ev.carAngle === undefined) ev.carAngle = 0;
        out.push({
          id: 'ev_intercom_moped',
          category: 'event',
          x: ev.carX,
          y: ev.carY,
          vx: ev.carVx ?? 0,
          vy: ev.carVy ?? 0,
          angle: ev.carAngle,
          angularVel: ev.carAngularVel ?? 0,
          length: 38,
          width: 18,
          mass: 0.45,
          stationary: true,
          writeBack: (nx, ny, nvx, nvy, nAng, nAngVel) => {
            ev.carX = nx;
            ev.carY = ny;
            ev.carVx = nvx;
            ev.carVy = nvy;
            ev.carAngle = nAng;
            ev.carAngularVel = nAngVel;
          },
        });
      } else if (
        (ev.kind === 'surron_wheelie_scatter' || ev.kind === 'back_alley_trainer_deal') &&
        ev.policeSirenActive
      ) {
        if (ev.carX === undefined) ev.carX = ev.x - 95;
        if (ev.carY === undefined) ev.carY = ev.y + 42;
        if (ev.carAngle === undefined) ev.carAngle = 0;
        out.push({
          id: `ev_patrol_${ev.kind}`,
          category: 'event',
          x: ev.carX,
          y: ev.carY,
          vx: ev.carVx ?? 0,
          vy: ev.carVy ?? 0,
          angle: ev.carAngle,
          angularVel: ev.carAngularVel ?? 0,
          length: 68,
          width: 34,
          mass: 1.45,
          stationary: false,
          writeBack: (nx, ny, nvx, nvy, nAng, nAngVel) => {
            ev.carX = nx;
            ev.carY = ny;
            ev.carVx = nvx;
            ev.carVy = nvy;
            ev.carAngle = nAng;
            ev.carAngularVel = nAngVel;
          },
        });
      } else if (ev.kind === 'bus_vs_bin_lorry') {
        const [bus, lorry] = ev.entities;
        if (bus) {
          out.push({
            id: 'ev_standoff_bus',
            category: 'event',
            x: bus.x,
            y: bus.y,
            vx: bus.vx,
            vy: bus.vy,
            angle: 0,
            angularVel: 0,
            length: 112,
            width: 44,
            mass: 4.8,
            stationary: true,
            writeBack: (nx, ny, nvx, nvy) => {
              bus.x = nx;
              bus.y = ny;
              bus.vx = nvx;
              bus.vy = nvy;
            },
          });
        }
        if (lorry) {
          out.push({
            id: 'ev_standoff_lorry',
            category: 'event',
            x: lorry.x,
            y: lorry.y,
            vx: lorry.vx,
            vy: lorry.vy,
            angle: Math.PI,
            angularVel: 0,
            length: 96,
            width: 42,
            mass: 3.8,
            stationary: true,
            writeBack: (nx, ny, nvx, nvy) => {
              lorry.x = nx;
              lorry.y = ny;
              lorry.vx = nvx;
              lorry.vy = nvy;
            },
          });
        }
      }
    }

    // 2. Met Police Stop & Search Panda Cruiser
    const ss = this.stopAndSearchEvent;
    if (ss.active && within(ss.x, ss.y)) {
      if (ss.maxHp === undefined) ss.maxHp = 140;
      if (ss.hp === undefined) ss.hp = ss.maxHp;
      out.push({
        id: 'ev_stop_search_panda',
        category: 'event',
        x: ss.x,
        y: ss.y,
        vx: ss.vx ?? 0,
        vy: ss.vy ?? 0,
        angle: ss.carAngle,
        angularVel: ss.angularVel ?? 0,
        length: 66,
        width: 34,
        mass: 1.35,
        stationary: true,
        writeBack: (nx, ny, nvx, nvy, nAng, nAngVel) => {
          ss.x = nx;
          ss.y = ny;
          ss.vx = nvx;
          ss.vy = nvy;
          ss.carAngle = nAng;
          ss.angularVel = nAngVel;
        },
        onImpact: (impact, dmg) => {
          if (impact.intensity >= 0.08 || dmg > 0) {
            ss.hp = Math.max(0, (ss.hp ?? 140) - Math.max(dmg, Math.round(impact.intensity * 16)));
            ss.hitFlashTimer = 0.14;
            ss.alarmTimer = 4.0;
            ss.smashDamage = applyDirectionalSmashDamage(
              ss.smashDamage,
              ss.carAngle,
              impact.contactX - ss.x,
              impact.contactY - ss.y,
              Math.max(0.24, impact.intensity),
              { isBike: false, length: 66, width: 34 }
            ).damage;
          }
        },
      });
    }

    // 3. Night Yard Car Meet (all 4 tuned cars!)
    const cm = this.nightYardCarMeet;
    if (cm.active && within(cm.x, cm.y)) {
      for (let i = 0; i < cm.cars.length; i++) {
        const car = cm.cars[i];
        if (car.maxHp === undefined) car.maxHp = 120;
        if (car.hp === undefined) car.hp = car.maxHp;
        out.push({
          id: `ev_car_meet_${i}`,
          category: 'event',
          x: cm.x + car.ox,
          y: cm.y + car.oy,
          vx: car.vx ?? 0,
          vy: car.vy ?? 0,
          angle: car.angle,
          angularVel: car.angularVel ?? 0,
          length: 66,
          width: 34,
          mass: 1.3,
          stationary: true,
          writeBack: (nx, ny, nvx, nvy, nAng, nAngVel) => {
            car.ox = nx - cm.x;
            car.oy = ny - cm.y;
            car.vx = nvx;
            car.vy = nvy;
            car.angle = nAng;
            car.angularVel = nAngVel;
          },
          onImpact: (impact, dmg) => {
            if (impact.intensity >= 0.08 || dmg > 0) {
              car.hp = Math.max(0, (car.hp ?? 120) - Math.max(dmg, Math.round(impact.intensity * 18)));
              car.hitFlashTimer = 0.14;
              cm.alarmTimer = 4.0;
              car.smashDamage = applyDirectionalSmashDamage(
                car.smashDamage,
                car.angle,
                impact.contactX - (cm.x + car.ox),
                impact.contactY - (cm.y + car.oy),
                Math.max(0.24, impact.intensity),
                { isBike: false, length: 66, width: 34 }
              ).damage;
            }
          },
        });
      }
    }

    // 4. Traffic Warden Double-Yellow Hatchback
    const tw = this.trafficWardenEvent;
    if (tw.active && within(tw.x, tw.y)) {
      if (tw.maxHp === undefined) tw.maxHp = 105;
      if (tw.hp === undefined) tw.hp = tw.maxHp;
      out.push({
        id: 'ev_warden_hatch',
        category: 'event',
        x: tw.x,
        y: tw.y,
        vx: tw.vx ?? 0,
        vy: tw.vy ?? 0,
        angle: tw.carAngle,
        angularVel: tw.angularVel ?? 0,
        length: 62,
        width: 33,
        mass: 1.1,
        stationary: true,
        writeBack: (nx, ny, nvx, nvy, nAng, nAngVel) => {
          tw.x = nx;
          tw.y = ny;
          tw.vx = nvx;
          tw.vy = nvy;
          tw.carAngle = nAng;
          tw.angularVel = nAngVel;
        },
        onImpact: (impact, dmg) => {
          if (impact.intensity >= 0.08 || dmg > 0) {
            tw.hp = Math.max(0, (tw.hp ?? 105) - Math.max(dmg, Math.round(impact.intensity * 18)));
            tw.hitFlashTimer = 0.14;
            tw.alarmTimer = 4.0;
            tw.smashDamage = applyDirectionalSmashDamage(
              tw.smashDamage,
              tw.carAngle,
              impact.contactX - tw.x,
              impact.contactY - tw.y,
              Math.max(0.24, impact.intensity),
              { isBike: false, length: 62, width: 33 }
            ).damage;
          }
        },
      });
    }

    // 5. Dodgy White Transit Van
    const dv = this.dodgyVan;
    if (dv.active && within(dv.x, dv.y)) {
      if (dv.maxHp === undefined) dv.maxHp = 155;
      if (dv.hp === undefined) dv.hp = dv.maxHp;
      out.push({
        id: 'ev_dodgy_van',
        category: 'event',
        x: dv.x,
        y: dv.y,
        vx: dv.vx ?? 0,
        vy: dv.vy ?? 0,
        angle: dv.angle,
        angularVel: dv.angularVel ?? 0,
        length: 78,
        width: 38,
        mass: 2.0,
        stationary: true,
        writeBack: (nx, ny, nvx, nvy, nAng, nAngVel) => {
          dv.x = nx;
          dv.y = ny;
          dv.vx = nvx;
          dv.vy = nvy;
          dv.angle = nAng;
          dv.angularVel = nAngVel;
        },
        onImpact: (impact, dmg) => {
          if (impact.intensity >= 0.08 || dmg > 0) {
            dv.hp = Math.max(0, (dv.hp ?? 155) - Math.max(dmg, Math.round(impact.intensity * 16)));
            dv.hitFlashTimer = 0.14;
            dv.alarmTimer = 4.0;
            dv.smashDamage = applyDirectionalSmashDamage(
              dv.smashDamage,
              dv.angle,
              impact.contactX - dv.x,
              impact.contactY - dv.y,
              Math.max(0.24, impact.intensity),
              { isBike: false, length: 78, width: 38 }
            ).damage;
          }
        },
      });
    }

    // 6. Ambient Police Chases (Met Police Panda car chasing fleeing moped / Sur-Ron!)
    for (let i = 0; i < this.twoWheelerChases.length; i++) {
      const ch = this.twoWheelerChases[i];
      if (ch.pursuerKind === 'patrol_car' && within(ch.policeCarX, ch.policeCarY)) {
        out.push({
          id: `ev_chase_cop_${ch.id}`,
          category: 'event',
          x: ch.policeCarX,
          y: ch.policeCarY,
          vx: Math.cos(ch.policeCarAngle) * ch.policeCarSpeed,
          vy: Math.sin(ch.policeCarAngle) * ch.policeCarSpeed,
          angle: ch.policeCarAngle,
          angularVel: 0,
          length: 66,
          width: 34,
          mass: 1.35,
          stationary: false,
          writeBack: (nx, ny, nvx, nvy) => {
            ch.policeCarX = nx;
            ch.policeCarY = ny;
            ch.policeCarSpeed = Math.hypot(nvx, nvy);
          },
        });
      }
      if (within(ch.riderX, ch.riderY)) {
        out.push({
          id: `ev_chase_suspect_${ch.id}`,
          category: 'event',
          x: ch.riderX,
          y: ch.riderY,
          vx: Math.cos(ch.riderAngle) * ch.riderSpeed,
          vy: Math.sin(ch.riderAngle) * ch.riderSpeed,
          angle: ch.riderAngle,
          angularVel: 0,
          length: 40,
          width: 18,
          mass: 0.45,
          stationary: false,
          writeBack: (nx, ny, nvx, nvy) => {
            ch.riderX = nx;
            ch.riderY = ny;
            ch.riderSpeed = Math.hypot(nvx, nvy);
          },
        });
      }
    }

    // 7. Burnt / Stripped Car Shells on Bricks
    for (let i = 0; i < this.burntWrecks.length; i++) {
      const w = this.burntWrecks[i];
      if (w.kind !== 'stripped_car_shell' || !within(w.x, w.y)) continue;
      out.push({
        id: `ev_burnt_shell_${w.id}`,
        category: 'event',
        x: w.x,
        y: w.y,
        vx: w.vx ?? 0,
        vy: w.vy ?? 0,
        angle: w.angle,
        angularVel: w.angularVel ?? 0,
        length: 60,
        width: 32,
        mass: 1.6,
        stationary: true,
        writeBack: (nx, ny, nvx, nvy, nAng, nAngVel) => {
          w.x = nx;
          w.y = ny;
          w.vx = nvx;
          w.vy = nvy;
          w.angle = nAng;
          w.angularVel = nAngVel;
        },
        onImpact: (impact) => {
          if (impact.intensity >= 0.1) w.hitFlashTimer = 0.12;
        },
      });
    }
  }

  public isRidingEbike(): boolean {
    return this.ridingEbikeId !== null;
  }

  public dismountEbike(px: number, py: number, angle: number): void {
    if (this.ridingEbikeId === null) return;
    const bike = this.ebikes.find((b) => b.id === this.ridingEbikeId);
    if (bike) {
      bike.x = px - Math.cos(angle) * 14;
      bike.y = py - Math.sin(angle) * 14;
      bike.angle = angle;
      bike.inUse = false;
    }
    this.ridingEbikeId = null;
  }

  /**
   * Checks if player's melee/gun hit connects with the Creepy Clown, Pavement 1v1 Scrap fighters,
   * High Road Busker tip case, Street Preacher, or Corner Fiends.
   */
  public handlePlayerAttackAt(
    hitX: number,
    hitY: number,
    radius: number,
    damage: number,
    map: MapData,
    callbacks: LondonLifeCallbacks
  ): boolean {
    let hitSomething = false;
    this.triggerNearbyDogBarks(hitX, hitY, 230);

    // 1. Stinky Homeless Guy knock-down
    if (this.stinkyGuy.active && this.stinkyGuy.state === 'chasing') {
      const d = Math.hypot(this.stinkyGuy.x - hitX, this.stinkyGuy.y - hitY);
      if (d <= radius + 22) {
        this.stinkyGuy.hp -= damage;
        this.stinkyGuy.hitFlash = 0.22;
        hitSomething = true;
        if (this.stinkyGuy.hp <= 0) {
          this.stinkyGuy.hp = 0;
          this.stinkyGuy.state = 'ko';
          this.stinkyGuy.stateTimer = 6.5;
          this.stinkyGuy.chatText = 'Alright alright, I\'m gone bruv!';
          this.stinkyGuyCooldown = STINKY_GUY_COOLDOWN_SEC;
          callbacks.onAdjustCash(STINKY_GUY_KO_CASH, 0);
          callbacks.onToast(`STINKY HOMELESS GUY KNOCKED DOWN · +£${STINKY_GUY_KO_CASH} CHANGE`, 'cash');
          this.reportCasualty(this.stinkyGuy.x, this.stinkyGuy.y, map, '#b07d56', '#3f6212');
        }
      }
    }

    // 2. Pavement 1v1 Scrap fighters — KO the winner/scrappers to pocket £60-£120 cash!
    if (this.pavementScrap.active) {
      for (let fi = 0; fi < 2; fi++) {
        const f = this.pavementScrap.fighters[fi];
        if (f.ko) continue;
        if (Math.hypot(f.x - hitX, f.y - hitY) <= radius + 22) {
          f.hp -= damage;
          f.hitFlash = 0.2;
          hitSomething = true;
          if (f.hp <= 0) {
            f.hp = 0;
            f.ko = true;
            this.reportCasualty(f.x, f.y, map, f.skinTone, f.jacketColor);
            const other = this.pavementScrap.fighters[fi === 0 ? 1 : 0];
            if (!this.pavementScrap.winnerClaimed && (other.ko || f.hp <= 0)) {
              // Award £60–£120 bounty when knocking out the scrapper/winner!
              this.pavementScrap.winnerClaimed = true;
              const loot = this.pavementScrap.bountyCash;
              callbacks.onAdjustCash(loot, 0);
              callbacks.onToast(`PAVEMENT SCRAP CRASHED! POCKETED £${loot} CASH`, 'cash');
              speakLine('Oh! Devon just slept him!', 'civilian', { urgent: false, npcId: 'scrap_crowd_1' });
            }
          }
        }
      }
    }

    // 3. Attacking / Robbing the High Road Busker tip case!
    if (this.busker.fleeTimer <= 0 && this.busker.robbedTimer <= 0) {
      const d = Math.hypot(this.busker.x - hitX, this.busker.y - hitY);
      if (d <= radius + 24) {
        this.busker.fleeTimer = 24;
        this.busker.robbedTimer = 45;
        this.busker.chatText = 'OY! MY TIP CASE!';
        this.busker.chatTimer = 3.5;
        const loot = 22;
        callbacks.onAdjustCash(loot, 0);
        callbacks.onToast(`ROBBED BUSKER TIP CASE · +£${loot} HOT CASH`, 'heat');
        speakLine('Oy! Leave my trumpet case alone!', 'busker', { urgent: true, npcId: 'high_road_busker' });
        callbacks.onCrimeNearPedestrians(this.busker.x, this.busker.y);
        hitSomething = true;
      }
    }

    // 4. Scaring off the Megaphone Street Preacher
    if (
      this.streetPreacher.fleeTimer <= 0 &&
      Math.hypot(this.streetPreacher.x - hitX, this.streetPreacher.y - hitY) <= radius + 22
    ) {
      this.streetPreacher.fleeTimer = 30;
      callbacks.onToast('MEGAPHONE PREACHER RAN OFF!', 'neutral');
      speakLine('Lord save me from Crow Heath!', 'preacher', { urgent: false, npcId: 'high_road_preacher' });
      hitSomething = true;
    }

    // 5. Knocking a corner fiend
    for (let i = 0; i < this.fiends.length; i++) {
      const f = this.fiends[i];
      if (f.koTimer > 0) continue;
      if (Math.hypot(f.x - hitX, f.y - hitY) <= radius + 18) {
        f.koTimer = 14;
        this.reportCasualty(f.x, f.y, map, '#d4a373', f.jacketColor);
        callbacks.onCrimeNearPedestrians(f.x, f.y);
        hitSomething = true;
      }
    }

    // 6. Lightweight Ambient Street Encounters melee interactions:
    //    - Fake Sealed Box fleeing scammer recovery
    //    - Met Foot-Chase Cut-Off (knock runner -> -1★ or £100; hit officer -> runner drops stash pack)
    //    - Wheel-Clamper Stand-Off (smash wheel clamp -> frees coupe!)
    if (this.activeAmbientEvent) {
      const ev = this.activeAmbientEvent;
      if (ev.kind === 'fake_sealed_box' && ev.dealOutcome === 'scam_flee') {
        const hustler = ev.entities[0];
        if (hustler && !hustler.ko && Math.hypot(hustler.x - hitX, hustler.y - hitY) <= radius + 24) {
          hustler.hp -= damage;
          hitSomething = true;
          if (hustler.hp <= 0) {
            hustler.ko = true;
            ev.dealOutcome = 'recovered';
            ev.resolved = true;
            ev.maxDuration = Math.min(ev.maxDuration, ev.age + 4.0);
            callbacks.onAdjustCash(FAKE_BOX_COST + 15, 0);
            callbacks.onToast(`CAUGHT BRICK-BOX SCAMMER! RECOVERED £${FAKE_BOX_COST} + £15 CHANGE`, 'cash');
            this.reportCasualty(hustler.x, hustler.y, map, hustler.skinTone, hustler.jacketColor);
          }
        }
      } else if (ev.kind === 'met_foot_chase' && !ev.resolved) {
        const runner = ev.entities.find((e) => e.role === 'runner');
        const officer = ev.entities.find((e) => e.role === 'officer');
        const hitRange = radius + 24;
        const dRunner = runner && !runner.ko ? Math.hypot(runner.x - hitX, runner.y - hitY) : Infinity;
        const dOfficer = officer && !officer.ko ? Math.hypot(officer.x - hitX, officer.y - hitY) : Infinity;
        if (runner && dRunner <= hitRange && dRunner <= dOfficer) {
          runner.ko = true;
          ev.resolved = true;
          ev.maxDuration = Math.min(ev.maxDuration, ev.age + 4.0);
          hitSomething = true;
          callbacks.onReduceWantedStars(1);
          callbacks.onAdjustCash(0, MET_CHASE_RUNNER_REWARD);
          callbacks.onToast(`CUT OFF RUNNER! -1★ HEAT & +£${MET_CHASE_RUNNER_REWARD} REWARD`, 'spray');
          this.reportCasualty(runner.x, runner.y, map, runner.skinTone, runner.jacketColor);
        } else if (officer && dOfficer <= hitRange) {
          officer.ko = true;
          ev.resolved = true;
          ev.maxDuration = Math.min(ev.maxDuration, ev.age + 4.0);
          hitSomething = true;
          callbacks.onAddWantedStars?.(1);
          if (callbacks.onGrantStashPack) {
            callbacks.onGrantStashPack(1, 120);
          } else {
            callbacks.onAdjustCash(120, 0);
          }
          callbacks.onToast('DROPPED MET OFFICER! RUNNER TOSSED A FREE STASH PACK!', 'cash');
          this.reportCasualty(officer.x, officer.y, map, officer.skinTone, officer.jacketColor);
        }
      } else if (ev.kind === 'wheel_clamper' && !ev.clampSmashed) {
        // Clamp sits right on the front wheel of the coupe at (ev.x, ev.y)
        if (Math.hypot(ev.x - hitX, ev.y - hitY) <= radius + 44) {
          ev.clampSmashed = true;
          ev.ownerTipTimer = 4.5;
          hitSomething = true;
          this.spawnDebrisBurst(ev.x, ev.y, 40, -40, ['#facc15', '#18181b', '#e2e8f0'], 6);
          callbacks.onToast('CLAMP SMASHED! STEAL THE COUPE (1★) OR LEAVE IT FOR £75 TIP', 'spray');
        }
      } else if (ev.kind === 'phone_snatch' && !ev.phoneDropped) {
        // High Street Phone Snatch: Devon can tackle/KO the hooded runner to recover the stolen iPhone!
        const thief = ev.entities.find((e) => e.role === 'snatcher');
        if (thief && !thief.ko && Math.hypot(thief.x - hitX, thief.y - hitY) <= radius + 28) {
          thief.hp -= 65;
          hitSomething = true;
          if (thief.hp <= 0) {
            thief.ko = true;
            ev.phoneDropped = true;
            ev.phonePickedUp = true;
            callbacks.onToast(
              'TACKLED PHONE SNATCHER! RETURN iPHONE TO VICTIM [E] OR POCKET £95 CASH!',
              'spray'
            );
            this.reportCasualty(thief.x, thief.y, map, thief.skinTone, thief.jacketColor);
          }
        }
      } else if (ev.kind === 'car_alarm_kick' && !ev.alarmSilenced) {
        if (Math.hypot(ev.x - hitX, ev.y - hitY) <= radius + 48) {
          ev.alarmSilenced = true;
          ev.resolved = true;
          ev.maxDuration = Math.min(ev.maxDuration, ev.age + 4.5);
          hitSomething = true;
          callbacks.onAdjustCash(0, 25);
          this.streetRep += 6;
          callbacks.onToast('KICKED CAR ALARM SHUT! GRATEFUL NEIGHBOUR TIPPED £25', 'cash');
        }
      }
    }

    return hitSomething;
  }

  public triggerContextAction(
    px: number,
    py: number,
    playerAngle: number,
    playerMode: 'driving' | 'onfoot',
    wantedStars: number,
    map: MapData,
    police: PoliceUnit[],
    callbacks: LondonLifeCallbacks
  ): boolean {
    if (playerMode !== 'onfoot') return false;

    if (this.ridingEbikeId !== null) {
      this.dismountEbike(px, py, playerAngle);
      callbacks.onToast('DISMOUNTED RENTAL E-BIKE', 'neutral');
      return true;
    }

    const action = this.activeContextAction;
    if (!action) return false;

    if (action.kind === 'busker_tip') {
      if (!callbacks.onAdjustCash(0, -5) && !callbacks.onAdjustCash(-5, 0)) {
        callbacks.onToast('NEED £5 TO TIP THE BUSKER', 'neutral');
        return true;
      }
      this.busker.tipCooldown = 14;
      this.busker.chatText = 'BLESS UP DEVON! RESPECT!';
      this.busker.chatTimer = 4.2;
      this.streetRep += 15;
      callbacks.onHealPlayer(15);
      callbacks.onToast('TIPPED BUSKER £5 · +15 HP & +15 STREET REP', 'spray');
      speakLine('Bless up Devon, appreciate the love!', 'busker', { urgent: false, npcId: 'high_road_busker' });
      return true;
    }

    if (action.kind === 'stinky_guy_tip') {
      if (!this.stinkyGuy.active || this.stinkyGuy.state !== 'chasing') return false;
      if (
        !callbacks.onAdjustCash(0, -STINKY_GUY_TIP_COST) &&
        !callbacks.onAdjustCash(-STINKY_GUY_TIP_COST, 0)
      ) {
        callbacks.onToast(`NEED £${STINKY_GUY_TIP_COST} TO SHAKE OFF STINKY GUY`, 'neutral');
        return true;
      }
      this.stinkyGuy.state = 'tipped';
      this.stinkyGuy.stateTimer = 4.0;
      this.stinkyGuy.chatText = 'Cheers bruv! You\'re a legend!';
      this.stinkyGuyCooldown = STINKY_GUY_COOLDOWN_SEC;
      this.streetRep += 10;
      callbacks.onToast('TIPPED STINKY GUY £5 · HE BACKED OFF (+10 REP)', 'spray');
      return true;
    }

    if (action.kind === 'ebike_hustle_buy') {
      if (!this.alleyEBikeHustle.active || this.alleyEBikeHustle.soldToPlayer) return false;
      if (
        !callbacks.onAdjustCash(0, -EBIKE_HUSTLE_COST) &&
        !callbacks.onAdjustCash(-EBIKE_HUSTLE_COST, 0)
      ) {
        callbacks.onToast(`NEED £${EBIKE_HUSTLE_COST} CASH FOR THE STOLEN E-BIKE`, 'neutral');
        return true;
      }
      this.alleyEBikeHustle.soldToPlayer = true;
      this.streetRep += 15;
      const rideName = this.alleyEBikeHustle.isSurron ? 'STOLEN SUR-RON' : 'TUNED ALLEY E-BIKE';
      if (callbacks.onSpawnHustleSurron) {
        callbacks.onSpawnHustleSurron(
          this.alleyEBikeHustle.x,
          this.alleyEBikeHustle.y,
          this.alleyEBikeHustle.angle,
          this.alleyEBikeHustle.isSurron
        );
      } else {
        // Fallback for headless tests without external bike manager
        const newBike: RentalEBike = {
          id: 900 + this.ebikes.length,
          x: px,
          y: py,
          angle: playerAngle,
          inUse: true,
        };
        this.ebikes.push(newBike);
        this.ridingEbikeId = newBike.id;
      }
      callbacks.onToast(`BOUGHT ${rideName} FOR £${EBIKE_HUSTLE_COST}!`, 'spray');
      return true;
    }

    if (action.kind === 'fake_box_buy') {
      const ev = this.activeAmbientEvent;
      if (!ev || ev.kind !== 'fake_sealed_box' || ev.dealOutcome !== 'pending') return false;
      if (!callbacks.onAdjustCash(0, -FAKE_BOX_COST) && !callbacks.onAdjustCash(-FAKE_BOX_COST, 0)) {
        callbacks.onToast(`NEED £${FAKE_BOX_COST} FOR THE SEALED WATCH DEAL`, 'neutral');
        return true;
      }
      // 50% chance real sprint buff (25s), 50% chance brick box scammer sprints off with Devon's £40!
      const isLegit = this.forcedFakeBoxOutcome
        ? this.forcedFakeBoxOutcome === 'buff'
        : Math.random() < 0.5;
      this.forcedFakeBoxOutcome = null;
      if (isLegit) {
        ev.dealOutcome = 'buff';
        ev.resolved = true;
        ev.maxDuration = Math.min(ev.maxDuration, ev.age + 4.0);
        this.sprintBuffTimer = FAKE_BOX_SPRINT_BUFF_SEC;
        callbacks.onToast('LEGIT SEALED WATCH! +25s SPRINT SPEED BOOST!', 'spray');
      } else {
        ev.dealOutcome = 'scam_flee';
        const hustler = ev.entities[0];
        if (hustler) {
          const fleeAng = Math.atan2(hustler.y - py, hustler.x - px);
          hustler.angle = fleeAng;
          hustler.vx = Math.cos(fleeAng) * 160;
          hustler.vy = Math.sin(fleeAng) * 160;
        }
        callbacks.onToast('IT WAS A BRICK IN THE BOX! CHASE HIM DOWN FOR YOUR £40!', 'heat');
      }
      return true;
    }

    if (action.kind === 'steal_intercom_moped') {
      const ev = this.activeAmbientEvent;
      if (!ev || ev.kind !== 'delivery_intercom' || ev.mopedStolen) return false;
      ev.mopedStolen = true;
      ev.resolved = true;
      ev.maxDuration = Math.min(ev.maxDuration, ev.age + 4.5);
      if (callbacks.onSpawnDeliveryMoped) {
        callbacks.onSpawnDeliveryMoped(ev.x, ev.y, ev.angle);
      } else {
        const newBike: RentalEBike = {
          id: 950 + this.ebikes.length,
          x: px,
          y: py,
          angle: playerAngle,
          inUse: true,
        };
        this.ebikes.push(newBike);
        this.ridingEbikeId = newBike.id;
      }
      callbacks.onToast('STOLE IDLING 125cc DELIVERY MOPED! RIDER IS FUMING!', 'spray');
      return true;
    }

    if (action.kind === 'steal_freed_coupe') {
      const ev = this.activeAmbientEvent;
      if (!ev || ev.kind !== 'wheel_clamper' || !ev.clampSmashed || ev.coupeStolen) return false;
      ev.coupeStolen = true;
      ev.resolved = true;
      ev.maxDuration = Math.min(ev.maxDuration, ev.age + 3.5);
      callbacks.onAddWantedStars?.(1);
      callbacks.onMountFreedCoupe?.(ev.x, ev.y, ev.angle, ev.coupeBodyColor ?? '#dc2626');
      callbacks.onToast('STOLE FREED SPORTY COUPE! (+1★ WANTED)', 'heat');
      return true;
    }

    if (action.kind === 'grab_cash_case') {
      const ev = this.activeAmbientEvent;
      if (
        !ev ||
        ev.kind !== 'tripped_guard_case' ||
        ev.caseGrabbed ||
        (ev.caseTimeRemaining ?? 0) <= 0
      ) {
        return false;
      }
      ev.caseGrabbed = true;
      ev.resolved = true;
      ev.maxDuration = Math.min(ev.maxDuration, ev.age + 3.5);
      callbacks.onAdjustCash(GUARD_CASE_CASH, 0);
      callbacks.onCrimeNearPedestrians(ev.x, ev.y);
      callbacks.onToast(`SNATCHED £${GUARD_CASE_CASH} SECURITY CASH CASE!`, 'cash');
      return true;
    }

    if (action.kind === 'tout_ticket_flip') {
      const ev = this.activeAmbientEvent;
      if (!ev || ev.kind !== 'dodgy_ticket_tout' || ev.toutFlipped) return false;
      if (!callbacks.onAdjustCash(0, -30) && !callbacks.onAdjustCash(-30, 0)) {
        callbacks.onToast('NEED £30 TO FLIP WRISTBANDS', 'neutral');
        return true;
      }
      ev.toutFlipped = true;
      ev.resolved = true;
      ev.maxDuration = Math.min(ev.maxDuration, ev.age + 3.5);
      callbacks.onAdjustCash(48, 0);
      this.streetRep += 15;
      callbacks.onToast('FLIPPED WRISTBANDS! +£48 HOT CASH & +15 REP', 'cash');
      return true;
    }

    if (action.kind === 'return_snatched_phone') {
      const ev = this.activeAmbientEvent;
      if (!ev || ev.kind !== 'phone_snatch' || !ev.phonePickedUp || ev.resolved) return false;
      ev.resolved = true;
      ev.maxDuration = Math.min(ev.maxDuration, ev.age + 3.5);
      this.streetRep += 35;
      callbacks.onAdjustCash(0, 40);
      callbacks.onToast('RETURNED STOLEN iPHONE! +35 STREET REP & £40 REWARD!', 'spray');
      return true;
    }

    if (action.kind === 'pocket_snatched_phone') {
      const ev = this.activeAmbientEvent;
      if (!ev || ev.kind !== 'phone_snatch' || !ev.phonePickedUp || ev.resolved) return false;
      ev.resolved = true;
      ev.maxDuration = Math.min(ev.maxDuration, ev.age + 3.5);
      callbacks.onAdjustCash(95, 0);
      callbacks.onToast('FENCED SNATCHED iPHONE ON THE SPOT! +£95 HOT CASH', 'cash');
      return true;
    }

    if (action.kind === 'sleeper_tip') {
      const sl = this.sleepers.find((s) => s.id === action.targetId);
      if (!sl) return false;
      if (!callbacks.onAdjustCash(0, -5) && !callbacks.onAdjustCash(-5, 0)) {
        callbacks.onToast('NEED £5 TO TIP ROUGH SLEEPER', 'neutral');
        return true;
      }
      sl.tipCooldown = 25;
      this.streetRep += 10;

      let tipMsg = 'TIP-OFF: HIGH STREET SHOPS ARE LOADED RIGHT NOW';
      if (sl.hiddenStashCash && sl.hiddenStashCash > 0 && (police.length === 0 || sl.id % 2 === 1)) {
        const stash = sl.hiddenStashCash;
        sl.hiddenStashCash = 0;
        callbacks.onAdjustCash(stash, 0);
        tipMsg = `STASH TIP-OFF! FOUND £${stash} HIDDEN BEHIND THE ARCH!`;
      } else if (police.length > 0) {
        let closestCop = police[0];
        let bestD = Infinity;
        for (const cop of police) {
          const d = Math.hypot(cop.x - px, cop.y - py);
          if (d < bestD) {
            bestD = d;
            closestCop = cop;
          }
        }
        const dir =
          Math.abs(closestCop.x - px) > Math.abs(closestCop.y - py)
            ? closestCop.x > px
              ? 'EAST'
              : 'WEST'
            : closestCop.y > py
            ? 'SOUTH'
            : 'NORTH';
        tipMsg = `TIP-OFF: MET PATROL ${Math.round(bestD * 0.35)}M ${dir} — KEEP IT LOW`;
      } else {
        const openShops = map.shops.filter((s) => s.shutterTimer <= 0);
        if (openShops.length > 0) {
          openShops.sort((a, b) => b.payout - a.payout);
          const rich = openShops[0];
          tipMsg = `TIP-OFF: ${rich.name} HAS £${rich.payout} IN THE TILL`;
        }
      }
      sl.chatText = 'CHEERS MATE! WATCH THE FEDS!';
      sl.chatTimer = 4.5;
      callbacks.onToast(tipMsg, 'cash');
      speakLine('Cheers mate, watch the feds up the high road!', 'vendor', { urgent: false, npcId: `sleeper_${sl.id}` });
      return true;
    }

    if (action.kind === 'barber_trim') {
      if (wantedStars <= 0) {
        callbacks.onToast('FRESH FADE ALREADY — NO WANTED HEAT TO DROP', 'neutral');
        return true;
      }
      if (
        !callbacks.onAdjustCash(0, -BARBER_TRIM_COST) &&
        !callbacks.onAdjustCash(-BARBER_TRIM_COST, 0)
      ) {
        callbacks.onToast(`NEED £${BARBER_TRIM_COST} FOR A FRESH TRIM`, 'neutral');
        return true;
      }
      callbacks.onBarberTrimSfx();
      callbacks.onReduceWantedStars(BARBER_STAR_DROP);
      this.streetRep += 10;
      callbacks.onToast(
        `FRESH SKIN FADE (£${BARBER_TRIM_COST}) · -${Math.min(wantedStars, BARBER_STAR_DROP)}★ WANTED HEAT`,
        'spray'
      );
      speakLine('Clean skin fade boss, feds will not recognise you!', 'vendor', { urgent: false, npcId: 'crown_cutz_barber' });
      return true;
    }

    if (action.kind === 'dodgy_tv_deal') {
      if (!this.dodgyVan.active || this.dodgyVan.soldToPlayer) return false;
      if (
        !callbacks.onAdjustCash(0, -DODGY_TV_COST) &&
        !callbacks.onAdjustCash(-DODGY_TV_COST, 0)
      ) {
        callbacks.onToast(`NEED £${DODGY_TV_COST} FOR THE BACK-OF-A-LORRY 4K TV`, 'neutral');
        return true;
      }
      this.dodgyVan.soldToPlayer = true;
      callbacks.onAdjustCash(DODGY_TV_FLIP_PAYOUT, 0);
      this.streetRep += 12;
      callbacks.onToast(
        `FLIPPED DODGY 4K TV ON THE BLOCK · +£${DODGY_TV_FLIP_PAYOUT - DODGY_TV_COST} PROFIT`,
        'cash'
      );
      speakLine('Pleasure doing business fam, keep it quiet!', 'vendor', { urgent: false, npcId: 'dodgy_van_trader' });
      return true;
    }

    if (action.kind === 'ebike_mount') {
      const bike = this.ebikes.find((b) => b.id === action.targetId && !b.inUse);
      if (!bike) return false;
      bike.inUse = true;
      this.ridingEbikeId = bike.id;
      callbacks.onToast('RENTAL E-BIKE · SILENT RIDE THROUGH ESTATE BOLLARDS', 'spray');
      return true;
    }

    return false;
  }

  public update(
    dt: number,
    simTime: number,
    px: number,
    py: number,
    playerAngle: number,
    playerSpeed: number,
    playerMode: 'driving' | 'onfoot',
    wantedStars: number,
    nightFactor: number,
    map: MapData,
    traffic: TrafficVehicle[],
    callbacks: LondonLifeCallbacks,
    sirensActive = false,
    looseCashDrops?: LooseCashDropRef[],
    sirenPositions?: Array<{ x: number; y: number }>
  ): void {
    // Keep mounted E-Bike synced to Devon's position
    if (this.ridingEbikeId !== null) {
      const bike = this.ebikes.find((b) => b.id === this.ridingEbikeId);
      if (bike) {
        bike.x = px;
        bike.y = py;
        bike.angle = playerAngle;
      }
      if (playerMode === 'driving') {
        this.dismountEbike(px, py, playerAngle);
      }
    }

    // 1. Update Active London Ambulance Service (LAS) Units along road-network waypoints
    this.updateAmbulances(dt, map);

    // 2. Update High Road Trumpet Busker & Procedural Brass Melody
    this.updateBusker(dt, px, py, callbacks);

    // 3. Update Corner Hustlers, Rough Sleepers, Erratic Corner Fiends & Megaphone Street Preacher
    this.updateStreetCharacters(
      dt,
      simTime,
      px,
      py,
      sirensActive || wantedStars > 0,
      looseCashDrops,
      callbacks,
      sirenPositions
    );

    // 4. Update Pigeon Flocks, Active Day/Night Urban Foxes & Fox Bin Raid Mini-Events
    this.updateWildlife(dt, simTime, px, py, playerAngle, playerSpeed, playerMode, nightFactor, callbacks);

    // 4b. Update South London Estate Locals Walking Muscular XL Bully / Staffy Dogs on Taut Leads
    this.updateDogWalkers(dt, px, py, map);

    // 5. Update Chaotic South London Random Events
    this.updateStinkyHomelessGuy(dt, px, py, playerMode, map, callbacks);
    this.updateMobilityScooter(dt, px, py, playerMode, callbacks);
    this.updatePavementScrap(dt, px, py, map, callbacks);
    this.updateTrafficWardenEvent(dt, px, py, map);
    this.updateMugaCyphers(dt, px, py);
    this.updateDodgyWhiteVan(dt, px, py, map);
    this.updateRunawayTrolleys(dt, px, py);
    this.updateOffLicenceBroomChase(dt, px, py, map);
    this.updateAlleyEBikeHustle(dt, px, py, map);
    this.updateMetStopAndSearch(dt, px, py, map);
    this.updateNightYardCarMeet(dt, nightFactor);

    // 5b. Strict Single-Slot Lightweight Ambient Street Encounters (<= 1 within 1,100px, despawn > 1,400px)
    if (this.sprintBuffTimer > 0) {
      this.sprintBuffTimer = Math.max(0, this.sprintBuffTimer - dt);
    }

    // 5c. Ambient Met Police Chases Against Mopeds & Sur-Rons (max 1–2 within 1,400px, despawn > 1,700px)
    this.updateTwoWheelerPoliceChases(dt, px, py, map, callbacks);
    this.updateLightweightAmbientEvent(dt, px, py, playerMode, map, callbacks);

    // 6. Tick destructible market stall/fly-tip respawns & scattered debris physics
    this.updateDestructiblesAndDebris(dt);

    // 6b. Tick collected fly-tip throwable respawn timers
    for (let i = 0; i < this.throwablePickups.length; i++) {
      const tp = this.throwablePickups[i];
      if (tp.collected) {
        tp.respawnTimer -= dt;
        if (tp.respawnTimer <= 0) {
          tp.collected = false;
          tp.respawnTimer = 0;
        }
      }
    }

    // 7. Compute contextual street interaction prompt for HUD & [E] key
    this.activeContextAction = this.computeContextAction(px, py, playerMode, wantedStars);

    // 8. Track bus brake timers
    for (let i = 0; i < traffic.length; i++) {
      const tv = traffic[i];
      if (tv.kind !== 'double_decker_bus') continue;
      const dist = Math.hypot(tv.x - px, tv.y - py);
      if (dist < 420 && tv.speed < 25) {
        const last = this.busBrakeTimers.get(tv.id) ?? -99;
        if (simTime - last > 8.5) {
          this.busBrakeTimers.set(tv.id, simTime);
        }
      }
    }
  }

  public collectNearbyThrowable(
    px: number,
    py: number,
    pickupRadius = 46
  ): ThrowableKind | null {
    const rSq = pickupRadius * pickupRadius;
    for (let i = 0; i < this.throwablePickups.length; i++) {
      const tp = this.throwablePickups[i];
      if (tp.collected) continue;
      const dx = tp.x - px;
      const dy = tp.y - py;
      if (dx * dx + dy * dy <= rSq) {
        tp.collected = true;
        tp.respawnTimer = 45;
        return tp.kind;
      }
    }
    return null;
  }

  private computeContextAction(
    px: number,
    py: number,
    playerMode: 'driving' | 'onfoot',
    wantedStars: number
  ): StreetContextAction | null {
    if (playerMode !== 'onfoot') return null;

    if (this.ridingEbikeId !== null) {
      return {
        id: 'ebike_dismount',
        kind: 'ebike_dismount',
        label: 'DROP E-BIKE [E]',
        accent: 'emerald',
      };
    }

    for (let i = 0; i < this.barbershops.length; i++) {
      const b = this.barbershops[i];
      if (Math.hypot(b.doorX - px, b.doorY - py) <= b.radius + 14) {
        return {
          id: `barber_${b.id}`,
          kind: 'barber_trim',
          label:
            wantedStars > 0
              ? `TRIM £${BARBER_TRIM_COST} (-2★) [E]`
              : `${b.name} (£${BARBER_TRIM_COST}) [E]`,
          accent: 'sky',
          targetId: b.id,
        };
      }
    }

    if (
      this.stinkyGuy.active &&
      this.stinkyGuy.state === 'chasing' &&
      Math.hypot(this.stinkyGuy.x - px, this.stinkyGuy.y - py) <= 78
    ) {
      return {
        id: 'stinky_guy_tip',
        kind: 'stinky_guy_tip',
        label: `TIP STINKY GUY £${STINKY_GUY_TIP_COST} [E]`,
        accent: 'amber',
      };
    }

    if (
      this.alleyEBikeHustle.active &&
      !this.alleyEBikeHustle.soldToPlayer &&
      Math.hypot(this.alleyEBikeHustle.sellerX - px, this.alleyEBikeHustle.sellerY - py) <= 68
    ) {
      return {
        id: 'ebike_hustle_buy',
        kind: 'ebike_hustle_buy',
        label: this.alleyEBikeHustle.isSurron
          ? `BUY SUR-RON £${EBIKE_HUSTLE_COST} [E]`
          : `BUY TUNED E-BIKE £${EBIKE_HUSTLE_COST} [E]`,
        accent: 'emerald',
      };
    }

    // Context actions for the active lightweight ambient street encounter
    if (this.activeAmbientEvent) {
      const ev = this.activeAmbientEvent;
      if (
        ev.kind === 'fake_sealed_box' &&
        ev.dealOutcome === 'pending' &&
        Math.hypot(ev.x - px, ev.y - py) <= 68
      ) {
        return {
          id: 'fake_box_buy',
          kind: 'fake_box_buy',
          label: `BUY SEALED WATCH £${FAKE_BOX_COST} [E]`,
          accent: 'amber',
        };
      }
      if (
        ev.kind === 'delivery_intercom' &&
        !ev.mopedStolen &&
        Math.hypot(ev.x - px, ev.y - py) <= 66
      ) {
        return {
          id: 'steal_intercom_moped',
          kind: 'steal_intercom_moped',
          label: 'STEAL DELIVERY MOPED [E]',
          accent: 'emerald',
        };
      }
      if (
        ev.kind === 'wheel_clamper' &&
        ev.clampSmashed &&
        !ev.coupeStolen &&
        !ev.resolved &&
        Math.hypot(ev.x - px, ev.y - py) <= 74
      ) {
        return {
          id: 'steal_freed_coupe',
          kind: 'steal_freed_coupe',
          label: 'STEAL FREED COUPE (1★) [E]',
          accent: 'red',
        };
      }
      if (
        ev.kind === 'tripped_guard_case' &&
        !ev.caseGrabbed &&
        (ev.caseTimeRemaining ?? 0) > 0 &&
        Math.hypot(ev.x - px, ev.y - py) <= 68
      ) {
        return {
          id: 'grab_cash_case',
          kind: 'grab_cash_case',
          label: `SNATCH £${GUARD_CASE_CASH} CASE [E]`,
          accent: 'amber',
        };
      }
      if (
        ev.kind === 'dodgy_ticket_tout' &&
        !ev.toutFlipped &&
        Math.hypot(ev.x - px, ev.y - py) <= 66
      ) {
        return {
          id: 'tout_ticket_flip',
          kind: 'tout_ticket_flip',
          label: 'FLIP TICKETS £30→£65 [E]',
          accent: 'amber',
        };
      }
      if (ev.kind === 'phone_snatch' && ev.phonePickedUp && !ev.resolved) {
        const victim = ev.entities.find((e) => e.role === 'victim');
        const thief = ev.entities.find((e) => e.role === 'snatcher');
        if (victim && Math.hypot(victim.x - px, victim.y - py) <= 84) {
          return {
            id: 'return_snatched_phone',
            kind: 'return_snatched_phone',
            label: 'RETURN iPHONE (+35 REP / £40) [E]',
            accent: 'emerald',
          };
        }
        if (thief && Math.hypot(thief.x - px, thief.y - py) <= 84) {
          return {
            id: 'pocket_snatched_phone',
            kind: 'pocket_snatched_phone',
            label: 'KEEP & POCKET £95 CASH [E]',
            accent: 'amber',
          };
        }
      }
    }

    if (
      this.dodgyVan.active &&
      !this.dodgyVan.soldToPlayer &&
      Math.hypot(this.dodgyVan.traderX - px, this.dodgyVan.traderY - py) <= 62
    ) {
      return {
        id: 'dodgy_tv_deal',
        kind: 'dodgy_tv_deal',
        label: `FLIP 4K TV £${DODGY_TV_COST}→£${DODGY_TV_FLIP_PAYOUT} [E]`,
        accent: 'amber',
      };
    }

    if (
      this.busker.fleeTimer <= 0 &&
      this.busker.tipCooldown <= 0 &&
      Math.hypot(this.busker.x - px, this.busker.y - py) <= 64
    ) {
      return {
        id: 'busker_tip',
        kind: 'busker_tip',
        label: 'TIP BUSKER £5 (+15HP) [E]',
        accent: 'amber',
      };
    }

    for (let i = 0; i < this.sleepers.length; i++) {
      const sl = this.sleepers[i];
      if (sl.tipCooldown <= 0 && Math.hypot(sl.x - px, sl.y - py) <= 58) {
        return {
          id: `sleeper_${sl.id}`,
          kind: 'sleeper_tip',
          label: 'TIP SLEEPER £5 (INTEL) [E]',
          accent: 'amber',
          targetId: sl.id,
        };
      }
    }

    for (let i = 0; i < this.ebikes.length; i++) {
      const bike = this.ebikes[i];
      if (!bike.inUse && Math.hypot(bike.x - px, bike.y - py) <= 50) {
        return {
          id: `ebike_${bike.id}`,
          kind: 'ebike_mount',
          label: 'RIDE E-BIKE [E]',
          accent: 'emerald',
          targetId: bike.id,
        };
      }
    }

    return null;
  }

  private updateAmbulances(dt: number, map: MapData): void {
    if (this.ambulances.length === 0) return;
    const viaductPiers = getViaductPierRects(map.viaduct, map.worldSize);

    for (let i = this.ambulances.length - 1; i >= 0; i--) {
      const a = this.ambulances[i];
      a.sirenPhase += dt * 9;
      if (a.hitFlashTimer > 0) a.hitFlashTimer = Math.max(0, a.hitFlashTimer - dt);
      const wantDoors = a.state === 'attending' || a.state === 'loading' ? 1 : 0;
      a.leftDoorOpen = stepDoorOpenValue(a.leftDoorOpen, wantDoors * 0.85, dt);
      a.rightDoorOpen = stepDoorOpenValue(a.rightDoorOpen, wantDoors * 0.85, dt);
      a.rearLeftDoorOpen = stepDoorOpenValue(a.rearLeftDoorOpen, wantDoors, dt);
      a.rearRightDoorOpen = stepDoorOpenValue(a.rearRightDoorOpen, wantDoors, dt);

      if (a.state === 'responding' || a.state === 'returning') {
        if (a.state === 'returning') {
          a.stateTimer += dt;
        }
        const wp =
          a.waypoints[a.waypointIndex] ??
          (a.state === 'responding'
            ? { x: a.stopX, y: a.stopY }
            : { x: a.homeX, y: a.homeY });
        const dx = wp.x - a.x;
        const dy = wp.y - a.y;
        const distToWp = Math.hypot(dx, dy);
        const isLastWp = a.waypointIndex >= a.waypoints.length - 1;

        // Advance cleanly through intermediate road-intersection waypoints
        if (!isLastWp && distToWp <= 68) {
          a.waypointIndex += 1;
        }

        const finalGoalX = a.state === 'responding' ? a.stopX : a.homeX;
        const finalGoalY = a.state === 'responding' ? a.stopY : a.homeY;
        const distToFinal = Math.hypot(finalGoalX - a.x, finalGoalY - a.y);

        if (a.state === 'responding' && isLastWp && distToFinal <= 58) {
          // Sharp emergency curbside stop right beside the downed NPC!
          a.state = 'attending';
          a.stateTimer = 0;
          a.speed = 0;
          a.vx = 0;
          a.vy = 0;
          const rearX = a.x - Math.cos(a.angle) * 50;
          const rearY = a.y - Math.sin(a.angle) * 50;
          const perpX = -Math.sin(a.angle) * 15;
          const perpY = Math.cos(a.angle) * 15;
          a.paramedics[0] = { x: rearX + perpX, y: rearY + perpY, angle: a.angle, walkCycle: 0 };
          a.paramedics[1] = { x: rearX - perpX, y: rearY - perpY, angle: a.angle, walkCycle: 0 };
          continue;
        }

        if (
          a.state === 'returning' &&
          ((isLastWp && (distToWp <= 64 || distToFinal <= 145)) || a.stateTimer > 36)
        ) {
          this.ambulances.splice(i, 1);
          continue;
        }

        const activeWp = a.waypoints[a.waypointIndex] ?? { x: finalGoalX, y: finalGoalY };
        let desiredAngle = Math.atan2(activeWp.y - a.y, activeWp.x - a.x);

        // Forward left/center/right wall look-ahead sensors so the box ambulance steers around corners cleanly
        const wallSense = senseForwardWalls(
          a.x,
          a.y,
          a.angle,
          a.length,
          a.width,
          a.speed,
          map,
          viaductPiers
        );
        if (wallSense.steerAdjust !== 0) {
          desiredAngle = a.angle + wallSense.steerAdjust * 0.9;
        }

        let angleDiff = desiredAngle - a.angle;
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        a.angle += Math.max(-4.6 * dt, Math.min(4.6 * dt, angleDiff * 6.2 * dt));

        // Fast emergency speed (+50% faster than traffic) with crisp last-moment braking on arrival!
        let desiredSpeed = AMBULANCE_EMERGENCY_SPEED * wallSense.brakeFactor;
        if (Math.abs(angleDiff) > 0.45) {
          desiredSpeed *= 0.66;
        }
        if (a.state === 'responding' && isLastWp && distToFinal < 185) {
          // Brake sharply as we pull up beside the downed NPC
          desiredSpeed = Math.min(desiredSpeed, Math.max(70, distToFinal * 1.9));
        }

        const accelRate = desiredSpeed < a.speed ? 680 : 420;
        if (a.speed < desiredSpeed) {
          a.speed = Math.min(desiredSpeed, a.speed + accelRate * dt);
        } else {
          a.speed = Math.max(desiredSpeed, a.speed - accelRate * dt);
        }

        a.vx = Math.cos(a.angle) * a.speed;
        a.vy = Math.sin(a.angle) * a.speed;
        a.x += a.vx * dt;
        a.y += a.vy * dt;

        // Solid building/wall collision resolution so ambulances NEVER clip through buildings!
        const wCol = resolveVehicleWallCollision(a, map, viaductPiers);
        if (wCol.hitWall) {
          a.speed = Math.hypot(a.vx, a.vy);
        }
      } else if (a.state === 'attending') {
        a.stateTimer += dt;
        a.vx *= Math.exp(-8 * dt);
        a.vy *= Math.exp(-8 * dt);
        a.speed = Math.hypot(a.vx, a.vy);
        const goals: Array<[number, number]> = [
          [a.targetX - 11, a.targetY - 6],
          [a.targetX + 11, a.targetY + 6],
        ];
        for (let p = 0; p < 2; p++) {
          const medic = a.paramedics[p];
          const gx = goals[p][0];
          const gy = goals[p][1];
          const d = Math.hypot(gx - medic.x, gy - medic.y);
          if (d > 4) {
            medic.angle = Math.atan2(gy - medic.y, gx - medic.x);
            const sprint = Math.max(115, d * 2.4);
            medic.x += ((gx - medic.x) / d) * sprint * dt;
            medic.y += ((gy - medic.y) / d) * sprint * dt;
            medic.walkCycle += dt * 13;
          } else {
            medic.angle = Math.atan2(a.targetY - medic.y, a.targetX - medic.x);
          }
        }
        if (a.stateTimer >= AMBULANCE_ATTEND_SEC) {
          a.state = 'loading';
          a.stateTimer = 0;
        }
      } else if (a.state === 'loading') {
        a.stateTimer += dt;
        const rearX = a.x - Math.cos(a.angle) * 48;
        const rearY = a.y - Math.sin(a.angle) * 48;
        const t = Math.min(1, a.stateTimer / AMBULANCE_LOAD_SEC);
        const sx = a.targetX + (rearX - a.targetX) * t;
        const sy = a.targetY + (rearY - a.targetY) * t;
        const carryAng = Math.atan2(rearY - a.targetY, rearX - a.targetX);
        a.paramedics[0].x = sx + Math.cos(carryAng) * 14;
        a.paramedics[0].y = sy + Math.sin(carryAng) * 14;
        a.paramedics[0].angle = carryAng;
        a.paramedics[0].walkCycle += dt * 12;
        a.paramedics[1].x = sx - Math.cos(carryAng) * 14;
        a.paramedics[1].y = sy - Math.sin(carryAng) * 14;
        a.paramedics[1].angle = carryAng;
        a.paramedics[1].walkCycle += dt * 12;

        if (a.stateTimer >= AMBULANCE_LOAD_SEC) {
          a.victimLoaded = true;
          a.state = 'returning';
          a.stateTimer = 0;
          a.waypoints = computeAmbulanceRoadPath(a.x, a.y, a.homeX, a.homeY, map);
          a.waypointIndex = 0;
        }
      }
    }
  }

  private updateTwoWheelerPoliceChases(
    dt: number,
    px: number,
    py: number,
    map: MapData,
    callbacks: LondonLifeCallbacks
  ): void {
    const nodes = map.trafficNodes;
    if (!nodes || nodes.length === 0) return;
    const viaductPiers = getViaductPierRects(map.viaduct, map.worldSize);

    // Spawn 1–2 ambient chases within 1,400px of Devon
    this.twoWheelerChaseCooldown -= dt;
    if (this.twoWheelerChaseCooldown <= 0 && this.twoWheelerChases.length < TWO_WHEELER_CHASE_MAX_ACTIVE) {
      this.twoWheelerChaseCooldown = 14;
      this.spawnTwoWheelerPoliceChase(px, py, map);
      void callbacks;
    }

    for (let i = this.twoWheelerChases.length - 1; i >= 0; i--) {
      const ch = this.twoWheelerChases[i];
      ch.age += dt;
      ch.weavePhase += dt * 7.2;
      ch.sirenPhase += dt * 12;
      if (ch.riderSpeechTimer > 0) ch.riderSpeechTimer = Math.max(0, ch.riderSpeechTimer - dt);
      if (ch.policeSpeechTimer > 0) ch.policeSpeechTimer = Math.max(0, ch.policeSpeechTimer - dt);

      // Refresh pursuit callouts periodically
      if (ch.riderSpeechTimer <= 0 && Math.floor(ch.age) % 7 === 0) {
        ch.riderSpeech =
          ch.bikeKind === 'surron' ? "Feds can't catch a Sur-Ron!" : 'Catch man if you can!';
        ch.riderSpeechTimer = 3.2;
      }
      if (ch.policeSpeechTimer <= 0 && Math.floor(ch.age + 3) % 7 === 0) {
        ch.policeSpeech = 'Met Police, stop the bike!';
        ch.policeSpeechTimer = 3.2;
      }

      // Despawn cleanly once >1,700px from Devon or after maxAge
      const distToPlayer = Math.hypot(ch.riderX - px, ch.riderY - py);
      if (distToPlayer > TWO_WHEELER_CHASE_DESPAWN_RADIUS || ch.age >= ch.maxAge) {
        this.twoWheelerChases.splice(i, 1);
        continue;
      }

      // 1. Steer fleeing hooded moped / Sur-Ron rider aggressively along road graph + weaving
      const targetNode = nodes[ch.riderToNodeId];
      if (targetNode) {
        const dx = targetNode.x - ch.riderX;
        const dy = targetNode.y - ch.riderY;
        const dist = Math.hypot(dx, dy);
        if (dist < 64) {
          const nextCandidates = targetNode.neighbors.filter((nid) => {
            const nb = nodes[nid];
            return nb && !nb.isBorderEdge && nid !== ch.riderFromNodeId;
          });
          const nextId =
            nextCandidates.length > 0
              ? nextCandidates[(ch.id + Math.floor(ch.age * 3)) % nextCandidates.length]
              : targetNode.neighbors[0] ?? ch.riderFromNodeId;
          ch.riderFromNodeId = ch.riderToNodeId;
          ch.riderToNodeId = nextId;
        }
        const weave = Math.sin(ch.weavePhase) * 0.24;
        const desiredAng = Math.atan2(dy, dx) + weave;
        let diff = desiredAng - ch.riderAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        ch.riderAngle += Math.max(-5.2 * dt, Math.min(5.2 * dt, diff * 6.0 * dt));
      }

      const riderSpd = ch.pursuerKind === 'police_cyclists' ? 168 : ch.riderSpeed;
      const rvx = Math.cos(ch.riderAngle) * riderSpd;
      const rvy = Math.sin(ch.riderAngle) * riderSpd;
      const riderBody = { x: ch.riderX + rvx * dt, y: ch.riderY + rvy * dt, vx: rvx, vy: rvy };
      // Solid building/wall collision so fleeing rider NEVER clips into buildings!
      resolveWorldCollisions(riderBody, 13, map, viaductPiers, true);
      ch.riderX = riderBody.x;
      ch.riderY = riderBody.y;

      // 2. Steer pursuing Met Police patrol car OR two Met Police cyclists with solid building collisions
      if (ch.pursuerKind === 'patrol_car') {
        const pdx = ch.riderX - ch.policeCarX;
        const pdy = ch.riderY - ch.policeCarY;
        const pdist = Math.hypot(pdx, pdy);
        let desiredAng = Math.atan2(pdy, pdx);
        const wallSense = senseForwardWalls(
          ch.policeCarX,
          ch.policeCarY,
          ch.policeCarAngle,
          66,
          34,
          ch.policeCarSpeed,
          map,
          viaductPiers
        );
        if (wallSense.steerAdjust !== 0) {
          desiredAng = ch.policeCarAngle + wallSense.steerAdjust * 0.95;
        }
        let diff = desiredAng - ch.policeCarAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        ch.policeSteerAngle = Math.max(-0.42, Math.min(0.42, diff * 0.75));
        ch.policeCarAngle += Math.max(-4.6 * dt, Math.min(4.6 * dt, diff * 5.2 * dt));

        // Maintain exciting close pursuit gap behind the weaving bike
        const targetSpd =
          (pdist > 155 ? riderSpd + 45 : pdist < 78 ? riderSpd * 0.72 : riderSpd + 6) *
          wallSense.brakeFactor;
        ch.policeCarSpeed += Math.max(-340 * dt, Math.min(280 * dt, targetSpd - ch.policeCarSpeed));
        const vx = Math.cos(ch.policeCarAngle) * ch.policeCarSpeed;
        const vy = Math.sin(ch.policeCarAngle) * ch.policeCarSpeed;
        ch.policeCarX += vx * dt;
        ch.policeCarY += vy * dt;

        const carBody = {
          x: ch.policeCarX,
          y: ch.policeCarY,
          vx,
          vy,
          angle: ch.policeCarAngle,
          length: 66,
          width: 34,
          collisionRadius: 21,
        };
        resolveVehicleWallCollision(carBody, map, viaductPiers);
        ch.policeCarX = carBody.x;
        ch.policeCarY = carBody.y;
      } else {
        for (let c = 0; c < ch.cyclists.length; c++) {
          const cyc = ch.cyclists[c];
          cyc.pedalPhase += dt * 15;
          const flankX = ch.riderX + Math.sin(ch.riderAngle) * (c === 0 ? -16 : 16) - Math.cos(ch.riderAngle) * (54 + c * 22);
          const flankY = ch.riderY - Math.cos(ch.riderAngle) * (c === 0 ? -16 : 16) - Math.sin(ch.riderAngle) * (54 + c * 22);
          const cdx = flankX - cyc.x;
          const cdy = flankY - cyc.y;
          const cdist = Math.hypot(cdx, cdy);
          const desired = Math.atan2(cdy, cdx);
          let diff = desired - cyc.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          cyc.angle += Math.max(-5.5 * dt, Math.min(5.5 * dt, diff * 6.5 * dt));
          const cycSpd = cdist > 110 ? 186 : 158;
          const cvx = Math.cos(cyc.angle) * cycSpd;
          const cvy = Math.sin(cyc.angle) * cycSpd;
          const cycBody = { x: cyc.x + cvx * dt, y: cyc.y + cvy * dt, vx: cvx, vy: cvy };
          resolveWorldCollisions(cycBody, 12, map, viaductPiers, true);
          cyc.x = cycBody.x;
          cyc.y = cycBody.y;
        }
      }
    }
  }

  private updateBusker(
    dt: number,
    px: number,
    py: number,
    callbacks: LondonLifeCallbacks
  ): void {
    const b = this.busker;
    if (b.tipCooldown > 0) b.tipCooldown = Math.max(0, b.tipCooldown - dt);
    if (b.robbedTimer > 0) b.robbedTimer = Math.max(0, b.robbedTimer - dt);
    if (b.chatTimer > 0) b.chatTimer = Math.max(0, b.chatTimer - dt);

    if (b.fleeTimer > 0) {
      b.fleeTimer = Math.max(0, b.fleeTimer - dt);
      return;
    }

    const dist = Math.hypot(b.x - px, b.y - py);
    b.noteTimer -= dt;
    if (b.noteTimer <= 0) {
      const [freq, dur] = BUSKER_TRUMPET_MELODY[b.noteIndex % BUSKER_TRUMPET_MELODY.length];
      b.noteIndex = (b.noteIndex + 1) % BUSKER_TRUMPET_MELODY.length;
      b.noteTimer = dur;
      if (freq > 0 && dist < 560) {
        const proximity = Math.max(0.08, 1 - dist / 560);
        callbacks.onBuskerNote(freq, dur * 0.9, proximity);
      }
    }
  }

  private updateStreetCharacters(
    dt: number,
    simTime: number,
    px: number,
    py: number,
    sirensActive: boolean,
    looseCashDrops: LooseCashDropRef[] | undefined,
    callbacks: LondonLifeCallbacks,
    sirenPositions?: Array<{ x: number; y: number }>
  ): void {
    for (let i = 0; i < this.hustlers.length; i++) {
      const h = this.hustlers[i];
      if (h.fleeTimer > 0) {
        h.fleeTimer = Math.max(0, h.fleeTimer - dt);
        continue;
      }
      h.shoutTimer -= dt;
      const dist = Math.hypot(h.x - px, h.y - py);
      if (dist < 260 && h.shoutTimer <= 0) {
        h.shoutTimer = 9.5 + (i % 3) * 2.5;
        speakLine(h.spokenLine, 'vendor', { urgent: false, npcId: `hawker_${h.id}` });
      }
    }

    for (let i = 0; i < this.sleepers.length; i++) {
      const sl = this.sleepers[i];
      if (sl.tipCooldown > 0) sl.tipCooldown = Math.max(0, sl.tipCooldown - dt);
      if (sl.chatTimer > 0) {
        sl.chatTimer = Math.max(0, sl.chatTimer - dt);
      } else if (Math.hypot(sl.x - px, sl.y - py) < 145 && Math.floor(simTime + sl.id * 5) % 9 === 0) {
        sl.chatTimer = 3.2;
      }
    }

    for (let i = 0; i < this.fiends.length; i++) {
      const f = this.fiends[i];
      if (f.koTimer > 0) {
        f.koTimer = Math.max(0, f.koTimer - dt);
        continue;
      }

      const distPlayer = Math.hypot(f.x - px, f.y - py);
      f.twitchPhase += dt * 5.8;

      let nearSiren = sirensActive && distPlayer < 560;
      if (!nearSiren && sirenPositions && sirenPositions.length > 0) {
        for (let s = 0; s < sirenPositions.length; s++) {
          if (Math.hypot(f.x - sirenPositions[s].x, f.y - sirenPositions[s].y) < 380) {
            nearSiren = true;
            break;
          }
        }
      }

      // 1. Bolt down side alleys whenever police sirens sound nearby!
      if (nearSiren) {
        f.state = 'fleeing_sirens';
        const dx = f.alleyEscapeX - f.x;
        const dy = f.alleyEscapeY - f.y;
        const d = Math.hypot(dx, dy);
        if (d > 8) {
          const speed = 186;
          f.x += (dx / d) * speed * dt;
          f.y += (dy / d) * speed * dt;
          f.angle = Math.atan2(dy, dx);
        }
        if (f.chatTimer <= 0) {
          f.chatText = 'FEDS! SCATTER DOWN THE ALLEY!';
          f.chatTimer = 2.8;
        }
      } else {
        // 2. Check for loose cash dropped on the tarmac within 250px and sprint to grab it!
        let targetDrop: LooseCashDropRef | null = null;
        if (looseCashDrops && looseCashDrops.length > 0 && distPlayer < 950) {
          let bestDropDist = 250;
          for (let c = 0; c < looseCashDrops.length; c++) {
            const drop = looseCashDrops[c];
            if (drop.collected) continue;
            const cd = Math.hypot(drop.x - f.x, drop.y - f.y);
            if (cd < bestDropDist) {
              bestDropDist = cd;
              targetDrop = drop;
            }
          }
        }

        if (targetDrop) {
          f.state = 'sprinting_cash';
          f.targetCashId = targetDrop.id;
          const dx = targetDrop.x - f.x;
          const dy = targetDrop.y - f.y;
          const d = Math.hypot(dx, dy);
          if (d <= 18) {
            targetDrop.collected = true;
            f.grabbedCashTotal += targetDrop.value;
            f.targetCashId = null;
            f.chatText = `MINE! SNATCHED £${targetDrop.value}!`;
            f.chatTimer = 3.2;
            callbacks.onFiendGrabCash?.(targetDrop.id, targetDrop.value);
            if (distPlayer < 460) {
              callbacks.onToast(`CORNER FIEND SNATCHED £${targetDrop.value} OFF THE TARMAC!`, 'neutral');
            }
          } else {
            const sprintSpeed = 165;
            f.x += (dx / d) * sprintSpeed * dt;
            f.y += (dy / d) * sprintSpeed * dt;
            f.angle = Math.atan2(dy, dx);
            if (f.chatTimer <= 0) {
              f.chatText = 'CASH ON THE FLOOR!!';
              f.chatTimer = 2.2;
            }
          }
        } else if (distPlayer < 175 && distPlayer > 36 && Math.hypot(f.x - f.homeX, f.y - f.homeY) < 160) {
          // 2b. Hunched jittery approach toward nearby player/passersby asking for change or a fix
          f.state = 'pacing';
          f.targetCashId = null;
          const dx = px - f.x;
          const dy = py - f.y;
          const d = Math.max(1, Math.hypot(dx, dy));
          const shuffleSpeed = 42 + Math.sin(f.twitchPhase * 1.4) * 14;
          f.x += (dx / d) * shuffleSpeed * dt;
          f.y += (dy / d) * shuffleSpeed * dt;
          f.angle = Math.atan2(dy, dx);
          if (f.chatTimer <= 0) {
            f.chatText = f.id % 2 === 0 ? 'Yo got £2 bruv? Just need a fix...' : 'Spare any change mate, please...';
            f.chatTimer = 3.4;
          }
        } else {
          // 3. Erratic pacing & short darts around estate alleys, bin sheds & chicken shops
          f.state = 'pacing';
          f.targetCashId = null;
          const burst = Math.sin(f.twitchPhase * 0.28 + f.id) > 0.55 ? 2.1 : 1.0;
          const paceX = f.homeX + Math.sin(f.twitchPhase * 0.48) * 52;
          const paceY = f.homeY + Math.cos(f.twitchPhase * 0.78) * 28;
          const dx = paceX - f.x;
          const dy = paceY - f.y;
          f.x += dx * Math.min(1, dt * 2.9 * burst);
          f.y += dy * Math.min(1, dt * 2.9 * burst);
          if (Math.hypot(dx, dy) > 1) {
            f.angle = Math.atan2(dy, dx);
          }
        }
      }

      if (f.chatTimer > 0) {
        f.chatTimer = Math.max(0, f.chatTimer - dt);
      } else if (distPlayer < 230 && Math.floor(simTime + f.id * 3) % 6 === 0) {
        f.chatText = FIEND_LINES[(f.id + Math.floor(simTime)) % FIEND_LINES.length];
        f.chatTimer = 3.8;
        speakLine(f.chatText, 'fiend', { urgent: false, npcId: `fiend_${f.id}` });
      }
    }

    // Megaphone Street Preacher on Crow Heath High Street
    const pr = this.streetPreacher;
    if (pr.fleeTimer > 0) {
      pr.fleeTimer = Math.max(0, pr.fleeTimer - dt);
    } else {
      pr.shoutTimer -= dt;
      if (pr.shoutTimer <= 0) {
        pr.shoutTimer = 6.2;
        pr.lineIndex = (pr.lineIndex + 1) % PREACHER_LINES.length;
        pr.complainerLine = PREACHER_COMPLAINTS[pr.lineIndex % PREACHER_COMPLAINTS.length];
        if (Math.hypot(pr.x - px, pr.y - py) < 320) {
          speakLine(PREACHER_LINES[pr.lineIndex], 'preacher', { urgent: false, npcId: 'high_road_preacher' });
        }
      }
    }
  }

  /**
   * Triggers a "Fox Bin Raid" mini-event near the player where 2–3 urban foxes
   * knock over a High Street or estate bin and scatter rubbish across the tarmac!
   */
  public triggerFoxBinRaidNear(
    x: number,
    y: number,
    callbacks: LondonLifeCallbacks
  ): boolean {
    if (this.foxes.length < 2) return false;
    const picked = this.foxes.slice(0, 3);
    this.foxBinRaid = {
      active: true,
      x,
      y,
      tipped: false,
      timer: 14,
      foxIds: picked.map((f) => f.id),
    };
    for (let i = 0; i < picked.length; i++) {
      const f = picked[i];
      const ang = (i / picked.length) * Math.PI * 2;
      f.x = x + Math.cos(ang) * 42;
      f.y = y + Math.sin(ang) * 28;
      f.state = 'raiding_bin';
      f.raidTargetX = x;
      f.raidTargetY = y;
      f.boldDaytime = true;
      f.hasChickenBox = i === 0;
    }
    callbacks.onToast('FOX BIN RAID! URBAN FOXES TEARING UP THE RUBBISH!', 'neutral');
    return true;
  }

  private updateWildlife(
    dt: number,
    simTime: number,
    px: number,
    py: number,
    playerAngle: number,
    playerSpeed: number,
    playerMode: 'driving' | 'onfoot',
    nightFactor: number,
    callbacks: LondonLifeCallbacks
  ): void {
    // 1. High Street Pigeons scatter upward when Devon or a vehicle approaches!
    for (let i = 0; i < this.pigeonFlocks.length; i++) {
      const flock = this.pigeonFlocks[i];
      const dist = Math.hypot(flock.homeX - px, flock.homeY - py);
      const anyScattered = flock.birds[0]?.scattered ?? false;

      if (!anyScattered && dist < (playerSpeed > 120 ? 155 : 92)) {
        for (let b = 0; b < flock.birds.length; b++) {
          const bird = flock.birds[b];
          const away = Math.atan2(bird.y - py, bird.x - px) + (b - 2.5) * 0.32;
          bird.scattered = true;
          bird.vx = Math.cos(away) * (135 + (b % 3) * 30);
          bird.vy = Math.sin(away) * (135 + (b % 3) * 30);
          bird.altitude = 4;
        }
        flock.resetTimer = 14;
        callbacks.onPigeonScatter();
      }

      if (anyScattered) {
        flock.resetTimer -= dt;
        for (let b = 0; b < flock.birds.length; b++) {
          const bird = flock.birds[b];
          bird.x += bird.vx * dt;
          bird.y += bird.vy * dt;
          bird.altitude = Math.min(85, bird.altitude + dt * 52);
          bird.wingPhase += dt * 22;
        }
        if (flock.resetTimer <= 0 && dist > 380) {
          for (let b = 0; b < flock.birds.length; b++) {
            const bird = flock.birds[b];
            bird.scattered = false;
            bird.altitude = 0;
            bird.vx = 0;
            bird.vy = 0;
            bird.x = flock.homeX + Math.cos(b * 1.1) * (10 + (b % 3) * 6);
            bird.y = flock.homeY + Math.sin(b * 1.1) * (8 + (b % 2) * 6);
          }
        }
      } else {
        for (let b = 0; b < flock.birds.length; b++) {
          flock.birds[b].wingPhase += dt * 2.5;
        }
      }
    }

    // 2. Fox Bin Raid mini-event scheduler
    if (!this.foxBinRaid.active) {
      this.foxRaidCooldown -= dt;
      if (this.foxRaidCooldown <= 0) {
        this.foxRaidCooldown = 48;
        const raidX = px + Math.cos(playerAngle) * 210;
        const raidY = py + Math.sin(playerAngle) * 210 + 28;
        this.triggerFoxBinRaidNear(raidX, raidY, callbacks);
      }
    } else {
      this.foxBinRaid.timer -= dt;
      if (!this.foxBinRaid.tipped && this.foxBinRaid.timer < 12.2) {
        this.foxBinRaid.tipped = true;
        this.spawnDebrisBurst(
          this.foxBinRaid.x,
          this.foxBinRaid.y,
          45,
          25,
          ['#0f172a', '#f8fafc', '#dc2626', '#facc15', '#94a3b8'],
          9
        );
      }
      if (this.foxBinRaid.timer <= 0) {
        this.foxBinRaid.active = false;
      }
    }

    // 3. Active Day & Night London Urban Foxes!
    const headDirX = Math.cos(playerAngle);
    const headDirY = Math.sin(playerAngle);

    for (let i = 0; i < this.foxes.length; i++) {
      const fox = this.foxes[i];
      // Bold daytime scavengers are active all day; full nocturnal pack emerges at dusk/night
      const activeNow = nightFactor >= 0.16 || fox.boldDaytime || fox.state === 'raiding_bin';
      if (!activeNow) continue;

      if (fox.eyeGlowTimer > 0) fox.eyeGlowTimer = Math.max(0, fox.eyeGlowTimer - dt);

      const dxP = fox.x - px;
      const dyP = fox.y - py;
      const dist = Math.hypot(dxP, dyP);

      // Headlight Freeze: when a car shines headlights directly on the fox (< 250px, forward cone)
      if (
        playerMode === 'driving' &&
        dist < 250 &&
        dist > 34 &&
        fox.state !== 'headlight_freeze' &&
        fox.state !== 'bolting'
      ) {
        const dot = (dxP * headDirX + dyP * headDirY) / dist;
        if (dot > 0.45) {
          fox.state = 'headlight_freeze';
          fox.freezeTimer = 0.85;
          fox.eyeGlowTimer = 1.6;
          fox.vx = 0;
          fox.vy = 0;
          fox.angle = Math.atan2(py - fox.y, px - fox.x);
          continue;
        }
      }

      if (fox.state === 'headlight_freeze') {
        fox.freezeTimer -= dt;
        fox.eyeGlowTimer = Math.max(fox.eyeGlowTimer, 0.35);
        if (fox.freezeTimer <= 0 || dist < 95) {
          fox.state = 'bolting';
          fox.fleeTimer = 4.2;
          const away = Math.atan2(fox.y - py, fox.x - px) + (fox.id % 2 === 0 ? 0.35 : -0.35);
          fox.vx = Math.cos(away) * 195;
          fox.vy = Math.sin(away) * 195;
          fox.angle = away;
        }
        continue;
      }

      // Bolt away if Devon walks/drives close
      if (dist < 130 && fox.state !== 'bolting') {
        fox.state = 'bolting';
        fox.fleeTimer = 4.4;
        const away = Math.atan2(fox.y - py, fox.x - px);
        fox.vx = Math.cos(away) * 185;
        fox.vy = Math.sin(away) * 185;
        fox.angle = away;
        if (fox.stateTimer > 0 && fox.id % 2 === 0) {
          fox.hasChickenBox = true;
        }
      }

      if (fox.state === 'bolting') {
        fox.fleeTimer = Math.max(0, fox.fleeTimer - dt);
        fox.x += fox.vx * dt;
        fox.y += fox.vy * dt;
        fox.stepPhase += dt * 18;
        if (fox.fleeTimer <= 0) {
          fox.vx = 0;
          fox.vy = 0;
          fox.state = 'scavenging';
          fox.stateTimer = 3.5;
        }
        continue;
      }

      if (fox.state === 'raiding_bin' && this.foxBinRaid.active && fox.raidTargetX !== undefined) {
        const tx = fox.raidTargetX + Math.cos(simTime * 2.8 + fox.id * 2.1) * 18;
        const ty = fox.raidTargetY! + Math.sin(simTime * 2.8 + fox.id * 2.1) * 14;
        const rx = tx - fox.x;
        const ry = ty - fox.y;
        const rd = Math.hypot(rx, ry);
        if (rd > 3) {
          fox.x += (rx / rd) * 78 * dt;
          fox.y += (ry / rd) * 78 * dt;
          fox.angle = Math.atan2(ry, rx);
          fox.stepPhase += dt * 11;
        }
        continue;
      }

      // Digging around bins -> occasionally darting off with a stolen takeaway chicken box!
      fox.stateTimer -= dt;
      if (fox.state === 'digging') {
        fox.stepPhase += dt * 11;
        if (fox.stateTimer <= 0) {
          fox.hasChickenBox = (Math.floor(simTime) + fox.id) % 2 === 0;
          fox.state = fox.hasChickenBox ? 'carrying_chicken' : 'scavenging';
          fox.stateTimer = 4.5 + (fox.id % 3);
        }
      } else if (fox.state === 'carrying_chicken') {
        fox.stepPhase += dt * 12;
        const tx = fox.homeX + Math.cos(fox.stepPhase * 0.16 + fox.id) * 74;
        const ty = fox.homeY + Math.sin(fox.stepPhase * 0.14 + fox.id) * 38;
        const dx = tx - fox.x;
        const dy = ty - fox.y;
        const d = Math.hypot(dx, dy);
        if (d > 2) {
          fox.x += (dx / d) * 86 * dt;
          fox.y += (dy / d) * 86 * dt;
          fox.angle = Math.atan2(dy, dx);
        }
        if (fox.stateTimer <= 0) {
          fox.state = 'digging';
          fox.stateTimer = 3.2;
        }
      } else {
        // Scavenging prowling around bin sheds / garages / chicken shops
        fox.stepPhase += dt * 3.5;
        const targetX = fox.homeX + Math.cos(fox.stepPhase * 0.25 + fox.id) * 52;
        const targetY = fox.homeY + Math.sin(fox.stepPhase * 0.2 + fox.id) * 26;
        const dx = targetX - fox.x;
        const dy = targetY - fox.y;
        const d = Math.hypot(dx, dy);
        if (d > 2) {
          fox.x += (dx / d) * 38 * dt;
          fox.y += (dy / d) * 38 * dt;
          fox.angle = Math.atan2(dy, dx);
        }
        if (fox.stateTimer <= 0) {
          fox.state = 'digging';
          fox.stateTimer = 3.6 + (fox.id % 3);
        }
      }
    }
  }

  public spawnStinkyHomelessGuyNear(px: number, py: number, map: MapData): void {
    const spawnAngle = 0.38;
    const sx = Math.max(400, Math.min(map.worldSize - 400, px + Math.cos(spawnAngle) * 280));
    const sy = Math.max(400, Math.min(map.worldSize - 400, py + Math.sin(spawnAngle) * 280));
    this.stinkyGuy = {
      active: true,
      x: sx,
      y: sy,
      angle: Math.atan2(py - sy, px - sx),
      hp: 65,
      maxHp: 65,
      state: 'chasing',
      stateTimer: 0,
      attackCooldown: 0,
      hitFlash: 0,
      walkCycle: 0,
      stinkPhase: 0,
      lineTimer: 2.8,
      chatText: 'Got a quid mate?!',
    };
    this.stinkyGuyCooldown = STINKY_GUY_COOLDOWN_SEC;
  }

  private updateStinkyHomelessGuy(
    dt: number,
    px: number,
    py: number,
    playerMode: 'driving' | 'onfoot',
    map: MapData,
    callbacks: LondonLifeCallbacks
  ): void {
    const sg = this.stinkyGuy;
    if (!sg.active) {
      this.stinkyGuyCooldown = Math.max(0, this.stinkyGuyCooldown - dt);
      if (this.stinkyGuyCooldown <= 0 && playerMode === 'onfoot') {
        this.spawnStinkyHomelessGuyNear(px, py, map);
        callbacks.onToast('STINKY HOMELESS GUY ON YOUR TAIL! TIP £5, OUTRUN OR KNOCK HIM DOWN!', 'neutral');
        speakLine('Got a quid mate?!', 'fiend', { urgent: false, npcId: 'stinky_homeless_guy' });
      }
      return;
    }

    sg.stinkPhase += dt * 4.5;
    if (sg.hitFlash > 0) {
      sg.hitFlash = Math.max(0, sg.hitFlash - dt);
    }

    if (sg.state === 'ko' || sg.state === 'tipped') {
      sg.stateTimer -= dt;
      if (sg.stateTimer <= 0) {
        sg.active = false;
      }
      return;
    }

    const dx = px - sg.x;
    const dy = py - sg.y;
    const dist = Math.hypot(dx, dy);
    sg.angle = Math.atan2(dy, dx);

    // Gives up and despawns if Devon runs more than 950px away!
    if (dist > STINKY_GUY_DESPAWN_DIST) {
      sg.active = false;
      this.stinkyGuyCooldown = STINKY_GUY_COOLDOWN_SEC;
      return;
    }

    sg.lineTimer -= dt;
    if (sg.lineTimer <= 0) {
      sg.lineTimer = 3.2;
      const nextIdx = (STINKY_GUY_LINES.indexOf(sg.chatText) + 1) % STINKY_GUY_LINES.length;
      sg.chatText = STINKY_GUY_LINES[Math.max(0, nextIdx)];
    }

    if (dist > 26) {
      const speed = 152;
      sg.x += (dx / dist) * speed * dt;
      sg.y += (dy / dist) * speed * dt;
      sg.walkCycle += dt * 13;
    }

    if (sg.attackCooldown > 0) {
      sg.attackCooldown = Math.max(0, sg.attackCooldown - dt);
    } else if (dist <= 30 && playerMode === 'onfoot') {
      sg.attackCooldown = 1.6;
      sg.chatText = 'Give us a hug bruv!';
      callbacks.onDamagePlayer(5, 'STINKY HUG');
      callbacks.onToast('EW! STINKY HOMELESS GUY TRIED TO HUG YOU!', 'neutral');
    }
  }

  private updateMobilityScooter(
    dt: number,
    px: number,
    py: number,
    playerMode: 'driving' | 'onfoot',
    callbacks: LondonLifeCallbacks
  ): void {
    const ms = this.mobilityScooter;
    if (!ms.active) {
      this.scooterCooldown -= dt;
      if (this.scooterCooldown <= 0 && Math.abs(py - 12100) < 520) {
        ms.active = true;
        ms.dir = Math.random() < 0.5 ? 1 : -1;
        ms.x = px - ms.dir * 520;
        ms.y = 12196;
        ms.vx = ms.dir * 235;
        ms.angle = ms.dir === 1 ? 0 : Math.PI;
        ms.shoutTimer = 0.2;
        ms.knockedTimer = 0;
        this.scooterCooldown = 44;
      }
      return;
    }

    if (ms.knockedTimer > 0) {
      ms.knockedTimer -= dt;
      if (ms.knockedTimer <= 0) ms.active = false;
      return;
    }

    ms.x += ms.vx * dt;
    ms.shoutTimer -= dt;
    const dist = Math.hypot(ms.x - px, ms.y - py);
    if (ms.shoutTimer <= 0 && dist < 340) {
      ms.shoutTimer = 5.5;
      speakLine('Out the way! Bingo starts at seven!', 'pensioner', { urgent: false, npcId: 'scooter_nan' });
    }

    if (dist < 28 && playerMode === 'onfoot') {
      callbacks.onDamagePlayer(6, 'ROGUE MOBILITY SCOOTER');
      callbacks.onToast('CLIPPED BY ROGUE MOBILITY SCOOTER!', 'neutral');
      ms.knockedTimer = 2.0;
    }

    if (Math.abs(ms.x - px) > 900) {
      ms.active = false;
    }
  }

  public spawnPavementScrapNear(px: number, py: number, map: MapData): void {
    // Pick nearest shop doorway if close, else right up the pavement
    let sx = Math.max(400, Math.min(map.worldSize - 400, px + 260));
    let sy = Math.max(400, Math.min(map.worldSize - 400, py + 40));
    let bestD = 520;
    for (let i = 0; i < map.shops.length; i++) {
      const sh = map.shops[i];
      const d = Math.hypot(sh.doorX - px, sh.doorY - py);
      if (d > 140 && d < bestD) {
        bestD = d;
        sx = sh.doorX;
        sy = sh.doorY + 18;
      }
    }

    const captions = ['FINISH HIM!', 'WORLDSTAR IN CROW HEATH!', 'PUT HIM ON SNAP!'];
    const specAngles = [-Math.PI * 0.72, -Math.PI * 0.28, Math.PI * 0.5];
    const bounty =
      SCRAP_BOUNTY_MIN + Math.floor(Math.random() * (SCRAP_BOUNTY_MAX - SCRAP_BOUNTY_MIN + 1));

    this.pavementScrap = {
      active: true,
      x: sx,
      y: sy,
      timer: 32,
      bountyCash: bounty,
      winnerClaimed: false,
      fighters: [
        {
          x: sx - 13,
          y: sy,
          angle: 0,
          hp: 65,
          maxHp: 65,
          jacketColor: '#1e293b',
          skinTone: '#8d5524',
          punchTimer: 0.4,
          hitFlash: 0,
          ko: false,
          bountyDropped: false,
        },
        {
          x: sx + 13,
          y: sy,
          angle: Math.PI,
          hp: 65,
          maxHp: 65,
          jacketColor: '#991b1b',
          skinTone: '#c68642',
          punchTimer: 0.85,
          hitFlash: 0,
          ko: false,
          bountyDropped: false,
        },
      ],
      spectators: specAngles.map((a, idx) => ({
        x: sx + Math.cos(a) * 38,
        y: sy + Math.sin(a) * 34,
        angle: a + Math.PI,
        jacketColor: idx === 0 ? '#1d4ed8' : idx === 1 ? '#15803d' : '#7e22ce',
        caption: captions[idx],
        hopPhase: idx * 1.4,
      })),
    };
  }

  private updatePavementScrap(
    dt: number,
    px: number,
    py: number,
    map: MapData,
    callbacks: LondonLifeCallbacks
  ): void {
    const sc = this.pavementScrap;
    if (!sc.active) {
      this.scrapCooldown -= dt;
      if (this.scrapCooldown <= 0) {
        this.spawnPavementScrapNear(px, py, map);
        this.scrapCooldown = 52;
        if (Math.hypot(sc.x - px, sc.y - py) < 520) {
          callbacks.onToast('PAVEMENT 1V1 SCRAP! KO WINNER FOR £60–£120 CASH', 'heat');
          speakLine('Worldstar in Crow Heath! Finish him!', 'civilian', { urgent: false, npcId: 'scrap_spectator' });
        }
      }
      return;
    }

    sc.timer -= dt;
    if (sc.timer <= 0 || Math.hypot(sc.x - px, sc.y - py) > 1250) {
      sc.active = false;
      return;
    }

    const [f0, f1] = sc.fighters;
    if (f0.hitFlash > 0) f0.hitFlash = Math.max(0, f0.hitFlash - dt);
    if (f1.hitFlash > 0) f1.hitFlash = Math.max(0, f1.hitFlash - dt);

    // Exchange punches while both are standing
    if (!f0.ko && !f1.ko) {
      f0.punchTimer -= dt;
      f1.punchTimer -= dt;
      if (f0.punchTimer <= 0) {
        f0.punchTimer = 0.95;
        f1.hp = Math.max(0, f1.hp - 9);
        f1.hitFlash = 0.16;
        if (f1.hp <= 0) {
          f1.ko = true;
          this.reportCasualty(f1.x, f1.y, map, f1.skinTone, f1.jacketColor);
        }
      }
      if (f1.punchTimer <= 0 && !f1.ko) {
        f1.punchTimer = 1.05;
        f0.hp = Math.max(0, f0.hp - 8);
        f0.hitFlash = 0.16;
        if (f0.hp <= 0) {
          f0.ko = true;
          this.reportCasualty(f0.x, f0.y, map, f0.skinTone, f0.jacketColor);
        }
      }
    }

    for (let i = 0; i < sc.spectators.length; i++) {
      sc.spectators[i].hopPhase += dt * 7.5;
    }
  }

  public spawnTrafficWardenEventNear(px: number, py: number, map: MapData): void {
    const wx = Math.max(400, Math.min(map.worldSize - 400, px - 250));
    const wy = Math.abs(py - 12100) < 600 ? 12182 : Math.max(400, Math.min(map.worldSize - 400, py + 95));
    this.trafficWardenEvent = {
      active: true,
      x: wx,
      y: wy,
      carAngle: 0,
      carColor: '#2563eb',
      wardenX: wx + 18,
      wardenY: wy + 18,
      driverX: wx - 22,
      driverY: wy + 22,
      timer: 30,
      ticketSlapped: false,
      dialoguePhase: 0,
      spoken: false,
    };
  }

  private updateTrafficWardenEvent(
    dt: number,
    px: number,
    py: number,
    map: MapData
  ): void {
    const tw = this.trafficWardenEvent;
    if (!tw.active) {
      this.wardenCooldown -= dt;
      if (this.wardenCooldown <= 0) {
        this.spawnTrafficWardenEventNear(px, py, map);
        this.wardenCooldown = 56;
      }
      return;
    }

    tw.timer -= dt;
    tw.dialoguePhase += dt;
    if (tw.dialoguePhase > 1.2) tw.ticketSlapped = true;

    const dist = Math.hypot(tw.x - px, tw.y - py);
    if (!tw.spoken && dist < 290) {
      tw.spoken = true;
      speakLine('I was in the off licence for ten seconds mate!', 'civilian', { urgent: false, npcId: 'warden_driver' });
    }

    if (tw.timer <= 0 || dist > 1250) {
      tw.active = false;
    }
  }

  private updateMugaCyphers(dt: number, px: number, py: number): void {
    for (let i = 0; i < this.mugaCyphers.length; i++) {
      const cy = this.mugaCyphers[i];
      if (Math.hypot(cy.x - px, cy.y - py) > 760) continue;
      cy.barTimer -= dt;
      if (cy.barTimer <= 0) {
        cy.barTimer = 3.2;
        cy.barIndex = (cy.barIndex + 1) % CYPHER_BARS.length;
        if (Math.hypot(cy.x - px, cy.y - py) < 260) {
          speakLine(CYPHER_BARS[cy.barIndex], 'gang', { urgent: false, npcId: `cypher_${i}_${cy.barIndex}` });
        }
      }
      for (let m = 0; m < cy.members.length; m++) {
        cy.members[m].nodPhase += dt * 9.2;
      }
    }
  }

  public spawnDodgyVanNear(px: number, py: number, map: MapData): void {
    const vx = Math.max(400, Math.min(map.worldSize - 400, px + 290));
    const vy = Math.abs(py - 12100) < 600 ? 12184 : Math.max(400, Math.min(map.worldSize - 400, py - 95));
    this.dodgyVan = {
      active: true,
      x: vx,
      y: vy,
      angle: 0,
      traderX: vx + 4,
      traderY: vy + 24,
      timer: 42,
      soldToPlayer: false,
      shoutTimer: 1.5,
    };
  }

  private updateDodgyWhiteVan(dt: number, px: number, py: number, map: MapData): void {
    const dv = this.dodgyVan;
    if (!dv.active) {
      this.dodgyVanCooldown -= dt;
      if (this.dodgyVanCooldown <= 0) {
        this.spawnDodgyVanNear(px, py, map);
        this.dodgyVanCooldown = 62;
      }
      return;
    }

    dv.timer -= dt;
    dv.shoutTimer -= dt;
    const dist = Math.hypot(dv.x - px, dv.y - py);
    if (dv.shoutTimer <= 0 && dist < 310 && !dv.soldToPlayer) {
      dv.shoutTimer = 7.5;
      speakLine('Psst! Brand new four K TVs, eighty pound quick sale!', 'vendor', { urgent: false, npcId: 'dodgy_van_trader' });
    }

    if (dv.timer <= 0 || dist > 1350) {
      dv.active = false;
    }
  }

  private updateRunawayTrolleys(dt: number, px: number, py: number): void {
    for (let i = 0; i < this.runawayTrolleys.length; i++) {
      const tr = this.runawayTrolleys[i];
      if (Math.hypot(tr.x - px, tr.y - py) > 1050) continue;
      if (tr.smashedTimer > 0) {
        tr.smashedTimer -= dt;
        tr.vx *= Math.exp(-3.2 * dt);
        tr.vy *= Math.exp(-3.2 * dt);
        tr.x += tr.vx * dt;
        tr.y += tr.vy * dt;
        tr.angle += tr.spinVel * dt;
        tr.spinVel *= Math.exp(-2.8 * dt);
        if (tr.smashedTimer <= 0) {
          tr.x = tr.homeX;
          tr.y = tr.homeY;
          tr.vx = tr.slopeDirX * 72;
          tr.vy = tr.slopeDirY * 72;
          tr.angle = Math.atan2(tr.slopeDirY, tr.slopeDirX);
          tr.spinVel = 0;
        }
      } else {
        tr.x += tr.vx * dt;
        tr.y += tr.vy * dt;
        if (Math.hypot(tr.x - tr.homeX, tr.y - tr.homeY) > 260) {
          // Bounce & roll back down slope
          tr.x = tr.homeX;
          tr.y = tr.homeY;
        }
      }
    }
  }

  public spawnOffLicenceBroomChaseNear(px: number, py: number, map: MapData): void {
    let ox = Math.max(450, Math.min(map.worldSize - 450, px + 220));
    let oy = Math.abs(py - 12100) < 650 ? 12218 : Math.max(450, Math.min(map.worldSize - 450, py + 70));
    for (let i = 0; i < map.shops.length; i++) {
      const sh = map.shops[i];
      if (sh.category === 'off_licence' && Math.hypot(sh.doorX - px, sh.doorY - py) < 580) {
        ox = sh.doorX;
        oy = sh.doorY + 12;
        break;
      }
    }
    const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    this.broomChaseEvent = {
      active: true,
      originX: ox,
      originY: oy,
      fiendX: ox + dir * 36,
      fiendY: oy,
      keeperX: ox,
      keeperY: oy,
      angle: dir === 1 ? 0 : Math.PI,
      dir,
      timer: 18,
      swingPhase: 0,
      spoken: false,
    };
  }

  private updateOffLicenceBroomChase(dt: number, px: number, py: number, map: MapData): void {
    const bc = this.broomChaseEvent;
    if (!bc.active) {
      this.broomChaseCooldown -= dt;
      if (this.broomChaseCooldown <= 0) {
        this.spawnOffLicenceBroomChaseNear(px, py, map);
        this.broomChaseCooldown = 54;
      }
      return;
    }

    bc.timer -= dt;
    bc.swingPhase += dt * 15;
    bc.fiendX += bc.dir * 138 * dt;
    bc.keeperX += bc.dir * 132 * dt;

    if (!bc.spoken && Math.hypot(bc.keeperX - px, bc.keeperY - py) < 340) {
      bc.spoken = true;
      speakLine("Get out my shop and don't come back!", 'vendor', {
        urgent: false,
        npcId: 'off_licence_keeper',
      });
    }

    if (bc.timer <= 0 || Math.hypot(bc.keeperX - px, bc.keeperY - py) > 1250) {
      bc.active = false;
    }
  }

  public spawnAlleyEBikeHustleNear(px: number, py: number, map: MapData): void {
    // Prefer Viaduct Arches underpass if near, otherwise tuck into a nearby side alley
    const nearViaduct = map.viaduct && Math.abs(py - map.viaduct.y) < 1600;
    const hx = nearViaduct
      ? Math.max(10600, Math.min(13400, px + 180))
      : Math.max(450, Math.min(map.worldSize - 450, px + 240));
    const hy = nearViaduct && map.viaduct
      ? map.viaduct.y + map.viaduct.h - 24
      : Math.max(450, Math.min(map.worldSize - 450, py - 110));
    this.alleyEBikeHustle = {
      active: true,
      x: hx,
      y: hy,
      angle: 0.15,
      sellerX: hx + 22,
      sellerY: hy + 4,
      timer: 55,
      soldToPlayer: false,
      shoutTimer: 1.5,
      isSurron: Math.floor(hx) % 2 === 0,
    };
  }

  private updateAlleyEBikeHustle(dt: number, px: number, py: number, map: MapData): void {
    const eh = this.alleyEBikeHustle;
    if (!eh.active) {
      this.ebikeHustleCooldown -= dt;
      if (this.ebikeHustleCooldown <= 0) {
        this.spawnAlleyEBikeHustleNear(px, py, map);
        this.ebikeHustleCooldown = 68;
      }
      return;
    }

    eh.timer -= dt;
    eh.shoutTimer -= dt;
    const dist = Math.hypot(eh.x - px, eh.y - py);
    if (eh.shoutTimer <= 0 && !eh.soldToPlayer && dist < 300) {
      eh.shoutTimer = 8.0;
      speakLine('Psst! Clean Sur-Ron right here, £120 cash!', 'vendor', {
        urgent: false,
        npcId: 'alley_ebike_hustler',
      });
    }
    if (eh.timer <= 0 || dist > 1450) {
      eh.active = false;
    }
  }

  public spawnMetStopAndSearchNear(px: number, py: number, map: MapData): void {
    const sx = Math.max(500, Math.min(map.worldSize - 500, px - 280));
    const sy = Math.abs(py - 12100) < 700 ? 12182 : Math.max(500, Math.min(map.worldSize - 500, py + 115));
    this.stopAndSearchEvent = {
      active: true,
      x: sx,
      y: sy,
      carAngle: 0,
      officer1X: sx - 16,
      officer1Y: sy + 28,
      officer2X: sx + 22,
      officer2Y: sy + 28,
      pedX: sx + 4,
      pedY: sy + 42,
      timer: 38,
      dialoguePhase: 0,
    };
  }

  private updateMetStopAndSearch(dt: number, px: number, py: number, map: MapData): void {
    const ss = this.stopAndSearchEvent;
    if (!ss.active) {
      this.stopSearchCooldown -= dt;
      if (this.stopSearchCooldown <= 0) {
        this.spawnMetStopAndSearchNear(px, py, map);
        this.stopSearchCooldown = 60;
      }
      return;
    }

    ss.timer -= dt;
    ss.dialoguePhase += dt;
    if (ss.timer <= 0 || Math.hypot(ss.x - px, ss.y - py) > 1350) {
      ss.active = false;
    }
  }

  private updateNightYardCarMeet(dt: number, nightFactor: number): void {
    const cm = this.nightYardCarMeet;
    cm.active = nightFactor >= 0.35;
    if (!cm.active) return;
    for (let i = 0; i < cm.cars.length; i++) {
      cm.cars[i].revPhase += dt * (6 + i * 1.4);
    }
  }

  private updateDestructiblesAndDebris(dt: number): void {
    for (let i = 0; i < this.junkStalls.length; i++) {
      const st = this.junkStalls[i];
      if (st.smashed) {
        st.respawnTimer -= dt;
        if (st.respawnTimer <= 0) st.smashed = false;
      }
    }
    for (let i = 0; i < this.flyTipPiles.length; i++) {
      const p = this.flyTipPiles[i];
      if (p.smashed) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) p.smashed = false;
      }
    }
    for (let i = 0; i < this.crateClusters.length; i++) {
      const c = this.crateClusters[i];
      if (c.smashed) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) c.smashed = false;
      }
    }
    for (let i = this.scatteredDebris.length - 1; i >= 0; i--) {
      const d = this.scatteredDebris[i];
      d.ttl -= dt;
      if (d.ttl <= 0) {
        this.scatteredDebris.splice(i, 1);
        continue;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= Math.exp(-5.4 * dt);
      d.vy *= Math.exp(-5.4 * dt);
      d.angle += d.rotVel * dt;
      d.rotVel *= Math.exp(-5.0 * dt);
    }
  }

  // ============================================================================
  // 6. HIGH-DETAIL 60FPS CANVAS RENDERING (GROUND, CLUTTER, ACTORS, AMBULANCES)
  // ============================================================================

  public drawGroundLayer(
    ctx: CanvasRenderingContext2D,
    map: MapData,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number
  ): void {
    const bounds = getVisibleGridBounds(camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN);

    // 0. Tarmac Litter (crushed cans, chicken boxes, blown newspapers) & Rainbow Oil Puddles (O(1) culled!)
    for (let r = bounds.minRow; r <= bounds.maxRow; r++) {
      for (let c = bounds.minCol; c <= bounds.maxCol; c++) {
        const key = cellKey(r, c);
        const litter = this.litterBuckets.get(key);
        if (litter) {
          for (let i = 0; i < litter.length; i++) {
            const it = litter[i];
            if (!isInViewportFrustum(it.x, it.y, 32, 32, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
              continue;
            }
            ctx.save();
            ctx.translate(it.x, it.y);
            ctx.rotate(it.angle);
            if (it.kind === 'rainbow_oil') {
              ctx.fillStyle = 'rgba(12, 16, 28, 0.56)';
              ctx.beginPath();
              ctx.ellipse(0, 0, it.size, it.size * 0.62, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = 'rgba(168, 85, 247, 0.36)';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.ellipse(-2, -1, it.size * 0.68, it.size * 0.38, 0.2, 0, Math.PI * 2);
              ctx.stroke();
              ctx.strokeStyle = 'rgba(34, 211, 238, 0.32)';
              ctx.beginPath();
              ctx.ellipse(2, 1, it.size * 0.44, it.size * 0.26, -0.2, 0, Math.PI * 2);
              ctx.stroke();
            } else if (it.kind === 'chicken_box') {
              ctx.fillStyle = '#f8fafc';
              ctx.fillRect(-4, -3, 8, 6);
              ctx.fillStyle = '#dc2626';
              ctx.fillRect(-3.5, -1, 7, 2);
            } else if (it.kind === 'newspaper') {
              ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
              ctx.fillRect(-5, -3.5, 10, 7);
              ctx.fillStyle = '#475569';
              ctx.fillRect(-4, -2, 8, 1.2);
              ctx.fillRect(-4, 0.5, 6, 1);
            } else {
              // Crushed drink can
              ctx.fillStyle = it.color;
              ctx.fillRect(-2.5, -1.6, 5, 3.2);
              ctx.fillStyle = '#e2e8f0';
              ctx.fillRect(1.6, -1.5, 1, 3);
            }
            ctx.restore();
          }
        }

        // Boarded-Up High Street Shop Units (rusted corrugated steel, peeling gig posters & layered graffiti)
        const boarded = this.boardedBuckets.get(key);
        if (boarded) {
          for (let i = 0; i < boarded.length; i++) {
            const bu = boarded[i];
            if (!isInViewportFrustum(bu.x, bu.y, 80, 40, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
              continue;
            }
            ctx.save();
            ctx.translate(bu.x, bu.y);
            ctx.fillStyle = '#475569';
            ctx.fillRect(-bu.w * 0.5, -bu.h * 0.5, bu.w, bu.h);
            // Rust wash
            ctx.fillStyle = 'rgba(154, 52, 18, 0.38)';
            ctx.fillRect(-bu.w * 0.5 + 3, -bu.h * 0.5 + 1, bu.w * 0.55, bu.h - 2);
            // Corrugation ribs
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
            ctx.lineWidth = 1;
            for (let gx = -bu.w * 0.5 + 5; gx < bu.w * 0.5; gx += 6) {
              ctx.beginPath();
              ctx.moveTo(gx, -bu.h * 0.5);
              ctx.lineTo(gx, bu.h * 0.5);
              ctx.stroke();
            }
            // Peeling gig posters
            ctx.fillStyle = bu.posterColor;
            ctx.fillRect(-bu.w * 0.38, -4.5, 9, 8);
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(bu.w * 0.24, -4, 8, 7);
            // Layered spray-paint graffiti tag
            ctx.font = '900 8.5px "DIN Condensed", Impact, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineWidth = 2.2;
            ctx.strokeStyle = '#090b10';
            ctx.strokeText(bu.tagText, 0, 0.5);
            ctx.fillStyle = bu.tagColor;
            ctx.fillText(bu.tagText, 0, 0.5);
            ctx.restore();
          }
        }
      }
    }

    // 1. Crow Heath General Hospital Ambulance Bay & NHS A&E Floor Markings
    const h = map.hospital;
    if (
      h &&
      isInViewportFrustum(
        h.bayX,
        h.bayY,
        240,
        180,
        camX,
        camY,
        viewW,
        viewH,
        VIEWPORT_CULL_MARGIN
      )
    ) {
      ctx.save();
      ctx.fillStyle = 'rgba(234, 179, 8, 0.16)';
      ctx.fillRect(h.bayX - 88, h.bayY - 46, 176, 92);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(h.bayX - 88, h.bayY - 46, 176, 92);

      ctx.fillStyle = '#0284c7';
      ctx.fillRect(h.doorX - 18, h.doorY - 6, 36, 12);
      ctx.fillRect(h.doorX - 6, h.doorY - 18, 12, 36);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(h.doorX - 13, h.doorY - 3.5, 26, 7);
      ctx.fillRect(h.doorX - 3.5, h.doorY - 13, 7, 26);

      ctx.fillStyle = '#fef08a';
      ctx.font = '900 10px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('LAS AMBULANCE BAY · A&E', h.bayX, h.bayY + 33);
      ctx.restore();
    }

    // 2. Barbershop Glowing Doorway Rings & Spinning Barber Poles
    for (let i = 0; i < this.barbershops.length; i++) {
      const b = this.barbershops[i];
      if (!isInViewportFrustum(b.doorX, b.doorY, 90, 90, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      const pulse = 0.65 + 0.35 * Math.sin(time * 4.5 + i);
      ctx.save();
      ctx.fillStyle = `rgba(236, 72, 153, ${0.16 + 0.12 * pulse})`;
      ctx.beginPath();
      ctx.arc(b.doorX, b.doorY, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(b.doorX, b.doorY, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const poleX = b.doorX + 26;
      const poleY = b.doorY - 10;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(poleX - 4, poleY - 11, 8, 22);
      const stripeShift = (time * 18) % 10;
      ctx.save();
      ctx.beginPath();
      ctx.rect(poleX - 4, poleY - 11, 8, 22);
      ctx.clip();
      for (let sy = -18 + stripeShift; sy < 26; sy += 10) {
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(poleX - 6, poleY + sy);
        ctx.lineTo(poleX + 6, poleY + sy - 5);
        ctx.stroke();
        ctx.strokeStyle = '#2563eb';
        ctx.beginPath();
        ctx.moveTo(poleX - 6, poleY + sy + 5);
        ctx.lineTo(poleX + 6, poleY + sy);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(poleX - 4, poleY - 11, 8, 22);

      ctx.fillStyle = 'rgba(12, 10, 20, 0.92)';
      ctx.fillRect(b.doorX - 42, b.doorY - 9, 84, 18);
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(b.doorX - 42, b.doorY - 9, 84, 18);
      ctx.fillStyle = '#fbcfe8';
      ctx.font = '800 8.5px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`✂ TRIM £${BARBER_TRIM_COST} -2★`, b.doorX, b.doorY + 0.5);
      ctx.restore();
    }

    // 3. Dockless Mint-Lime Rental E-Bikes
    for (let i = 0; i < this.ebikes.length; i++) {
      const bike = this.ebikes[i];
      if (bike.inUse) continue;
      if (!isInViewportFrustum(bike.x, bike.y, 40, 40, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      this.drawRentalEBike(ctx, bike.x, bike.y, bike.angle);
    }

    // 4. Rough Sleepers (with cardboard lean-to shelters & sleeping bags)
    for (let i = 0; i < this.sleepers.length; i++) {
      const sl = this.sleepers[i];
      if (!isInViewportFrustum(sl.x, sl.y, 70, 70, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      ctx.save();
      ctx.translate(sl.x, sl.y);
      if (sl.hasCardboardShelter) {
        // Folded corrugated cardboard shelter & tattered tarp behind sleeping bag
        ctx.fillStyle = '#78350f';
        ctx.fillRect(-24, -17, 48, 10);
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-24, -17, 48, 10);
        ctx.fillStyle = 'rgba(30, 58, 138, 0.48)';
        ctx.fillRect(-22, -16, 22, 7);
      }
      ctx.fillStyle = '#92400e';
      ctx.fillRect(-19, -11, 38, 22);
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1;
      ctx.strokeRect(-19, -11, 38, 22);
      ctx.fillStyle = sl.bagColor;
      ctx.beginPath();
      ctx.roundRect(-14, -7, 25, 14, 5);
      ctx.fill();
      ctx.fillStyle = '#c68642';
      ctx.beginPath();
      ctx.arc(11, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(12.2, 0, 4.1, -Math.PI * 0.65, Math.PI * 0.65);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(16, 8, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (sl.chatTimer > 0) {
        drawStreetBubble(ctx, sl.x, sl.y - 24, sl.chatText, '#fbbf24');
      }
    }

    // 5. Peckham/Deptford Junk Market Strips, Fly-Tipped Piles, Burnt Wrecks, Milk Crates & Burn Barrels (O(1) culled!)
    this.drawMarketsAndClutterLayer(ctx, bounds, camX, camY, viewW, viewH, time);
  }

  private drawMarketsAndClutterLayer(
    ctx: CanvasRenderingContext2D,
    bounds: { minRow: number; maxRow: number; minCol: number; maxCol: number },
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number
  ): void {
    for (let r = bounds.minRow; r <= bounds.maxRow; r++) {
      for (let c = bounds.minCol; c <= bounds.maxCol; c++) {
        const key = cellKey(r, c);

        // A. Destructible Junk & Bric-a-Brac Market Stalls
        const stalls = this.stallBuckets.get(key);
        if (stalls) {
          for (let i = 0; i < stalls.length; i++) {
            const st = stalls[i];
            if (!isInViewportFrustum(st.x, st.y, 90, 60, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
              continue;
            }
            this.drawJunkMarketStall(ctx, st, camX, camY, time);
          }
        }

        // B. Fly-Tipped Estate Junk Piles (mattresses, sofas, washing machines, trolleys, split bin bags)
        const piles = this.flyTipBuckets.get(key);
        if (piles) {
          for (let i = 0; i < piles.length; i++) {
            const p = piles[i];
            if (!isInViewportFrustum(p.x, p.y, 70, 50, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
              continue;
            }
            this.drawFlyTipPile(ctx, p);
          }
        }

        // C. Burnt-Out Mopeds & Bricked-Up Stripped Car Shells
        const wrecks = this.wreckBuckets.get(key);
        if (wrecks) {
          for (let i = 0; i < wrecks.length; i++) {
            const w = wrecks[i];
            if (!isInViewportFrustum(w.x, w.y, 80, 60, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
              continue;
            }
            this.drawBurntWreck(ctx, w);
          }
        }

        // D. Upturned Milk-Crate Clusters outside corner shops
        const crates = this.crateBuckets.get(key);
        if (crates) {
          for (let i = 0; i < crates.length; i++) {
            const cr = crates[i];
            if (cr.smashed) continue;
            if (!isInViewportFrustum(cr.x, cr.y, 40, 40, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
              continue;
            }
            ctx.save();
            ctx.translate(cr.x, cr.y);
            ctx.rotate(cr.angle);
            ctx.fillStyle = '#1d4ed8';
            ctx.fillRect(-9, -6, 8, 8);
            ctx.fillStyle = '#15803d';
            ctx.fillRect(1, -4, 8, 8);
            ctx.fillStyle = '#1e40af';
            ctx.fillRect(-4, 3, 8, 8);
            ctx.strokeStyle = 'rgba(226,232,240,0.45)';
            ctx.lineWidth = 0.8;
            ctx.strokeRect(-9, -6, 8, 8);
            ctx.strokeRect(1, -4, 8, 8);
            ctx.restore();
          }
        }

        // E. Flickering Metal Burn Barrels (with NPCs warming hands!)
        const barrels = this.barrelBuckets.get(key);
        if (barrels) {
          for (let i = 0; i < barrels.length; i++) {
            const br = barrels[i];
            if (!isInViewportFrustum(br.x, br.y, 80, 80, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
              continue;
            }
            this.drawBurnBarrel(ctx, br, time);
          }
        }

        // E2. Pavement Homeless Tents & Camps (dome/tunnel tents, sleeping bags, cardboard mats, backpacks, empty cans)
        const tents = this.tentBuckets.get(key);
        if (tents) {
          for (let i = 0; i < tents.length; i++) {
            const t = tents[i];
            if (!isInViewportFrustum(t.x, t.y, 75, 65, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
              continue;
            }
            this.drawHomelessTentCamp(ctx, t);
          }
        }
      }
    }

    // F. Physics Scattered Debris from smashed stalls / fly-tips / fox bin raids
    for (let i = 0; i < this.scatteredDebris.length; i++) {
      const d = this.scatteredDebris[i];
      if (!isInViewportFrustum(d.x, d.y, 24, 24, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.angle);
      ctx.globalAlpha = Math.min(1, d.ttl * 0.45);
      ctx.fillStyle = d.color;
      ctx.fillRect(-d.w * 0.5, -d.h * 0.5, d.w, d.h);
      ctx.restore();
    }
  }

  private drawJunkMarketStall(
    ctx: CanvasRenderingContext2D,
    st: JunkMarketStall,
    camX: number,
    camY: number,
    time: number
  ): void {
    const hw = st.w * 0.5;
    const hh = st.h * 0.5;
    ctx.save();
    ctx.translate(st.x, st.y);

    if (st.smashed) {
      // Torn tarp, splintered trestle planks & knocked crates
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-hw + 3, -5, 16, 4);
      ctx.fillRect(4, 2, 14, 4);
      ctx.fillStyle = st.tarpColor;
      ctx.globalAlpha = 0.7;
      ctx.fillRect(-14, -3, 24, 10);
      ctx.restore();
      return;
    }

    // Contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.44)';
    ctx.fillRect(-hw + 3, -hh + 4, st.w, st.h);

    // Wooden trestle table + upturned milk crates underneath
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-hw, -hh + 2, st.w, st.h - 2);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(-hw + 2, hh - 4, 8, 5);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(hw - 10, hh - 4, 8, 5);

    // Distinct Peckham/Deptford bric-a-brac merchandise visible at front of table
    if (st.theme === 'fruit_bowls') {
      // Blue plastic bowls piled with oranges, apples, plantains & veg
      for (let bx = -hw + 7; bx <= hw - 7; bx += 12) {
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.arc(bx, hh - 3, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = bx < -4 ? '#f97316' : bx < 8 ? '#84cc16' : '#facc15';
        ctx.beginPath();
        ctx.arc(bx, hh - 3, 3.3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (st.theme === 'electronics') {
      // Old speakers, tangled cables & cracked electronics
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-hw + 4, hh - 9, 9, 8);
      ctx.fillRect(hw - 13, hh - 9, 9, 8);
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(-hw + 8.5, hh - 5, 2.5, 0, Math.PI * 2);
      ctx.arc(hw - 8.5, hh - 5, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-6, hh - 6);
      ctx.bezierCurveTo(-2, hh - 1, 3, hh - 9, 7, hh - 3);
      ctx.stroke();
    } else if (st.theme === 'wigs_beauty') {
      // Colorful mannequin wig heads & beauty boxes
      const wigColors = ['#ec4899', '#18181b', '#facc15', '#7c2d12'];
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = wigColors[i];
        ctx.beginPath();
        ctx.arc(-hw + 9 + i * 11, hh - 5, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (st.theme === 'phone_cases') {
      // Neon phone cases & boxed chargers
      const caseCols = ['#38bdf8', '#f43f5e', '#4ade80', '#facc15', '#a855f7'];
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = caseCols[i];
        ctx.fillRect(-hw + 5 + i * 9, hh - 8, 6, 7);
      }
    } else {
      // Metal clothing rail hung with knock-off tracksuits & trainers
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-hw + 3, hh - 3);
      ctx.lineTo(hw - 3, hh - 3);
      ctx.stroke();
      const trackCols = ['#18181b', '#dc2626', '#1d4ed8', '#f8fafc', '#16a34a'];
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = trackCols[i];
        ctx.fillRect(-hw + 5 + i * 9, hh - 6, 7, 7);
      }
    }

    // Mismatched tarpaulin canopy roof (shifted slightly upward for 2.5D depth)
    ctx.fillStyle = st.tarpColor;
    ctx.fillRect(-hw, -hh - 3, st.w, st.h - 5);
    if (st.striped) {
      ctx.fillStyle = 'rgba(248, 250, 252, 0.82)';
      for (let sx = -hw; sx < hw; sx += 12) {
        ctx.fillRect(sx, -hh - 3, 5, st.h - 5);
      }
    }
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-hw, -hh - 3, st.w, st.h - 5);

    // Handwritten cardboard price sign ("EVERYTHING £2", "3 FOR £10", "BARGAIN BIN")
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(-20, -hh - 1, 40, 9.5);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-20, -hh - 1, 40, 9.5);
    ctx.fillStyle = '#111827';
    ctx.font = '900 5.6px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(st.priceSign, 0, -hh + 4);

    // Live market trader standing behind the stall
    if (st.hasTrader) {
      ctx.fillStyle = st.traderJacket;
      ctx.beginPath();
      ctx.roundRect(-6, -hh - 12, 12, 9, 3);
      ctx.fill();
      ctx.fillStyle = st.traderSkin;
      ctx.beginPath();
      ctx.arc(0, -hh - 8, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Occasional market trader deal shout when close to camera
    if (
      st.hasTrader &&
      st.shoutLine &&
      Math.hypot(st.x - camX, st.y - camY) < 250 &&
      Math.floor(time * 0.4 + st.id) % 3 === 0
    ) {
      drawStreetBubble(ctx, st.x, st.y - 34, st.shoutLine, '#fbbf24');
    }
  }

  private drawFlyTipPile(ctx: CanvasRenderingContext2D, p: FlyTipJunkPile): void {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    if (p.smashed) {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = '#78716c';
      ctx.fillRect(-14, -6, 12, 7);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(8, 3, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(-21, -11, 44, 25);

    if (p.variant === 'mattress_sofa') {
      // Stained dumped spring mattress + ripped dark leather sofa + split bin bag
      ctx.fillStyle = '#d6d3d1';
      ctx.fillRect(-20, -10, 22, 14);
      ctx.fillStyle = 'rgba(146, 64, 14, 0.35)';
      ctx.beginPath();
      ctx.ellipse(-10, -3, 6, 4, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3f231d';
      ctx.fillRect(0, -8, 18, 13);
      ctx.fillStyle = '#eab308'; // ripped yellow foam
      ctx.fillRect(6, -3, 5, 4);
    } else if (p.variant === 'washer_trolley') {
      // Rusted white washing machine + broken shopping trolley
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-18, -9, 15, 15);
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(-10.5, -1.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(154, 52, 18, 0.42)';
      ctx.fillRect(-18, 2, 15, 4);
      // Bent silver supermarket trolley
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(2, -7, 15, 11);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(15, -7, 2.5, 11);
    } else {
      // Overflowing split black bin bags + soggy cardboard
      ctx.fillStyle = '#92400e';
      ctx.fillRect(-18, -8, 16, 12);
      for (const [bx, by, br] of [
        [-2, -2, 7],
        [8, 3, 6.5],
        [10, -5, 5.5],
      ]) {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-4, 5, 5, 3);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(3, 7, 4, 2.5);
    }
    ctx.restore();
  }

  private drawBurntWreck(ctx: CanvasRenderingContext2D, w: BurntWreck): void {
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate(w.angle);

    // Scorch soot ring on ground
    ctx.fillStyle = 'rgba(8, 10, 14, 0.56)';
    ctx.beginPath();
    ctx.ellipse(
      0,
      0,
      w.kind === 'stripped_car_shell' ? 36 : 18,
      w.kind === 'stripped_car_shell' ? 20 : 11,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    if (w.kind === 'stripped_car_shell') {
      // 4 red bricks propping up the wheel-less charred stripped car shell
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(-20, -15, 6, 4);
      ctx.fillRect(14, -15, 6, 4);
      ctx.fillRect(-20, 11, 6, 4);
      ctx.fillRect(14, 11, 6, 4);
      ctx.restore();

      // Real sculpted charred vehicle shell on bricks (no cube placeholder!)
      drawSculptedVehicle25D(ctx, {
        x: w.x,
        y: w.y,
        angle: w.angle,
        length: 60,
        width: 32,
        bodyColor: '#3f3f46',
        roofColor: '#27272a',
        modelId: 'corsa',
        ldx: 0,
        ldy: 0,
        lightsOn: false,
        wrecked: true,
        hideBeam: true,
        time: 0,
      });
      return;
    } else {
      // Charred rusted burnt-out moped lying sideways
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-12, -3, 24, 6);
      ctx.fillStyle = '#9a3412';
      ctx.fillRect(-6, -4, 11, 8);
      ctx.strokeStyle = '#52525b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-10, 0, 4, 0, Math.PI * 2);
      ctx.arc(10, 0, 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBurnBarrel(ctx: CanvasRenderingContext2D, br: BurnBarrelSpot, time: number): void {
    const flicker = 0.78 + 0.22 * Math.sin(time * 19 + br.id * 3.1);
    ctx.save();
    ctx.translate(br.x, br.y);

    // Warm orange fire glow halo
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 44 * flicker);
    grad.addColorStop(0, 'rgba(251, 146, 60, 0.55)');
    grad.addColorStop(0.5, 'rgba(234, 88, 12, 0.22)');
    grad.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 44 * flicker, 0, Math.PI * 2);
    ctx.fill();

    // Rusted corrugated metal oil drum
    ctx.fillStyle = '#292524';
    ctx.beginPath();
    ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9a3412';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Animated flickering flames inside barrel
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(Math.sin(time * 16 + br.id) * 1.4, Math.cos(time * 14) * 1.2, 5.2 * flicker, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 0, 2.8 * flicker, 0, Math.PI * 2);
    ctx.fill();

    // Rising orange ember spark
    const emberY = -((time * 18 + br.id * 7) % 16);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(Math.sin(time * 8 + br.id) * 4, emberY, 2, 2);

    // NPCs warming their hands around the burn barrel
    for (let i = 0; i < br.warmerOffsets.length; i++) {
      const w = br.warmerOffsets[i];
      const ang = Math.atan2(-w.oy, -w.ox);
      ctx.save();
      ctx.translate(w.ox, w.oy);
      ctx.rotate(ang);
      ctx.fillStyle = w.jacket;
      ctx.beginPath();
      ctx.roundRect(-6, -8, 12, 16, 4);
      ctx.fill();
      ctx.fillStyle = w.skin;
      ctx.beginPath();
      ctx.arc(1.5, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      // Hands extended toward flames
      ctx.fillRect(5, -3.5, 4, 2);
      ctx.fillRect(5, 1.5, 4, 2);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawHomelessTentCamp(ctx: CanvasRenderingContext2D, t: HomelessTentCamp): void {
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.angle);

    // Flattened soggy cardboard mat tucked beside/under tent entrance
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-26, 11, 30, 12);
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-26, 11, 30, 12);

    // Rolled sleeping bag tucked beside tent
    ctx.fillStyle = t.bagColor;
    ctx.beginPath();
    ctx.roundRect(-24, 13, 20, 8, 3.5);
    ctx.fill();

    // Soft tent contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.40)';
    ctx.beginPath();
    ctx.ellipse(2, 2, 24, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    if (t.shape === 'dome') {
      // Weathered pop-up dome tent with crossed fiberglass pole seams & zip entrance flap
      ctx.fillStyle = t.tentColor;
      ctx.beginPath();
      ctx.ellipse(0, -2, 21, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      // Shaded rainfly top cap
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, -3, 12, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      // Crossed dome pole ridges
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-16, -11);
      ctx.lineTo(16, 7);
      ctx.moveTo(16, -11);
      ctx.lineTo(-16, 7);
      ctx.stroke();
      // Dark zipped entrance flap opening facing pavement
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.moveTo(-7, 10);
      ctx.lineTo(0, 2);
      ctx.lineTo(7, 10);
      ctx.closePath();
      ctx.fill();
    } else {
      // Weathered pop-up tunnel tent with 3 curved hoop ribs
      ctx.fillStyle = t.tentColor;
      ctx.beginPath();
      ctx.roundRect(-22, -13, 44, 24, 9);
      ctx.fill();
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-10, -13);
      ctx.lineTo(-10, 11);
      ctx.moveTo(0, -13);
      ctx.lineTo(0, 11);
      ctx.moveTo(10, -13);
      ctx.lineTo(10, 11);
      ctx.stroke();
      ctx.fillStyle = '#09090b';
      ctx.fillRect(14, -7, 8, 12);
    }

    // Worn dark backpack beside tent
    if (t.hasBackpack) {
      ctx.fillStyle = '#27272a';
      ctx.beginPath();
      ctx.roundRect(12, 11, 9, 10, 2.5);
      ctx.fill();
      ctx.fillStyle = '#71717a';
      ctx.fillRect(14, 13, 5, 3);
    }

    // Scattered empty lager / energy cans on pavement beside mat
    for (let c = 0; c < t.canCount; c++) {
      ctx.fillStyle = c % 2 === 0 ? '#cbd5e1' : '#dc2626';
      ctx.fillRect(-10 + c * 7, 23 - (c % 2) * 2, 3.2, 2.2);
    }

    ctx.restore();
  }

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
    playerAngle: number
  ): void {
    // 1. Mounted Rental E-Bike
    if (this.ridingEbikeId !== null) {
      this.drawRentalEBike(ctx, playerX, playerY, playerAngle);
    }

    // 1b. Estate Locals Walking Muscular XL Bully / Staffy Dogs on Leads (strictly off-road pavements)
    this.drawDogWalkers(ctx, camX, camY, viewW, viewH, time);

    // 2. High Road Trumpet Busker
    const b = this.busker;
    if (
      b.fleeTimer <= 0 &&
      isInViewportFrustum(b.x, b.y, 70, 70, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)
    ) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-16, -24, 24, 11);
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(-14, -22, 20, 7);
      if (b.robbedTimer <= 0) {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-10, -20, 3, 3);
        ctx.fillRect(-3, -19, 3, 3);
        ctx.fillRect(2, -21, 3, 3);
      }

      const sway = Math.sin(time * 5.2) * 0.14;
      ctx.rotate(b.angle + sway);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(1, 2, 10, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.roundRect(-7, -9, 14, 18, 5);
      ctx.fill();
      ctx.fillStyle = '#8d5524';
      ctx.beginPath();
      ctx.arc(1, 0, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(5, -1.6, 13, 3.2);
      ctx.beginPath();
      ctx.moveTo(16, -2.4);
      ctx.lineTo(22, -5.2);
      ctx.lineTo(22, 5.2);
      ctx.lineTo(16, 2.4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      const noteBob = (time * 22) % 24;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - noteBob / 24);
      ctx.fillStyle = '#fde047';
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.fillText('♪', b.x + 12 + Math.sin(time * 4) * 4, b.y - 14 - noteBob);
      ctx.fillText('♫', b.x - 14 - Math.cos(time * 3) * 4, b.y - 8 - ((noteBob + 12) % 24));
      ctx.restore();

      if (b.chatTimer > 0) {
        drawStreetBubble(ctx, b.x, b.y - 34, b.chatText, '#facc15');
      }
    }

    // 3. Corner Hustlers
    for (let i = 0; i < this.hustlers.length; i++) {
      const h = this.hustlers[i];
      if (h.fleeTimer > 0) continue;
      if (!isInViewportFrustum(h.x, h.y, 70, 70, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-18, -24, 36, 12);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-14, -21, 7, 5);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-4, -21, 7, 5);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(6, -21, 7, 5);
      ctx.rotate(h.angle);
      ctx.fillStyle = h.jacketColor;
      ctx.beginPath();
      ctx.roundRect(-6.5, -9, 13, 18, 4.5);
      ctx.fill();
      ctx.fillStyle = h.skinTone;
      ctx.beginPath();
      ctx.arc(1, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (Math.hypot(h.x - playerX, h.y - playerY) < 280) {
        drawStreetBubble(ctx, h.x, h.y - 34, h.shoutLine, '#fb923c');
      }
    }

    // 4. Corner Fiends ("Nitties") — distinct hunched/jittery posture, ragged hoodie, twitching head & arms
    for (let i = 0; i < this.fiends.length; i++) {
      const f = this.fiends[i];
      if (!isInViewportFrustum(f.x, f.y, 60, 60, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      ctx.save();
      ctx.translate(f.x, f.y);
      const jitterX = f.koTimer > 0 ? 0 : Math.sin(time * 26 + f.id * 1.9) * 1.45;
      const jitterY = f.koTimer > 0 ? 0 : Math.cos(time * 19 + f.id * 2.3) * 0.95;
      const hunchBob = f.koTimer > 0 ? 0 : Math.abs(Math.sin(f.twitchPhase * 1.3)) * 1.2;
      ctx.translate(jitterX, jitterY - hunchBob);
      ctx.rotate(f.angle);

      // Contact shadow
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 2.2, 8.2, 9.0, 0, 0, Math.PI * 2);
      ctx.fill();

      // Shuffling legs
      const step = f.koTimer > 0 ? 0 : Math.sin(f.twitchPhase * 1.8) * 3.2;
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.roundRect(-3 + step, -4.6, 5.2, 3.2, 1.4);
      ctx.roundRect(-3 - step, 1.4, 5.2, 3.2, 1.4);
      ctx.fill();

      // Hunched narrow shoulders & twitching arms tucked forward
      const armTwitch = f.koTimer > 0 ? 0 : Math.sin(time * 18 + f.id) * 1.8;
      ctx.fillStyle = f.jacketColor;
      ctx.beginPath();
      ctx.roundRect(-5.5, -7.8, 11.2, 15.6, 4.5);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(1.5 + armTwitch * 0.5, -8.8, 5.8, 3.0, 1.4);
      ctx.roundRect(1.5 - armTwitch * 0.5, 5.8, 5.8, 3.0, 1.4);
      ctx.fill();

      // Forward-hunched head & pulled-up worn hood
      ctx.fillStyle = '#27272a';
      ctx.beginPath();
      ctx.arc(1.2, 0, 4.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c68642';
      ctx.beginPath();
      ctx.arc(3.0, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (f.koTimer <= 0 && f.chatTimer > 0) {
        drawStreetBubble(ctx, f.x, f.y - 28, f.chatText, '#a8a29e');
      }
    }

    // 5. High Street Pigeon Flocks
    for (let i = 0; i < this.pigeonFlocks.length; i++) {
      const flock = this.pigeonFlocks[i];
      for (let bIdx = 0; bIdx < flock.birds.length; bIdx++) {
        const bird = flock.birds[bIdx];
        if (!isInViewportFrustum(bird.x, bird.y, 35, 35, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
          continue;
        }
        const scale = 1 + bird.altitude * 0.012;
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.ellipse(bird.x + 2, bird.y + 3, 3.2, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.translate(bird.x, bird.y - bird.altitude);
        ctx.scale(scale, scale);
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.ellipse(0, 0, 3.6, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
        if (bird.scattered) {
          const flap = Math.sin(bird.wingPhase) * 4.8;
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-4, flap);
          ctx.lineTo(0, 0);
          ctx.lineTo(4, flap);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 6. Active Day & Night London Urban Foxes (ginger-and-white + chicken box + reflective headlight eyes!)
    if (this.foxBinRaid.active) {
      const r = this.foxBinRaid;
      if (isInViewportFrustum(r.x, r.y, 60, 60, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        ctx.save();
        ctx.translate(r.x, r.y);
        ctx.rotate(r.tipped ? 1.35 : 0);
        ctx.fillStyle = '#14532d';
        ctx.fillRect(-8, -7, 16, 14);
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-8, -7, 16, 14);
        ctx.restore();
        if (r.tipped) {
          drawStreetBubble(ctx, r.x, r.y - 28, '🦊 FOX BIN RAID!', '#fb923c');
        }
      }
    }

    for (let i = 0; i < this.foxes.length; i++) {
      const fox = this.foxes[i];
      if (nightFactor < 0.16 && !fox.boldDaytime && fox.state !== 'raiding_bin') continue;
      if (!isInViewportFrustum(fox.x, fox.y, 44, 44, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      ctx.save();
      ctx.translate(fox.x, fox.y);
      ctx.rotate(fox.angle);
      const digBob = fox.state === 'digging' ? Math.sin(fox.stepPhase) * 2.2 : 0;
      ctx.translate(digBob, 0);
      // Soft ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(0, 2.5, 11, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Bushy ginger tail with crisp white tip
      const tailWag = Math.sin(fox.stepPhase * 0.8) * 1.4;
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.ellipse(-10.5, tailWag, 7, 3.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(-16, tailWag, 2.4, 0, Math.PI * 2);
      ctx.fill();
      // Sleek ginger torso + white chest/belly stripe + dark paws
      ctx.fillStyle = '#c2410c';
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(4.5, 0, 2.8, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Pointed ears & snout
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(6, -3.2);
      ctx.lineTo(13.5, 0);
      ctx.lineTo(6, 3.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#18181b';
      ctx.fillRect(5.2, -4.1, 2.4, 1.8);
      ctx.fillRect(5.2, 2.3, 2.4, 1.8);

      // Stolen takeaway chicken box clamped in jaws!
      if (fox.hasChickenBox) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(11.5, -3.2, 6.5, 6.4);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(12.2, -1.2, 5, 2.2);
      }

      // Bright reflective glowing eyes when car headlights hit them!
      if (fox.eyeGlowTimer > 0 || fox.state === 'headlight_freeze') {
        ctx.fillStyle = '#fef08a';
        ctx.shadowColor = '#bef264';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(9.5, -1.6, 1.7, 0, Math.PI * 2);
        ctx.arc(9.5, 1.6, 1.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      ctx.restore();
    }

    // 7. Chaotic South London Random Events Rendering
    this.drawPavementScrap(ctx, camX, camY, viewW, viewH, time);
    this.drawTrafficWardenEvent(ctx, camX, camY, viewW, viewH, time);
    this.drawMugaCyphers(ctx, camX, camY, viewW, viewH, time);
    this.drawDodgyWhiteVan(ctx, camX, camY, viewW, viewH, playerX, playerY, time);
    this.drawRunawayTrolleys(ctx, camX, camY, viewW, viewH);
    this.drawMegaphonePreacher(ctx, camX, camY, viewW, viewH, time, playerX, playerY);
    this.drawOffLicenceBroomChase(ctx, camX, camY, viewW, viewH);
    this.drawAlleyEBikeHustle(ctx, camX, camY, viewW, viewH, playerX, playerY, time);
    this.drawMetStopAndSearch(ctx, camX, camY, viewW, viewH, time);
    this.drawNightYardCarMeet(ctx, camX, camY, viewW, viewH, time);

    // 8. Rogue High-Speed Mobility Scooter
    if (this.mobilityScooter.active) {
      const ms = this.mobilityScooter;
      if (isInViewportFrustum(ms.x, ms.y, 70, 70, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        ctx.save();
        ctx.translate(ms.x, ms.y);
        ctx.rotate(ms.angle);
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.fillRect(-16, -9, 34, 20);
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.roundRect(-15, -9, 30, 18, 4);
        ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-12, -7, 13, 14);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(12, -6, 6, 12);
        ctx.fillStyle = '#7e22ce';
        ctx.beginPath();
        ctx.roundRect(-8, -7, 11, 14, 4);
        ctx.fill();
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(-2, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        drawStreetBubble(ctx, ms.x, ms.y - 28, 'OUT THE WAY! BINGO STARTS AT 7!', '#f87171');
      }
    }

    // 9. Rare "Stinky Homeless Guy" Encounter (ragged layers + visible animated green stink wave lines!)
    if (this.stinkyGuy.active) {
      const sg = this.stinkyGuy;
      if (isInViewportFrustum(sg.x, sg.y, 88, 88, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        // Animated wavy green stink lines wafting around him
        ctx.save();
        ctx.translate(sg.x, sg.y);
        ctx.fillStyle = 'rgba(132, 204, 22, 0.14)';
        ctx.beginPath();
        ctx.arc(0, 0, 24 + Math.sin(time * 5) * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(132, 204, 22, 0.82)';
        ctx.lineWidth = 1.8;
        for (let w = 0; w < 3; w++) {
          const wx = (w - 1) * 9;
          const rise = ((time * 18 + w * 9) % 18);
          ctx.beginPath();
          ctx.moveTo(wx, -8 - rise * 0.4);
          ctx.quadraticCurveTo(
            wx + Math.sin(time * 8 + w * 2) * 5,
            -16 - rise * 0.6,
            wx - Math.sin(time * 8 + w * 2) * 4,
            -24 - rise * 0.8
          );
          ctx.stroke();
        }
        ctx.restore();

        ctx.save();
        ctx.translate(sg.x, sg.y);
        ctx.rotate(sg.angle);
        if (sg.state === 'ko') ctx.globalAlpha = 0.68;
        const stride = sg.state === 'chasing' ? Math.sin(sg.walkCycle) * 6 : 0;
        // Scuffed boots
        ctx.fillStyle = '#292524';
        ctx.fillRect(-1 + stride, -7.5, 8, 4.2);
        ctx.fillRect(-1 - stride, 3.3, 8, 4.2);
        // Ragged layered overcoat & patchwork sleeves
        ctx.fillStyle = sg.hitFlash > 0 ? '#ffffff' : '#3f6212';
        ctx.beginPath();
        ctx.roundRect(-8.5, -10.5, 17, 21, 5);
        ctx.fill();
        ctx.fillStyle = '#57534e';
        ctx.fillRect(-5, -9, 6, 18);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(-7, -3, 5, 6);
        // Outstretched arms reaching for a hug when chasing
        if (sg.state === 'chasing') {
          ctx.fillStyle = '#3f6212';
          ctx.fillRect(6, -9, 7, 3.5);
          ctx.fillRect(6, 5.5, 7, 3.5);
        }
        // Weathered face + scruffy grey-brown beard + woolly beanie
        ctx.fillStyle = '#b07d56';
        ctx.beginPath();
        ctx.arc(1.5, 0, 5.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#44403c';
        ctx.beginPath();
        ctx.arc(4.2, 0, 3.8, -Math.PI * 0.55, Math.PI * 0.55);
        ctx.fill();
        ctx.fillStyle = '#1c1917';
        ctx.beginPath();
        ctx.arc(-0.5, 0, 4.8, Math.PI * 0.5, Math.PI * 1.5);
        ctx.fill();
        ctx.restore();

        if (sg.state === 'chasing') {
          const pct = Math.max(0, sg.hp / sg.maxHp);
          ctx.fillStyle = 'rgba(0,0,0,0.75)';
          ctx.fillRect(sg.x - 16, sg.y - 26, 32, 4.5);
          ctx.fillStyle = '#84cc16';
          ctx.fillRect(sg.x - 15, sg.y - 25, 30 * pct, 2.5);
        }
        drawStreetBubble(ctx, sg.x, sg.y - 40, sg.chatText, '#84cc16');
      }
    }

    // 9b. Strict Single-Slot Lightweight Ambient Street Encounter
    this.drawLightweightAmbientEvent(ctx, camX, camY, viewW, viewH, time);

    // 9c. Ambient Met Police Chases Against Mopeds & Sur-Rons
    this.drawTwoWheelerPoliceChases(ctx, camX, camY, viewW, viewH, time);

    // 10. London Ambulance Service (LAS) Vehicles & Green-Uniformed Paramedics
    this.drawAmbulances(ctx, camX, camY, viewW, viewH, time);
  }

  private drawTwoWheelerPoliceChases(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number
  ): void {
    for (let i = 0; i < this.twoWheelerChases.length; i++) {
      const ch = this.twoWheelerChases[i];

      // Draw fleeing hooded moped / Sur-Ron rider
      if (isInViewportFrustum(ch.riderX, ch.riderY, 120, 120, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        drawFleeingTwoWheelerRider(
          ctx,
          ch.riderX,
          ch.riderY,
          ch.riderAngle,
          ch.bikeKind,
          ch.bikeColor,
          ch.riderHoodColor,
          ch.riderSkin,
          ch.weavePhase
        );
        if (ch.riderSpeechTimer > 0 && ch.riderSpeech) {
          drawStreetBubble(ctx, ch.riderX, ch.riderY - 34, ch.riderSpeech, '#ef4444');
        }
      }

      // Draw pursuing Met Police patrol car OR Met Police cyclists
      if (ch.pursuerKind === 'patrol_car') {
        if (
          isInViewportFrustum(
            ch.policeCarX,
            ch.policeCarY,
            180,
            180,
            camX,
            camY,
            viewW,
            viewH,
            VIEWPORT_CULL_MARGIN
          )
        ) {
          const lift = computeVehicleLocalRoofLift(
            ch.policeCarX,
            ch.policeCarY,
            ch.policeCarAngle,
            13,
            camX,
            camY
          );
          drawSculptedVehicle25D(ctx, {
            x: ch.policeCarX,
            y: ch.policeCarY,
            angle: ch.policeCarAngle,
            length: 66,
            width: 34,
            bodyColor: '#f8fafc',
            roofColor: '#e2e8f0',
            modelId: 'police',
            policeArchetype: 'panda',
            steerAngle: ch.policeSteerAngle,
            ldx: lift.ldx,
            ldy: lift.ldy,
            lightsOn: true,
            braking: ch.policeCarSpeed < 65,
            sirenPhase: ch.sirenPhase,
            time,
          });
          if (ch.policeSpeechTimer > 0 && ch.policeSpeech) {
            drawStreetBubble(ctx, ch.policeCarX, ch.policeCarY - 40, ch.policeSpeech, '#38bdf8');
          }
        }
      } else {
        for (let c = 0; c < ch.cyclists.length; c++) {
          const cyc = ch.cyclists[c];
          if (isInViewportFrustum(cyc.x, cyc.y, 90, 90, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
            drawMetPoliceCyclist(ctx, cyc.x, cyc.y, cyc.angle, cyc.pedalPhase, ch.sirenPhase, cyc.skinTone, true);
            if (c === 0 && ch.policeSpeechTimer > 0 && ch.policeSpeech) {
              drawStreetBubble(ctx, cyc.x, cyc.y - 34, ch.policeSpeech, '#38bdf8');
            }
          }
        }
      }
    }
  }

  private drawOffLicenceBroomChase(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number
  ): void {
    const bc = this.broomChaseEvent;
    if (!bc.active) return;
    if (!isInViewportFrustum(bc.keeperX, bc.keeperY, 120, 90, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
      return;
    }

    // Fleeing corner fiend
    ctx.save();
    ctx.translate(bc.fiendX, bc.fiendY);
    ctx.rotate(bc.angle);
    ctx.fillStyle = '#3f3f46';
    ctx.beginPath();
    ctx.roundRect(-6, -8, 12, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#c68642';
    ctx.beginPath();
    ctx.arc(1, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Angry shopkeeper waving a wooden broom
    const swing = Math.sin(bc.swingPhase) * 0.55;
    ctx.save();
    ctx.translate(bc.keeperX, bc.keeperY);
    ctx.rotate(bc.angle);
    ctx.fillStyle = '#1e40af';
    ctx.beginPath();
    ctx.roundRect(-6.5, -8.5, 13, 17, 4);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-3, -7, 6, 14); // shop apron
    ctx.fillStyle = '#b07d56';
    ctx.beginPath();
    ctx.arc(1, 0, 4.8, 0, Math.PI * 2);
    ctx.fill();
    // Wooden broom handle + bristle head
    ctx.rotate(swing);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(4, 3);
    ctx.lineTo(22, 3);
    ctx.stroke();
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(20, -2, 5, 10);
    ctx.restore();

    drawStreetBubble(
      ctx,
      bc.keeperX,
      bc.keeperY - 30,
      "Get out my shop and don't come back!",
      '#f97316'
    );
  }

  private drawAlleyEBikeHustle(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    playerX: number,
    playerY: number,
    time: number
  ): void {
    const eh = this.alleyEBikeHustle;
    if (!eh.active || eh.soldToPlayer) return;
    if (!isInViewportFrustum(eh.x, eh.y, 110, 90, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
      return;
    }

    // Pulsing emerald underpass glow ring
    const pulse = 0.65 + 0.35 * Math.sin(time * 5);
    ctx.save();
    ctx.strokeStyle = `rgba(52, 211, 153, ${0.45 + 0.35 * pulse})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(eh.x, eh.y, 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Matte-black Sur-Ron / tuned e-bike
    ctx.save();
    ctx.translate(eh.x, eh.y);
    ctx.rotate(eh.angle);
    ctx.fillStyle = '#09090b';
    ctx.fillRect(-15, -3.2, 9, 6.4);
    ctx.fillRect(6, -3.2, 9, 6.4);
    ctx.strokeStyle = eh.isSurron ? '#22d3ee' : '#4ade80';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(7, -8);
    ctx.lineTo(7, 8);
    ctx.stroke();
    ctx.restore();

    // Hooded alley seller
    ctx.save();
    ctx.translate(eh.sellerX, eh.sellerY);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-6.5, -8.5, 13, 17, 4.5);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (Math.hypot(eh.x - playerX, eh.y - playerY) < 340) {
      drawStreetBubble(
        ctx,
        eh.x,
        eh.y - 32,
        eh.isSurron ? '⚡ STOLEN SUR-RON · £120 CASH [E]' : '⚡ TUNED E-BIKE · £120 CASH [E]',
        '#34d399'
      );
    }
  }

  private drawMetStopAndSearch(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number
  ): void {
    const ss = this.stopAndSearchEvent;
    if (!ss.active) return;
    if (!isInViewportFrustum(ss.x, ss.y, 130, 110, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
      return;
    }

    // Real pre-baked Met Police Panda Cruiser with flashing blue strobes
    const lift = computeVehicleLocalRoofLift(ss.x, ss.y, camX, camY, ss.carAngle, 12);
    drawSculptedVehicle25D(ctx, {
      x: ss.x,
      y: ss.y,
      angle: ss.carAngle,
      length: 66,
      width: 34,
      bodyColor: '#f8fafc',
      roofColor: '#e2e8f0',
      accentColor: '#2563eb',
      modelId: 'police',
      policeArchetype: 'panda',
      ldx: lift.ldx,
      ldy: lift.ldy,
      lightsOn: true,
      hazardsOn: true,
      hitFlash: (ss.hitFlashTimer ?? 0) > 0,
      wrecked: (ss.hp ?? 140) <= 0,
      smashDamage: ss.smashDamage,
      sirenPhase: time * 9,
      hideBeam: true,
      time,
    });

    // Two articulated hi-vis Met Officers
    const officers: Array<[number, number]> = [
      [ss.officer1X, ss.officer1Y],
      [ss.officer2X, ss.officer2Y],
    ];
    for (let i = 0; i < officers.length; i++) {
      const [ox, oy] = officers[i];
      const ang = Math.atan2(ss.pedY - oy, ss.pedX - ox);
      drawArticulatedEventPerson(ctx, {
        x: ox,
        y: oy,
        angle: ang,
        jacketColor: '#0f172a',
        pantsColor: '#0f172a',
        skinTone: i === 0 ? '#e0ac69' : '#8d5524',
        phase: time * 2 + i,
        hiVisVest: true,
        policeCap: true,
      });
    }

    // Questioned pedestrian
    drawArticulatedEventPerson(ctx, {
      x: ss.pedX,
      y: ss.pedY,
      angle: Math.atan2(ss.officer1Y - ss.pedY, ss.officer1X - ss.pedX),
      jacketColor: '#1e293b',
      pantsColor: '#111827',
      skinTone: '#8d5524',
      phase: time * 1.5,
      hatColor: '#09090b',
    });

    if ((ss.alarmTimer ?? 0) > 0) {
      drawStreetBubble(ctx, ss.officer1X, ss.officer1Y - 28, 'OI! YOU JUST RAMMED A POLICE VEHICLE!!', '#ef4444');
    } else {
      const copTurn = Math.floor(ss.dialoguePhase / 2.8) % 2 === 0;
      if (copTurn) {
        drawStreetBubble(ctx, ss.officer1X, ss.officer1Y - 28, 'Section 1 stop & search — empty pockets.', '#38bdf8');
      } else {
        drawStreetBubble(ctx, ss.pedX, ss.pedY - 28, "Allow it officer, I'm just heading yard!", '#e2e8f0');
      }
    }
  }

  private drawNightYardCarMeet(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number
  ): void {
    const cm = this.nightYardCarMeet;
    if (!cm.active) return;
    if (!isInViewportFrustum(cm.x, cm.y, 190, 170, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
      return;
    }

    const meetModels: VehicleModelId[] = ['gti', 'a45', 'rs3', 'm4'];
    for (let i = 0; i < cm.cars.length; i++) {
      const car = cm.cars[i];
      const revShake = Math.sin(car.revPhase * 3.5) * 0.7;
      const cx = cm.x + car.ox + revShake;
      const cy = cm.y + car.oy;

      // Pulsing neon underglow halo underneath the real tuned car
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(car.angle);
      const glowPulse = 0.28 + 0.18 * Math.sin(time * 5 + i * 1.3);
      ctx.shadowColor = car.underglowColor;
      ctx.shadowBlur = 16;
      ctx.fillStyle = car.underglowColor;
      ctx.globalAlpha = glowPulse;
      ctx.beginPath();
      ctx.roundRect(-34, -18, 68, 36, 9);
      ctx.fill();
      ctx.restore();

      const lift = computeVehicleLocalRoofLift(cx, cy, camX, camY, car.angle, 12);
      drawSculptedVehicle25D(ctx, {
        x: cx,
        y: cy,
        angle: car.angle,
        length: 66,
        width: 34,
        bodyColor: car.bodyColor,
        roofColor: '#0f172a',
        modelId: meetModels[i % meetModels.length],
        ldx: lift.ldx,
        ldy: lift.ldy,
        lightsOn: true,
        hazardsOn: i % 2 === 0 || (car.hp ?? 120) < (car.maxHp ?? 120),
        hitFlash: (car.hitFlashTimer ?? 0) > 0,
        wrecked: (car.hp ?? 120) <= 0,
        smashDamage: car.smashDamage,
        hideBeam: true,
        time,
      });
    }

    for (let i = 0; i < cm.spectators.length; i++) {
      const sp = cm.spectators[i];
      drawArticulatedEventPerson(ctx, {
        x: cm.x + sp.ox,
        y: cm.y + sp.oy,
        angle: sp.angle,
        jacketColor: sp.jacketColor,
        pantsColor: '#111827',
        skinTone: sp.skinTone,
        phase: time * 4 + i * 1.1,
        hatColor: i % 2 === 0 ? '#0f172a' : undefined,
        holdingPhone: i === 0,
      });
    }

    drawStreetBubble(
      ctx,
      cm.x,
      cm.y - 84,
      (cm.alarmTimer ?? 0) > 0
        ? 'OI!! YOU JUST SMASHED THE CAR MEET!!'
        : '🔥 IRONWORKS NIGHT YARD CAR MEET · REVVING!',
      (cm.alarmTimer ?? 0) > 0 ? '#ef4444' : '#c084fc'
    );
  }

  private drawPavementScrap(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number
  ): void {
    const sc = this.pavementScrap;
    if (!sc.active) return;
    if (!isInViewportFrustum(sc.x, sc.y, 120, 120, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
      return;
    }

    // 3 cheering/filming bystanders with glowing smartphones
    for (let i = 0; i < sc.spectators.length; i++) {
      const sp = sc.spectators[i];
      const hop = Math.abs(Math.sin(sp.hopPhase)) * 2.5;
      ctx.save();
      ctx.translate(sp.x, sp.y - hop);
      ctx.rotate(sp.angle);
      ctx.fillStyle = sp.jacketColor;
      ctx.beginPath();
      ctx.roundRect(-6, -8, 12, 16, 4);
      ctx.fill();
      ctx.fillStyle = '#b07d56';
      ctx.beginPath();
      ctx.arc(1, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      // Glowing smartphone held up recording!
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(6, -2.5, 4, 5);
      ctx.restore();
    }

    // 2 fighters throwing hooks
    for (let i = 0; i < 2; i++) {
      const f = sc.fighters[i];
      const swing = !f.ko && f.punchTimer < 0.25 ? 6 : 0;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.angle);
      if (f.ko) ctx.globalAlpha = 0.65;
      ctx.fillStyle = f.hitFlash > 0 ? '#ffffff' : f.jacketColor;
      ctx.beginPath();
      ctx.roundRect(-7, -9, 14, 18, 4.5);
      ctx.fill();
      ctx.fillStyle = f.skinTone;
      ctx.beginPath();
      ctx.arc(1.5, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      if (!f.ko) {
        ctx.fillStyle = f.skinTone;
        ctx.beginPath();
        ctx.arc(7 + swing, i === 0 ? 4 : -4, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const cap = sc.spectators[Math.floor(time * 0.7) % sc.spectators.length].caption;
    drawStreetBubble(ctx, sc.x, sc.y - 44, `📱 ${cap}`, '#facc15');
  }

  private drawTrafficWardenEvent(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number
  ): void {
    const tw = this.trafficWardenEvent;
    if (!tw.active) return;
    if (!isInViewportFrustum(tw.x, tw.y, 120, 100, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
      return;
    }

    // Real sculpted hatchback parked on double yellows
    const lift = computeVehicleLocalRoofLift(tw.x, tw.y, camX, camY, tw.carAngle, 12);
    drawSculptedVehicle25D(ctx, {
      x: tw.x,
      y: tw.y,
      angle: tw.carAngle,
      length: 62,
      width: 33,
      bodyColor: tw.carColor,
      roofColor: '#1e293b',
      modelId: 'fiesta_st',
      ldx: lift.ldx,
      ldy: lift.ldy,
      lightsOn: false,
      hazardsOn: true,
      hitFlash: (tw.hitFlashTimer ?? 0) > 0,
      wrecked: (tw.hp ?? 105) <= 0,
      smashDamage: tw.smashDamage,
      hideBeam: true,
      time,
    });

    // Bright yellow PCN parking ticket tucked cleanly onto windscreen
    if (tw.ticketSlapped) {
      ctx.save();
      ctx.translate(tw.x, tw.y);
      ctx.rotate(tw.carAngle);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(9, -3.5, 5.5, 6.5);
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(9, -3.5, 5.5, 6.5);
      ctx.restore();
    }

    // Articulated Hi-Vis Traffic Warden
    drawArticulatedEventPerson(ctx, {
      x: tw.wardenX,
      y: tw.wardenY,
      angle: Math.atan2(tw.driverY - tw.wardenY, tw.driverX - tw.wardenX),
      jacketColor: '#0f172a',
      pantsColor: '#1e293b',
      skinTone: '#d4a373',
      phase: time * 3,
      hiVisVest: true,
      hatColor: '#0f172a',
    });

    // Articulated furious driver shouting
    drawArticulatedEventPerson(ctx, {
      x: tw.driverX,
      y: tw.driverY,
      angle: Math.atan2(tw.wardenY - tw.driverY, tw.wardenX - tw.driverX),
      jacketColor: '#dc2626',
      pantsColor: '#1e293b',
      skinTone: '#d4a373',
      phase: time * 6,
    });

    if ((tw.alarmTimer ?? 0) > 0) {
      drawStreetBubble(ctx, tw.driverX, tw.driverY - 28, 'OI! MY MOTOR!! ARE YOU BLIND?!', '#ef4444');
    } else {
      const driverTurn = Math.floor(tw.dialoguePhase / 2.6) % 2 === 0;
      if (driverTurn) {
        drawStreetBubble(
          ctx,
          tw.driverX,
          tw.driverY - 28,
          'I was in the off-licence for ten seconds mate!',
          '#f87171'
        );
      } else {
        drawStreetBubble(ctx, tw.wardenX, tw.wardenY - 28, 'Yellow lines mate — ticket printed!', '#bef264');
      }
    }
  }

  private drawMugaCyphers(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number
  ): void {
    for (let i = 0; i < this.mugaCyphers.length; i++) {
      const cy = this.mugaCyphers[i];
      if (!isInViewportFrustum(cy.x, cy.y, 90, 90, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }

      for (let m = 0; m < cy.members.length; m++) {
        const mem = cy.members[m];
        const nod = Math.sin(mem.nodPhase) * 2.2;
        ctx.save();
        ctx.translate(cy.x + mem.ox, cy.y + mem.oy);
        ctx.rotate(mem.angle);
        ctx.fillStyle = mem.jacketColor;
        ctx.beginPath();
        ctx.roundRect(-6, -8, 12, 16, 4);
        ctx.fill();
        ctx.fillStyle = mem.skinTone;
        ctx.beginPath();
        ctx.arc(1.5 + nod, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const bar = CYPHER_BARS[cy.barIndex];
      const pulse = Math.sin(time * 8) > 0 ? '🎤 ' : '🔥 ';
      drawStreetBubble(ctx, cy.x, cy.y - 34, `${pulse}${bar}`, '#38bdf8');
    }
  }

  private drawDodgyWhiteVan(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    playerX: number,
    playerY: number,
    time: number
  ): void {
    const dv = this.dodgyVan;
    if (!dv.active) return;
    if (!isInViewportFrustum(dv.x, dv.y, 130, 100, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
      return;
    }

    // Real sculpted White Ford Transit Van
    const lift = computeVehicleLocalRoofLift(dv.x, dv.y, camX, camY, dv.angle, 14);
    drawSculptedVehicle25D(ctx, {
      x: dv.x,
      y: dv.y,
      angle: dv.angle,
      length: 78,
      width: 38,
      bodyColor: '#f1f5f9',
      roofColor: '#cbd5e1',
      accentColor: '#334155',
      modelId: 'transit_sport',
      ldx: lift.ldx,
      ldy: lift.ldy,
      lightsOn: false,
      hazardsOn: true,
      hitFlash: (dv.hitFlashTimer ?? 0) > 0,
      wrecked: (dv.hp ?? 155) <= 0,
      smashDamage: dv.smashDamage,
      hideBeam: true,
      time,
    });

    // Stacked cardboard 4K TV boxes right beside the open side sliding door
    ctx.save();
    ctx.translate(dv.x, dv.y);
    ctx.rotate(dv.angle);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-13, 18, 11, 7);
    ctx.fillRect(0, 18, 11, 7);
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 1;
    ctx.strokeRect(-13, 18, 11, 7);
    ctx.strokeRect(0, 18, 11, 7);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-11, 20, 6, 3);
    ctx.fillRect(2, 20, 6, 3);
    ctx.restore();

    // Articulated shady van trader waving
    drawArticulatedEventPerson(ctx, {
      x: dv.traderX,
      y: dv.traderY,
      angle: Math.atan2(playerY - dv.traderY, playerX - dv.traderX),
      jacketColor: '#18181b',
      pantsColor: '#1e293b',
      skinTone: '#d4a373',
      phase: time * 4.5,
      hatColor: '#27272a',
    });

    if ((dv.alarmTimer ?? 0) > 0) {
      drawStreetBubble(ctx, dv.x, dv.y - 34, 'OI! MY TELLIES!! WATCH THE VAN!!', '#ef4444');
    } else if (!dv.soldToPlayer && Math.hypot(dv.x - playerX, dv.y - playerY) < 340) {
      drawStreetBubble(
        ctx,
        dv.x,
        dv.y - 34,
        'Psst! Brand new 4K TVs, £80 quick sale!',
        '#facc15'
      );
    }
  }

  private drawRunawayTrolleys(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number
  ): void {
    for (let i = 0; i < this.runawayTrolleys.length; i++) {
      const tr = this.runawayTrolleys[i];
      if (!isInViewportFrustum(tr.x, tr.y, 40, 40, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      ctx.save();
      ctx.translate(tr.x, tr.y);
      ctx.rotate(tr.angle);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(-9, -5, 20, 13);
      ctx.fillStyle = 'rgba(203, 213, 225, 0.35)';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-9, -6, 18, 12);
      ctx.strokeRect(-9, -6, 18, 12);
      ctx.fillStyle = '#f97316'; // Sainsburies orange handle!
      ctx.fillRect(-10.5, -6, 2.5, 12);
      ctx.restore();
    }
  }

  private drawMegaphonePreacher(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number,
    playerX: number,
    playerY: number
  ): void {
    const pr = this.streetPreacher;
    if (pr.fleeTimer > 0) return;
    if (!isInViewportFrustum(pr.x, pr.y, 110, 90, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
      return;
    }

    // Expanding yellow megaphone soundwave rings
    const wave = (time * 28) % 28;
    ctx.save();
    ctx.strokeStyle = `rgba(250, 204, 21, ${(1 - wave / 28) * 0.7})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(pr.x, pr.y - 12, 8 + wave, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.stroke();
    ctx.restore();

    // Preacher + red/white megaphone
    ctx.save();
    ctx.translate(pr.x, pr.y);
    ctx.rotate(pr.angle);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-7, -9, 14, 18, 4.5);
    ctx.fill();
    ctx.fillStyle = '#6f4222';
    ctx.beginPath();
    ctx.arc(1, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    // Megaphone cone
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(6, -1.5);
    ctx.lineTo(15, -5);
    ctx.lineTo(15, 5);
    ctx.lineTo(6, 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    // Complaining passerby nearby
    ctx.save();
    ctx.translate(pr.complainerX, pr.complainerY);
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(-6, -8, 12, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#d4a373';
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (Math.hypot(pr.x - playerX, pr.y - playerY) < 340) {
      drawStreetBubble(ctx, pr.x, pr.y - 34, `📢 ${PREACHER_LINES[pr.lineIndex]}`, '#facc15');
      if (Math.floor(time * 0.5) % 2 === 1) {
        drawStreetBubble(ctx, pr.complainerX, pr.complainerY - 26, pr.complainerLine, '#94a3b8');
      }
    }
  }

  private drawRentalEBike(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(-13, -4, 26, 9);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-13, -2.6, 8, 5.2);
    ctx.fillRect(5, -2.6, 8, 5.2);
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.lineTo(9, 0);
    ctx.stroke();
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(6, -7);
    ctx.lineTo(6, 7);
    ctx.stroke();
    ctx.fillStyle = '#86efac';
    ctx.fillRect(8, -4.5, 4.5, 9);
    ctx.restore();
  }

  private drawAmbulances(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number
  ): void {
    for (let i = 0; i < this.ambulances.length; i++) {
      const a = this.ambulances[i];
      if (
        !isInViewportFrustum(
          a.x,
          a.y,
          120,
          120,
          camX,
          camY,
          viewW,
          viewH,
          VIEWPORT_CULL_MARGIN
        )
      ) {
        continue;
      }

      if (a.state === 'attending' || a.state === 'loading') {
        const sx =
          a.state === 'attending'
            ? a.targetX
            : (a.paramedics[0].x + a.paramedics[1].x) * 0.5;
        const sy =
          a.state === 'attending'
            ? a.targetY
            : (a.paramedics[0].y + a.paramedics[1].y) * 0.5;
        const sAng = a.paramedics[0].angle;

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(sAng);
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-13, -5.5, 26, 11);
        ctx.strokeRect(-13, -5.5, 26, 11);
        ctx.fillStyle = a.victimJacket;
        ctx.fillRect(-9, -4, 15, 8);
        ctx.fillStyle = a.victimSkin;
        ctx.beginPath();
        ctx.arc(8, 0, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        for (let p = 0; p < 2; p++) {
          const m = a.paramedics[p];
          ctx.save();
          ctx.translate(m.x, m.y);
          ctx.rotate(m.angle);
          ctx.fillStyle = '#15803d';
          ctx.beginPath();
          ctx.roundRect(-6, -8, 12, 16, 4);
          ctx.fill();
          ctx.fillStyle = '#bef264';
          ctx.fillRect(-3, -7.5, 2.5, 15);
          ctx.fillStyle = '#d4a373';
          ctx.beginPath();
          ctx.arc(1.5, 0, 4.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.angle);

      const cabDoorL = a.leftDoorOpen ?? 0;
      const cabDoorR = a.rightDoorOpen ?? 0;
      const rearDoorL = a.rearLeftDoorOpen ?? 0;
      const rearDoorR = a.rearRightDoorOpen ?? 0;
      const strobeA = Math.floor(time * 14 + a.id) % 2 === 0;
      const strobeB = !strobeA;

      // 1. Deep 2.5D ground contact shadow beneath wide boxy rear module + front cab
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.beginPath();
      ctx.roundRect(-49, -24, 68, 52, 3);
      ctx.roundRect(16, -20, 34, 44, 5);
      ctx.fill();

      // 2. Heavy tyres tucked cleanly at cab front & wide box rear axle
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(22, -22, 13, 4.5);
      ctx.fillRect(22, 17.5, 13, 4.5);
      ctx.fillRect(-33, -25.5, 15, 4);
      ctx.fillRect(-33, 21.5, 15, 4);

      // 3. Rear steel loading step bumper
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-51.5, -18, 4.5, 36);
      ctx.strokeRect(-51.5, -18, 4.5, 36);

      // 4. NARROWER FORWARD CAB (High-vis yellow + vivid high-vis orange nose & bonnet)
      ctx.fillStyle = a.hitFlashTimer > 0 ? '#ffffff' : '#f97316';
      ctx.beginPath();
      ctx.roundRect(16, -19.5, 32, 39, [2, 6, 6, 2]);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Fluorescent yellow bonnet accent & side doors on cab
      ctx.fillStyle = '#facc15';
      ctx.fillRect(17, -18, 22, 36);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(36, -16, 11, 32);

      // Dynamic hinged ambulance cab front doors (smooth 0.25s pivot around front hinge)
      for (const [side, openFrac] of [
        [-1, cabDoorL],
        [1, cabDoorR],
      ] as Array<[-1 | 1, number]>) {
        if (openFrac > 0.02) {
          ctx.save();
          ctx.translate(33, side * 18.5);
          ctx.rotate(side * openFrac * DOOR_MAX_OPEN_RAD);
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.roundRect(-15, -2.2, 15, 4.4, 1.2);
          ctx.fill();
          ctx.fillStyle = '#111827';
          ctx.fillRect(-13.5, side > 0 ? -1.8 : 0.4, 12, 1.4);
          ctx.fillStyle = 'rgba(125, 211, 252, 0.45)';
          ctx.fillRect(-12, side > 0 ? -1.1 : 0.2, 9, 1.0);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.0;
          ctx.strokeRect(-15, -2.2, 15, 4.4);
          ctx.restore();
        }
      }

      // Cab wing mirrors sticking cleanly out
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(28, -23.5, 4, 4.5);
      ctx.fillRect(28, 19, 4, 4.5);

      // Wraparound dark tinted cab windshield + specular sky glare
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(24, -15.5, 12.5, 31, 2.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(186, 230, 253, 0.36)';
      ctx.fillRect(26, -13.5, 4.5, 27);

      // 5. WIDE, SQUARE-BACKED BRITISH BOX-BODY REAR PATIENT MODULE (distinctly wider & boxier!)
      ctx.fillStyle = a.hitFlashTimer > 0 ? '#ffffff' : '#facc15';
      ctx.beginPath();
      ctx.roundRect(-48, -24, 66, 48, 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();

      // High-vis orange framing trim bands along upper/lower edges of the wide square box
      ctx.fillStyle = '#f97316';
      ctx.fillRect(-47, -23, 64, 5.5);
      ctx.fillRect(-47, 17.5, 64, 5.5);

      // Authentic UK GREEN-AND-YELLOW BATTENBURG checkerboard side markings on both flanks!
      for (let bx = -41; bx < 14; bx += 9) {
        const even = Math.floor((bx + 48) / 9) % 2 === 0;
        ctx.fillStyle = even ? '#16a34a' : '#fef08a';
        ctx.fillRect(bx, -23.2, 8.4, 3.6);
        ctx.fillRect(bx, 19.6, 8.4, 3.6);
        ctx.fillStyle = even ? '#fef08a' : '#16a34a';
        ctx.fillRect(bx, -19.6, 8.4, 2.6);
        ctx.fillRect(bx, 17.0, 8.4, 2.6);
      }

      // 6. HIGH-VIS ORANGE-AND-RED REAR CHEVRON DOORS (smooth 0.25s hinged swing!)
      if (rearDoorL > 0.02 || rearDoorR > 0.02) {
        // Interior illuminated patient bay floor visible when rear doors swing open!
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-48, -17, 12, 34);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(-47, -12, 10, 24);
        // Twin open rear chevron doors swinging smoothly outward
        for (const [side, openFrac] of [
          [-1, rearDoorL],
          [1, rearDoorR],
        ] as Array<[-1 | 1, number]>) {
          ctx.save();
          ctx.translate(-48, side * 21);
          ctx.rotate(side * (-1.15 * openFrac));
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(-2, side < 0 ? 0 : -21, 4.5, 21);
          ctx.fillStyle = '#f97316';
          ctx.fillRect(-2, side < 0 ? 4 : -17, 4.5, 5);
          ctx.fillRect(-2, side < 0 ? 12 : -9, 4.5, 5);
          ctx.restore();
        }
      } else {
        // Closed twin square rear doors with bold high-vis orange & red diagonal chevrons
        ctx.save();
        ctx.beginPath();
        ctx.rect(-48, -22, 7.5, 44);
        ctx.clip();
        ctx.fillStyle = '#f97316';
        ctx.fillRect(-48, -22, 7.5, 44);
        ctx.fillStyle = '#dc2626';
        for (let cy = -24; cy < 26; cy += 7) {
          ctx.beginPath();
          ctx.moveTo(-48, cy);
          ctx.lineTo(-40.5, cy + 3.5);
          ctx.lineTo(-40.5, cy + 6.8);
          ctx.lineTo(-48, cy + 3.3);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        // Twin rear door center seam & handles
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-48, 0);
        ctx.lineTo(-40.5, 0);
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-47.2, -4.5, 2, 2.6);
        ctx.fillRect(-47.2, 2.0, 2, 2.6);
      }

      // 7. 2.5D BOX MODULE ROOF DECK (High-vis yellow + vivid orange side channels + ventilation pods)
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-39, -15.5, 54, 31);
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(-39, -15.5, 54, 31);

      // Bold high-vis orange centerline stripe on roof
      ctx.fillStyle = '#f97316';
      ctx.fillRect(-38, -14.5, 52, 4.5);
      ctx.fillRect(-38, 10, 52, 4.5);

      // Twin raised roof ventilation / AC extractor pods
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-29, -8.5, 13, 17, 2.5);
      ctx.roundRect(1, -7.5, 10, 15, 2);
      ctx.fill();
      ctx.stroke();
      // Louvered vent grilles inside roof pods
      ctx.fillStyle = '#334155';
      for (let vy = -5.5; vy <= 5.5; vy += 3.6) {
        ctx.fillRect(-26.5, vy, 8, 1.4);
      }
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(3.2, -4.5, 5.5, 9);

      // Crisp green NHS cross + AMBULANCE roof stencil
      ctx.fillStyle = '#15803d';
      ctx.fillRect(-12, -2.5, 10, 5);
      ctx.fillRect(-9.5, -5, 5, 10);
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 6.5px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('AMBULANCE', -12, -12.1);
      ctx.fillText('NHS · UK', -12, 12.2);

      // 8. BRIGHT FLASHING BLUE LED STROBES FRONT AND BACK + LUMINOUS HALO GLOWS
      // Front cab aero lightbar
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(17.5, -16, 5.5, 32);
      ctx.fillStyle = strobeA ? '#38bdf8' : '#1d4ed8';
      ctx.fillRect(18, -15, 4.5, 13);
      ctx.fillStyle = strobeB ? '#38bdf8' : '#1d4ed8';
      ctx.fillRect(18, 2, 4.5, 13);

      // Front grille blue LED wig-wags + bright white LED headlights
      ctx.fillStyle = strobeB ? '#60a5fa' : '#1e3a8a';
      ctx.fillRect(46.2, -6.5, 2.5, 4.5);
      ctx.fillStyle = strobeA ? '#60a5fa' : '#1e3a8a';
      ctx.fillRect(46.2, 2, 2.5, 4.5);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(46.5, -16.5, 2.8, 6.5);
      ctx.fillRect(46.5, 10, 2.8, 6.5);

      // Rear square box roof-corner blue LED strobes
      ctx.fillStyle = strobeB ? '#38bdf8' : '#1d4ed8';
      ctx.fillRect(-45.5, -22.5, 5.5, 6);
      ctx.fillStyle = strobeA ? '#38bdf8' : '#1d4ed8';
      ctx.fillRect(-45.5, 16.5, 5.5, 6);

      // Luminous front & rear flashing blue strobe glow halos!
      ctx.fillStyle = strobeA ? 'rgba(56, 189, 248, 0.42)' : 'rgba(37, 99, 235, 0.34)';
      ctx.beginPath();
      ctx.arc(20, strobeA ? -11 : 11, 27, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = strobeB ? 'rgba(56, 189, 248, 0.38)' : 'rgba(37, 99, 235, 0.30)';
      ctx.beginPath();
      ctx.arc(-43, strobeB ? -18 : 18, 23, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  // ============================================================================
  // LIGHTWEIGHT AMBIENT STREET ENCOUNTERS (STRICT <= 1 ACTIVE WITHIN 1,100px,
  // 2–4 ENTITIES MAX, IMMEDIATE DESPAWN > 1,400px AWAY FOR 60FPS MOBILE)
  // ============================================================================

  public setForcedFakeBoxOutcomeForTest(outcome: 'buff' | 'scam_flee' | null): void {
    this.forcedFakeBoxOutcome = outcome;
  }

  private findClearPavementSpot(rawX: number, rawY: number, map: MapData): { x: number; y: number } {
    const pad = 28;
    const isClear = (x: number, y: number): boolean => {
      if (x < 240 || y < 240 || x > map.worldSize - 240 || y > map.worldSize - 240) return false;
      for (let i = 0; i < map.buildings.length; i++) {
        const b = map.buildings[i];
        if (x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad) {
          return false;
        }
      }
      return true;
    };
    if (isClear(rawX, rawY)) return { x: rawX, y: rawY };
    const offsets = [
      [0, -90],
      [0, 90],
      [90, 0],
      [-90, 0],
      [140, -110],
      [-140, 110],
      [0, -180],
      [0, 180],
    ];
    for (let i = 0; i < offsets.length; i++) {
      const cx = rawX + offsets[i][0];
      const cy = rawY + offsets[i][1];
      if (isClear(cx, cy)) return { x: cx, y: cy };
    }
    return { x: rawX, y: rawY };
  }

  public spawnAmbientEventNear(
    kind: AmbientEventKind,
    px: number,
    py: number,
    map: MapData
  ): LightweightAmbientEvent {
    const dir = (this.ambientEventRotation % 2 === 0 ? 1 : -1);
    const desiredDist = 360 + (this.ambientEventRotation % 4) * 110; // 360..690px (always <= 1,100px)
    const rawX = Math.max(260, Math.min(map.worldSize - 260, px + dir * desiredDist));
    const rawY = Math.max(260, Math.min(map.worldSize - 260, py + (dir > 0 ? 75 : -75)));
    const spot = this.findClearPavementSpot(rawX, rawY, map);

    // Guarantee spawn position strictly within 1,100px of Devon
    let sx = spot.x;
    let sy = spot.y;
    const dist = Math.hypot(sx - px, sy - py);
    if (dist > AMBIENT_EVENT_SPAWN_MAX_DIST - 40) {
      const ang = Math.atan2(sy - py, sx - px);
      sx = px + Math.cos(ang) * 520;
      sy = py + Math.sin(ang) * 520;
    }
    if (
      kind === 'tent_enforcement_arg' ||
      kind === 'phone_snatch' ||
      kind === 'estate_balcony_row' ||
      kind === 'back_alley_trainer_deal'
    ) {
      const offRoad = snapSleeperToPavement(sx, sy, map, 22);
      sx = offRoad.x;
      sy = offRoad.y;
    }

    const ev: LightweightAmbientEvent = {
      kind,
      x: sx,
      y: sy,
      angle: 0,
      age: 0,
      maxDuration: 42,
      resolved: false,
      entities: [],
    };

    switch (kind) {
      case 'drill_video_shoot': {
        // 3 youths in puffers dancing in front of a parked white sedan + 1 cameraman on phone (4 entities max)
        ev.entities = [
          {
            id: 'drill_1',
            role: 'dancer',
            x: sx - 24,
            y: sy + 24,
            vx: 0,
            vy: 0,
            angle: Math.PI * 0.5,
            hp: 50,
            ko: false,
            jacketColor: '#111827',
            skinTone: '#5c3317',
            animPhase: 0,
          },
          {
            id: 'drill_2',
            role: 'dancer',
            x: sx,
            y: sy + 26,
            vx: 0,
            vy: 0,
            angle: Math.PI * 0.5,
            hp: 50,
            ko: false,
            jacketColor: '#1f2937',
            skinTone: '#7c4724',
            animPhase: 1.6,
          },
          {
            id: 'drill_3',
            role: 'dancer',
            x: sx + 24,
            y: sy + 24,
            vx: 0,
            vy: 0,
            angle: Math.PI * 0.5,
            hp: 50,
            ko: false,
            jacketColor: '#0f172a',
            skinTone: '#4a2511',
            animPhase: 3.1,
          },
          {
            id: 'drill_cam',
            role: 'cameraman',
            x: sx,
            y: sy + 64,
            vx: 0,
            vy: 0,
            angle: -Math.PI * 0.5,
            hp: 50,
            ko: false,
            jacketColor: '#334155',
            skinTone: '#8d5524',
            animPhase: 0.7,
          },
        ];
        ev.scattered = false;
        break;
      }

      case 'fake_sealed_box': {
        // High Street hustler + 1 curious passerby (2 entities)
        ev.dealOutcome = 'pending';
        ev.entities = [
          {
            id: 'fake_box_hustler',
            role: 'hustler',
            x: sx,
            y: sy,
            vx: 0,
            vy: 0,
            angle: Math.atan2(py - sy, px - sx),
            hp: 55,
            ko: false,
            jacketColor: '#1e293b',
            skinTone: '#6f4222',
            animPhase: 0,
          },
          {
            id: 'fake_box_lookout',
            role: 'lookout',
            x: sx + 28,
            y: sy - 10,
            vx: 0,
            vy: 0,
            angle: Math.PI,
            hp: 45,
            ko: false,
            jacketColor: '#374151',
            skinTone: '#8d5524',
            animPhase: 1.1,
          },
        ];
        break;
      }

      case 'dog_chase': {
        // Owner jogging after a bulldog chasing a panicked corner fiend (3 entities)
        ev.entities = [
          {
            id: 'dog_fiend',
            role: 'fiend',
            x: sx + 56,
            y: sy,
            vx: 118,
            vy: 0,
            angle: 0,
            hp: 40,
            ko: false,
            jacketColor: '#52525b',
            skinTone: '#c68642',
            animPhase: 0,
          },
          {
            id: 'dog_bulldog',
            role: 'bulldog',
            x: sx + 18,
            y: sy + 4,
            vx: 118,
            vy: 0,
            angle: 0,
            hp: 40,
            ko: false,
            jacketColor: '#a16207',
            skinTone: '#fef3c7',
            animPhase: 0.8,
          },
          {
            id: 'dog_owner',
            role: 'owner',
            x: sx - 32,
            y: sy + 2,
            vx: 95,
            vy: 0,
            angle: 0,
            hp: 60,
            ko: false,
            jacketColor: '#0f766e',
            skinTone: '#d4a373',
            animPhase: 1.9,
          },
        ];
        break;
      }

      case 'delivery_intercom': {
        // Delivery rider arguing at flat entrance intercom while idling 125cc moped sits on kerb (2 entities)
        ev.mopedStolen = false;
        ev.entities = [
          {
            id: 'deliv_rider',
            role: 'rider',
            x: sx - 16,
            y: sy - 26,
            vx: 0,
            vy: 0,
            angle: -Math.PI * 0.5,
            hp: 60,
            ko: false,
            jacketColor: '#06b6d4',
            skinTone: '#8d5524',
            animPhase: 0,
          },
          {
            id: 'deliv_intercom',
            role: 'intercom',
            x: sx - 16,
            y: sy - 42,
            vx: 0,
            vy: 0,
            angle: 0,
            hp: 100,
            ko: false,
            jacketColor: '#64748b',
            skinTone: '#e2e8f0',
            animPhase: 0,
          },
        ];
        break;
      }

      case 'met_foot_chase': {
        // 1 Met officer chasing 1 runner down the pavement (2 entities)
        ev.entities = [
          {
            id: 'chase_runner',
            role: 'runner',
            x: sx + 42,
            y: sy,
            vx: 106,
            vy: 0,
            angle: 0,
            hp: 55,
            ko: false,
            jacketColor: '#18181b',
            skinTone: '#5c3317',
            animPhase: 0,
          },
          {
            id: 'chase_officer',
            role: 'officer',
            x: sx - 24,
            y: sy + 2,
            vx: 104,
            vy: 0,
            angle: 0,
            hp: 75,
            ko: false,
            jacketColor: '#1e3a8a',
            skinTone: '#f1c27d',
            animPhase: 1.4,
          },
        ];
        break;
      }

      case 'wheel_clamper': {
        // 1 hi-vis clamper clamping a sporty coupe while driver argues (2 entities + coupe)
        ev.clampSmashed = false;
        ev.coupeStolen = false;
        ev.ownerTipTimer = 0;
        ev.coupeBodyColor = '#dc2626';
        ev.entities = [
          {
            id: 'clamper_worker',
            role: 'clamper',
            x: sx + 12,
            y: sy + 20,
            vx: 0,
            vy: 0,
            angle: -Math.PI * 0.5,
            hp: 60,
            ko: false,
            jacketColor: '#bef264',
            skinTone: '#d4a373',
            animPhase: 0,
          },
          {
            id: 'clamper_driver',
            role: 'driver',
            x: sx - 20,
            y: sy + 26,
            vx: 0,
            vy: 0,
            angle: 0,
            hp: 60,
            ko: false,
            jacketColor: '#1e293b',
            skinTone: '#8d5524',
            animPhase: 1.2,
          },
        ];
        break;
      }

      case 'bus_vs_bin_lorry': {
        // 196 double-decker bus and green council bin lorry stuck nose-to-nose on a side street (2 vehicles)
        ev.entities = [
          {
            id: 'standoff_bus',
            role: 'bus_196',
            x: sx - 58,
            y: sy,
            vx: 0,
            vy: 0,
            angle: 0,
            hp: 200,
            ko: false,
            jacketColor: '#dc2626',
            skinTone: '#fef08a',
            animPhase: 0,
          },
          {
            id: 'standoff_bin_lorry',
            role: 'bin_lorry',
            x: sx + 58,
            y: sy,
            vx: 0,
            vy: 0,
            angle: Math.PI,
            hp: 200,
            ko: false,
            jacketColor: '#15803d',
            skinTone: '#f97316',
            animPhase: 1.5,
          },
        ];
        break;
      }

      case 'tripped_guard_case': {
        // Tripped security guard dropping a £350 Hot Cash case for 8 seconds (2 entities: guard + bystander)
        ev.caseGrabbed = false;
        ev.caseTimeRemaining = GUARD_CASE_DURATION_SEC;
        ev.maxDuration = 18;
        ev.entities = [
          {
            id: 'tripped_guard',
            role: 'guard',
            x: sx - 24,
            y: sy + 12,
            vx: 0,
            vy: 0,
            angle: -0.35,
            hp: 75,
            ko: false,
            jacketColor: '#1e3a8a',
            skinTone: '#c68642',
            animPhase: 0,
          },
          {
            id: 'guard_bystander',
            role: 'bystander',
            x: sx + 34,
            y: sy - 16,
            vx: 0,
            vy: 0,
            angle: Math.PI * 0.75,
            hp: 40,
            ko: false,
            jacketColor: '#475569',
            skinTone: '#8d5524',
            animPhase: 0.9,
          },
        ];
        break;
      }

      case 'dropped_kebab_scrap': {
        // Bonus #9: Reveller dropped bossman kebab while 2 cheeky foxes dart in + loose £35 note
        ev.cashCollected = false;
        ev.entities = [
          {
            id: 'kebab_reveller',
            role: 'reveller',
            x: sx - 24,
            y: sy,
            vx: 0,
            vy: 0,
            angle: 0,
            hp: 50,
            ko: false,
            jacketColor: '#7c2d12',
            skinTone: '#d4a373',
            animPhase: 0,
          },
          {
            id: 'kebab_fox_1',
            role: 'fox',
            x: sx + 22,
            y: sy - 12,
            vx: 0,
            vy: 0,
            angle: Math.PI,
            hp: 20,
            ko: false,
            jacketColor: '#ea580c',
            skinTone: '#f8fafc',
            animPhase: 0.4,
          },
          {
            id: 'kebab_fox_2',
            role: 'fox',
            x: sx + 26,
            y: sy + 14,
            vx: 0,
            vy: 0,
            angle: Math.PI,
            hp: 20,
            ko: false,
            jacketColor: '#c2410c',
            skinTone: '#f8fafc',
            animPhase: 2.1,
          },
        ];
        break;
      }

      case 'dodgy_ticket_tout': {
        // Bonus #10: Loud ticket tout waving cut-price wristbands + 1 buyer
        ev.toutFlipped = false;
        ev.entities = [
          {
            id: 'ticket_tout',
            role: 'tout',
            x: sx,
            y: sy,
            vx: 0,
            vy: 0,
            angle: Math.atan2(py - sy, px - sx),
            hp: 55,
            ko: false,
            jacketColor: '#991b1b',
            skinTone: '#b07d56',
            animPhase: 0,
          },
          {
            id: 'ticket_buyer',
            role: 'buyer',
            x: sx + 26,
            y: sy + 10,
            vx: 0,
            vy: 0,
            angle: Math.PI,
            hp: 40,
            ko: false,
            jacketColor: '#334155',
            skinTone: '#e2b887',
            animPhase: 1.0,
          },
        ];
        break;
      }

      case 'car_alarm_kick': {
        // #11: Parked hatchback blaring car alarm with flashing hazards until Devon kicks/hits it!
        ev.alarmSilenced = false;
        ev.alarmBeepTimer = 0.25;
        ev.coupeBodyColor = '#475569';
        ev.entities = [
          {
            id: 'annoyed_neighbour',
            role: 'neighbour',
            x: sx + 48,
            y: sy + 16,
            vx: 0,
            vy: 0,
            angle: Math.PI,
            hp: 45,
            ko: false,
            jacketColor: '#1e293b',
            skinTone: '#c68642',
            animPhase: 0.4,
          },
        ];
        break;
      }

      case 'bus_stop_argument': {
        // #12: Two commuters arguing loudly in a bus-stop queue over a missing 196 bus
        ev.entities = [
          {
            id: 'bus_commuter_a',
            role: 'commuter_a',
            x: sx - 16,
            y: sy + 4,
            vx: 0,
            vy: 0,
            angle: 0.1,
            hp: 45,
            ko: false,
            jacketColor: '#1e3a8a',
            skinTone: '#d4a373',
            animPhase: 0,
          },
          {
            id: 'bus_commuter_b',
            role: 'commuter_b',
            x: sx + 18,
            y: sy + 4,
            vx: 0,
            vy: 0,
            angle: Math.PI - 0.1,
            hp: 45,
            ko: false,
            jacketColor: '#7f1d1d',
            skinTone: '#8d5524',
            animPhase: 1.5,
          },
        ];
        break;
      }

      case 'card_declined_walk': {
        // #13: Corner shop card-declined walk of shame!
        ev.entities = [
          {
            id: 'declined_shopper',
            role: 'shopper',
            x: sx + 10,
            y: sy + 10,
            vx: 26,
            vy: 0,
            angle: 0,
            hp: 40,
            ko: false,
            jacketColor: '#374151',
            skinTone: '#b07d56',
            animPhase: 0,
          },
          {
            id: 'corner_bossman',
            role: 'bossman',
            x: sx - 26,
            y: sy - 4,
            vx: 0,
            vy: 0,
            angle: 0.2,
            hp: 50,
            ko: false,
            jacketColor: '#14532d',
            skinTone: '#a1623b',
            animPhase: 1.1,
          },
        ];
        break;
      }

      case 'dropped_wings_spill': {
        // #14: Dropped takeaway wings box on pavement with local kneeling in despair + 2 pigeons hopping in
        ev.entities = [
          {
            id: 'wings_owner',
            role: 'owner',
            x: sx - 16,
            y: sy + 4,
            vx: 0,
            vy: 0,
            angle: 0.15,
            hp: 40,
            ko: false,
            jacketColor: '#18181b',
            skinTone: '#8d5524',
            animPhase: 0,
          },
          {
            id: 'wings_pigeon_1',
            role: 'pigeon',
            x: sx + 16,
            y: sy - 6,
            vx: 0,
            vy: 0,
            angle: Math.PI,
            hp: 10,
            ko: false,
            jacketColor: '#94a3b8',
            skinTone: '#64748b',
            animPhase: 0.8,
          },
          {
            id: 'wings_pigeon_2',
            role: 'pigeon',
            x: sx + 22,
            y: sy + 10,
            vx: 0,
            vy: 0,
            angle: -2.6,
            hp: 10,
            ko: false,
            jacketColor: '#cbd5e1',
            skinTone: '#64748b',
            animPhase: 2.0,
          },
        ];
        break;
      }

      case 'chicken_shop_playfight': {
        // #15: Two mates playfully sparring / play-fighting outside the chicken shop (zero 999 call!)
        ev.entities = [
          {
            id: 'playfight_mate_1',
            role: 'mate_1',
            x: sx - 18,
            y: sy,
            vx: 0,
            vy: 0,
            angle: 0,
            hp: 55,
            ko: false,
            jacketColor: '#0f172a',
            skinTone: '#6f4222',
            animPhase: 0,
          },
          {
            id: 'playfight_mate_2',
            role: 'mate_2',
            x: sx + 18,
            y: sy,
            vx: 0,
            vy: 0,
            angle: Math.PI,
            hp: 55,
            ko: false,
            jacketColor: '#1d4ed8',
            skinTone: '#8d5524',
            animPhase: 1.7,
          },
        ];
        break;
      }

      case 'locked_out_flat': {
        // #16: Locked Out / Kicked Out outside council estate flat — banging door + bag thrown onto pavement!
        ev.bagTossed = false;
        ev.bagX = sx - 16;
        ev.bagY = sy - 10;
        ev.bagVx = 42;
        ev.bagVy = 16;
        ev.entities = [
          {
            id: 'locked_out_resident',
            role: 'locked_out',
            x: sx + 12,
            y: sy + 6,
            vx: 0,
            vy: 0,
            angle: Math.PI,
            hp: 65,
            ko: false,
            jacketColor: '#1e293b',
            skinTone: '#8d5524',
            animPhase: 0,
          },
          {
            id: 'doorway_partner',
            role: 'doorway',
            x: sx - 18,
            y: sy - 10,
            vx: 0,
            vy: 0,
            angle: 0.35,
            hp: 65,
            ko: false,
            jacketColor: '#7f1d1d',
            skinTone: '#6f4222',
            animPhase: 1.2,
          },
        ];
        break;
      }

      case 'uc_money_argument': {
        // #17: Money & Universal Credit Argument / Fight (50% chance to escalate into fistfight or melee brawl!)
        const escalates = rollUcArgumentEscalation((this.ambientEventRotation % 2 === 0 ? 0.25 : 0.75) * 0.5 + Math.random() * 0.5);
        ev.escalatedToFight = escalates;
        ev.fighterWeapon = escalates ? rollRoadRageWeapon(Math.random(), Math.random()) : null;
        ev.policeNotified = false;
        ev.entities = [
          {
            id: 'uc_creditor',
            role: 'creditor',
            x: sx - 18,
            y: sy,
            vx: 0,
            vy: 0,
            angle: 0,
            hp: 75,
            ko: false,
            jacketColor: '#18181b',
            skinTone: '#5c3317',
            animPhase: 0,
          },
          {
            id: 'uc_debtor',
            role: 'debtor',
            x: sx + 18,
            y: sy,
            vx: 0,
            vy: 0,
            angle: Math.PI,
            hp: 75,
            ko: false,
            jacketColor: '#374151',
            skinTone: '#c68642',
            animPhase: 1.5,
          },
        ];
        break;
      }

      case 'phone_snatch': {
        // High Street Phone Snatch: hooded runner sprints off with victim's iPhone while victim shouts!
        ev.phoneDropped = false;
        ev.phonePickedUp = false;
        ev.entities = [
          {
            id: 'snatch_thief',
            role: 'snatcher',
            x: sx + 38,
            y: sy,
            vx: 112,
            vy: 0,
            angle: 0,
            hp: 55,
            ko: false,
            jacketColor: '#09090b',
            skinTone: '#6f4222',
            animPhase: 0,
          },
          {
            id: 'snatch_victim',
            role: 'victim',
            x: sx - 20,
            y: sy + 2,
            vx: 0,
            vy: 0,
            angle: 0,
            hp: 60,
            ko: false,
            jacketColor: '#1d4ed8',
            skinTone: '#e0ac69',
            animPhase: 0.9,
          },
        ];
        break;
      }

      case 'surron_wheelie_scatter': {
        // Two Sur-Ron riders popping wheelies until a solid Met patrol cruiser flicks on sirens and scatters them!
        ev.policeSirenActive = false;
        ev.carX = sx - 135;
        ev.carY = sy + 36;
        ev.carVx = 0;
        ev.carVy = 0;
        ev.carAngle = 0;
        ev.entities = [
          {
            id: 'wheelie_rider_1',
            role: 'surron_rider',
            x: sx - 18,
            y: sy - 8,
            vx: 86,
            vy: 0,
            angle: 0,
            hp: 65,
            ko: false,
            jacketColor: '#111827',
            skinTone: '#5c3317',
            animPhase: 0,
          },
          {
            id: 'wheelie_rider_2',
            role: 'surron_rider',
            x: sx + 22,
            y: sy + 10,
            vx: 84,
            vy: 0,
            angle: 0,
            hp: 65,
            ko: false,
            jacketColor: '#1f2937',
            skinTone: '#8d5524',
            animPhase: 1.4,
          },
        ];
        break;
      }

      case 'tent_enforcement_arg': {
        // Council enforcement / Met officer arguing with rough sleeper beside pavement tent while bystander defends them
        ev.entities = [
          {
            id: 'tent_officer',
            role: 'officer',
            x: sx - 24,
            y: sy + 16,
            vx: 0,
            vy: 0,
            angle: -0.35,
            hp: 80,
            ko: false,
            jacketColor: '#0f172a',
            skinTone: '#d6a47c',
            animPhase: 0,
          },
          {
            id: 'tent_sleeper',
            role: 'sleeper',
            x: sx + 8,
            y: sy + 10,
            vx: 0,
            vy: 0,
            angle: Math.PI,
            hp: 50,
            ko: false,
            jacketColor: '#44403c',
            skinTone: '#c68642',
            animPhase: 0.7,
          },
          {
            id: 'tent_bystander',
            role: 'bystander',
            x: sx - 6,
            y: sy + 36,
            vx: 0,
            vy: 0,
            angle: -Math.PI * 0.5,
            hp: 60,
            ko: false,
            jacketColor: '#166534',
            skinTone: '#8d5524',
            animPhase: 1.8,
          },
        ];
        break;
      }

      case 'estate_balcony_row': {
        // Two South London estate neighbours shouting across courtyard over loud drill bass or dumped bin bags
        ev.entities = [
          {
            id: 'row_neighbour_1',
            role: 'neighbour',
            x: sx - 28,
            y: sy,
            vx: 0,
            vy: 0,
            angle: 0,
            hp: 60,
            ko: false,
            jacketColor: '#7f1d1d',
            skinTone: '#8d5524',
            animPhase: 0,
          },
          {
            id: 'row_neighbour_2',
            role: 'neighbour',
            x: sx + 28,
            y: sy - 6,
            vx: 0,
            vy: 0,
            angle: Math.PI,
            hp: 60,
            ko: false,
            jacketColor: '#1e293b',
            skinTone: '#e0ac69',
            animPhase: 1.9,
          },
        ];
        break;
      }

      case 'back_alley_trainer_deal': {
        // Two lads inspecting a sneaker box behind a shop before spotting a Met patrol car and splitting!
        ev.policeSirenActive = false;
        ev.carX = sx - 150;
        ev.carY = sy + 48;
        ev.carVx = 0;
        ev.carVy = 0;
        ev.carAngle = 0;
        ev.entities = [
          {
            id: 'trainer_seller',
            role: 'seller',
            x: sx - 16,
            y: sy,
            vx: 0,
            vy: 0,
            angle: 0,
            hp: 60,
            ko: false,
            jacketColor: '#18181b',
            skinTone: '#5c3317',
            animPhase: 0,
          },
          {
            id: 'trainer_buyer',
            role: 'buyer',
            x: sx + 16,
            y: sy,
            vx: 0,
            vy: 0,
            angle: Math.PI,
            hp: 60,
            ko: false,
            jacketColor: '#334155',
            skinTone: '#a46c46',
            animPhase: 1.2,
          },
        ];
        break;
      }
    }

    this.activeAmbientEvent = ev;
    this.ambientEventRotation++;
    return ev;
  }

  private updateLightweightAmbientEvent(
    dt: number,
    px: number,
    py: number,
    playerMode: 'driving' | 'onfoot',
    map: MapData,
    callbacks: LondonLifeCallbacks
  ): void {
    const ev = this.activeAmbientEvent;
    if (!ev) {
      this.ambientEventCooldown -= dt;
      if (this.ambientEventCooldown <= 0) {
        this.ambientEventCooldown =
          AMBIENT_EVENT_COOLDOWN_MIN +
          Math.random() * (AMBIENT_EVENT_COOLDOWN_MAX - AMBIENT_EVENT_COOLDOWN_MIN);
        const pool: AmbientEventKind[] = [
          'phone_snatch',
          'surron_wheelie_scatter',
          'tent_enforcement_arg',
          'estate_balcony_row',
          'back_alley_trainer_deal',
          'locked_out_flat',
          'uc_money_argument',
          'car_alarm_kick',
          'bus_stop_argument',
          'card_declined_walk',
          'dropped_wings_spill',
          'chicken_shop_playfight',
          'drill_video_shoot',
          'fake_sealed_box',
          'dog_chase',
          'delivery_intercom',
          'met_foot_chase',
          'wheel_clamper',
          'bus_vs_bin_lorry',
          'tripped_guard_case',
          'dropped_kebab_scrap',
          'dodgy_ticket_tout',
        ];
        const kind = pool[this.ambientEventRotation % pool.length];
        this.spawnAmbientEventNear(kind, px, py, map);
      }
      return;
    }

    ev.age += dt;
    // Strict lightweight mobile rule: immediately despawn once Devon moves >1,400px away or expires
    const anchorX =
      ev.kind === 'fake_sealed_box' && ev.dealOutcome === 'scam_flee' && ev.entities[0]
        ? ev.entities[0].x
        : ev.kind === 'dog_chase' ||
          ev.kind === 'met_foot_chase' ||
          ev.kind === 'phone_snatch' ||
          ev.kind === 'surron_wheelie_scatter'
        ? ev.entities[0]?.x ?? ev.x
        : ev.x;
    const anchorY =
      ev.kind === 'fake_sealed_box' && ev.dealOutcome === 'scam_flee' && ev.entities[0]
        ? ev.entities[0].y
        : ev.kind === 'dog_chase' ||
          ev.kind === 'met_foot_chase' ||
          ev.kind === 'phone_snatch' ||
          ev.kind === 'surron_wheelie_scatter'
        ? ev.entities[0]?.y ?? ev.y
        : ev.y;

    if (
      Math.hypot(anchorX - px, anchorY - py) > AMBIENT_EVENT_DESPAWN_DIST ||
      ev.age >= ev.maxDuration
    ) {
      this.activeAmbientEvent = null;
      this.ambientEventCooldown =
        AMBIENT_EVENT_COOLDOWN_MIN +
        Math.random() * (AMBIENT_EVENT_COOLDOWN_MAX - AMBIENT_EVENT_COOLDOWN_MIN);
      return;
    }

    for (let i = 0; i < ev.entities.length; i++) {
      ev.entities[i].animPhase += dt * 7;
    }

    switch (ev.kind) {
      case 'drill_video_shoot': {
        if (ev.scattered) {
          for (let i = 0; i < ev.entities.length; i++) {
            const e = ev.entities[i];
            e.x += e.vx * dt;
            e.y += e.vy * dt;
          }
        }
        break;
      }

      case 'fake_sealed_box': {
        const hustler = ev.entities[0];
        if (hustler && ev.dealOutcome === 'scam_flee' && !hustler.ko) {
          const fleeAng = Math.atan2(hustler.y - py, hustler.x - px);
          hustler.angle = fleeAng;
          hustler.vx = Math.cos(fleeAng) * 145;
          hustler.vy = Math.sin(fleeAng) * 145;
          hustler.x = Math.max(120, Math.min(map.worldSize - 120, hustler.x + hustler.vx * dt));
          hustler.y = Math.max(120, Math.min(map.worldSize - 120, hustler.y + hustler.vy * dt));
        }
        break;
      }

      case 'dog_chase': {
        const [fiend, dog, owner] = ev.entities;
        if (fiend && dog && owner) {
          const moveSpeed = 108;
          fiend.x += Math.cos(fiend.angle) * moveSpeed * dt;
          fiend.y += Math.sin(fiend.angle) * moveSpeed * dt;
          const dAng = Math.atan2(fiend.y - dog.y, fiend.x - dog.x);
          dog.angle = dAng;
          dog.x += Math.cos(dAng) * (moveSpeed - 2) * dt;
          dog.y += Math.sin(dAng) * (moveSpeed - 2) * dt;
          const oAng = Math.atan2(dog.y - owner.y, dog.x - owner.x);
          owner.angle = oAng;
          owner.x += Math.cos(oAng) * (moveSpeed - 12) * dt;
          owner.y += Math.sin(oAng) * (moveSpeed - 12) * dt;
          ev.x = dog.x;
          ev.y = dog.y;
        }
        break;
      }

      case 'met_foot_chase': {
        if (!ev.resolved) {
          const [runner, officer] = ev.entities;
          if (runner && officer && !runner.ko && !officer.ko) {
            runner.x += Math.cos(runner.angle) * 102 * dt;
            runner.y += Math.sin(runner.angle) * 102 * dt;
            const cAng = Math.atan2(runner.y - officer.y, runner.x - officer.x);
            officer.angle = cAng;
            officer.x += Math.cos(cAng) * 98 * dt;
            officer.y += Math.sin(cAng) * 98 * dt;
            ev.x = runner.x;
            ev.y = runner.y;
          }
        }
        break;
      }

      case 'wheel_clamper': {
        // If Devon smashed the clamp and left the coupe alone for 4.5s, grateful owner tips £75!
        if (ev.clampSmashed && !ev.coupeStolen && !ev.resolved) {
          ev.ownerTipTimer = Math.max(0, (ev.ownerTipTimer ?? 4.5) - dt);
          if (ev.ownerTipTimer <= 0) {
            ev.resolved = true;
            ev.maxDuration = Math.min(ev.maxDuration, ev.age + 3.5);
            callbacks.onAdjustCash(0, CLAMPER_OWNER_TIP);
            this.streetRep += 15;
            callbacks.onToast(`DRIVER THANKED YOU FOR SMASHING CLAMP! +£${CLAMPER_OWNER_TIP} TIP`, 'cash');
          }
        }
        break;
      }

      case 'tripped_guard_case': {
        if (!ev.caseGrabbed && (ev.caseTimeRemaining ?? 0) > 0) {
          ev.caseTimeRemaining = Math.max(0, (ev.caseTimeRemaining ?? 0) - dt);
          // Auto-snatch if Devon runs right over the £350 cash box on foot
          if (playerMode === 'onfoot' && Math.hypot(ev.x - px, ev.y - py) <= 28) {
            ev.caseGrabbed = true;
            ev.resolved = true;
            ev.maxDuration = Math.min(ev.maxDuration, ev.age + 3.5);
            callbacks.onAdjustCash(GUARD_CASE_CASH, 0);
            callbacks.onCrimeNearPedestrians(ev.x, ev.y);
            callbacks.onToast(`SNATCHED £${GUARD_CASE_CASH} SECURITY CASH CASE!`, 'cash');
          } else if (ev.caseTimeRemaining <= 0) {
            ev.resolved = true;
            ev.maxDuration = Math.min(ev.maxDuration, ev.age + 3.0);
          }
        }
        break;
      }

      case 'dropped_kebab_scrap': {
        if (!ev.cashCollected && playerMode === 'onfoot' && Math.hypot(ev.x - px, ev.y - py) <= 34) {
          ev.cashCollected = true;
          ev.resolved = true;
          ev.maxDuration = Math.min(ev.maxDuration, ev.age + 3.5);
          callbacks.onAdjustCash(35, 0);
          callbacks.onToast('SHOOED FOXES FROM KEBAB & GRABBED DROPPED £35 NOTE!', 'cash');
        }
        break;
      }

      case 'car_alarm_kick': {
        if (!ev.alarmSilenced) {
          ev.alarmBeepTimer = (ev.alarmBeepTimer ?? 0.6) - dt;
          if (ev.alarmBeepTimer <= 0) {
            ev.alarmBeepTimer = 0.85;
            const d = Math.hypot(ev.x - px, ev.y - py);
            if (d < 520) {
              callbacks.onCarAlarmBeep?.(Math.max(0, 1 - d / 520));
            }
          }
        }
        break;
      }

      case 'card_declined_walk': {
        const shopper = ev.entities[0];
        if (shopper && Math.hypot(shopper.x - ev.x, shopper.y - ev.y) < 150) {
          shopper.x += shopper.vx * dt;
        }
        break;
      }

      case 'chicken_shop_playfight': {
        const [m1, m2] = ev.entities;
        if (m1 && m2) {
          const bob = Math.sin(ev.age * 5.2) * 5;
          m1.x = ev.x - 18 + bob;
          m2.x = ev.x + 18 - bob;
        }
        break;
      }

      case 'locked_out_flat': {
        const [lockedOut] = ev.entities;
        if (lockedOut) {
          // Repeated frantic knocking / banging on estate flat door
          const knock = Math.sin(ev.age * 14) * 2.2;
          lockedOut.x = ev.x + 10 + knock;
        }
        // Toss duffel / bin bag out onto pavement after 2.6 seconds of shouting!
        if (!ev.bagTossed && ev.age >= 2.6) {
          ev.bagTossed = true;
          ev.bagX = ev.x - 12;
          ev.bagY = ev.y - 6;
          ev.bagVx = 48;
          ev.bagVy = 18;
        }
        if (ev.bagTossed && ev.bagX !== undefined && ev.bagY !== undefined) {
          ev.bagX += (ev.bagVx ?? 0) * dt;
          ev.bagY += (ev.bagVy ?? 0) * dt;
          ev.bagVx = (ev.bagVx ?? 0) * Math.exp(-3.5 * dt);
          ev.bagVy = (ev.bagVy ?? 0) * Math.exp(-3.5 * dt);
        }
        break;
      }

      case 'uc_money_argument': {
        const [cred, debt] = ev.entities;
        if (cred && debt && ev.escalatedToFight && ev.age >= 3.2) {
          // Brawl erupts after heated Universal Credit / owed money argument!
          const lunge = Math.sin(ev.age * 9.5) * 6.5;
          cred.x = ev.x - 13 + lunge;
          debt.x = ev.x + 13 - lunge;
          if (!ev.policeNotified) {
            ev.policeNotified = true;
            callbacks.onNpcCrimeAlert?.(
              ev.fighterWeapon ? 'weapon_pull' : 'uc_brawl',
              ev.x,
              ev.y,
              Boolean(ev.fighterWeapon)
            );
          }
        }
        break;
      }

      case 'phone_snatch': {
        const [thief, victim] = ev.entities;
        if (thief && !thief.ko && !ev.phoneDropped) {
          // Hooded runner sprints down the pavement (stays off-road safe)
          const nextX = thief.x + Math.cos(thief.angle) * 110 * dt;
          const nextY = thief.y + Math.sin(thief.angle) * 110 * dt;
          if (!isPointOnStreetRoadway(nextX, nextY, map, 12)) {
            thief.x = Math.max(120, Math.min(map.worldSize - 120, nextX));
            thief.y = Math.max(120, Math.min(map.worldSize - 120, nextY));
          } else {
            thief.angle += Math.PI * 0.45;
          }
          if (victim) {
            victim.angle = Math.atan2(thief.y - victim.y, thief.x - victim.x);
          }
          // Auto-tackle if Devon sprints right into the thief!
          if (playerMode === 'onfoot' && Math.hypot(thief.x - px, thief.y - py) <= 24) {
            thief.ko = true;
            ev.phoneDropped = true;
            ev.phonePickedUp = true;
            callbacks.onToast(
              'TACKLED PHONE SNATCHER! RETURN iPHONE TO VICTIM [E] OR POCKET £95 CASH!',
              'spray'
            );
          }
        }
        break;
      }

      case 'surron_wheelie_scatter': {
        const [r1, r2] = ev.entities;
        if (ev.age >= 4.2) {
          ev.policeSirenActive = true;
        }
        if (ev.policeSirenActive) {
          // Met patrol cruiser rolls in with flashing blue/red sirens and scatters both riders
          ev.carX = (ev.carX ?? ev.x - 135) + 125 * dt;
          if (r1) {
            r1.angle = -0.55;
            r1.x += Math.cos(r1.angle) * 185 * dt;
            r1.y += Math.sin(r1.angle) * 185 * dt;
          }
          if (r2) {
            r2.angle = 0.45;
            r2.x += Math.cos(r2.angle) * 185 * dt;
            r2.y += Math.sin(r2.angle) * 185 * dt;
          }
        } else {
          // Riders weave & pop wheelies smoothly along the strip
          if (r1) {
            r1.x += 58 * dt;
            r1.y = ev.y - 8 + Math.sin(ev.age * 4.2) * 10;
          }
          if (r2) {
            r2.x += 58 * dt;
            r2.y = ev.y + 10 - Math.sin(ev.age * 4.2) * 10;
          }
        }
        break;
      }

      case 'back_alley_trainer_deal': {
        const [seller, buyer] = ev.entities;
        if (ev.age >= 5.0) {
          ev.policeSirenActive = true;
        }
        if (ev.policeSirenActive) {
          // Met cruiser glides past alley mouth -> both lads grab the box & split in opposite directions!
          ev.carX = (ev.carX ?? ev.x - 150) + 115 * dt;
          if (seller) {
            seller.angle = -2.4;
            seller.x += Math.cos(seller.angle) * 145 * dt;
            seller.y += Math.sin(seller.angle) * 145 * dt;
          }
          if (buyer) {
            buyer.angle = -0.6;
            buyer.x += Math.cos(buyer.angle) * 145 * dt;
            buyer.y += Math.sin(buyer.angle) * 145 * dt;
          }
        }
        break;
      }

      default:
        break;
    }
  }

  private drawLightweightAmbientEvent(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number
  ): void {
    const ev = this.activeAmbientEvent;
    if (!ev) return;
    if (!isInViewportFrustum(ev.x, ev.y, 210, 160, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
      return;
    }

    const drawEventPerson = (
      e: AmbientEntity,
      opts?: {
        hatColor?: string;
        hiVisVest?: boolean;
        policeCap?: boolean;
        holdingPhone?: boolean;
        kneeling?: boolean;
      }
    ) => {
      drawArticulatedEventPerson(ctx, {
        x: e.x,
        y: e.y,
        angle: e.angle,
        jacketColor: e.jacketColor,
        pantsColor: '#111827',
        skinTone: e.skinTone,
        phase: e.animPhase,
        ko: e.ko,
        hatColor: opts?.hatColor,
        hiVisVest: opts?.hiVisVest,
        policeCap: opts?.policeCap,
        holdingPhone: opts?.holdingPhone,
        kneeling: opts?.kneeling,
      });
    };

    switch (ev.kind) {
      case 'drill_video_shoot': {
        // Real pre-baked pearl-white Mercedes C63 AMG sedan behind the 3 dancing youths!
        const carX = ev.carX ?? ev.x;
        const carY = ev.carY ?? ev.y - 16;
        const carAngle = ev.carAngle ?? 0;
        const lift = computeVehicleLocalRoofLift(carX, carY, camX, camY, carAngle, 12);
        drawSculptedVehicle25D(ctx, {
          x: carX,
          y: carY,
          angle: carAngle,
          length: 72,
          width: 36,
          bodyColor: '#f8fafc',
          roofColor: '#0f172a',
          accentColor: '#334155',
          modelId: 'c63',
          ldx: lift.ldx,
          ldy: lift.ldy,
          lightsOn: true,
          hazardsOn: true,
          hitFlash: (ev.carHitFlashTimer ?? 0) > 0,
          wrecked: (ev.carHp ?? 135) <= 0,
          smashDamage: ev.carSmashDamage,
          hideBeam: true,
          time,
        });

        for (let i = 0; i < ev.entities.length; i++) {
          const ent = ev.entities[i];
          drawEventPerson(ent, {
            hatColor: ent.role === 'dancer' ? '#09090b' : '#27272a',
            holdingPhone: ent.role === 'cameraman' && !ev.scattered,
          });
        }
        drawStreetBubble(
          ctx,
          ev.x,
          ev.y - 48,
          ev.scattered ? 'YO WATCH THE WHIP BRUV!!' : '🎬 Run that beat back! [HONK / DRIVE THROUGH]',
          '#facc15'
        );
        break;
      }

      case 'fake_sealed_box': {
        for (let i = 0; i < ev.entities.length; i++) {
          drawEventPerson(ev.entities[i], { hatColor: i === 0 ? '#18181b' : undefined });
        }
        const hustler = ev.entities[0];
        if (hustler && ev.dealOutcome === 'pending') {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(hustler.x + 8, hustler.y - 3, 7, 5);
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 0.8;
          ctx.strokeRect(hustler.x + 8, hustler.y - 3, 7, 5);
          drawStreetBubble(ctx, hustler.x, hustler.y - 34, 'Sealed Apple Watch £40 quick!', '#fbbf24');
        } else if (hustler && ev.dealOutcome === 'scam_flee') {
          drawStreetBubble(ctx, hustler.x, hustler.y - 34, 'HAHA BRICK IN THE BOX! CATCH ME!', '#ef4444');
        }
        break;
      }

      case 'dog_chase': {
        const [fiend, dog, owner] = ev.entities;
        if (fiend) drawEventPerson(fiend, { hatColor: '#27272a' });
        if (owner) drawEventPerson(owner);
        if (dog) {
          drawArticulatedBulldog(ctx, dog.x, dog.y, dog.angle, dog.animPhase);
        }
        if (owner) {
          drawStreetBubble(ctx, owner.x, owner.y - 34, "Relax, he's friendly! He don't bite!", '#34d399');
        }
        if (fiend) {
          drawStreetBubble(ctx, fiend.x, fiend.y - 32, 'GET YOUR BULLDOG BRUV!!', '#f87171');
        }
        break;
      }

      case 'delivery_intercom': {
        const [rider] = ev.entities;
        // Flat entrance intercom panel
        ctx.fillStyle = '#334155';
        ctx.fillRect(ev.x - 24, ev.y - 46, 16, 8);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(ev.x - 19, ev.y - 44, 6, 4);
        if (rider) drawEventPerson(rider, { hatColor: '#0f172a', hiVisVest: true });

        // Detailed 125cc delivery moped sitting unattended on the kerb
        if (!ev.mopedStolen) {
          drawDetailedDeliveryMoped(ctx, ev.carX ?? ev.x, ev.carY ?? ev.y, ev.carAngle ?? 0, time);
        }
        drawStreetBubble(
          ctx,
          ev.x - 14,
          ev.y - 68,
          ev.mopedStolen
            ? 'OY!! MY MOPED!! COME BACK!!'
            : (ev.carAlarmTimer ?? 0) > 0
              ? 'OI!! YOU JUST SMASHED MY PED!!'
              : "Give me the code or I'm eating your wings!",
          (ev.carAlarmTimer ?? 0) > 0 ? '#ef4444' : '#38bdf8'
        );
        break;
      }

      case 'met_foot_chase': {
        const [runner, officer] = ev.entities;
        if (runner) drawEventPerson(runner, { hatColor: '#111827' });
        if (officer) drawEventPerson(officer, { hiVisVest: true, policeCap: true });
        if (officer && !officer.ko) {
          drawStreetBubble(ctx, officer.x, officer.y - 34, 'Stop! Met Police!', '#60a5fa');
        }
        if (runner && !runner.ko) {
          drawStreetBubble(ctx, runner.x, runner.y - 32, 'Catch me then fed!!', '#fbbf24');
        }
        break;
      }

      case 'wheel_clamper': {
        // Real pre-baked sculpted BMW M4 sporty coupe on the kerb!
        const carX = ev.carX ?? ev.x;
        const carY = ev.carY ?? ev.y;
        const carAngle = ev.carAngle ?? 0;
        if (!ev.coupeStolen) {
          const lift = computeVehicleLocalRoofLift(carX, carY, camX, camY, carAngle, 12);
          drawSculptedVehicle25D(ctx, {
            x: carX,
            y: carY,
            angle: carAngle,
            length: 70,
            width: 35,
            bodyColor: ev.coupeBodyColor ?? '#dc2626',
            roofColor: '#111827',
            modelId: 'm4',
            ldx: lift.ldx,
            ldy: lift.ldy,
            lightsOn: false,
            hazardsOn: true,
            hitFlash: (ev.carHitFlashTimer ?? 0) > 0,
            wrecked: (ev.carHp ?? 125) <= 0,
            smashDamage: ev.carSmashDamage,
            hideBeam: true,
            time,
          });
          // Bright yellow steel wheel clamp locked onto front-right alloy if not smashed yet
          if (!ev.clampSmashed) {
            ctx.save();
            ctx.translate(carX, carY);
            ctx.rotate(carAngle);
            ctx.fillStyle = '#facc15';
            ctx.fillRect(14, 14, 13, 6.5);
            ctx.strokeStyle = '#111827';
            ctx.lineWidth = 1.4;
            ctx.strokeRect(14, 14, 13, 6.5);
            ctx.fillStyle = '#ef4444';
            ctx.fillRect(18, 15.5, 4, 3.5);
            ctx.restore();
          }
        }
        for (let i = 0; i < ev.entities.length; i++) {
          const ent = ev.entities[i];
          const isClamper = ent.role === 'clamper' || i === 0;
          drawEventPerson(ent, {
            hiVisVest: isClamper,
            hatColor: isClamper ? '#0f172a' : undefined,
            kneeling: isClamper && !ev.clampSmashed,
          });
        }
        drawStreetBubble(
          ctx,
          ev.x,
          ev.y - 42,
          ev.clampSmashed
            ? 'LEGEND! CLAMP IS OFF!'
            : 'Two minutes mate! [MELEE CLAMP TO FREE]',
          ev.clampSmashed ? '#34d399' : '#facc15'
        );
        break;
      }

      case 'bus_vs_bin_lorry': {
        const [bus, lorry] = ev.entities;
        if (bus) {
          // Real pre-baked red 196 London Double-Decker Bus!
          const bLift = computeVehicleLocalRoofLift(bus.x, bus.y, camX, camY, 0, 20);
          drawSculptedVehicle25D(ctx, {
            x: bus.x,
            y: bus.y,
            angle: 0,
            length: 112,
            width: 44,
            bodyColor: '#dc2626',
            roofColor: '#b91c1c',
            accentColor: '#fef08a',
            modelId: 'ai_double_decker_bus',
            busRoute: '196',
            ldx: bLift.ldx,
            ldy: bLift.ldy,
            lightsOn: true,
            hazardsOn: true,
            hideBeam: true,
            time,
          });
        }
        if (lorry) {
          // Real pre-baked Council Bin Lorry (box truck) facing nose-to-nose against the 196!
          const lLift = computeVehicleLocalRoofLift(lorry.x, lorry.y, camX, camY, Math.PI, 16);
          drawSculptedVehicle25D(ctx, {
            x: lorry.x,
            y: lorry.y,
            angle: Math.PI,
            length: 96,
            width: 42,
            bodyColor: '#15803d',
            roofColor: '#f97316',
            accentColor: '#facc15',
            modelId: 'ai_box_truck',
            ldx: lLift.ldx,
            ldy: lLift.ldy,
            lightsOn: true,
            hazardsOn: true,
            hideBeam: true,
            time,
          });
        }
        const busTurn = Math.floor(time / 2.6) % 2 === 0;
        if (busTurn && bus) {
          drawStreetBubble(ctx, bus.x, bus.y - 42, "Reverse your ting! I'm a 196!", '#f87171');
        } else if (lorry) {
          drawStreetBubble(ctx, lorry.x, lorry.y - 42, 'Reverse YOUR ting! Council work!', '#4ade80');
        }
        break;
      }

      case 'tripped_guard_case': {
        for (let i = 0; i < ev.entities.length; i++) {
          drawEventPerson(ev.entities[i], {
            hatColor: i === 0 ? '#0f172a' : undefined,
            hiVisVest: i === 0,
          });
        }
        if (!ev.caseGrabbed && (ev.caseTimeRemaining ?? 0) > 0) {
          const pulse = 0.55 + 0.45 * Math.sin(time * 9);
          ctx.save();
          ctx.translate(ev.x, ev.y);
          ctx.fillStyle = `rgba(250, 204, 21, ${0.26 + pulse * 0.2})`;
          ctx.beginPath();
          ctx.arc(0, 0, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(-9, -6, 18, 12);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.4;
          ctx.strokeRect(-9, -6, 18, 12);
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(-3, -2, 6, 4);
          ctx.restore();
          drawStreetBubble(
            ctx,
            ev.x,
            ev.y - 36,
            `💼 £${GUARD_CASE_CASH} CASE DROPPED! ${Math.ceil(ev.caseTimeRemaining ?? 0)}s`,
            '#facc15'
          );
        }
        break;
      }

      case 'dropped_kebab_scrap': {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(ev.x - 6, ev.y - 4, 12, 8);
        ctx.fillStyle = '#a16207';
        ctx.fillRect(ev.x - 4, ev.y - 2, 8, 4);
        if (!ev.cashCollected) {
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(ev.x + 8, ev.y + 4, 7, 4);
        }
        for (let i = 0; i < ev.entities.length; i++) {
          drawEventPerson(ev.entities[i], { hatColor: i === 0 ? '#1e293b' : undefined });
        }
        drawStreetBubble(
          ctx,
          ev.x,
          ev.y - 36,
          ev.cashCollected ? 'Cheers for shooing them foxes!' : 'Nooo my bossman kebab!!',
          '#fb923c'
        );
        break;
      }

      case 'dodgy_ticket_tout': {
        for (let i = 0; i < ev.entities.length; i++) {
          drawEventPerson(ev.entities[i], { hatColor: i === 0 ? '#18181b' : undefined });
        }
        drawStreetBubble(
          ctx,
          ev.x,
          ev.y - 36,
          ev.toutFlipped ? 'Pleasure doing business fam!' : 'Front row passes £30 -> flip £65!',
          '#fbbf24'
        );
        break;
      }

      case 'car_alarm_kick': {
        const carX = ev.carX ?? ev.x;
        const carY = ev.carY ?? ev.y;
        const carAngle = ev.carAngle ?? 0;
        const lift = computeVehicleLocalRoofLift(carX, carY, camX, camY, carAngle, 11);
        drawSculptedVehicle25D(ctx, {
          x: carX,
          y: carY,
          angle: carAngle,
          length: 62,
          width: 32,
          bodyColor: ev.coupeBodyColor ?? '#475569',
          roofColor: '#1e293b',
          accentColor: '#94a3b8',
          modelId: 'corsa',
          ldx: lift.ldx,
          ldy: lift.ldy,
          lightsOn: !ev.alarmSilenced && Math.floor(time * 6) % 2 === 0,
          hazardsOn: !ev.alarmSilenced || (ev.carHp ?? 100) < (ev.carMaxHp ?? 100),
          hitFlash: (ev.carHitFlashTimer ?? 0) > 0,
          wrecked: (ev.carHp ?? 100) <= 0,
          smashDamage: ev.carSmashDamage,
          hideBeam: true,
          time,
        });
        if (!ev.alarmSilenced) {
          const waveR = 26 + ((time * 48) % 34);
          ctx.save();
          ctx.strokeStyle = `rgba(251, 191, 36, ${(1 - (waveR - 26) / 34).toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(ev.x, ev.y, waveR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        if (ev.entities[0]) {
          drawEventPerson(ev.entities[0]);
        }
        drawStreetBubble(
          ctx,
          ev.x,
          ev.y - 40,
          ev.alarmSilenced
            ? 'Safe bruv, finally some peace! Here’s £25!'
            : 'BEEP BEEP! Someone kick that alarm shut!',
          ev.alarmSilenced ? '#4ade80' : '#facc15'
        );
        break;
      }

      case 'bus_stop_argument': {
        // Classic Red London TfL Bus Stop Flagpost
        ctx.save();
        ctx.fillStyle = '#334155';
        ctx.fillRect(ev.x - 2, ev.y - 26, 4, 24);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(ev.x - 10, ev.y - 32, 20, 11);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 6.5px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('196', ev.x, ev.y - 24);
        ctx.restore();

        for (let i = 0; i < ev.entities.length; i++) {
          drawEventPerson(ev.entities[i], { hatColor: i === 1 ? '#18181b' : undefined });
        }
        const phase = Math.floor(time * 0.45) % 2 === 0;
        drawStreetBubble(
          ctx,
          ev.x,
          ev.y - 42,
          phase ? 'I was at the 196 stop first mate!' : 'Back of the queue then, bus is late anyway!',
          '#f87171'
        );
        break;
      }

      case 'card_declined_walk': {
        const [shopper, bossman] = ev.entities;
        if (bossman) drawEventPerson(bossman);
        if (shopper) drawEventPerson(shopper, { hatColor: '#18181b' });
        drawStreetBubble(
          ctx,
          (shopper?.x ?? ev.x),
          (shopper?.y ?? ev.y) - 34,
          Math.floor(time * 0.5) % 2 === 0 ? 'Card declined again bruv! Leave the Ribena!' : 'Swear DWP paid me yesterday...',
          '#fb923c'
        );
        break;
      }

      case 'dropped_wings_spill': {
        // Spilled takeaway box & scattered wings on pavement
        ctx.save();
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(ev.x - 4, ev.y - 3, 12, 8);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(ev.x - 4, ev.y - 3, 12, 2.5);
        ctx.fillStyle = '#b45309';
        ctx.beginPath();
        ctx.arc(ev.x + 6, ev.y + 4, 2.4, 0, Math.PI * 2);
        ctx.arc(ev.x + 11, ev.y - 1, 2.2, 0, Math.PI * 2);
        ctx.arc(ev.x + 2, ev.y + 7, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const owner = ev.entities[0];
        if (owner) drawEventPerson(owner, { kneeling: true });
        for (let i = 1; i < ev.entities.length; i++) {
          const bird = ev.entities[i];
          const peck = Math.sin(time * 9 + i * 2) * 2.5;
          ctx.save();
          ctx.translate(bird.x + peck, bird.y);
          ctx.fillStyle = '#94a3b8';
          ctx.beginPath();
          ctx.ellipse(0, 0, 4.5, 3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#475569';
          ctx.beginPath();
          ctx.arc(-3.5, 0, 2.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        drawStreetBubble(ctx, ev.x, ev.y - 34, 'Nooo! My £4 spicy wings straight on the kerb!', '#fbbf24');
        break;
      }

      case 'chicken_shop_playfight': {
        for (let i = 0; i < ev.entities.length; i++) {
          drawEventPerson(ev.entities[i], { hatColor: i === 0 ? '#18181b' : '#1e3a8a' });
        }
        drawStreetBubble(
          ctx,
          ev.x,
          ev.y - 38,
          Math.floor(time * 0.6) % 2 === 0 ? 'Haha stop ducking bruv, square up!' : 'Allow it fam, you nearly dropped my chips!',
          '#38bdf8'
        );
        break;
      }

      case 'locked_out_flat': {
        // Estate flat timber doorway threshold + concrete doorstep
        ctx.save();
        ctx.fillStyle = '#334155';
        ctx.fillRect(ev.x - 28, ev.y - 20, 14, 28);
        ctx.fillStyle = '#7c2d12';
        ctx.fillRect(ev.x - 17, ev.y - 16, 4, 20);
        ctx.restore();

        // Thrown duffel / black bin bag on pavement
        if (ev.bagTossed && ev.bagX !== undefined && ev.bagY !== undefined) {
          ctx.save();
          ctx.translate(ev.bagX, ev.bagY);
          ctx.fillStyle = '#18181b';
          ctx.beginPath();
          ctx.ellipse(0, 0, 9.5, 6.2, 0.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-6, -2);
          ctx.lineTo(6, 2);
          ctx.stroke();
          ctx.restore();
        }

        const [lockedOut, doorway] = ev.entities;
        if (doorway) drawEventPerson(doorway);
        if (lockedOut) drawEventPerson(lockedOut, { hatColor: '#18181b' });

        const lineToggle = Math.floor(time * 0.55) % 3;
        const msg =
          lineToggle === 0
            ? 'Open the door! Let me get my stuff!'
            : lineToggle === 1
            ? "You can't just kick me out!!"
            : 'Take your bag and get off my landing!!';
        drawStreetBubble(ctx, ev.x, ev.y - 38, msg, '#f97316');
        break;
      }

      case 'uc_money_argument': {
        const [cred, debt] = ev.entities;
        if (cred) drawEventPerson(cred, { hatColor: '#09090b' });
        if (debt) drawEventPerson(debt, { hatColor: '#1e3a8a' });
        const fighting = Boolean(ev.escalatedToFight && ev.age >= 3.2);
        if (fighting && cred && ev.fighterWeapon) {
          ctx.save();
          ctx.translate(cred.x + 10, cred.y + 4);
          ctx.fillStyle = ev.fighterWeapon === 'bat' ? '#b45309' : '#e2e8f0';
          ctx.fillRect(0, -1.5, 11, 3);
          ctx.restore();
        }
        const phaseIdx = Math.floor(time * 0.6) % 3;
        const line = fighting
          ? phaseIdx % 2 === 0
            ? 'Run my money RIGHT NOW!!'
            : 'Swing then bruv, I got nothing!!'
          : phaseIdx === 0
          ? "Where's my money?!"
          : phaseIdx === 1
          ? "My Universal Credit hasn't dropped yet!"
          : 'You owe me cash from last week!';
        drawStreetBubble(ctx, ev.x, ev.y - 38, line, fighting ? '#ef4444' : '#fbbf24');
        break;
      }

      case 'phone_snatch': {
        const [thief, victim] = ev.entities;
        if (thief) {
          drawEventPerson(thief, {
            hatColor: '#09090b',
            holdingPhone: !ev.phoneDropped,
          });
          if (!thief.ko) {
            drawStreetBubble(ctx, thief.x, thief.y - 32, 'HAHA EASY LICK! RUN IT!', '#ef4444');
          }
        }
        if (victim) {
          drawEventPerson(victim);
          const vMsg = ev.resolved
            ? 'Bless you mate, lifesaver!'
            : ev.phonePickedUp
            ? 'You got it?! Bring it here [E]!'
            : 'Stop him, he took my iPhone!';
          drawStreetBubble(ctx, victim.x, victim.y - 34, vMsg, ev.resolved ? '#34d399' : '#fbbf24');
        }
        break;
      }

      case 'surron_wheelie_scatter': {
        const drawMiniSurron = (ent: AmbientEntity, wheelieLift: number) => {
          ctx.save();
          ctx.translate(ent.x, ent.y - wheelieLift);
          ctx.rotate(ent.angle);
          // Compact electric Sur-Ron frame + chunky tyres
          ctx.fillStyle = '#09090b';
          ctx.fillRect(-14, -3, 28, 6);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(-7, -4.5, 14, 9);
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(-3, -3, 6, 6);
          ctx.restore();
          drawEventPerson(ent, { hatColor: '#09090b' });
        };
        const [r1, r2] = ev.entities;
        const wBob = ev.policeSirenActive ? 0 : Math.abs(Math.sin(time * 5)) * 4;
        if (r1) drawMiniSurron(r1, wBob);
        if (r2) drawMiniSurron(r2, 4 - wBob);
        if (ev.policeSirenActive) {
          const carX = ev.carX ?? ev.x - 95;
          const carY = ev.carY ?? ev.y + 36;
          const lift = computeVehicleLocalRoofLift(carX, carY, camX, camY, ev.carAngle ?? 0, 12);
          drawSculptedVehicle25D(ctx, {
            x: carX,
            y: carY,
            angle: ev.carAngle ?? 0,
            length: 68,
            width: 34,
            bodyColor: '#f8fafc',
            roofColor: '#1d4ed8',
            accentColor: '#facc15',
            modelId: 'police',
            policeArchetype: 'panda',
            sirenPhase: time * 9,
            ldx: lift.ldx,
            ldy: lift.ldy,
            lightsOn: true,
            hideBeam: true,
            time,
          });
          if (r1) drawStreetBubble(ctx, r1.x, r1.y - 34, 'FEDS! SCATTER DOWN THE CUT!!', '#ef4444');
        } else if (r1) {
          drawStreetBubble(ctx, r1.x, r1.y - 34, 'WATCH THIS WHEELIE DOWN THE AVE!', '#facc15');
        }
        break;
      }

      case 'tent_enforcement_arg': {
        // Draw weathered dome tent right behind the argument
        this.drawHomelessTentCamp(ctx, {
          id: 9999,
          x: ev.x + 8,
          y: ev.y - 16,
          angle: 0,
          shape: 'dome',
          tentColor: '#166534',
          bagColor: '#1e3a8a',
          hasBackpack: true,
          canCount: 2,
        });
        const [officer, sleeper, bystander] = ev.entities;
        if (officer) drawEventPerson(officer, { hiVisVest: true, policeCap: true });
        if (sleeper) drawEventPerson(sleeper, { hatColor: '#27272a' });
        if (bystander) drawEventPerson(bystander);
        const turn = Math.floor(time / 3.2) % 3;
        if (turn === 0 && officer) {
          drawStreetBubble(ctx, officer.x, officer.y - 34, "Council order — tent's gotta move", '#60a5fa');
        } else if (turn === 1 && bystander) {
          drawStreetBubble(ctx, bystander.x, bystander.y - 34, "Leave him alone! Where's he meant to sleep?!", '#34d399');
        } else if (sleeper) {
          drawStreetBubble(ctx, sleeper.x, sleeper.y - 34, "I ain't blocking nobody's door bruv!", '#fbbf24');
        }
        break;
      }

      case 'estate_balcony_row': {
        // Overflowing bin bags between the arguing estate neighbours
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(ev.x - 4, ev.y + 12, 6, 0, Math.PI * 2);
        ctx.arc(ev.x + 5, ev.y + 13, 5.5, 0, Math.PI * 2);
        ctx.fill();
        const [n1, n2] = ev.entities;
        if (n1) drawEventPerson(n1);
        if (n2) drawEventPerson(n2, { hatColor: '#18181b' });
        const slot = Math.floor(time / 2.8) % 2;
        if (slot === 0 && n1) {
          drawStreetBubble(ctx, n1.x, n1.y - 34, "Turn that drill bass down, it's 2am!", '#f97316');
        } else if (n2) {
          drawStreetBubble(ctx, n2.x, n2.y - 34, 'Who dumped six bin bags by my landing?!', '#fbbf24');
        }
        break;
      }

      case 'back_alley_trainer_deal': {
        const [seller, buyer] = ev.entities;
        // Open orange/white trainer shoebox on the tarmac before they split
        if (!ev.policeSirenActive) {
          ctx.fillStyle = '#ea580c';
          ctx.fillRect(ev.x - 6, ev.y + 8, 12, 8);
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(ev.x - 4, ev.y + 10, 8, 4);
        }
        if (seller) drawEventPerson(seller, { hatColor: '#09090b' });
        if (buyer) drawEventPerson(buyer, { hatColor: '#1e293b' });
        if (ev.policeSirenActive) {
          const carX = ev.carX ?? ev.x - 150;
          const carY = ev.carY ?? ev.y + 48;
          const lift = computeVehicleLocalRoofLift(carX, carY, camX, camY, ev.carAngle ?? 0, 12);
          drawSculptedVehicle25D(ctx, {
            x: carX,
            y: carY,
            angle: ev.carAngle ?? 0,
            length: 68,
            width: 34,
            bodyColor: '#f8fafc',
            roofColor: '#1d4ed8',
            accentColor: '#facc15',
            modelId: 'police',
            policeArchetype: 'panda',
            sirenPhase: time * 9,
            ldx: lift.ldx,
            ldy: lift.ldy,
            lightsOn: true,
            hideBeam: true,
            time,
          });
          if (seller) drawStreetBubble(ctx, seller.x, seller.y - 34, 'PANDA CAR! PACK THE CREPS & CUT!!', '#ef4444');
        } else if (seller) {
          drawStreetBubble(ctx, seller.x, seller.y - 34, 'Deadstock 95s — £140 cash right now', '#fbbf24');
        }
        break;
      }
    }
  }

  /**
   * Spawns estate locals walking muscular XL Bully & Staffy dogs on taut leads
   * strictly on wide High Street & council estate pavements (never on roads).
   */
  private spawnDogWalkers(map: MapData): void {
    const seeds: Array<{
      x: number;
      y: number;
      axis: 'x' | 'y';
      span: number;
      jacket: string;
      skin: string;
      breed: 'xl_bully' | 'staffy';
      dogName: string;
      coat: string;
    }> = [
      // Crow Heath High Street & Estate pavements near spawn
      { x: 12520, y: 12214, axis: 'x', span: 120, jacket: '#111827', skin: '#7c4a2d', breed: 'xl_bully', dogName: 'Tyson', coat: '#c8a97e' },
      { x: 11720, y: 12214, axis: 'x', span: 110, jacket: '#1e3a8a', skin: '#9a6342', breed: 'staffy', dogName: 'Rocco', coat: '#64748b' },
      { x: 12860, y: 11986, axis: 'x', span: 105, jacket: '#14532d', skin: '#5c341d', breed: 'xl_bully', dogName: 'Diesel', coat: '#45372e' },
      { x: 11540, y: 12460, axis: 'x', span: 95, jacket: '#374151', skin: '#d8a682', breed: 'staffy', dogName: 'Buster', coat: '#1f242c' },
      // Crow Heath Estate courtyard & Heron House walkway
      { x: 12340, y: 12640, axis: 'x', span: 90, jacket: '#0f172a', skin: '#6b3e26', breed: 'xl_bully', dogName: 'Tank', coat: '#9ca3af' },
      // Ashfield Brick Estate & Southgate walkways
      { x: 8540, y: 6340, axis: 'x', span: 95, jacket: '#4c1d95', skin: '#8d5524', breed: 'xl_bully', dogName: 'Brutus', coat: '#b89468' },
      { x: 13240, y: 12214, axis: 'x', span: 90, jacket: '#1f2937', skin: '#c68642', breed: 'staffy', dogName: 'Milo', coat: '#785a40' },
      // Blackthorn / East Estate pavement
      { x: 15460, y: 12214, axis: 'x', span: 100, jacket: '#7f1d1d', skin: '#5b331b', breed: 'xl_bully', dogName: 'Rambo', coat: '#52525b' },
    ];

    this.dogWalkers = seeds.map((s, idx) => {
      const snapped = snapSleeperToPavement(s.x, s.y, map, 24);
      const dogStart = snapSleeperToPavement(snapped.x + 22, snapped.y, map, 20);
      return {
        id: idx + 1,
        x: snapped.x,
        y: snapped.y,
        homeX: snapped.x,
        homeY: snapped.y,
        patrolAxis: s.axis,
        patrolSpan: s.span,
        patrolDir: idx % 2 === 0 ? 1 : -1,
        angle: idx % 2 === 0 ? 0 : Math.PI,
        walkPhase: idx * 1.15,
        ownerJacket: s.jacket,
        ownerSkin: s.skin,
        dogBreed: s.breed,
        dogName: s.dogName,
        dogCoat: s.coat,
        dogX: dogStart.x,
        dogY: dogStart.y,
        dogAngle: idx % 2 === 0 ? 0 : Math.PI,
        barkTimer: 0,
        barkText: null,
        ownerText: null,
      };
    });
  }

  /**
   * Triggers nearby estate XL Bully / Staffy dogs to bark defensively and pull
   * on their leads whenever a street fight or melee clash erupts nearby.
   */
  public triggerNearbyDogBarks(fx: number, fy: number, radius = 230): void {
    const rSq = radius * radius;
    for (let i = 0; i < this.dogWalkers.length; i++) {
      const w = this.dogWalkers[i];
      const dx = fx - w.dogX;
      const dy = fy - w.dogY;
      if (dx * dx + dy * dy <= rSq) {
        w.barkTimer = 3.2;
        w.dogAngle = Math.atan2(dy, dx);
        w.angle = w.dogAngle;
        w.barkText = w.dogBreed === 'xl_bully' ? 'WOOF! WOOF! GRRR!' : 'WOOF! ARF! WOOF!';
        w.ownerText = `Oi! Back up, ${w.dogName}'s gonna bite!`;
      }
    }
  }

  private updateDogWalkers(dt: number, px: number, py: number, map: MapData): void {
    const scrapActive = this.pavementScrap?.active;
    const scrapX = scrapActive ? this.pavementScrap.x : 0;
    const scrapY = scrapActive ? this.pavementScrap.y : 0;

    for (let i = 0; i < this.dogWalkers.length; i++) {
      const w = this.dogWalkers[i];
      // Distance gate: skip far walkers to keep mobile frame times locked at 60fps
      if (Math.abs(w.x - px) > 1500 || Math.abs(w.y - py) > 1500) continue;

      if (scrapActive && w.barkTimer <= 0.15) {
        const sdx = scrapX - w.x;
        const sdy = scrapY - w.y;
        if (sdx * sdx + sdy * sdy <= 240 * 240) {
          w.barkTimer = 2.6;
          w.dogAngle = Math.atan2(sdy, sdx);
          w.angle = w.dogAngle;
          w.barkText = 'WOOF! WOOF! GRRR!';
          w.ownerText = `Easy ${w.dogName}! Leave it!`;
        }
      }

      if (w.barkTimer > 0) {
        w.barkTimer = Math.max(0, w.barkTimer - dt);
        w.walkPhase += dt * 11;
        // Dog strains forward on taut lead while owner braces back
        const strain = 25 + Math.sin(w.walkPhase * 1.8) * 3.5;
        const candDogX = w.x + Math.cos(w.dogAngle) * strain;
        const candDogY = w.y + Math.sin(w.dogAngle) * strain;
        if (isValidPavementCampSpot(candDogX, candDogY, map, 16)) {
          w.dogX = candDogX;
          w.dogY = candDogY;
        }
        if (w.barkTimer <= 0) {
          w.barkText = null;
          w.ownerText = null;
        }
        continue;
      }

      // Calm pavement walk strictly off-road
      const speed = 34;
      const step = speed * dt * w.patrolDir;
      const nextX = w.patrolAxis === 'x' ? w.x + step : w.x;
      const nextY = w.patrolAxis === 'y' ? w.y + step : w.y;
      const offset = w.patrolAxis === 'x' ? nextX - w.homeX : nextY - w.homeY;

      const leadDist = w.dogBreed === 'xl_bully' ? 23 : 20;
      const moveAngle =
        w.patrolAxis === 'x'
          ? w.patrolDir > 0
            ? 0
            : Math.PI
          : w.patrolDir > 0
            ? Math.PI / 2
            : -Math.PI / 2;
      const nextDogX = nextX + Math.cos(moveAngle) * leadDist;
      const nextDogY = nextY + Math.sin(moveAngle) * leadDist;

      if (
        Math.abs(offset) > w.patrolSpan ||
        !isValidPavementCampSpot(nextX, nextY, map, 22) ||
        !isValidPavementCampSpot(nextDogX, nextDogY, map, 18)
      ) {
        w.patrolDir = (w.patrolDir * -1) as 1 | -1;
        w.angle =
          w.patrolAxis === 'x'
            ? w.patrolDir > 0
              ? 0
              : Math.PI
            : w.patrolDir > 0
              ? Math.PI / 2
              : -Math.PI / 2;
        w.dogAngle = w.angle;
      } else {
        w.x = nextX;
        w.y = nextY;
        w.angle = moveAngle;
        w.dogAngle = moveAngle;
        w.walkPhase += dt * 6.2;
        const sway = Math.sin(w.walkPhase * 0.7) * 3.2;
        const perpX = -Math.sin(moveAngle) * sway;
        const perpY = Math.cos(moveAngle) * sway;
        const swayedDogX = nextDogX + perpX;
        const swayedDogY = nextDogY + perpY;
        if (isValidPavementCampSpot(swayedDogX, swayedDogY, map, 16)) {
          w.dogX = swayedDogX;
          w.dogY = swayedDogY;
        } else {
          w.dogX = nextDogX;
          w.dogY = nextDogY;
        }
      }
    }
  }

  private drawDogWalkers(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number
  ): void {
    for (let i = 0; i < this.dogWalkers.length; i++) {
      const w = this.dogWalkers[i];
      if (!isInViewportFrustum(w.x, w.y, 70, 70, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }

      const barking = w.barkTimer > 0;
      // 1. Taut chain/leather lead from owner's hand to dog's collar
      const handX = w.x + Math.cos(w.angle + 0.35) * 8;
      const handY = w.y + Math.sin(w.angle + 0.35) * 8;
      const collarX = w.dogX + Math.cos(w.dogAngle) * 4;
      const collarY = w.dogY + Math.sin(w.dogAngle) * 4;
      const midX = (handX + collarX) * 0.5;
      const midY = (handY + collarY) * 0.5 + (barking ? 0 : 4.2);

      ctx.save();
      ctx.strokeStyle = w.dogBreed === 'xl_bully' ? '#d4d4d8' : '#78350f';
      ctx.lineWidth = w.dogBreed === 'xl_bully' ? 2.1 : 1.7;
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.quadraticCurveTo(midX, midY, collarX, collarY);
      ctx.stroke();
      ctx.restore();

      // 2. Muscular XL Bully or Staffy dog in 2.5D top-down view
      const isBully = w.dogBreed === 'xl_bully';
      const bodyLen = isBully ? 16.5 : 13.5;
      const chestHalf = isBully ? 6.6 : 5.1;
      const trot = Math.sin(w.walkPhase * 1.45) * (barking ? 2.6 : 1.8);

      ctx.save();
      ctx.translate(w.dogX, w.dogY);
      ctx.rotate(w.dogAngle);

      // Soft contact shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 2, bodyLen * 0.62, chestHalf + 1.4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Trotting paws
      ctx.fillStyle = w.dogCoat;
      ctx.fillRect(3 + trot, -chestHalf - 1.2, 4.2, 2.4);
      ctx.fillRect(3 - trot, chestHalf - 1.2, 4.2, 2.4);
      ctx.fillRect(-bodyLen * 0.45 - trot, -chestHalf + 0.4, 3.8, 2.2);
      ctx.fillRect(-bodyLen * 0.45 + trot, chestHalf - 2.6, 3.8, 2.2);

      // Bristled / wagging tail
      const tailWag = Math.sin(time * (barking ? 18 : 9) + w.id) * 0.4;
      ctx.strokeStyle = w.dogCoat;
      ctx.lineWidth = isBully ? 2.5 : 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-bodyLen * 0.5, 0);
      ctx.lineTo(-bodyLen * 0.82, Math.sin(tailWag) * 4.5);
      ctx.stroke();

      // Broad muscular shoulders & tapered hindquarters
      ctx.fillStyle = w.dogCoat;
      ctx.beginPath();
      ctx.ellipse(-2.5, 0, bodyLen * 0.46, chestHalf * 0.82, 0, 0, Math.PI * 2);
      ctx.ellipse(3.0, 0, bodyLen * 0.34, chestHalf, 0, 0, Math.PI * 2);
      ctx.fill();

      // Chunky collar (gold/brass chain on XL Bully, red leather on Staffy)
      ctx.strokeStyle = isBully ? '#f59e0b' : '#b91c1c';
      ctx.lineWidth = isBully ? 2.6 : 2.0;
      ctx.beginPath();
      ctx.moveTo(5.6, -chestHalf * 0.72);
      ctx.lineTo(5.6, chestHalf * 0.72);
      ctx.stroke();

      // Blocky head + broad muzzle + cropped/folded ears
      const headR = isBully ? 5.2 : 4.2;
      ctx.fillStyle = w.dogCoat;
      ctx.beginPath();
      ctx.arc(8.6, 0, headR, 0, Math.PI * 2);
      ctx.fill();
      // Muzzle snout
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.roundRect(11.4, -2.6, isBully ? 3.8 : 3.1, 5.2, 1.8);
      ctx.fill();
      // Ears
      ctx.fillStyle = w.dogCoat;
      ctx.beginPath();
      ctx.arc(7.2, -headR * 0.86, 1.9, 0, Math.PI * 2);
      ctx.arc(7.2, headR * 0.86, 1.9, 0, Math.PI * 2);
      ctx.fill();
      // Barking mouth pulse
      if (barking && Math.sin(time * 24) > 0) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(14.5, 0, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 3. Estate local owner
      drawArticulatedEventPerson(ctx, {
        x: w.x,
        y: w.y,
        angle: w.angle,
        jacketColor: w.ownerJacket,
        pantsColor: '#111827',
        skinTone: w.ownerSkin,
        phase: w.walkPhase,
        hatColor: '#09090b',
      });

      // 4. Defensive bark & owner shout bubbles during nearby fights
      if (barking && w.barkText) {
        drawStreetBubble(ctx, w.dogX, w.dogY - 22, w.barkText, '#f59e0b');
        if (w.ownerText) {
          drawStreetBubble(ctx, w.x, w.y - 36, w.ownerText, '#f8fafc');
        }
      }
    }
  }
}

function drawArticulatedEventPerson(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    angle: number;
    jacketColor: string;
    pantsColor: string;
    skinTone: string;
    phase: number;
    ko?: boolean;
    hatColor?: string;
    hiVisVest?: boolean;
    policeCap?: boolean;
    holdingPhone?: boolean;
    kneeling?: boolean;
  }
): void {
  const stride = opts.ko || opts.kneeling ? 0 : Math.sin(opts.phase) * 4.5;
  const bob = opts.ko || opts.kneeling ? 0 : Math.abs(Math.sin(opts.phase)) * 1.4;
  ctx.save();
  ctx.translate(opts.x, opts.y - bob);
  ctx.rotate(opts.angle);
  if (opts.ko) {
    ctx.globalAlpha = 0.62;
  }

  // Soft contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, 2, opts.kneeling ? 8 : 9, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Articulated swinging legs & white/dark trainers
  if (!opts.kneeling) {
    ctx.fillStyle = opts.pantsColor;
    ctx.beginPath();
    ctx.roundRect(-2 + stride * 0.8, -5.5, 6.5, 4, 2);
    ctx.roundRect(-2 - stride * 0.8, 1.5, 6.5, 4, 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(3.2 + stride * 0.8, -5, 2.6, 3);
    ctx.fillRect(3.2 - stride * 0.8, 2, 2.6, 3);
  }

  // Swinging arms & hands
  const armSwing = opts.holdingPhone ? 5.5 : opts.kneeling ? 5.2 : -stride * 0.7;
  ctx.fillStyle = opts.jacketColor;
  ctx.beginPath();
  ctx.roundRect(-3 + armSwing * 0.55, -10.5, 7, 3.6, 1.8);
  ctx.roundRect(-3 - (opts.holdingPhone ? -3.5 : armSwing * 0.55), 6.9, 7, 3.6, 1.8);
  ctx.fill();
  ctx.fillStyle = opts.skinTone;
  ctx.beginPath();
  ctx.arc(4.2 + armSwing * 0.55, -8.7, 2.1, 0, Math.PI * 2);
  ctx.arc(4.2 - (opts.holdingPhone ? -3.5 : armSwing * 0.55), 8.7, 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Puffer jacket shoulders & torso
  ctx.fillStyle = opts.jacketColor;
  ctx.beginPath();
  ctx.roundRect(-6.5, -8.5, 13, 17, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Optional hi-vis waistcoat (Traffic Warden / Clamper / Met Police / Guard)
  if (opts.hiVisVest) {
    ctx.fillStyle = '#bef264';
    ctx.beginPath();
    ctx.roundRect(-5.2, -7.2, 10.4, 14.4, 3.2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-4.5, -5.5, 9, 1.8);
    ctx.fillRect(-4.5, 3.7, 9, 1.8);
  }

  // Head + hair/cap/Met chequered hat
  ctx.fillStyle = opts.skinTone;
  ctx.beginPath();
  ctx.arc(1.2, 0, 4.7, 0, Math.PI * 2);
  ctx.fill();

  if (opts.policeCap) {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0.4, 0, 4.6, 0, Math.PI * 2);
    ctx.fill();
    // Sillitoe chequered band on Met cap
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.arc(0.8, 0, 4.0, -1.1, 1.1);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (opts.hatColor) {
    ctx.fillStyle = opts.hatColor;
    ctx.beginPath();
    ctx.arc(0.2, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Cap peak
    ctx.fillRect(3.2, -3.2, 3.2, 6.4);
  } else {
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(-0.4, 0, 4.2, Math.PI * 0.45, Math.PI * 1.55);
    ctx.fill();
  }

  // Glowing smartphone held up (Drill video cameraman / car meet spectator)
  if (opts.holdingPhone) {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(7.5, -2.5, 4, 5);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(7.5, -2.5, 4, 5);
  }

  ctx.restore();
}

function drawArticulatedBulldog(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  phase: number
): void {
  const gallop = Math.sin(phase * 1.8) * 3.4;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 11, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // 4 pumping bulldog legs & white paws
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.roundRect(4 + gallop * 0.7, -7.2, 4.8, 3, 1.4); // front-left
  ctx.roundRect(4 - gallop * 0.7, 4.2, 4.8, 3, 1.4); // front-right
  ctx.roundRect(-8 - gallop * 0.7, -6.8, 4.8, 3, 1.4); // rear-left
  ctx.roundRect(-8 + gallop * 0.7, 3.8, 4.8, 3, 1.4); // rear-right
  ctx.fill();

  // Wagging stub tail
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-9, 0);
  ctx.lineTo(-12.5, Math.sin(phase * 3) * 2.5);
  ctx.stroke();

  // Stocky brindle torso + white chest patch
  ctx.fillStyle = '#92400e';
  ctx.beginPath();
  ctx.ellipse(-1, 0, 8.8, 5.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(2.5, 0, 4.5, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Red dog collar
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(5, -4.4);
  ctx.lineTo(5, 4.4);
  ctx.stroke();

  // Wide square bulldog head, floppy ears, dark snout
  ctx.fillStyle = '#b45309';
  ctx.beginPath();
  ctx.roundRect(5.2, -4.6, 6.8, 9.2, 3.2);
  ctx.fill();
  ctx.fillStyle = '#451a03';
  ctx.beginPath();
  ctx.ellipse(6.8, -5.0, 2.2, 1.5, -0.3, 0, Math.PI * 2);
  ctx.ellipse(6.8, 5.0, 2.2, 1.5, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.arc(11.6, 0, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawDetailedDeliveryMoped(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  time: number
): void {
  const pulse = 0.5 + 0.5 * Math.sin(time * 6);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Subtle interactive beacon ring on kerb
  ctx.fillStyle = `rgba(34, 211, 238, ${0.18 + pulse * 0.12})`;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 2.5, 19, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rubber front & rear tyres
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.roundRect(10, -2.8, 8.5, 5.6, 2.2);
  ctx.roundRect(-16, -3.0, 8.5, 6.0, 2.2);
  ctx.fill();

  // Sculpted dark-slate moped fairing & step-through floorboard
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(-12, -5.2, 24, 10.4, 4);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.roundRect(6, -5.6, 7.5, 11.2, 3.5);
  ctx.fill();

  // Leather saddle
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.roundRect(-9, -4.2, 12, 8.4, 3);
  ctx.fill();

  // Handlebars & twin mirrors
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(8, -8.8);
  ctx.lineTo(8, 8.8);
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(9.5, -8.5, 1.7, 0, Math.PI * 2);
  ctx.arc(9.5, 8.5, 1.7, 0, Math.PI * 2);
  ctx.fill();

  // Warm idling headlight & red tail lamp
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(14.2, 0, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(-13.5, -2.5, 2, 5);

  // Cyan insulated delivery thermal box on rear rack
  ctx.fillStyle = '#06b6d4';
  ctx.beginPath();
  ctx.roundRect(-18.5, -7.2, 12.5, 14.4, 2.2);
  ctx.fill();
  ctx.strokeStyle = '#083344';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#ecfeff';
  ctx.fillRect(-15.5, -4.5, 6.5, 2);
  ctx.fillRect(-15.5, 2.5, 6.5, 2);

  ctx.restore();
}

function drawStreetBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  borderColor: string
): void {
  ctx.save();
  ctx.font = '800 9px system-ui, -apple-system, sans-serif';
  const tw = Math.min(235, Math.max(66, ctx.measureText(text).width + 14));
  const bh = 17;
  ctx.fillStyle = 'rgba(10, 14, 22, 0.9)';
  ctx.beginPath();
  ctx.roundRect(x - tw * 0.5, y, tw, bh, 4);
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + bh * 0.5 + 0.5);
  ctx.restore();
}

/**
 * Renders a crisp 2.5D hooded rider weaving on a sculpted 125cc moped or matte-black Sur-Ron e-bike.
 */
function drawFleeingTwoWheelerRider(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  bikeKind: TwoWheelerChaseBikeKind,
  bikeColor: string,
  hoodColor: string,
  skinTone: string,
  weavePhase: number
): void {
  const lean = Math.sin(weavePhase) * 1.4;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Soft contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 18, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Front & rear rubber tyres
  ctx.fillStyle = '#090b10';
  if (bikeKind === 'surron') {
    // Knobby dirt/e-moto tyres
    ctx.fillRect(-17, -2.5, 10, 5.0);
    ctx.fillRect(8, -2.5, 10, 5.0);
  } else {
    ctx.fillRect(-15, -3.2, 9.5, 6.4);
    ctx.fillRect(6, -3.2, 9.5, 6.4);
  }

  // Sculpted chassis: sleek matte-black Sur-Ron frame + battery vs curved 125cc moped fairing
  if (bikeKind === 'surron') {
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.roundRect(-13, -3.8, 25, 7.6, 2.2);
    ctx.fill();
    // Gold/anodized inverted front fork & battery accent
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(6, -3.4, 5, 1.5);
    ctx.fillRect(6, 1.9, 5, 1.5);
    ctx.fillStyle = '#27272a';
    ctx.fillRect(-4, -3.1, 9, 6.2);
  } else {
    ctx.fillStyle = bikeColor;
    ctx.beginPath();
    ctx.roundRect(-14, -6.2, 27, 12.4, 4.5);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // Scooter front legshield + warm headlight
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-10, -4.4, 13, 8.8, 3);
    ctx.fill();
  }

  // Handlebars + LED headlight + red tail brake light
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(9, -8.8);
  ctx.lineTo(9, 8.8);
  ctx.stroke();
  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.arc(15.5, 0, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(-15.5, -2.2, 2.2, 4.4);

  // Articulated hooded rider leaning into the weave!
  ctx.translate(0, lean);
  ctx.fillStyle = hoodColor;
  // Arms gripping handlebars
  ctx.beginPath();
  ctx.roundRect(0, -8.4, 9.5, 3.0, 1.4);
  ctx.roundRect(0, 5.4, 9.5, 3.0, 1.4);
  ctx.fill();
  // Dark puffer/hoodie torso
  ctx.beginPath();
  ctx.roundRect(-7.5, -7.2, 12.5, 14.4, 4.5);
  ctx.fill();
  // Pulled-up black hoodie hood + balaclava mask
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(0.5, 0, 5.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = skinTone;
  ctx.fillRect(3.2, -1.6, 1.6, 3.2); // balaclava eye slit

  ctx.restore();
}

