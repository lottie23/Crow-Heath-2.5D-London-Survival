import React from 'react';

export type StoryCharacterId = 'DEVON' | 'MARCIA' | 'KIERAN' | 'RAY' | 'DREZ' | 'MERCER' | 'DOCTOR';

export interface CharacterProfile {
  id: StoryCharacterId;
  name: string;
  role: string;
  turf: string;
  status: string;
  bio: string;
  accentHex: string;
  badgeBg: string;
  voicePitch: number;
  voiceRate: number;
  preferFemaleVoice?: boolean;
  /** Locked top-down 2.5D map sprite palette matching portrait 1:1 */
  sprite: {
    skin: string;
    hair: string;
    jacket: string;
    accent: string;
    headwear?: 'none' | 'headwrap' | 'beanie' | 'skimask';
  };
}

export const CHARACTER_BIO_ORDER: readonly StoryCharacterId[] = [
  'DEVON',
  'MARCIA',
  'RAY',
  'KIERAN',
  'DREZ',
  'MERCER',
];

export const CHARACTER_PROFILES: Record<StoryCharacterId, CharacterProfile> = {
  DEVON: {
    id: 'DEVON',
    name: 'DEVON',
    role: 'PROTAGONIST · AGE 19',
    turf: 'Crow Heath Estate',
    status: 'ACTIVE · STACKING £30,000',
    bio: "19, Crow Heath Estate. Trying to stack £30,000 for his mum's private heart surgery without getting nicked or smoked by B-Block.",
    accentHex: '#d97706',
    badgeBg: 'rgba(217, 119, 6, 0.16)',
    voicePitch: 0.96,
    voiceRate: 1.04,
    sprite: {
      skin: '#5c3520',
      hair: '#111318',
      jacket: '#181c24',
      accent: '#9ca3af',
      headwear: 'none',
    },
  },
  MARCIA: {
    id: 'MARCIA',
    name: 'MARCIA',
    role: "DEVON'S MUM · NHS CLEANER",
    turf: 'Crow Heath Towers (Flat 4B)',
    status: 'AWAITING HEART SURGERY',
    bio: "Hardworking NHS cleaner living in Crow Heath; hiding how critical her heart condition really is so Devon doesn't throw his life away.",
    accentHex: '#34d399',
    badgeBg: 'rgba(27, 94, 58, 0.24)',
    voicePitch: 1.18,
    voiceRate: 0.96,
    preferFemaleVoice: true,
    sprite: {
      skin: '#7c4b2d',
      hair: '#1e1b2e',
      jacket: '#6d4c66',
      accent: '#93c5fd',
      headwear: 'headwrap',
    },
  },
  KIERAN: {
    id: 'KIERAN',
    name: 'KIERAN',
    role: 'DAY-ONE · BEST MATE',
    turf: 'Crow Heath Estate',
    status: 'RIDE-OR-DIE · SUR-RON RUNNER',
    bio: "Devon's loyal ride-or-die from the block; fast on a Sur-Ron, reckless when pressured.",
    accentHex: '#22c55e',
    badgeBg: 'rgba(34, 197, 94, 0.16)',
    voicePitch: 1.06,
    voiceRate: 1.1,
    sprite: {
      skin: '#a46c46',
      hair: '#161414',
      jacket: '#14532d',
      accent: '#cbd5e1',
      headwear: 'none',
    },
  },
  RAY: {
    id: 'RAY',
    name: 'RAY',
    role: 'OG / MENTOR · MECHANIC',
    turf: 'Southgate Viaduct Arches',
    status: 'TRUSTED PLUG · ARCH 13',
    bio: 'Southgate Viaduct mechanic and old-school earner; supplies Devon with blades, safe houses, and warnings about dirty money.',
    accentHex: '#fbbf24',
    badgeBg: 'rgba(251, 191, 36, 0.16)',
    voicePitch: 0.84,
    voiceRate: 0.97,
    sprite: {
      skin: '#492918',
      hair: '#0f1115',
      jacket: '#2c1e18',
      accent: '#d97706',
      headwear: 'beanie',
    },
  },
  DREZ: {
    id: 'DREZ',
    name: 'DREZ',
    role: 'B-BLOCK KINGPIN',
    turf: 'Blackthorn Estate',
    status: 'HOSTILE · ARMED ENFORCERS',
    bio: 'Ruthless Blackthorn Estate shot-caller running corners with armed enforcers and dirty police protection.',
    accentHex: '#ef4444',
    badgeBg: 'rgba(239, 68, 68, 0.18)',
    voicePitch: 0.78,
    voiceRate: 1.02,
    sprite: {
      skin: '#7c4c2f',
      hair: '#0a0a0c',
      jacket: '#111317',
      accent: '#dc2626',
      headwear: 'skimask',
    },
  },
  MERCER: {
    id: 'MERCER',
    name: 'DS MERCER',
    role: 'CORRUPT TRIDENT DETECTIVE',
    turf: 'Crow Heath Police Station',
    status: 'DIRTY MET · ON DREZ PAYROLL',
    bio: "Dirty Met detective on Drez's payroll, using raids and spike strips to wipe out B-Block's rivals and keep Crow Heath locked down.",
    accentHex: '#38bdf8',
    badgeBg: 'rgba(56, 189, 248, 0.16)',
    voicePitch: 0.88,
    voiceRate: 0.99,
    sprite: {
      skin: '#ddb69e',
      hair: '#6b7280',
      jacket: '#27303c',
      accent: '#1d4ed8',
      headwear: 'none',
    },
  },
  DOCTOR: {
    id: 'DOCTOR',
    name: 'DR. PATEL',
    role: 'CARDIAC SURGEON · NHS',
    turf: 'Crow Heath General Hospital',
    status: 'A&E / PRIVATE CARDIOLOGY',
    bio: 'Senior South London cardiac consultant overseeing Marcia’s urgent heart operation at Crow Heath General.',
    accentHex: '#14b8a6',
    badgeBg: 'rgba(20, 184, 166, 0.16)',
    voicePitch: 0.94,
    voiceRate: 0.96,
    sprite: {
      skin: '#c69775',
      hair: '#1e293b',
      jacket: '#f8fafc',
      accent: '#0d9488',
      headwear: 'none',
    },
  },
};

export interface CharacterPortraitProps {
  characterId: StoryCharacterId;
  size?: number;
  speaking?: boolean;
  className?: string;
}

/**
 * Locked, reusable SVG character portrait renderer for Crow Heath Story Mode.
 * Guarantees 100% consistent face, hairstyle, skin tone, and outfit across
 * cutscenes, mission briefings, live mid-mission comms banners, and SMS texts.
 */
export const CharacterPortrait: React.FC<CharacterPortraitProps> = ({
  characterId,
  size = 72,
  speaking = false,
  className = '',
}) => {
  const profile = CHARACTER_PROFILES[characterId];
  const uid = `chp_${characterId.toLowerCase()}`;

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-lg border-2 bg-[#0c1017] select-none ${className}`}
      style={{
        width: size,
        height: size,
        borderColor: speaking ? profile.accentHex : 'rgba(148, 163, 184, 0.45)',
        boxShadow: speaking
          ? `0 0 18px ${profile.accentHex}55, inset 0 0 12px rgba(0,0,0,0.65)`
          : 'inset 0 0 12px rgba(0,0,0,0.65)',
      }}
      role="img"
      aria-label={`${profile.name} portrait`}
      data-testid={`portrait-${characterId.toLowerCase()}`}
    >
      <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        className="block w-full h-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id={`${uid}_bg`} cx="50%" cy="32%" r="72%">
            <stop offset="0%" stopColor={profile.accentHex} stopOpacity="0.34" />
            <stop offset="55%" stopColor="#161c26" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#090c12" stopOpacity="1" />
          </radialGradient>
          <linearGradient id={`${uid}_rim`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.35" />
          </linearGradient>
        </defs>

        {/* Moody South London backdrop */}
        <rect x="0" y="0" width="100" height="100" fill={`url(#${uid}_bg)`} />
        {/* Subtle brickwork / rain-lit bokeh horizon */}
        <g opacity="0.14">
          <rect x="0" y="64" width="100" height="36" fill="#05070b" />
          <line x1="0" y1="64" x2="100" y2="64" stroke={profile.accentHex} strokeWidth="0.8" />
        </g>

        {characterId === 'DEVON' && (
          <g>
            {/* Matte-black puffer jacket shoulders & quilted baffles */}
            <path d="M10 100 C12 76 24 68 38 66 L62 66 C76 68 88 76 90 100 Z" fill="#151821" stroke="#090b10" strokeWidth="1.8" />
            <path d="M16 83 Q30 79 40 82 M60 82 Q70 79 84 83" stroke="#2a3142" strokeWidth="1.6" fill="none" />
            <path d="M14 93 Q30 89 41 92 M59 92 Q70 89 86 93" stroke="#252c3b" strokeWidth="1.6" fill="none" />
            {/* Grey hoodie collar & inner chest under puffer */}
            <path d="M32 67 C34 75 40 84 50 86 C60 84 66 75 68 67 L63 64 L37 64 Z" fill="#6b7280" stroke="#374151" strokeWidth="1.3" />
            <path d="M39 74 L43 99 L57 99 L61 74 Z" fill="#4b5563" />
            {/* Thin gleaming gold chain */}
            <path d="M40 70 Q50 84 60 70" fill="none" stroke="#facc15" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M41 70.5 Q50 83 59 70.5" fill="none" stroke="#fef08a" strokeWidth="0.6" strokeLinecap="round" />
            {/* Neck */}
            <rect x="42" y="55" width="16" height="16" rx="5" fill="#4a2817" />
            {/* Ears */}
            <ellipse cx="29" cy="43" rx="3.4" ry="5.5" fill="#522e1b" />
            <ellipse cx="71" cy="43" rx="3.4" ry="5.5" fill="#522e1b" />
            {/* Head (rich dark-brown skin) */}
            <path d="M31 32 C31 19 69 19 69 32 L68 47 C68 58 58 65 50 65 C42 65 32 58 32 47 Z" fill="#5c3520" stroke="#2b160c" strokeWidth="1.3" />
            {/* Subtle warm highlight on cheekbones */}
            <path d="M34 45 Q38 42 42 45" fill="none" stroke="#78482e" strokeWidth="1.5" opacity="0.55" />
            <path d="M58 45 Q62 42 66 45" fill="none" stroke="#78482e" strokeWidth="1.5" opacity="0.55" />
            {/* Sharp black fade haircut with crisp hairline */}
            <path d="M31 35 C30 22 36 14 50 14 C64 14 70 22 69 35 L67 35 L66 26 L34 26 L33 35 Z" fill="#0d0f14" />
            <path d="M31 35 L33 35 L34 29 L31 31 Z" fill="#1f232c" opacity="0.7" />
            <path d="M69 35 L67 35 L66 29 L69 31 Z" fill="#1f232c" opacity="0.7" />
            {/* Serious determined eyebrows & intense eyes */}
            <path d="M36 37 L46 39" stroke="#111318" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M64 37 L54 39" stroke="#111318" strokeWidth="2.4" strokeLinecap="round" />
            <ellipse cx="41.5" cy="42" rx="3.6" ry="2.2" fill="#f8fafc" />
            <ellipse cx="58.5" cy="42" rx="3.6" ry="2.2" fill="#f8fafc" />
            <circle cx="42" cy="42" r="1.7" fill="#181210" />
            <circle cx="58" cy="42" r="1.7" fill="#181210" />
            <circle cx="42.5" cy="41.4" r="0.55" fill="#ffffff" />
            <circle cx="58.5" cy="41.4" r="0.55" fill="#ffffff" />
            {/* Nose */}
            <path d="M50 40 L48.5 49 Q50 51 51.5 49" fill="none" stroke="#361c10" strokeWidth="1.5" strokeLinecap="round" />
            {/* Determined closed mouth */}
            <path d="M44 55.5 Q50 54.5 56 55.5" fill="none" stroke="#2e160d" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M46 57.5 Q50 58.6 54 57.5" fill="none" stroke="#75432c" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'MARCIA' && (
          <g>
            {/* NHS light-blue hospital gown underneath */}
            <path d="M12 100 C15 77 28 68 50 68 C72 68 85 77 88 100 Z" fill="#93c5fd" stroke="#1e3a5f" strokeWidth="1.4" />
            {/* Floral warm plum cardigan draped over hospital gown */}
            <path d="M10 100 C12 77 24 68 38 67 L43 100 Z" fill="#6b3d59" stroke="#3b1f31" strokeWidth="1.3" />
            <path d="M90 100 C88 77 76 68 62 67 L57 100 Z" fill="#6b3d59" stroke="#3b1f31" strokeWidth="1.3" />
            {/* Small cardigan floral dots */}
            <circle cx="22" cy="83" r="2.2" fill="#f9a8d4" opacity="0.85" />
            <circle cx="29" cy="91" r="1.8" fill="#fde68a" opacity="0.85" />
            <circle cx="76" cy="82" r="2.2" fill="#f9a8d4" opacity="0.85" />
            <circle cx="71" cy="92" r="1.8" fill="#86efac" opacity="0.85" />
            {/* White NHS hospital patient wristband resting visibly near chest/hand */}
            <g transform="translate(61 88) rotate(-14)">
              <rect x="0" y="0" width="16" height="5.5" rx="2" fill="#f8fafc" stroke="#94a3b8" strokeWidth="0.9" />
              <rect x="2.5" y="1.6" width="5" height="2.2" fill="#005eb8" />
              <line x1="9" y1="2.7" x2="14" y2="2.7" stroke="#334155" strokeWidth="0.9" />
            </g>
            {/* Neck */}
            <rect x="43" y="56" width="14" height="14" rx="5" fill="#683d23" />
            {/* Warm gold stud earrings */}
            <circle cx="30" cy="48" r="2" fill="#fbbf24" />
            <circle cx="70" cy="48" r="2" fill="#fbbf24" />
            {/* Head (warm brown skin) */}
            <path d="M32 34 C32 22 68 22 68 34 L67 48 C67 59 58 66 50 66 C42 66 33 59 33 48 Z" fill="#7c4b2d" stroke="#3c2212" strokeWidth="1.3" />
            {/* Neat dark headwrap with graceful folds */}
            <path d="M27 36 C25 18 37 11 50 11 C63 11 75 18 73 36 C67 28 33 28 27 36 Z" fill="#1e1b2e" stroke="#0c0a14" strokeWidth="1.4" />
            <path d="M32 24 Q50 17 68 24" fill="none" stroke="#4338ca" strokeWidth="1.6" opacity="0.55" />
            <path d="M30 30 Q50 23 70 30" fill="none" stroke="#312e81" strokeWidth="1.5" opacity="0.7" />
            <ellipse cx="50" cy="18" rx="9" ry="4.5" fill="#27233b" />
            {/* Loving tired eyes & gentle brows */}
            <path d="M36 39 Q41 36.5 46 38.5" fill="none" stroke="#1f130d" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M54 38.5 Q59 36.5 64 39" fill="none" stroke="#1f130d" strokeWidth="1.8" strokeLinecap="round" />
            <ellipse cx="41.5" cy="43" rx="3.5" ry="2.2" fill="#f8fafc" />
            <ellipse cx="58.5" cy="43" rx="3.5" ry="2.2" fill="#f8fafc" />
            <circle cx="41.8" cy="43.2" r="1.6" fill="#23140c" />
            <circle cx="58.2" cy="43.2" r="1.6" fill="#23140c" />
            <circle cx="42.4" cy="42.5" r="0.55" fill="#ffffff" />
            <circle cx="58.8" cy="42.5" r="0.55" fill="#ffffff" />
            {/* Subtle tired under-eye lines */}
            <path d="M38 46.2 Q41.5 47.4 45 46" fill="none" stroke="#53301b" strokeWidth="0.9" opacity="0.75" />
            <path d="M55 46 Q58.5 47.4 62 46.2" fill="none" stroke="#53301b" strokeWidth="0.9" opacity="0.75" />
            {/* Nose & gentle caring smile */}
            <path d="M50 41 L49 49.5 Q50 51 51 49.5" fill="none" stroke="#4f2c17" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M43.5 55 Q50 59.5 56.5 55" fill="none" stroke="#472115" strokeWidth="1.9" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'KIERAN' && (
          <g>
            {/* Dark green Nike-style tech-fleece hoodie */}
            <path d="M10 100 C13 76 26 67 40 66 L60 66 C74 67 87 76 90 100 Z" fill="#14532d" stroke="#052e16" strokeWidth="1.6" />
            {/* Tech-fleece chevron chest seam & zip */}
            <path d="M22 86 L50 76 L78 86" fill="none" stroke="#0f3d21" strokeWidth="2.4" />
            <line x1="50" y1="74" x2="50" y2="100" stroke="#092414" strokeWidth="2" />
            {/* Raised hoodie collar */}
            <path d="M33 66 C34 74 42 78 50 78 C58 78 66 74 67 66 L64 62 L36 62 Z" fill="#166534" stroke="#052e16" strokeWidth="1.2" />
            {/* Silver chain */}
            <path d="M41 70 Q50 82 59 70" fill="none" stroke="#e2e8f0" strokeWidth="1.6" strokeLinecap="round" />
            {/* Neck */}
            <rect x="43" y="55" width="14" height="15" rx="5" fill="#8b5938" />
            {/* Ears */}
            <ellipse cx="30" cy="43" rx="3.2" ry="5.2" fill="#9a6440" />
            <ellipse cx="70" cy="43" rx="3.2" ry="5.2" fill="#9a6440" />
            {/* Head (light-brown skin) */}
            <path d="M32 33 C32 20 68 20 68 33 L67 48 C67 58 58 65 50 65 C42 65 33 58 33 48 Z" fill="#a66d46" stroke="#4f2f1b" strokeWidth="1.3" />
            {/* Neat braided cornrows */}
            <path d="M31 34 C31 18 40 13 50 13 C60 13 69 18 69 34 C64 25 36 25 31 34 Z" fill="#171413" />
            <g stroke="#3d3532" strokeWidth="1.2" fill="none" strokeLinecap="round">
              <path d="M36 29 Q39 19 42 15" />
              <path d="M43 27 Q45 18 47 14" />
              <path d="M50 26 L50 14" />
              <path d="M57 27 Q55 18 53 14" />
              <path d="M64 29 Q61 19 58 15" />
            </g>
            {/* Loyal street-smart eyes & confident half-smirk */}
            <path d="M36 37.5 Q41 35.5 46 38" fill="none" stroke="#18120e" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M54 38 Q59 35.5 64 37.5" fill="none" stroke="#18120e" strokeWidth="2.1" strokeLinecap="round" />
            <ellipse cx="41.5" cy="42" rx="3.5" ry="2.2" fill="#f8fafc" />
            <ellipse cx="58.5" cy="42" rx="3.5" ry="2.2" fill="#f8fafc" />
            <circle cx="42" cy="42" r="1.65" fill="#23160f" />
            <circle cx="58" cy="42" r="1.65" fill="#23160f" />
            <circle cx="42.5" cy="41.4" r="0.55" fill="#ffffff" />
            <circle cx="58.5" cy="41.4" r="0.55" fill="#ffffff" />
            <path d="M50 40 L48.8 49 Q50 50.8 51.2 49" fill="none" stroke="#663f26" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M43.5 55.5 Q51 58.2 57.5 53.8" fill="none" stroke="#4a2816" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'RAY' && (
          <g>
            {/* Dark leather bomber jacket with structured collar */}
            <path d="M9 100 C12 75 24 67 38 66 L62 66 C76 67 88 75 91 100 Z" fill="#261b17" stroke="#0c0806" strokeWidth="1.7" />
            {/* Leather sheen highlight */}
            <path d="M18 78 Q28 73 36 74" fill="none" stroke="#523b31" strokeWidth="2.2" opacity="0.65" />
            <path d="M82 78 Q72 73 64 74" fill="none" stroke="#523b31" strokeWidth="2.2" opacity="0.65" />
            {/* Dark crewneck & bomber zip */}
            <path d="M38 67 L46 99 L54 99 L62 67 Z" fill="#18181b" />
            <line x1="50" y1="74" x2="50" y2="100" stroke="#9ca3af" strokeWidth="1.3" strokeDasharray="2 2" />
            {/* Neck */}
            <rect x="42" y="56" width="16" height="14" rx="4" fill="#3a2013" />
            {/* Ears */}
            <ellipse cx="29" cy="43" rx="3.4" ry="5.4" fill="#442617" />
            <ellipse cx="71" cy="43" rx="3.4" ry="5.4" fill="#442617" />
            {/* Head (deep brown skin) */}
            <path d="M31 32 C31 20 69 20 69 32 L68 48 C68 59 58 66 50 66 C42 66 32 59 32 48 Z" fill="#4a2a19" stroke="#22120a" strokeWidth="1.3" />
            {/* Black knit beanie / low cap */}
            <path d="M27 32 C28 14 38 10 50 10 C62 10 72 14 73 32 Z" fill="#111318" stroke="#050608" strokeWidth="1.4" />
            <rect x="27" y="25.5" width="46" height="7" rx="3" fill="#1d212b" stroke="#090b10" strokeWidth="1.2" />
            <line x1="36" y1="26" x2="36" y2="32" stroke="#111318" strokeWidth="1.1" />
            <line x1="45" y1="26" x2="45" y2="32" stroke="#111318" strokeWidth="1.1" />
            <line x1="55" y1="26" x2="55" y2="32" stroke="#111318" strokeWidth="1.1" />
            <line x1="64" y1="26" x2="64" y2="32" stroke="#111318" strokeWidth="1.1" />
            {/* Trimmed beard & moustache */}
            <path d="M33 49 C34 61 42 67 50 67 C58 67 66 61 67 49 L64 49 C63 56 57 60 50 60 C43 60 37 56 36 49 Z" fill="#121010" />
            <path d="M42 52.5 Q50 50 58 52.5 L57 55.2 Q50 53.6 43 55.2 Z" fill="#121010" />
            {/* Calm calculating narrow eyes */}
            <path d="M36 37.5 L46 38.5" stroke="#0d0a09" strokeWidth="2.3" strokeLinecap="round" />
            <path d="M64 37.5 L54 38.5" stroke="#0d0a09" strokeWidth="2.3" strokeLinecap="round" />
            <ellipse cx="41.5" cy="41.6" rx="3.4" ry="1.8" fill="#f1f5f9" />
            <ellipse cx="58.5" cy="41.6" rx="3.4" ry="1.8" fill="#f1f5f9" />
            <circle cx="41.8" cy="41.6" r="1.5" fill="#110b08" />
            <circle cx="58.2" cy="41.6" r="1.5" fill="#110b08" />
            <path d="M50 39.5 L48.8 48.5 Q50 50 51.2 48.5" fill="none" stroke="#29150c" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M45.5 56 Q50 56.5 54.5 56" fill="none" stroke="#5b3421" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'DREZ' && (
          <g>
            {/* Matte-black tracksuit with crimson red trim */}
            <path d="M9 100 C12 75 24 67 38 66 L62 66 C76 67 88 75 91 100 Z" fill="#111317" stroke="#050608" strokeWidth="1.7" />
            <path d="M15 79 L36 69" stroke="#dc2626" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M85 79 L64 69" stroke="#dc2626" strokeWidth="3.2" strokeLinecap="round" />
            <line x1="50" y1="68" x2="50" y2="100" stroke="#dc2626" strokeWidth="1.6" />
            {/* Neck */}
            <rect x="42" y="56" width="16" height="14" rx="4" fill="#633a22" />
            {/* Head (medium-brown skin) */}
            <path d="M31 32 C31 19 69 19 69 32 L68 48 C68 59 58 66 50 66 C42 66 32 59 32 48 Z" fill="#7c4c2f" stroke="#2c180c" strokeWidth="1.3" />
            {/* Black ski-mask pulled below nose (covering crown, ears & lower jaw/neck collar) */}
            <path d="M29 35 C29 17 39 12 50 12 C61 12 71 17 71 35 L68 35 C66 28 34 28 32 35 Z" fill="#0d0f13" />
            <path d="M30 48 C30 61 40 69 50 69 C60 69 70 61 70 48 L67 48 C65 55 58 58 50 58 C42 58 35 55 33 48 Z" fill="#101217" stroke="#050608" strokeWidth="1.2" />
            {/* Sharp goatee peeking just above rolled balaclava rim */}
            <path d="M44 55 L56 55 L52.5 60.5 L47.5 60.5 Z" fill="#151211" />
            {/* Cold glaring eyes + scarred left eyebrow */}
            <path d="M35.5 36.5 L46 39.5" stroke="#111318" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M64.5 36.5 L54 39.5" stroke="#111318" strokeWidth="2.5" strokeLinecap="round" />
            {/* Distinct vertical scar slicing across Drez's left eyebrow (viewer's right) */}
            <path d="M58.5 33.5 L61 41.5" stroke="#e2b49a" strokeWidth="1.7" strokeLinecap="round" />
            <path d="M58.5 33.5 L61 41.5" stroke="#991b1b" strokeWidth="0.7" strokeLinecap="round" opacity="0.65" />
            <ellipse cx="41.5" cy="41.8" rx="3.5" ry="1.9" fill="#f8fafc" />
            <ellipse cx="58.5" cy="41.8" rx="3.5" ry="1.9" fill="#f8fafc" />
            <circle cx="42" cy="41.8" r="1.5" fill="#110908" />
            <circle cx="58" cy="41.8" r="1.5" fill="#110908" />
            {/* Nose visible above pulled-down ski mask */}
            <path d="M50 39.5 L48.5 47.5 Q50 49.5 51.5 47.5" fill="none" stroke="#472816" strokeWidth="1.5" strokeLinecap="round" />
            {/* Hard sneer */}
            <path d="M44.5 53.5 L55.5 52.8" fill="none" stroke="#361c10" strokeWidth="1.9" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'MERCER' && (
          <g>
            {/* Charcoal trench coat & wide lapels */}
            <path d="M8 100 C11 75 24 67 38 66 L62 66 C76 67 89 75 92 100 Z" fill="#27303c" stroke="#111827" strokeWidth="1.6" />
            {/* Crisp white shirt V-front */}
            <path d="M38 66 L50 92 L62 66 Z" fill="#f1f5f9" />
            {/* Loosened dark navy tie */}
            <path d="M47.5 72 L52.5 72 L53.5 96 L50 100 L46.5 96 Z" fill="#1e293b" />
            <polygon points="47,69 53,69 52,74 48,74" fill="#0f172a" />
            {/* Trench coat collar lapels */}
            <path d="M34 66 L44 86 L37 89 L29 73 Z" fill="#334155" stroke="#1e293b" strokeWidth="1" />
            <path d="M66 66 L56 86 L63 89 L71 73 Z" fill="#334155" stroke="#1e293b" strokeWidth="1" />
            {/* Met Police warrant badge lanyard */}
            <path d="M40 68 L62 84" stroke="#1d4ed8" strokeWidth="2.1" />
            <g transform="translate(59 82)">
              <rect x="0" y="0" width="12" height="14" rx="1.8" fill="#0f172a" stroke="#60a5fa" strokeWidth="1" />
              <circle cx="6" cy="5.5" r="2.8" fill="#facc15" />
              <rect x="2.5" y="10" width="7" height="1.8" fill="#93c5fd" />
            </g>
            {/* Neck */}
            <rect x="43" y="55" width="14" height="14" rx="4" fill="#caa089" />
            {/* Ears */}
            <ellipse cx="30" cy="43" rx="3.2" ry="5.3" fill="#d3aa93" />
            <ellipse cx="70" cy="43" rx="3.2" ry="5.3" fill="#d3aa93" />
            {/* Weathered pale face */}
            <path d="M32 32 C32 20 68 20 68 32 L67 48 C67 59 58 65 50 65 C42 65 33 59 33 48 Z" fill="#ddb69e" stroke="#855f4a" strokeWidth="1.2" />
            {/* Neat side-parted greying hair */}
            <path d="M30 35 C29 19 38 13 52 13 C64 13 70 20 69 35 L66 34 C65 25 58 22 44 23 C38 24 35 28 33 35 Z" fill="#525a66" />
            <path d="M38 19 Q50 16 64 21" fill="none" stroke="#cbd5e1" strokeWidth="1.5" opacity="0.7" />
            <path d="M31 32 L34 26" stroke="#cbd5e1" strokeWidth="1.6" opacity="0.75" />
            {/* Forehead & cheek weather lines */}
            <line x1="40" y1="31" x2="60" y2="31" stroke="#a67c66" strokeWidth="0.9" opacity="0.6" />
            {/* Stern detective brows & steel-blue eyes */}
            <path d="M36 37.5 L46 39" stroke="#374151" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M64 37.5 L54 39" stroke="#374151" strokeWidth="2.2" strokeLinecap="round" />
            <ellipse cx="41.5" cy="42" rx="3.4" ry="2" fill="#f8fafc" />
            <ellipse cx="58.5" cy="42" rx="3.4" ry="2" fill="#f8fafc" />
            <circle cx="41.8" cy="42" r="1.55" fill="#1e3a5f" />
            <circle cx="58.2" cy="42" r="1.55" fill="#1e3a5f" />
            <path d="M50 40 L48.8 49 Q50 50.5 51.2 49" fill="none" stroke="#9e745e" strokeWidth="1.4" strokeLinecap="round" />
            {/* Grim thin detective mouth */}
            <path d="M43 55.5 Q50 54.5 57 55.5" fill="none" stroke="#7c5240" strokeWidth="1.9" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'DOCTOR' && (
          <g>
            {/* Crisp white consultant coat over teal surgical scrubs */}
            <path d="M9 100 C12 75 24 67 38 66 L62 66 C76 67 88 75 91 100 Z" fill="#f1f5f9" stroke="#94a3b8" strokeWidth="1.4" />
            <path d="M38 66 L50 96 L62 66 Z" fill="#0d9488" />
            {/* Stethoscope draped around collar */}
            <path d="M35 67 C34 79 41 87 50 87 C59 87 66 79 65 67" fill="none" stroke="#1e293b" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="50" cy="89" r="3.4" fill="#cbd5e1" stroke="#334155" strokeWidth="1.2" />
            {/* NHS ID badge on pocket */}
            <rect x="65" y="79" width="11" height="12" rx="1.6" fill="#0284c7" stroke="#e2e8f0" strokeWidth="0.9" />
            <rect x="67" y="81.5" width="7" height="3" fill="#ffffff" />
            {/* Neck & head */}
            <rect x="43" y="55" width="14" height="14" rx="4" fill="#b48362" />
            <ellipse cx="30" cy="43" rx="3.1" ry="5" fill="#be8e6d" />
            <ellipse cx="70" cy="43" rx="3.1" ry="5" fill="#be8e6d" />
            <path d="M32 32 C32 20 68 20 68 32 L67 48 C67 59 58 65 50 65 C42 65 33 59 33 48 Z" fill="#c69775" stroke="#704e37" strokeWidth="1.2" />
            {/* Neat short dark hair with silver temples */}
            <path d="M31 35 C30 19 39 13 50 13 C61 13 70 19 69 35 L66 34 C65 25 57 22 44 23 C37 24 34 28 33 35 Z" fill="#1e293b" />
            {/* Reassuring eyes & subtle glasses */}
            <rect x="35" y="38.5" width="12.5" height="7" rx="2.5" fill="none" stroke="#334155" strokeWidth="1.2" />
            <rect x="52.5" y="38.5" width="12.5" height="7" rx="2.5" fill="none" stroke="#334155" strokeWidth="1.2" />
            <line x1="47.5" y1="41.8" x2="52.5" y2="41.8" stroke="#334155" strokeWidth="1.2" />
            <circle cx="41.5" cy="42" r="1.5" fill="#18120e" />
            <circle cx="58.5" cy="42" r="1.5" fill="#18120e" />
            <path d="M50 40 L48.8 49 Q50 50.5 51.2 49" fill="none" stroke="#855a3e" strokeWidth="1.3" strokeLinecap="round" />
            <path d="M44 55.5 Q50 58.8 56 55.5" fill="none" stroke="#663c27" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        )}

        {/* Crisp glass highlight frame */}
        <rect x="0.75" y="0.75" width="98.5" height="98.5" rx="6" fill="none" stroke={`url(#${uid}_rim)`} strokeWidth="1.5" />
      </svg>
    </div>
  );
};
