// Shared tuning constants for Mega Hide & Seek Tag.

export const POSES = {
  stand:  { label: 'Stand',  h: 1.75, r: 0.34, speed: 1.00, stealth: 1.00 },
  crouch: { label: 'Crouch', h: 0.95, r: 0.34, speed: 0.60, stealth: 0.70 },
  star:   { label: 'Star',   h: 1.75, r: 0.46, speed: 0.86, stealth: 1.20 },
  lay:    { label: 'Lay',    h: 0.50, r: 0.46, speed: 0.40, stealth: 0.60 },
  bundle: { label: 'Bundle', h: 0.72, r: 0.42, speed: 0.50, stealth: 0.45 },
};

export const POSE_ORDER = ['stand', 'crouch', 'star', 'lay', 'bundle'];

export const CONFIG = {
  roundTime: 180,          // seconds
  hiderCount: 7,
  hiderWalk: 5.2,
  hiderSprint: 7.2,
  hunterWalk: 6.0,
  hunterSprint: 7.9,       // the tagger is a little faster
  lungeSpeed: 10.5,
  lungeTime: 0.55,
  lungeCooldown: 3.6,
  staminaMax: 100,
  staminaDrain: 24,
  staminaRegen: 15,
  staminaMinToSprint: 8,
  tagRange: 2.45,
  tagArc: Math.PI * 0.42,
  swingCooldown: 0.62,
  visionRange: 27,
  visionFov: Math.PI * 0.42,
  hearingRange: 20,
  searchRadius: 13,
};

export const TEAM_COLORS = {
  hunter: 0xe0553f,
  hider: 0x7fd9c4,
  player: 0xffe9b0,
};
