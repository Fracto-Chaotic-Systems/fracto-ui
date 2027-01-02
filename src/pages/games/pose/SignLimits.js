/** How far things go in a sign: [least, most] of each number that is kept (SignPose.js, ArmRig.js). */
/** The wrist from its spot, [out, up, ahead] in centimetres of an average docent. */
export const SIGN_ARM = [
  [-40, 40],
  [-40, 40],
  [-15, 45],
];
export const SIGN_WRIST = [
  [-180, 180],
  [-180, 180],
  [-180, 180],
];
export const SIGN_ELBOW = [-180, 180]; // round the line from shoulder to wrist; more: higher, and out
export const SIGN_SHOULDER = [
  [-8, 32], // lifted
  [-20, 28], // drawn ahead
];
/** Degrees [down, to its left, tipped to its left]. */
export const SIGN_HEAD = [
  [-25, 35],
  [-50, 50],
  [-25, 25],
];
export const SIGN_TRUNK = [
  [-10, 30],
  [-30, 30],
  [-15, 15],
];
