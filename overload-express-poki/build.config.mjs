// Build-only options for the self-contained browser bundle.
// These property names are internal configuration fields. Saved IDs, external APIs
// and string-indexed catalog keys are excluded from this list.
const CONFIG_PROPERTIES = [
  'loopSeconds', 'wheelResonance', 'airResonance', 'maxSpeedRatio', 'treadHz',
  'wheelSpeedHz', 'airBaseHz', 'airSpeedHz', 'wheelGain', 'airGain',
  'wheelResponse', 'airResponse', 'musicResponse', 'masterGain', 'fallbackSampleRate',
  'minimumBufferSamples', 'softLimit', 'cooldownMs', 'onTimeSeconds', 'spacingSeconds',
  'openingSeconds', 'finishSeconds', 'onTimeGrace', 'bridgeGrace', 'defaultHeight',
  'heightScale', 'approachMin', 'approachGrade', 'approachScale', 'exitMin',
  'exitScale', 'dropScale', 'maxAngle', 'slopeEdge', 'boardingMin',
  'vehicleMargin', 'boardingHeight', 'boardingAlignment', 'minimumCssScale', 'maxScale',
  'wideThreshold', 'wideWidth', 'narrowWidth', 'bShare', 'aShare',
  'dailyBonus', 'endlessBonus', 'minimumDistance', 'cleanPoints', 'cleanTime',
  'flipPoints', 'flipTime', 'towerHold', 'towerSlow', 'towerCooldown',
  'crateHold', 'wreckHold', 'wreckSlow', 'slowFactor',
];

const CORE_PROPERTIES = /^_[a-z]\w*$|^(?:suspension|compression|airborne|landingSpeed|tensionTime|detachedCrowns|bottomedOut|clearUnderbody|boostedSkywalks|releaseCrown|releaseTower|crateCooldown|hardBraking|lastGroundedAt|lastJumpAt|railAge|phase|people|trainX|runTime|speed|stationLine|squadFilter|vehicle|level|pendingMailPoints|projectedOnTimeBonus|departureCrewPoints|scoreGains|scorePulse|scoreReferences|clearScoreGains|addScoreGain|cosmeticRequirements|nextPaintGoal|onTimePointsAt|stuntPoints|stuntTime|lastStuntX|landingBrace|airRotation|rescueTime|departureSetup|clockGain|clockFlash|clearBoarding|restoreBoarding|baseRollAngle|timedRun|finalScore|finalCount|onBoardCount|remainingPopulation|runCards|isBoardingPhase|trackDecisions|contactGradeAt|railAt|wreckTime|noseY|tailY)$|^(?:draw|formation|snapTo|gecko|passenger|roof|tunnel|crouch|boarding|capture|paint|stamina|route|skywalk|brake|terminal|camera|preview|sumo|king|player|settle|grip|coin|rider|floor|calculate|resolve|kickOff|track|update|layout|render|tower|jump|contactImpact|manualJump|registerGrip)[A-Z]/;

// These model fields stay within the closed game bundle and its retry snapshots.
const MODEL_PROPERTIES = [
  'spec', 'grips', 'targetId', 'targetPart', 'typeId', 'halfW', 'mass',
  'bodyTop', 'bodyBot', 'gripStrength', 'roofFric', 'scoreWeight',
  'myPart', 'breakT', 'strain', 'anchorBothEnds', 'floorY', 'fallen',
  'returning', 'flying', 'bone',
];

export const BUNDLE_OPTIONS = {
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  // These prefixes name internal gameplay and canvas members in the closed bundle.
  mangleProps: new RegExp(CORE_PROPERTIES.source + '|^(?:' + [...CONFIG_PROPERTIES, ...MODEL_PROPERTIES].join('|') + ')$'),
  reserveProps: /^drawImage$/,
  charset: 'utf8',
  legalComments: 'none',
};
