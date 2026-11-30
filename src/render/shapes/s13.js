// Low-poly Nissan Silvia K's coupe (S13, 1991-93, SR20DET), built the same way as the E30 and the
// Civic: cross-sections along the car, a separate glasshouse, flat detail panels and photo decals.
// Body space: +x left, +y up from the ground, +z forward. Real K's dimensions: 4,470 mm long,
// 1,690 wide, 1,290 tall, 2,475 wheelbase, 1,465 / 1,460 track.
// The S13's look: a long, low, flat bonnet and a thin wedge nose with slim projector headlamps,
// a deep body-colour bumper with a wide intake and the indicators in its corners; a steep screen,
// a short roof and a long sloping rear window down to a short, high boot with a lip spoiler; and
// broad tail lamps either side of a dark garnish panel.
import { WHITE, BLACK, TRIM, CHROME, UNDER, AMBER, mirror, both, lerpTable } from './poly.js';

export const FRONT_AXLE = 1.22;
export const REAR_AXLE = -1.255;
const WHEEL_R = 0.3;
const ARCH_R = 0.34; // round wheel arches: a circle about each hub, straight down to the sill below it
const RAKE = 0.4; // (how far the lamp band's normals tip up)
// The side silhouette is traced exactly from Brennon's black silhouette drawing: its two wheel-
// centre dots are put on the axles (1 m = 423 px), and every outline below is sampled from it.
export const NOSE = 2.073; // the nose's furthest point (the lower bumper)
export const TAIL = -2.294; // the rear bumper's furthest point
// Front and rear profiles by height: how far forward / back the body reaches at each y.
const FRONT_PROFILE = [
  [1.200, -0.101],
  [1.180, -0.101],
  [1.160, 0.017],
  [1.140, 0.072],
  [1.120, 0.113],
  [1.100, 0.153],
  [1.080, 0.195],
  [1.060, 0.233],
  [1.040, 0.272],
  [1.020, 0.310],
  [1.000, 0.347],
  [0.980, 0.385],
  [0.960, 0.422],
  [0.940, 0.460],
  [0.920, 0.499],
  [0.900, 0.537],
  [0.880, 0.575],
  [0.860, 0.611],
  [0.840, 0.647],
  [0.820, 0.689],
  [0.800, 0.770],
  [0.780, 0.930],
  [0.760, 1.062],
  [0.740, 1.177],
  [0.720, 1.305],
  [0.700, 1.457],
  [0.680, 1.568],
  [0.660, 1.634],
  [0.640, 1.685],
  [0.620, 1.756],
  [0.600, 1.816],
  [0.580, 1.867],
  [0.560, 1.909],
  [0.540, 1.944],
  [0.520, 1.960],
  [0.500, 1.967],
  [0.480, 1.968],
  [0.460, 1.974],
  [0.440, 1.999],
  [0.420, 2.042],
  [0.400, 2.067],
  [0.380, 2.073],
  [0.360, 2.070],
  [0.340, 2.054],
  [0.320, 2.040],
  [0.300, 2.025],
  [0.280, 2.012],
  [0.260, 2.007],
  [0.240, 2.014],
  [0.220, 2.022],
  [0.200, 2.026],
  [0.180, 2.033],
  [0.160, 2.042],
  [0.140, 2.041],
  [0.120, 2.044],
  [0.100, 2.045],
  [0.080, 2.045],
  [0.060, 2.045],
];
const REAR_PROFILE = [
  [1.200, -0.288],
  [1.180, -0.288],
  [1.160, -0.637],
  [1.140, -0.909],
  [1.120, -1.032],
  [1.100, -1.075],
  [1.080, -1.113],
  [1.060, -1.146],
  [1.040, -1.181],
  [1.020, -1.213],
  [1.000, -1.248],
  [0.980, -1.287],
  [0.960, -1.327],
  [0.940, -1.364],
  [0.920, -1.397],
  [0.900, -1.428],
  [0.880, -2.120],
  [0.860, -2.120],
  [0.840, -2.120],
  [0.820, -2.120],
  [0.800, -2.120],
  [0.780, -2.120],
  [0.760, -2.120],
  [0.740, -2.120],
  [0.720, -2.120],
  [0.700, -2.120],
  [0.680, -2.120],
  [0.660, -2.120],
  [0.640, -2.120],
  [0.620, -2.120],
  [0.600, -2.123],
  [0.580, -2.128],
  [0.560, -2.132],
  [0.540, -2.146],
  [0.520, -2.172],
  [0.500, -2.259],
  [0.480, -2.281],
  [0.460, -2.294],
  [0.440, -2.286],
  [0.420, -2.283],
  [0.400, -2.281],
  [0.380, -2.277],
  [0.360, -2.272],
  [0.340, -2.271],
  [0.320, -2.261],
  [0.300, -2.226],
  [0.280, -2.185],
  [0.260, -2.153],
  [0.240, -2.122],
  [0.220, -2.082],
  [0.200, -2.046],
  [0.180, -2.041],
  [0.160, -2.041],
  [0.140, -2.041],
  [0.120, -2.041],
  [0.100, -2.041],
  [0.080, -2.041],
  [0.060, -2.041],
];
// Only the nose and tail faces are shaped by these; above and below them the bonnet, boot and
// underside take over.
export const faceZ = (y) => {
  const z = lerpTable(FRONT_PROFILE, y);
  return z < 1.86 ? 99 : z;
};
export const rearZ = (y) => {
  const z = lerpTable(REAR_PROFILE, y);
  return z > -1.96 ? -99 : z;
};
export const TAIL_FACE = rearZ(0.7); // the upper tail panel, where the lamps sit
const RED = [0.85, 0.08, 0.08];
const DARK_RED = [0.3, 0.04, 0.05];
const LENS = [0.86, 0.88, 0.9];
const INK = [0.012, 0.012, 0.014];
const SMOKE = [0.1, 0.1, 0.11];
const GLASS = [0.06, 0.07, 0.09]; // dark tinted glass
const SCREEN = [0.42, 0.42, 0.41]; // the windscreen catches the light
const HOUSING = [0.5, 0.52, 0.55]; // light grey headlamp housings

// Rounded corners in plan: the bumper and lamps wrap round on to the wings.
const HALF_WIDTH = [
  [2.073, 0.770],
  [2.051, 0.815],
  [2.009, 0.835],
  [1.957, 0.843],
  [1.500, 0.845],
  [-1.805, 0.845],
  [-2.117, 0.835],
  [-2.242, 0.820],
  [-2.284, 0.790],
];
// Underside, as traced, including the wheel arches' outline.
const BOTTOM = [
  [2.068, 0.320],
  [2.046, 0.317],
  [2.026, 0.135],
  [2.004, 0.088],
  [1.983, 0.093],
  [1.962, 0.084],
  [1.941, 0.083],
  [1.920, 0.083],
  [1.900, 0.086],
  [1.878, 0.096],
  [1.858, 0.096],
  [1.836, 0.096],
  [1.815, 0.096],
  [1.794, 0.090],
  [1.773, 0.088],
  [1.752, 0.091],
  [1.732, 0.091],
  [1.710, 0.100],
  [1.690, 0.102],
  [1.668, 0.100],
  [1.647, 0.100],
  [1.626, 0.100],
  [1.605, 0.100],
  [1.585, 0.100],
  [1.565, 0.142],
  [1.545, 0.245],
  [1.525, 0.317],
  [1.505, 0.408],
  [1.485, 0.472],
  [1.465, 0.495],
  [1.445, 0.510],
  [1.425, 0.530],
  [1.405, 0.548],
  [1.385, 0.560],
  [1.365, 0.573],
  [1.345, 0.583],
  [1.325, 0.595],
  [1.305, 0.600],
  [1.285, 0.605],
  [1.265, 0.610],
  [1.245, 0.610],
  [1.225, 0.610],
  [1.205, 0.610],
  [1.185, 0.610],
  [1.165, 0.610],
  [1.145, 0.610],
  [1.125, 0.607],
  [1.105, 0.600],
  [1.085, 0.597],
  [1.065, 0.588],
  [1.045, 0.578],
  [1.025, 0.565],
  [1.005, 0.543],
  [0.985, 0.520],
  [0.965, 0.503],
  [0.945, 0.490],
  [0.925, 0.460],
  [0.905, 0.425],
  [0.885, 0.388],
  [0.865, 0.292],
  [0.845, 0.098],
  [0.825, 0.090],
  [0.805, 0.090],
  [0.785, 0.090],
  [0.765, 0.090],
  [0.745, 0.090],
  [0.725, 0.092],
  [0.705, 0.086],
  [0.685, 0.086],
  [0.665, 0.083],
  [0.645, 0.086],
  [0.625, 0.086],
  [0.605, 0.086],
  [0.585, 0.086],
  [0.565, 0.086],
  [0.545, 0.086],
  [0.525, 0.086],
  [0.505, 0.083],
  [0.485, 0.086],
  [0.465, 0.086],
  [0.445, 0.086],
  [0.425, 0.086],
  [0.405, 0.086],
  [0.385, 0.083],
  [0.365, 0.086],
  [0.345, 0.083],
  [0.325, 0.086],
  [0.305, 0.083],
  [0.285, 0.086],
  [0.265, 0.084],
  [0.245, 0.084],
  [0.225, 0.080],
  [0.205, 0.083],
  [0.185, 0.078],
  [0.165, 0.083],
  [0.145, 0.080],
  [0.125, 0.080],
  [0.105, 0.082],
  [0.085, 0.083],
  [0.065, 0.081],
  [0.045, 0.078],
  [0.025, 0.080],
  [0.005, 0.080],
  [-0.015, 0.080],
  [-0.035, 0.080],
  [-0.055, 0.080],
  [-0.075, 0.080],
  [-0.095, 0.080],
  [-0.115, 0.080],
  [-0.135, 0.080],
  [-0.155, 0.080],
  [-0.175, 0.080],
  [-0.195, 0.080],
  [-0.215, 0.080],
  [-0.235, 0.077],
  [-0.255, 0.079],
  [-0.275, 0.079],
  [-0.295, 0.079],
  [-0.315, 0.080],
  [-0.335, 0.079],
  [-0.355, 0.078],
  [-0.375, 0.079],
  [-0.395, 0.079],
  [-0.415, 0.079],
  [-0.435, 0.080],
  [-0.455, 0.079],
  [-0.475, 0.079],
  [-0.495, 0.079],
  [-0.515, 0.079],
  [-0.535, 0.079],
  [-0.555, 0.079],
  [-0.575, 0.079],
  [-0.595, 0.079],
  [-0.615, 0.079],
  [-0.635, 0.079],
  [-0.655, 0.080],
  [-0.675, 0.075],
  [-0.695, 0.081],
  [-0.715, 0.076],
  [-0.735, 0.079],
  [-0.755, 0.070],
  [-0.775, 0.070],
  [-0.795, 0.070],
  [-0.815, 0.070],
  [-0.835, 0.070],
  [-0.855, 0.070],
  [-0.875, 0.070],
  [-0.895, 0.070],
  [-0.915, 0.142],
  [-0.935, 0.403],
  [-0.955, 0.465],
  [-0.975, 0.488],
  [-0.995, 0.508],
  [-1.015, 0.522],
  [-1.035, 0.540],
  [-1.055, 0.555],
  [-1.075, 0.567],
  [-1.095, 0.575],
  [-1.115, 0.580],
  [-1.135, 0.585],
  [-1.155, 0.587],
  [-1.175, 0.595],
  [-1.195, 0.598],
  [-1.215, 0.605],
  [-1.235, 0.602],
  [-1.255, 0.600],
  [-1.275, 0.595],
  [-1.295, 0.595],
  [-1.315, 0.583],
  [-1.335, 0.572],
  [-1.355, 0.562],
  [-1.375, 0.553],
  [-1.395, 0.542],
  [-1.415, 0.528],
  [-1.435, 0.510],
  [-1.455, 0.490],
  [-1.475, 0.465],
  [-1.495, 0.437],
  [-1.515, 0.398],
  [-1.535, 0.330],
  [-1.555, 0.212],
  [-1.575, 0.170],
  [-1.595, 0.165],
  [-1.615, 0.337],
  [-1.635, 0.313],
  [-1.655, 0.192],
  [-1.676, 0.182],
  [-1.696, 0.178],
  [-1.717, 0.175],
  [-1.739, 0.175],
  [-1.759, 0.179],
  [-1.780, 0.184],
  [-1.800, 0.184],
  [-1.822, 0.184],
  [-1.842, 0.187],
  [-1.863, 0.187],
  [-1.884, 0.187],
  [-1.905, 0.187],
  [-1.926, 0.189],
  [-1.947, 0.190],
  [-1.967, 0.190],
  [-1.987, 0.191],
  [-2.008, 0.194],
  [-2.028, 0.195],
  [-2.051, 0.200],
  [-2.071, 0.191],
  [-2.092, 0.184],
  [-2.112, 0.182],
  [-2.133, 0.198],
  [-2.154, 0.224],
  [-2.175, 0.239],
  [-2.196, 0.268],
  [-2.217, 0.298],
  [-2.237, 0.307],
  [-2.258, 0.318],
  [-2.279, 0.401],
];
// Shoulder: just under the top line along the bonnet and boot; the window line under the glass.
const BELT = [
  [2.068, 0.388],
  [2.046, 0.404],
  [2.026, 0.414],
  [2.004, 0.424],
  [1.983, 0.458],
  [1.962, 0.560],
  [1.941, 0.577],
  [1.920, 0.590],
  [1.900, 0.595],
  [1.878, 0.613],
  [1.858, 0.618],
  [1.836, 0.629],
  [1.815, 0.626],
  [1.794, 0.651],
  [1.773, 0.652],
  [1.752, 0.661],
  [1.732, 0.659],
  [1.710, 0.671],
  [1.690, 0.663],
  [1.668, 0.684],
  [1.647, 0.691],
  [1.626, 0.699],
  [1.605, 0.714],
  [1.585, 0.713],
  [1.565, 0.714],
  [1.545, 0.724],
  [1.525, 0.722],
  [1.505, 0.730],
  [1.485, 0.735],
  [1.465, 0.742],
  [1.445, 0.740],
  [1.425, 0.747],
  [1.405, 0.746],
  [1.385, 0.748],
  [1.365, 0.755],
  [1.345, 0.754],
  [1.325, 0.749],
  [1.305, 0.755],
  [1.285, 0.747],
  [1.265, 0.747],
  [1.245, 0.754],
  [1.225, 0.756],
  [1.205, 0.753],
  [1.185, 0.748],
  [1.165, 0.758],
  [1.145, 0.758],
  [1.125, 0.760],
  [1.105, 0.756],
  [1.085, 0.761],
  [1.065, 0.778],
  [1.045, 0.783],
  [1.025, 0.783],
  [1.005, 0.780],
  [0.985, 0.778],
  [0.965, 0.772],
  [0.945, 0.770],
  [0.925, 0.774],
  [0.905, 0.757],
  [0.885, 0.764],
  [0.865, 0.772],
  [0.845, 0.775],
  [0.825, 0.795],
  [0.805, 0.792],
  [0.785, 0.790],
  [0.765, 0.797],
  [0.745, 0.806],
  [0.725, 0.822],
  [0.705, 0.819],
  [0.685, 0.821],
  [0.665, 0.821],
  [0.645, 0.821],
  [0.625, 0.821],
  [0.605, 0.821],
  [0.585, 0.821],
  [0.565, 0.821],
  [0.545, 0.821],
  [0.525, 0.821],
  [0.505, 0.822],
  [0.485, 0.822],
  [0.465, 0.822],
  [0.445, 0.822],
  [0.425, 0.822],
  [0.405, 0.822],
  [0.385, 0.822],
  [0.365, 0.822],
  [0.345, 0.822],
  [0.325, 0.822],
  [0.305, 0.822],
  [0.285, 0.822],
  [0.265, 0.822],
  [0.245, 0.822],
  [0.225, 0.822],
  [0.205, 0.822],
  [0.185, 0.823],
  [0.165, 0.823],
  [0.145, 0.823],
  [0.125, 0.823],
  [0.105, 0.823],
  [0.085, 0.823],
  [0.065, 0.823],
  [0.045, 0.823],
  [0.025, 0.823],
  [0.005, 0.823],
  [-0.015, 0.823],
  [-0.035, 0.823],
  [-0.055, 0.823],
  [-0.075, 0.823],
  [-0.095, 0.823],
  [-0.115, 0.823],
  [-0.135, 0.824],
  [-0.155, 0.824],
  [-0.175, 0.824],
  [-0.195, 0.824],
  [-0.215, 0.824],
  [-0.235, 0.824],
  [-0.255, 0.824],
  [-0.275, 0.824],
  [-0.295, 0.824],
  [-0.315, 0.824],
  [-0.335, 0.824],
  [-0.355, 0.824],
  [-0.375, 0.824],
  [-0.395, 0.824],
  [-0.415, 0.824],
  [-0.435, 0.824],
  [-0.455, 0.825],
  [-0.475, 0.825],
  [-0.495, 0.825],
  [-0.515, 0.825],
  [-0.535, 0.825],
  [-0.555, 0.825],
  [-0.575, 0.825],
  [-0.595, 0.825],
  [-0.615, 0.825],
  [-0.635, 0.825],
  [-0.655, 0.825],
  [-0.675, 0.825],
  [-0.695, 0.825],
  [-0.715, 0.825],
  [-0.735, 0.825],
  [-0.755, 0.825],
  [-0.775, 0.826],
  [-0.795, 0.826],
  [-0.815, 0.826],
  [-0.835, 0.826],
  [-0.855, 0.826],
  [-0.875, 0.826],
  [-0.895, 0.826],
  [-0.915, 0.826],
  [-0.935, 0.826],
  [-0.955, 0.826],
  [-0.975, 0.826],
  [-0.995, 0.826],
  [-1.015, 0.826],
  [-1.035, 0.826],
  [-1.055, 0.826],
  [-1.075, 0.826],
  [-1.095, 0.826],
  [-1.115, 0.827],
  [-1.135, 0.827],
  [-1.155, 0.827],
  [-1.175, 0.827],
  [-1.195, 0.827],
  [-1.215, 0.827],
  [-1.235, 0.827],
  [-1.255, 0.827],
  [-1.275, 0.827],
  [-1.295, 0.827],
  [-1.315, 0.827],
  [-1.335, 0.827],
  [-1.355, 0.827],
  [-1.375, 0.827],
  [-1.395, 0.827],
  [-1.415, 0.827],
  [-1.435, 0.828],
  [-1.455, 0.828],
  [-1.475, 0.828],
  [-1.495, 0.828],
  [-1.515, 0.828],
  [-1.535, 0.828],
  [-1.555, 0.828],
  [-1.575, 0.875],
  [-1.595, 0.873],
  [-1.615, 0.873],
  [-1.635, 0.873],
  [-1.655, 0.873],
  [-1.676, 0.873],
  [-1.696, 0.873],
  [-1.717, 0.873],
  [-1.739, 0.873],
  [-1.759, 0.873],
  [-1.780, 0.873],
  [-1.800, 0.873],
  [-1.822, 0.873],
  [-1.842, 0.873],
  [-1.863, 0.873],
  [-1.884, 0.873],
  [-1.905, 0.873],
  [-1.926, 0.873],
  [-1.947, 0.873],
  [-1.967, 0.873],
  [-1.987, 0.873],
  [-2.008, 0.873],
  [-2.028, 0.873],
  [-2.051, 0.873],
  [-2.071, 0.873],
  [-2.092, 0.873],
  [-2.112, 0.873],
  [-2.133, 0.737],
  [-2.154, 0.547],
  [-2.175, 0.451],
  [-2.196, 0.442],
  [-2.217, 0.498],
  [-2.237, 0.497],
  [-2.258, 0.489],
  [-2.279, 0.469],
];
// Centreline, as traced (straight across under the glasshouse, where it's hidden).
const TOP = [
  [2.068, 0.400],
  [2.046, 0.416],
  [2.026, 0.426],
  [2.004, 0.436],
  [1.983, 0.470],
  [1.962, 0.572],
  [1.941, 0.589],
  [1.920, 0.602],
  [1.900, 0.607],
  [1.878, 0.625],
  [1.858, 0.630],
  [1.836, 0.641],
  [1.815, 0.638],
  [1.794, 0.663],
  [1.773, 0.664],
  [1.752, 0.673],
  [1.732, 0.671],
  [1.710, 0.683],
  [1.690, 0.675],
  [1.668, 0.696],
  [1.647, 0.703],
  [1.626, 0.711],
  [1.605, 0.726],
  [1.585, 0.725],
  [1.565, 0.726],
  [1.545, 0.736],
  [1.525, 0.734],
  [1.505, 0.742],
  [1.485, 0.747],
  [1.465, 0.754],
  [1.445, 0.752],
  [1.425, 0.759],
  [1.405, 0.758],
  [1.385, 0.760],
  [1.365, 0.767],
  [1.345, 0.766],
  [1.325, 0.761],
  [1.305, 0.767],
  [1.285, 0.759],
  [1.265, 0.759],
  [1.245, 0.766],
  [1.225, 0.768],
  [1.205, 0.765],
  [1.185, 0.760],
  [1.165, 0.770],
  [1.145, 0.770],
  [1.125, 0.772],
  [1.105, 0.768],
  [1.085, 0.773],
  [1.065, 0.790],
  [1.045, 0.795],
  [1.025, 0.795],
  [1.005, 0.792],
  [0.985, 0.790],
  [0.965, 0.784],
  [0.945, 0.782],
  [0.925, 0.786],
  [0.905, 0.769],
  [0.885, 0.776],
  [0.865, 0.784],
  [0.845, 0.787],
  [0.825, 0.807],
  [0.805, 0.804],
  [0.785, 0.802],
  [0.765, 0.809],
  [0.745, 0.818],
  [0.725, 0.834],
  [0.705, 0.831],
  [0.685, 0.833],
  [0.665, 0.833],
  [0.645, 0.833],
  [0.625, 0.833],
  [0.605, 0.833],
  [0.585, 0.833],
  [0.565, 0.833],
  [0.545, 0.833],
  [0.525, 0.833],
  [0.505, 0.834],
  [0.485, 0.834],
  [0.465, 0.834],
  [0.445, 0.834],
  [0.425, 0.834],
  [0.405, 0.834],
  [0.385, 0.834],
  [0.365, 0.834],
  [0.345, 0.834],
  [0.325, 0.834],
  [0.305, 0.834],
  [0.285, 0.834],
  [0.265, 0.834],
  [0.245, 0.834],
  [0.225, 0.834],
  [0.205, 0.834],
  [0.185, 0.835],
  [0.165, 0.835],
  [0.145, 0.835],
  [0.125, 0.835],
  [0.105, 0.835],
  [0.085, 0.835],
  [0.065, 0.835],
  [0.045, 0.835],
  [0.025, 0.835],
  [0.005, 0.835],
  [-0.015, 0.835],
  [-0.035, 0.835],
  [-0.055, 0.835],
  [-0.075, 0.835],
  [-0.095, 0.835],
  [-0.115, 0.835],
  [-0.135, 0.836],
  [-0.155, 0.836],
  [-0.175, 0.836],
  [-0.195, 0.836],
  [-0.215, 0.836],
  [-0.235, 0.836],
  [-0.255, 0.836],
  [-0.275, 0.836],
  [-0.295, 0.836],
  [-0.315, 0.836],
  [-0.335, 0.836],
  [-0.355, 0.836],
  [-0.375, 0.836],
  [-0.395, 0.836],
  [-0.415, 0.836],
  [-0.435, 0.836],
  [-0.455, 0.837],
  [-0.475, 0.837],
  [-0.495, 0.837],
  [-0.515, 0.837],
  [-0.535, 0.837],
  [-0.555, 0.837],
  [-0.575, 0.837],
  [-0.595, 0.837],
  [-0.615, 0.837],
  [-0.635, 0.837],
  [-0.655, 0.837],
  [-0.675, 0.837],
  [-0.695, 0.837],
  [-0.715, 0.837],
  [-0.735, 0.837],
  [-0.755, 0.837],
  [-0.775, 0.838],
  [-0.795, 0.838],
  [-0.815, 0.838],
  [-0.835, 0.838],
  [-0.855, 0.838],
  [-0.875, 0.838],
  [-0.895, 0.838],
  [-0.915, 0.838],
  [-0.935, 0.838],
  [-0.955, 0.838],
  [-0.975, 0.838],
  [-0.995, 0.838],
  [-1.015, 0.838],
  [-1.035, 0.838],
  [-1.055, 0.838],
  [-1.075, 0.838],
  [-1.095, 0.838],
  [-1.115, 0.839],
  [-1.135, 0.839],
  [-1.155, 0.839],
  [-1.175, 0.839],
  [-1.195, 0.839],
  [-1.215, 0.839],
  [-1.235, 0.839],
  [-1.255, 0.839],
  [-1.275, 0.839],
  [-1.295, 0.839],
  [-1.315, 0.839],
  [-1.335, 0.839],
  [-1.355, 0.839],
  [-1.375, 0.839],
  [-1.395, 0.839],
  [-1.415, 0.839],
  [-1.435, 0.840],
  [-1.455, 0.840],
  [-1.475, 0.840],
  [-1.495, 0.840],
  [-1.515, 0.840],
  [-1.535, 0.840],
  [-1.555, 0.840],
  [-1.575, 0.887],
  [-1.595, 0.885],
  [-1.615, 0.885],
  [-1.635, 0.885],
  [-1.655, 0.885],
  [-1.676, 0.885],
  [-1.696, 0.885],
  [-1.717, 0.885],
  [-1.739, 0.885],
  [-1.759, 0.885],
  [-1.780, 0.885],
  [-1.800, 0.885],
  [-1.822, 0.885],
  [-1.842, 0.885],
  [-1.863, 0.885],
  [-1.884, 0.885],
  [-1.905, 0.885],
  [-1.926, 0.885],
  [-1.947, 0.885],
  [-1.967, 0.885],
  [-1.987, 0.885],
  [-2.008, 0.885],
  [-2.028, 0.885],
  [-2.051, 0.885],
  [-2.071, 0.885],
  [-2.092, 0.885],
  [-2.112, 0.885],
  [-2.133, 0.749],
  [-2.154, 0.559],
  [-2.175, 0.463],
  [-2.196, 0.454],
  [-2.217, 0.510],
  [-2.237, 0.509],
  [-2.258, 0.501],
  [-2.279, 0.481],
];

export function section(z) {
  let bottom = lerpTable(BOTTOM, z);
  for (const zc of [FRONT_AXLE, REAR_AXLE]) {
    const dz = z - zc;
    const reach = ARCH_R + 0.06;
    if (Math.abs(dz) < reach) {
      // The sill runs straight across under the arch; the arch itself is a clean circle.
      const a = lerpTable(BOTTOM, zc + reach);
      const b = lerpTable(BOTTOM, zc - reach);
      bottom = b + ((a - b) * (dz + reach)) / (2 * reach);
      if (Math.abs(dz) < ARCH_R) bottom = Math.max(bottom, WHEEL_R + Math.sqrt(ARCH_R * ARCH_R - dz * dz));
    }
  }
  const belt = lerpTable(BELT, z);
  return { hw: lerpTable(HALF_WIDTH, z), bottom, belt, top: lerpTable(TOP, z), rub: Math.max(bottom + 0.02, 0.44) };
}

// One cross-section, left side, from the sill up and over to the centreline: smooth slab sides,
// a soft rounded shoulder, and a nearly flat bonnet.
function ring(z) {
  const s = section(z);
  return [
    [s.hw * 0.95, s.bottom, z],
    [s.hw, Math.min(s.rub, s.belt - 0.1), z],
    [s.hw, s.belt - 0.07, z],
    [s.hw * 0.988, s.belt - 0.025, z],
    [s.hw * 0.95, s.belt, z],
    [s.hw * 0.55, s.top - 0.003, z],
    [0, s.top, z],
  ];
}
const RING_N = 7;

// How far forward the body reaches at a given x (the plan view's rounded corners) and height.
function zAtX(ax) {
  if (ax <= lerpTable(HALF_WIDTH, NOSE) * 0.99) return NOSE;
  let lo = 1.2;
  let hi = NOSE;
  for (let k = 0; k < 30; k++) {
    const m = (lo + hi) / 2;
    if (lerpTable(HALF_WIDTH, m) * 0.99 >= ax) lo = m;
    else hi = m;
  }
  return lo;
}
export const frontZ = (x, y) => Math.min(faceZ(y), zAtX(Math.abs(x)));

function shellPolys() {
  const paint = [];
  const trim = [];
  const cabinTop = [];
  const zs = new Set([NOSE, TAIL]);
  for (const t of [HALF_WIDTH, BOTTOM, BELT, TOP]) for (const [z] of t) zs.add(z);
  for (let z = NOSE; z > TAIL; z -= 0.12) zs.add(+z.toFixed(3));
  for (let z = NOSE; z > NOSE - 0.32; z -= 0.02) zs.add(+z.toFixed(3));
  for (const zc of [FRONT_AXLE, REAR_AXLE]) for (let k = 0; k <= 40; k++) zs.add(+(zc - ARCH_R + (2 * ARCH_R * k) / 40).toFixed(4));
  const stations = [...zs].filter((z) => z <= NOSE && z >= TAIL).sort((a, b) => b - a);
  // (Every point is held behind the raked front face.)
  const rings = stations.map((z) => {
    const l = ring(z).map(([x, y, zz]) => [x, y, Math.max(Math.min(zz, faceZ(y)), rearZ(y))]);
    return [...l, ...l.slice(0, RING_N - 1).reverse().map(mirror)];
  });
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    // The shell's top under the glasshouse is hidden in the in-car view.
    const inCabin = stations[i] <= SCREEN_BASE_Z && stations[i + 1] >= REAR_BASE_Z;
    for (let k = 0; k < a.length - 1; k++) (inCabin && k >= 4 && k <= 7 ? cabinTop : paint).push({ pts: [a[k], a[k + 1], b[k + 1], b[k]] });
    trim.push({ pts: [a[0], a[a.length - 1], b[b.length - 1], b[0]], color: UNDER, out: [0, -1, 0] });
  }
  for (const [r, dir] of [
    [rings[0], 1],
    [rings[rings.length - 1], -1],
  ]) {
    const cy = r.reduce((sum, p) => sum + p[1] / r.length, 0);
    const c = [0, cy, dir > 0 ? faceZ(cy) : rearZ(cy)]; // (the nose cap lies on the raked face)
    const closed = [...r, r[0]];
    for (let k = 0; k < closed.length - 1; k++) paint.push({ pts: [c, closed[k], closed[k + 1]], out: [0, 0, dir] });
  }
  // Wheel-well liners, following the traced arches.
  for (const zc of [FRONT_AXLE, REAR_AXLE]) {
    const pts = [];
    for (let z = zc + 0.45; z >= zc - 0.45; z -= 0.02) {
      const y = section(z).bottom;
      if (y > 0.2) pts.push([0, y, z]);
    }
    if (pts.length < 3) continue;
    pts.push([0, 0.12, pts[pts.length - 1][2]], [0, 0.12, pts[0][2]]);
    for (const side of [1, -1]) trim.push({ pts: pts.map((p) => [side * 0.6, p[1], p[2]]), color: UNDER, out: [side, 0, 0] });
  }
  return { paint, trim, cabinTop };
}

// ---------- Greenhouse: low, long and airy, a steep raked screen, a short roof, a long sloping
// rear window down to the boot, and a body-colour C-pillar sail beside it ----------
const SCREEN_BASE_Z = 0.68;
const SCREEN_TOP_Z = 0.0;
const ROOF_REAR_Z = -1.0;
const REAR_BASE_Z = -1.58; // the rear window meets the boot lid here
const ROOF_Y = 1.235;
const ROOF_HW = 0.68;
const B_PILLAR = [-0.5, -0.56]; // a thin black B-pillar (frameless door glass ahead of it)
const FRAME = 0.03;

// Roof line traced from the drawing: a straight raked screen, a smooth arc over the top, and the
// C-pillar sloping down to the boot.
const ROOF_LINE = [
  [0.680, 0.865],
  [0.640, 0.858],
  [0.600, 0.887],
  [0.560, 0.908],
  [0.520, 0.929],
  [0.480, 0.947],
  [0.440, 0.973],
  [0.400, 1.003],
  [0.360, 1.023],
  [0.320, 1.043],
  [0.280, 1.070],
  [0.240, 1.090],
  [0.200, 1.105],
  [0.160, 1.118],
  [0.120, 1.139],
  [0.080, 1.163],
  [0.040, 1.173],
  [-0.000, 1.192],
  [-0.040, 1.202],
  [-0.080, 1.209],
  [-0.120, 1.211],
  [-0.160, 1.211],
  [-0.200, 1.211],
  [-0.240, 1.211],
  [-0.280, 1.209],
  [-0.320, 1.216],
  [-0.360, 1.219],
  [-0.400, 1.219],
  [-0.440, 1.217],
  [-0.480, 1.209],
  [-0.520, 1.201],
  [-0.560, 1.207],
  [-0.600, 1.195],
  [-0.640, 1.196],
  [-0.680, 1.203],
  [-0.720, 1.191],
  [-0.760, 1.199],
  [-0.800, 1.201],
  [-0.840, 1.196],
  [-0.880, 1.181],
  [-0.920, 1.186],
  [-0.960, 1.177],
  [-1.000, 1.162],
  [-1.040, 1.157],
  [-1.080, 1.148],
  [-1.120, 1.119],
  [-1.160, 1.096],
  [-1.200, 1.079],
  [-1.240, 1.056],
  [-1.280, 1.033],
  [-1.320, 1.010],
  [-1.360, 0.990],
  [-1.400, 0.968],
  [-1.440, 0.950],
  [-1.480, 0.921],
  [-1.520, 0.891],
  [-1.560, 0.844],
];
const GLASS_REAR_Z = -1.12; // the side glass runs back into the C-pillar to here

function cabinTop(z) {
  const y = lerpTable(ROOF_LINE, z);
  if (z >= SCREEN_TOP_Z) return { y, hw: 0.76 + (ROOF_HW - 0.76) * ((SCREEN_BASE_Z - z) / (SCREEN_BASE_Z - SCREEN_TOP_Z)) };
  if (z >= ROOF_REAR_Z) return { y, hw: ROOF_HW };
  return { y, hw: ROOF_HW + (0.74 - ROOF_HW) * ((ROOF_REAR_Z - z) / (ROOF_REAR_Z - REAR_BASE_Z)) };
}

function greenhousePolys() {
  const paint = [];
  const glass = [];
  const trim = [];
  const zs = [0.68, 0.56, 0.44, 0.32, 0.2, 0.1, 0.0, -0.2, -0.5, -0.56, -0.75, -0.9, -1.0, -1.06, -1.12, -1.2, -1.28, -1.36, -1.44, -1.52, -1.58];
  const rings = zs.map((z) => {
    const s = section(z);
    const t = cabinTop(z);
    return { z, lb: [s.hw * 0.945, s.belt, z], lt: [t.hw, t.y, z] };
  });
  const off = (p, dx, dy = 0) => [p[0] + dx, p[1] + dy, p[2]];
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    const mid = (a.z + b.z) / 2;
    const screen = mid > SCREEN_TOP_Z;
    const hatch = mid < ROOF_REAR_Z; // the rear window
    const bPillar = mid < B_PILLAR[0] && mid > B_PILLAR[1];
    // Behind the C-pillar the sides close in body colour round the top of the hatch.
    const sail = mid < GLASS_REAR_Z;
    const pillar = bPillar;
    for (const p of both({ pts: [a.lb, a.lt, b.lt, b.lb], color: pillar ? BLACK : sail ? WHITE : GLASS })) (pillar ? trim : sail ? paint : glass).push(p);
    const top = { pts: [a.lt, mirror(a.lt), mirror(b.lt), b.lt], color: screen ? SCREEN : hatch ? GLASS : WHITE, out: [0, 1, screen ? 0.8 : hatch ? -1.2 : 0] };
    (screen || hatch ? glass : paint).push(top);
    // A broad body-colour band along the roof edge and down the A-pillars, then a black frame
    // round the side glass inside it.
    // (Points on the side glass, d metres down from its top edge, standing just proud of it.)
    const down = (g, d) => {
      const L = Math.hypot(g.lb[0] - g.lt[0], g.lb[1] - g.lt[1]);
      const t = Math.min(1, d / L);
      return [g.lt[0] + (g.lb[0] - g.lt[0]) * t + 0.006, g.lt[1] + (g.lb[1] - g.lt[1]) * t, g.z];
    };
    // (twice as broad down the A-pillars)
    const band = () => 0.065;
    for (const p of both({ pts: [off(a.lt, 0.006), off(b.lt, 0.006), down(b, band(b)), down(a, band(a))], out: [1, 0.3, 0] })) paint.push(p);
    if (!sail) for (const p of both({ pts: [down(a, band(a)), down(b, band(b)), down(b, band(b) + FRAME), down(a, band(a) + FRAME)], out: [1, 0.2, 0] })) paint.push(p);
    if (screen) for (const p of both({ pts: [off(a.lt, 0, 0.004), off(b.lt, 0, 0.004), off(b.lt, -0.055, 0.004), off(a.lt, -0.055, 0.004)], out: [0, 1, 0.8] })) paint.push(p);
    if (hatch) for (const p of both({ pts: [off(a.lt, 0, 0.004), off(b.lt, 0, 0.004), off(b.lt, -0.05, 0.004), off(a.lt, -0.05, 0.004)], color: BLACK, out: [0, 1, -1.2] })) trim.push(p);
    // Black window seal along the shoulder.
    const up = (g, d) => {
      const L = Math.hypot(g.lb[0] - g.lt[0], g.lb[1] - g.lt[1]);
      const t = Math.min(1, d / L);
      return [g.lb[0] + (g.lt[0] - g.lb[0]) * t + 0.006, g.lb[1] + (g.lt[1] - g.lb[1]) * t, g.z];
    };
    if (!sail) for (const p of both({ pts: [off(a.lb, 0.006), up(a, FRAME), up(b, FRAME), off(b.lb, 0.006)], out: [1, 0.2, 0] })) paint.push(p);
  }
  // Black frame up the back edge of the rear side window, and the thick body-colour pillar
  // behind it running down to the tail.
  {
    const g = rings.find((q) => q.z === GLASS_REAR_Z);
    const h = rings[rings.indexOf(g) - 1];
    const k = (FRAME + 0.01) / (h.z - g.z);
    const at = (q, t) => [q[0] + 0.008, q[1], q[2] + t];
    const mixTop = [g.lt[0] + (h.lt[0] - g.lt[0]) * k + 0.008, g.lt[1] + (h.lt[1] - g.lt[1]) * k, g.z + FRAME + 0.01];
    const mixBot = [g.lb[0] + (h.lb[0] - g.lb[0]) * k + 0.008, g.lb[1] + (h.lb[1] - g.lb[1]) * k, g.z + FRAME + 0.01];
    for (const p of both({ pts: [at(g.lt, 0), at(g.lb, 0), mixBot, mixTop], color: BLACK, out: [1, 0, 0] })) trim.push(p);
  }
  return { paint, glass, trim };
}

// ---------- Details: nose, tail, bumpers, lamps, mirrors ----------
function detailPolys() {
  const trim = [];
  const chrome = [];
  const tail = [];
  const head = [];
  const decals = [];
  const dam = [];
  // A panel on the nose that follows its rounded corners round on to the wings: split into thin
  // strips across x, each laid on the body surface and standing `lift` proud of it.
  const front = (x0, x1, y0, y1, color, list = trim, lift = 0.006) => {
    const n = Math.max(1, Math.ceil(Math.abs(x1 - x0) / 0.025));
    const at = (x, y) => {
      const z = frontZ(x, y);
      // On the wrap the panel stands out sideways, on the face it stands forward.
      const wrap = zAtX(Math.abs(x)) < faceZ(y);
      return wrap ? [x + Math.sign(x) * lift, y, z] : [x, y, z + lift];
    };
    for (let k = 0; k < n; k++) {
      const xa = x0 + ((x1 - x0) * k) / n;
      const xb = x0 + ((x1 - x0) * (k + 1)) / n;
      const xm = Math.abs((xa + xb) / 2);
      const side = Math.sign(xa + xb) || 1;
      const dz = zAtX(xm + 0.01) - zAtX(Math.max(0, xm - 0.01));
      const out = zAtX(xm) < faceZ((y0 + y1) / 2) ? [side * 0.02, 0, -dz] : [0, RAKE * 0.5, 1];
      list.push({ pts: [at(xa, y0), at(xb, y0), at(xb, y1), at(xa, y1)], color, out });
    }
  };
  // Lamp band across the top of the nose, under the bonnet's edge: a smoked housing either side,
  // each with a clear outer lamp and two round projectors toward the middle, and the amber
  // indicators wrapping round the corners. Black grille between the lamps.
  const LY = [0.46, 0.555];
  front(0.33, -0.33, LY[0], LY[1] - 0.006, INK, trim, 0.006);
  for (const side of [1, -1]) {
    front(side * 0.33, side * 0.79, LY[0], LY[1] - 0.004, HOUSING, trim, 0.006);
    front(side * 0.66, side * 0.78, LY[0] + 0.012, LY[1] - 0.016, LENS, head, 0.009);
    front(side * 0.79, side * 0.836, LY[0], LY[1] - 0.004, AMBER, trim, 0.006);
    for (const cx of [0.47, 0.58]) {
      const r = 0.03;
      const cy = (LY[0] + LY[1]) / 2 - 0.003;
      const pts = [];
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const y = cy + Math.sin(a) * r;
        const x = side * (cx + Math.cos(a) * r);
        pts.push([x, y, frontZ(x, y) + 0.01]);
      }
      head.push({ pts, color: LENS, out: [0, RAKE * 0.5, 1] });
    }
  }
  // The body-colour bumper below: a wide low intake, square vents in the corners, small amber
  // reflectors at the top corners and a thin black lip.
  front(0.5, -0.5, 0.26, 0.35, INK);
  for (const y of [0.29, 0.315]) front(0.49, -0.49, y, y + 0.007, TRIM, trim, 0.009);
  for (const side of [1, -1]) {
    front(side * 0.58, side * 0.77, 0.27, 0.37, INK);
    front(side * 0.66, side * 0.76, 0.395, 0.415, AMBER);
  }
  front(0.8, -0.8, 0.1, 0.115, BLACK);
  // Deep body-colour rear bumper.
  const bumper = (z0, z1, y0, y1, hw) => {
    const d = Math.sign(z1);
    const face = (pts, out) => dam.push({ pts, out });
    face([[hw, y0, z1], [hw, y1, z1], [-hw, y1, z1], [-hw, y0, z1]], [0, 0, d]);
    face([[hw, y1, z0], [hw, y1, z1], [-hw, y1, z1], [-hw, y1, z0]], [0, 1, 0]);
    face([[hw, y0, z0], [hw, y0, z1], [-hw, y0, z1], [-hw, y0, z0]], [0, -1, 0]);
    face([[hw, y0, z0], [hw, y1, z0], [hw, y1, z1], [hw, y0, z1]], [1, 0, 0]);
    face([[-hw, y0, z0], [-hw, y1, z0], [-hw, y1, z1], [-hw, y0, z1]], [-1, 0, 0]);
  };
    // Tail: broad red lamps either side of a dark ribbed garnish panel across the boot.
  const zt = TAIL_FACE - 0.006;
  const rear = (x0, x1, y0, y1, color, list = trim, z = zt) => list.push({ pts: [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], color, out: [0, 0, -1] });
  rear(0.8, -0.8, 0.66, 0.82, BLACK, trim, zt + 0.001);
  for (const side of [1, -1]) {
    rear(side * 0.79, side * 0.36, 0.67, 0.81, RED, tail);
    rear(side * 0.5, side * 0.37, 0.68, 0.72, LENS, trim, zt - 0.001); // reversing lamp
    rear(side * 0.78, side * 0.66, 0.68, 0.72, AMBER, trim, zt - 0.001);
    // The lamps wrap round on to the rear quarters.
    const xq = (z) => side * (lerpTable(HALF_WIDTH, z) + 0.006);
    tail.push({ pts: [[xq(TAIL_FACE + 0.04), 0.67, TAIL_FACE + 0.04], [xq(TAIL_FACE + 0.04), 0.81, TAIL_FACE + 0.04], [xq(TAIL_FACE + 0.12), 0.81, TAIL_FACE + 0.12], [xq(TAIL_FACE + 0.12), 0.67, TAIL_FACE + 0.12]], color: RED, out: [side, 0, -0.2] });
    // Red-orange side marker on the rear quarter.
    trim.push({ pts: [[xq(TAIL_FACE + 0.13), 0.675, TAIL_FACE + 0.13], [xq(TAIL_FACE + 0.13), 0.79, TAIL_FACE + 0.13], [xq(TAIL_FACE + 0.26), 0.79, TAIL_FACE + 0.26], [xq(TAIL_FACE + 0.26), 0.675, TAIL_FACE + 0.26]], color: [0.7, 0.2, 0.06], out: [side, 0, 0] });
    // Body lines: the crease along the rear quarter into the bumper, and the two lines along
    // the front bumper's side.
    const line = (z0, z1, y, list = trim) => {
      const xs = (z) => side * (lerpTable(HALF_WIDTH, z) + 0.005);
      const n = Math.ceil(Math.abs(z1 - z0) / 0.08);
      for (let k = 0; k < n; k++) {
        const za = z0 + ((z1 - z0) * k) / n;
        const zb = z0 + ((z1 - z0) * (k + 1)) / n;
        list.push({ pts: [[xs(za), y, za], [xs(zb), y, zb], [xs(zb), y + 0.012, zb], [xs(za), y + 0.012, za]], color: INK, out: [side, 0, 0] });
      }
    };
    line(REAR_AXLE - 0.37, TAIL_FACE + 0.01, 0.495);
    line(FRONT_AXLE + 0.37, faceZ(0.42) - 0.03, 0.415);
    line(FRONT_AXLE + 0.37, faceZ(0.2) - 0.03, 0.2);
    // The headlamp wraps round the corner on to the wing: grey housing, amber at its back end.
    const xs = (z) => side * (lerpTable(HALF_WIDTH, z) + 0.008);
    const lamp = (z0, z1, color) => trim.push({ pts: [[xs(z0), LY[0], z0], [xs(z1), LY[0], z1], [xs(z1), LY[1], z1], [xs(z0), LY[1], z0]], color, out: [side, 0, 0.1] });
    lamp(1.72, 1.82, AMBER);
    lamp(1.82, 1.93, HOUSING);
  }
  rear(0.35, -0.35, 0.67, 0.81, DARK_RED, trim, zt - 0.001);
  for (let y = 0.685; y < 0.8; y += 0.025) rear(0.35, -0.35, y, y + 0.006, [0.12, 0.02, 0.03], trim, zt - 0.002);
  // Side indicators, door handles, mirrors.
  for (const side of [1, -1]) {
    trim.push({ pts: [[side * 0.848, 0.7, -0.2], [side * 0.848, 0.715, -0.2], [side * 0.848, 0.715, -0.34], [side * 0.848, 0.7, -0.34]], color: BLACK, out: [side, 0, 0] });
    const x0 = side * 0.78;
    const x1 = side * 0.91;
    const box = [
      [[x0, 0.835, 0.5], [x1, 0.845, 0.48], [x1, 0.905, 0.48], [x0, 0.905, 0.5]],
      [[x0, 0.835, 0.42], [x1, 0.845, 0.42], [x1, 0.905, 0.42], [x0, 0.905, 0.42]],
      [[x1, 0.845, 0.48], [x1, 0.845, 0.42], [x1, 0.905, 0.42], [x1, 0.905, 0.48]],
      [[x0, 0.905, 0.5], [x1, 0.905, 0.48], [x1, 0.905, 0.42], [x0, 0.905, 0.42]],
    ];
    for (const pts of box) trim.push({ pts, color: BLACK });
  }
  return { trim, chrome, tail, head, decals, paint: dam };
}

export function build() {
  return { shell: shellPolys(), cabin: greenhousePolys(), detail: detailPolys() };
}

export const S13_SHAPE = {
  id: 's13',
  clay: true, // TEMP: all mid grey while the shape is being matched
  build,
  section,
  nose: NOSE,
  tail: TAIL,
  plate: { y: 0.42, z: rearZ(0.42) - 0.006 }, // on the rear bumper
  pipe: [-0.5, 0.22, TAIL_FACE + 0.12],
  door: -0.15,
};
