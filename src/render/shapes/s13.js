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
const ARCH_R = 0.36;
const RAKE = 0.4; // (how far the lamp band's normals tip up)
// The side silhouette is traced exactly from Brennon's black silhouette drawing: its two wheel-
// centre dots are put on the axles (1 m = 423 px), and every outline below is sampled from it.
export const NOSE = 2.050; // the nose's furthest point (the lower bumper)
export const TAIL = -2.260; // the rear bumper's furthest point
// Front and rear profiles by height: how far forward / back the body reaches at each y.
const FRONT_PROFILE = [
  [1.200, -0.122],
  [1.180, -0.076],
  [1.160, 0.049],
  [1.140, 0.088],
  [1.120, 0.138],
  [1.100, 0.178],
  [1.080, 0.212],
  [1.060, 0.242],
  [1.040, 0.288],
  [1.020, 0.334],
  [1.000, 0.371],
  [0.980, 0.405],
  [0.960, 0.437],
  [0.940, 0.472],
  [0.920, 0.514],
  [0.900, 0.556],
  [0.880, 0.592],
  [0.860, 0.622],
  [0.840, 0.661],
  [0.820, 0.721],
  [0.800, 0.821],
  [0.780, 0.972],
  [0.760, 1.094],
  [0.740, 1.208],
  [0.720, 1.332],
  [0.700, 1.488],
  [0.680, 1.599],
  [0.660, 1.662],
  [0.640, 1.710],
  [0.620, 1.776],
  [0.600, 1.833],
  [0.580, 1.876],
  [0.560, 1.912],
  [0.540, 1.936],
  [0.520, 1.946],
  [0.500, 1.946],
  [0.480, 1.945],
  [0.460, 1.950],
  [0.440, 1.984],
  [0.420, 2.022],
  [0.400, 2.041],
  [0.380, 2.046],
  [0.360, 2.041],
  [0.340, 2.022],
  [0.320, 2.008],
  [0.300, 2.001],
  [0.280, 2.003],
  [0.260, 1.998],
  [0.240, 1.993],
  [0.220, 1.987],
  [0.200, 1.986],
  [0.180, 1.990],
  [0.160, 1.994],
  [0.140, 1.998],
  [0.120, 2.003],
  [0.100, 2.002],
  [0.080, 2.000],
  [0.060, 2.000],
];
const REAR_PROFILE = [
  [1.200, -0.370],
  [1.180, -0.424],
  [1.160, -0.719],
  [1.140, -0.937],
  [1.120, -1.053],
  [1.100, -1.105],
  [1.080, -1.129],
  [1.060, -1.159],
  [1.040, -1.197],
  [1.020, -1.231],
  [1.000, -1.268],
  [0.980, -1.303],
  [0.960, -1.342],
  [0.940, -1.378],
  [0.920, -1.415],
  [0.900, -1.446],
  [0.880, -1.465],
  [0.860, -1.498],
  [0.840, -1.834],
  [0.820, -2.081],
  [0.800, -2.110],
  [0.780, -2.108],
  [0.760, -2.113],
  [0.740, -2.116],
  [0.720, -2.119],
  [0.700, -2.119],
  [0.680, -2.116],
  [0.660, -2.124],
  [0.640, -2.127],
  [0.620, -2.125],
  [0.600, -2.127],
  [0.580, -2.127],
  [0.560, -2.127],
  [0.540, -2.122],
  [0.520, -2.126],
  [0.500, -2.220],
  [0.480, -2.256],
  [0.460, -2.258],
  [0.440, -2.250],
  [0.420, -2.250],
  [0.400, -2.250],
  [0.380, -2.252],
  [0.360, -2.243],
  [0.340, -2.218],
  [0.320, -2.189],
  [0.300, -2.163],
  [0.280, -2.146],
  [0.260, -2.133],
  [0.240, -2.130],
  [0.220, -2.130],
  [0.200, -2.130],
  [0.180, -2.130],
  [0.160, -2.130],
  [0.140, -2.130],
  [0.120, -2.130],
  [0.100, -2.130],
  [0.080, -2.130],
  [0.060, -2.130],
];
export const faceZ = (y) => lerpTable(FRONT_PROFILE, y);
export const rearZ = (y) => lerpTable(REAR_PROFILE, y);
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
  [2.05, 0.77],
  [2.03, 0.815],
  [1.99, 0.835],
  [1.94, 0.843],
  [1.5, 0.845],
  [-1.8, 0.845],
  [-2.1, 0.835],
  [-2.22, 0.82],
  [-2.26, 0.79],
];
// Underside, as traced, including the wheel arches' outline.
const BOTTOM = [
  [2.050, 0.373],
  [2.030, 0.353],
  [2.010, 0.240],
  [1.990, 0.100],
  [1.970, 0.100],
  [1.950, 0.095],
  [1.930, 0.095],
  [1.910, 0.097],
  [1.890, 0.095],
  [1.870, 0.095],
  [1.850, 0.097],
  [1.830, 0.095],
  [1.810, 0.095],
  [1.790, 0.095],
  [1.770, 0.095],
  [1.750, 0.095],
  [1.730, 0.095],
  [1.710, 0.095],
  [1.690, 0.102],
  [1.670, 0.100],
  [1.650, 0.098],
  [1.630, 0.095],
  [1.610, 0.098],
  [1.590, 0.097],
  [1.570, 0.102],
  [1.550, 0.332],
  [1.530, 0.400],
  [1.510, 0.433],
  [1.490, 0.463],
  [1.470, 0.488],
  [1.450, 0.505],
  [1.430, 0.525],
  [1.410, 0.542],
  [1.390, 0.557],
  [1.370, 0.568],
  [1.350, 0.580],
  [1.330, 0.592],
  [1.310, 0.597],
  [1.290, 0.603],
  [1.270, 0.605],
  [1.250, 0.607],
  [1.230, 0.605],
  [1.210, 0.608],
  [1.190, 0.610],
  [1.170, 0.610],
  [1.150, 0.608],
  [1.130, 0.605],
  [1.110, 0.600],
  [1.090, 0.597],
  [1.070, 0.588],
  [1.050, 0.578],
  [1.030, 0.568],
  [1.010, 0.545],
  [0.990, 0.520],
  [0.970, 0.502],
  [0.950, 0.493],
  [0.930, 0.465],
  [0.910, 0.433],
  [0.890, 0.392],
  [0.870, 0.365],
  [0.850, 0.095],
  [0.830, 0.090],
  [0.810, 0.090],
  [0.790, 0.090],
  [0.770, 0.090],
  [0.750, 0.090],
  [0.730, 0.090],
  [0.710, 0.093],
  [0.690, 0.093],
  [0.670, 0.090],
  [0.650, 0.092],
  [0.630, 0.093],
  [0.610, 0.098],
  [0.590, 0.098],
  [0.570, 0.097],
  [0.550, 0.097],
  [0.530, 0.097],
  [0.510, 0.092],
  [0.490, 0.088],
  [0.470, 0.087],
  [0.450, 0.088],
  [0.430, 0.092],
  [0.410, 0.097],
  [0.390, 0.093],
  [0.370, 0.087],
  [0.350, 0.085],
  [0.330, 0.085],
  [0.310, 0.085],
  [0.290, 0.087],
  [0.270, 0.080],
  [0.250, 0.080],
  [0.230, 0.080],
  [0.210, 0.083],
  [0.190, 0.080],
  [0.170, 0.083],
  [0.150, 0.080],
  [0.130, 0.080],
  [0.110, 0.080],
  [0.090, 0.085],
  [0.070, 0.083],
  [0.050, 0.080],
  [0.030, 0.080],
  [0.010, 0.077],
  [-0.010, 0.078],
  [-0.030, 0.075],
  [-0.050, 0.077],
  [-0.070, 0.075],
  [-0.090, 0.077],
  [-0.110, 0.075],
  [-0.130, 0.077],
  [-0.150, 0.077],
  [-0.170, 0.075],
  [-0.190, 0.075],
  [-0.210, 0.075],
  [-0.230, 0.075],
  [-0.250, 0.070],
  [-0.270, 0.073],
  [-0.290, 0.072],
  [-0.310, 0.075],
  [-0.330, 0.075],
  [-0.350, 0.072],
  [-0.370, 0.070],
  [-0.390, 0.070],
  [-0.410, 0.070],
  [-0.430, 0.072],
  [-0.450, 0.073],
  [-0.470, 0.075],
  [-0.490, 0.072],
  [-0.510, 0.070],
  [-0.530, 0.075],
  [-0.550, 0.070],
  [-0.570, 0.068],
  [-0.590, 0.068],
  [-0.610, 0.070],
  [-0.630, 0.065],
  [-0.650, 0.080],
  [-0.670, 0.072],
  [-0.690, 0.075],
  [-0.710, 0.072],
  [-0.730, 0.070],
  [-0.750, 0.067],
  [-0.770, 0.065],
  [-0.790, 0.065],
  [-0.810, 0.065],
  [-0.830, 0.067],
  [-0.850, 0.068],
  [-0.870, 0.067],
  [-0.890, 0.065],
  [-0.910, 0.075],
  [-0.930, 0.390],
  [-0.950, 0.458],
  [-0.970, 0.482],
  [-0.990, 0.505],
  [-1.010, 0.515],
  [-1.030, 0.535],
  [-1.050, 0.547],
  [-1.070, 0.565],
  [-1.090, 0.573],
  [-1.110, 0.577],
  [-1.130, 0.580],
  [-1.150, 0.585],
  [-1.170, 0.590],
  [-1.190, 0.595],
  [-1.210, 0.605],
  [-1.230, 0.602],
  [-1.250, 0.598],
  [-1.270, 0.595],
  [-1.290, 0.595],
  [-1.310, 0.595],
  [-1.330, 0.600],
  [-1.350, 0.595],
  [-1.370, 0.590],
  [-1.390, 0.583],
  [-1.410, 0.577],
  [-1.430, 0.572],
  [-1.450, 0.558],
  [-1.470, 0.545],
  [-1.490, 0.533],
  [-1.510, 0.528],
  [-1.530, 0.510],
  [-1.550, 0.502],
  [-1.570, 0.477],
  [-1.590, 0.450],
  [-1.610, 0.400],
  [-1.630, 0.358],
  [-1.650, 0.188],
  [-1.670, 0.180],
  [-1.690, 0.178],
  [-1.710, 0.175],
  [-1.730, 0.175],
  [-1.750, 0.180],
  [-1.770, 0.183],
  [-1.790, 0.183],
  [-1.810, 0.190],
  [-1.830, 0.193],
  [-1.850, 0.198],
  [-1.870, 0.192],
  [-1.890, 0.200],
  [-1.910, 0.205],
  [-1.930, 0.212],
  [-1.950, 0.215],
  [-1.970, 0.213],
  [-1.990, 0.215],
  [-2.010, 0.217],
  [-2.030, 0.222],
  [-2.050, 0.228],
  [-2.070, 0.233],
  [-2.090, 0.243],
  [-2.110, 0.243],
  [-2.130, 0.262],
  [-2.150, 0.285],
  [-2.170, 0.308],
  [-2.190, 0.320],
  [-2.210, 0.333],
  [-2.230, 0.352],
  [-2.250, 0.365],
  [-2.260, 0.430],
];
// Shoulder: just under the top line along the bonnet and boot; the window line under the glass.
const BELT = [
  [2.050, 0.377],
  [2.030, 0.401],
  [2.010, 0.415],
  [1.990, 0.423],
  [1.970, 0.434],
  [1.950, 0.482],
  [1.930, 0.535],
  [1.910, 0.547],
  [1.890, 0.558],
  [1.870, 0.571],
  [1.850, 0.581],
  [1.830, 0.587],
  [1.810, 0.595],
  [1.790, 0.604],
  [1.770, 0.611],
  [1.750, 0.611],
  [1.730, 0.617],
  [1.710, 0.628],
  [1.690, 0.630],
  [1.670, 0.645],
  [1.650, 0.649],
  [1.630, 0.658],
  [1.610, 0.665],
  [1.590, 0.668],
  [1.570, 0.673],
  [1.550, 0.678],
  [1.530, 0.677],
  [1.510, 0.681],
  [1.490, 0.687],
  [1.470, 0.688],
  [1.450, 0.692],
  [1.430, 0.694],
  [1.410, 0.697],
  [1.390, 0.698],
  [1.370, 0.702],
  [1.350, 0.705],
  [1.330, 0.708],
  [1.310, 0.706],
  [1.290, 0.708],
  [1.270, 0.711],
  [1.250, 0.717],
  [1.230, 0.722],
  [1.210, 0.724],
  [1.190, 0.731],
  [1.170, 0.734],
  [1.150, 0.736],
  [1.130, 0.737],
  [1.110, 0.740],
  [1.090, 0.745],
  [1.070, 0.751],
  [1.050, 0.754],
  [1.030, 0.759],
  [1.010, 0.763],
  [0.990, 0.763],
  [0.970, 0.767],
  [0.950, 0.762],
  [0.930, 0.767],
  [0.910, 0.772],
  [0.890, 0.775],
  [0.870, 0.773],
  [0.850, 0.779],
  [0.830, 0.779],
  [0.810, 0.786],
  [0.790, 0.785],
  [0.770, 0.790],
  [0.750, 0.800],
  [0.730, 0.802],
  [0.710, 0.806],
  [0.690, 0.815],
  [0.670, 0.820],
  [0.650, 0.820],
  [0.630, 0.820],
  [0.610, 0.820],
  [0.590, 0.820],
  [0.570, 0.820],
  [0.550, 0.820],
  [0.530, 0.821],
  [0.510, 0.821],
  [0.490, 0.821],
  [0.470, 0.821],
  [0.450, 0.821],
  [0.430, 0.821],
  [0.410, 0.821],
  [0.390, 0.821],
  [0.370, 0.821],
  [0.350, 0.821],
  [0.330, 0.821],
  [0.310, 0.821],
  [0.290, 0.821],
  [0.270, 0.821],
  [0.250, 0.822],
  [0.230, 0.822],
  [0.210, 0.822],
  [0.190, 0.822],
  [0.170, 0.822],
  [0.150, 0.822],
  [0.130, 0.822],
  [0.110, 0.822],
  [0.090, 0.822],
  [0.070, 0.822],
  [0.050, 0.822],
  [0.030, 0.822],
  [0.010, 0.822],
  [-0.010, 0.822],
  [-0.030, 0.823],
  [-0.050, 0.823],
  [-0.070, 0.823],
  [-0.090, 0.823],
  [-0.110, 0.823],
  [-0.130, 0.823],
  [-0.150, 0.823],
  [-0.170, 0.823],
  [-0.190, 0.823],
  [-0.210, 0.823],
  [-0.230, 0.823],
  [-0.250, 0.823],
  [-0.270, 0.823],
  [-0.290, 0.823],
  [-0.310, 0.824],
  [-0.330, 0.824],
  [-0.350, 0.824],
  [-0.370, 0.824],
  [-0.390, 0.824],
  [-0.410, 0.824],
  [-0.430, 0.824],
  [-0.450, 0.824],
  [-0.470, 0.824],
  [-0.490, 0.824],
  [-0.510, 0.824],
  [-0.530, 0.824],
  [-0.550, 0.824],
  [-0.570, 0.824],
  [-0.590, 0.824],
  [-0.610, 0.825],
  [-0.630, 0.825],
  [-0.650, 0.825],
  [-0.670, 0.825],
  [-0.690, 0.825],
  [-0.710, 0.825],
  [-0.730, 0.825],
  [-0.750, 0.825],
  [-0.770, 0.825],
  [-0.790, 0.825],
  [-0.810, 0.825],
  [-0.830, 0.825],
  [-0.850, 0.825],
  [-0.870, 0.825],
  [-0.890, 0.826],
  [-0.910, 0.826],
  [-0.930, 0.826],
  [-0.950, 0.826],
  [-0.970, 0.826],
  [-0.990, 0.826],
  [-1.010, 0.826],
  [-1.030, 0.826],
  [-1.050, 0.826],
  [-1.070, 0.826],
  [-1.090, 0.826],
  [-1.110, 0.826],
  [-1.130, 0.826],
  [-1.150, 0.826],
  [-1.170, 0.827],
  [-1.190, 0.827],
  [-1.210, 0.827],
  [-1.230, 0.827],
  [-1.250, 0.827],
  [-1.270, 0.827],
  [-1.290, 0.827],
  [-1.310, 0.827],
  [-1.330, 0.827],
  [-1.350, 0.827],
  [-1.370, 0.827],
  [-1.390, 0.827],
  [-1.410, 0.827],
  [-1.430, 0.827],
  [-1.450, 0.828],
  [-1.470, 0.828],
  [-1.490, 0.828],
  [-1.510, 0.828],
  [-1.530, 0.828],
  [-1.550, 0.828],
  [-1.570, 0.828],
  [-1.590, 0.826],
  [-1.610, 0.827],
  [-1.630, 0.828],
  [-1.650, 0.828],
  [-1.670, 0.829],
  [-1.690, 0.827],
  [-1.710, 0.830],
  [-1.730, 0.833],
  [-1.750, 0.829],
  [-1.770, 0.826],
  [-1.790, 0.827],
  [-1.810, 0.828],
  [-1.830, 0.827],
  [-1.850, 0.826],
  [-1.870, 0.825],
  [-1.890, 0.824],
  [-1.910, 0.818],
  [-1.930, 0.817],
  [-1.950, 0.816],
  [-1.970, 0.813],
  [-1.990, 0.814],
  [-2.010, 0.817],
  [-2.030, 0.818],
  [-2.050, 0.814],
  [-2.070, 0.807],
  [-2.090, 0.805],
  [-2.110, 0.778],
  [-2.130, 0.597],
  [-2.150, 0.488],
  [-2.170, 0.489],
  [-2.190, 0.491],
  [-2.210, 0.493],
  [-2.230, 0.491],
  [-2.250, 0.478],
  [-2.260, 0.468],
];
// Centreline, as traced (straight across under the glasshouse, where it's hidden).
const TOP = [
  [2.050, 0.389],
  [2.030, 0.413],
  [2.010, 0.427],
  [1.990, 0.435],
  [1.970, 0.446],
  [1.950, 0.494],
  [1.930, 0.547],
  [1.910, 0.559],
  [1.890, 0.570],
  [1.870, 0.583],
  [1.850, 0.593],
  [1.830, 0.599],
  [1.810, 0.607],
  [1.790, 0.616],
  [1.770, 0.623],
  [1.750, 0.623],
  [1.730, 0.629],
  [1.710, 0.640],
  [1.690, 0.642],
  [1.670, 0.657],
  [1.650, 0.661],
  [1.630, 0.670],
  [1.610, 0.677],
  [1.590, 0.680],
  [1.570, 0.685],
  [1.550, 0.690],
  [1.530, 0.689],
  [1.510, 0.693],
  [1.490, 0.699],
  [1.470, 0.700],
  [1.450, 0.704],
  [1.430, 0.706],
  [1.410, 0.709],
  [1.390, 0.710],
  [1.370, 0.714],
  [1.350, 0.717],
  [1.330, 0.720],
  [1.310, 0.718],
  [1.290, 0.720],
  [1.270, 0.723],
  [1.250, 0.729],
  [1.230, 0.734],
  [1.210, 0.736],
  [1.190, 0.743],
  [1.170, 0.746],
  [1.150, 0.748],
  [1.130, 0.749],
  [1.110, 0.752],
  [1.090, 0.757],
  [1.070, 0.763],
  [1.050, 0.766],
  [1.030, 0.771],
  [1.010, 0.775],
  [0.990, 0.775],
  [0.970, 0.779],
  [0.950, 0.774],
  [0.930, 0.779],
  [0.910, 0.784],
  [0.890, 0.787],
  [0.870, 0.785],
  [0.850, 0.791],
  [0.830, 0.791],
  [0.810, 0.798],
  [0.790, 0.797],
  [0.770, 0.802],
  [0.750, 0.812],
  [0.730, 0.814],
  [0.710, 0.818],
  [0.690, 0.827],
  [0.670, 0.832],
  [0.650, 0.832],
  [0.630, 0.832],
  [0.610, 0.832],
  [0.590, 0.832],
  [0.570, 0.832],
  [0.550, 0.832],
  [0.530, 0.833],
  [0.510, 0.833],
  [0.490, 0.833],
  [0.470, 0.833],
  [0.450, 0.833],
  [0.430, 0.833],
  [0.410, 0.833],
  [0.390, 0.833],
  [0.370, 0.833],
  [0.350, 0.833],
  [0.330, 0.833],
  [0.310, 0.833],
  [0.290, 0.833],
  [0.270, 0.833],
  [0.250, 0.834],
  [0.230, 0.834],
  [0.210, 0.834],
  [0.190, 0.834],
  [0.170, 0.834],
  [0.150, 0.834],
  [0.130, 0.834],
  [0.110, 0.834],
  [0.090, 0.834],
  [0.070, 0.834],
  [0.050, 0.834],
  [0.030, 0.834],
  [0.010, 0.834],
  [-0.010, 0.834],
  [-0.030, 0.835],
  [-0.050, 0.835],
  [-0.070, 0.835],
  [-0.090, 0.835],
  [-0.110, 0.835],
  [-0.130, 0.835],
  [-0.150, 0.835],
  [-0.170, 0.835],
  [-0.190, 0.835],
  [-0.210, 0.835],
  [-0.230, 0.835],
  [-0.250, 0.835],
  [-0.270, 0.835],
  [-0.290, 0.835],
  [-0.310, 0.836],
  [-0.330, 0.836],
  [-0.350, 0.836],
  [-0.370, 0.836],
  [-0.390, 0.836],
  [-0.410, 0.836],
  [-0.430, 0.836],
  [-0.450, 0.836],
  [-0.470, 0.836],
  [-0.490, 0.836],
  [-0.510, 0.836],
  [-0.530, 0.836],
  [-0.550, 0.836],
  [-0.570, 0.836],
  [-0.590, 0.836],
  [-0.610, 0.837],
  [-0.630, 0.837],
  [-0.650, 0.837],
  [-0.670, 0.837],
  [-0.690, 0.837],
  [-0.710, 0.837],
  [-0.730, 0.837],
  [-0.750, 0.837],
  [-0.770, 0.837],
  [-0.790, 0.837],
  [-0.810, 0.837],
  [-0.830, 0.837],
  [-0.850, 0.837],
  [-0.870, 0.837],
  [-0.890, 0.838],
  [-0.910, 0.838],
  [-0.930, 0.838],
  [-0.950, 0.838],
  [-0.970, 0.838],
  [-0.990, 0.838],
  [-1.010, 0.838],
  [-1.030, 0.838],
  [-1.050, 0.838],
  [-1.070, 0.838],
  [-1.090, 0.838],
  [-1.110, 0.838],
  [-1.130, 0.838],
  [-1.150, 0.838],
  [-1.170, 0.839],
  [-1.190, 0.839],
  [-1.210, 0.839],
  [-1.230, 0.839],
  [-1.250, 0.839],
  [-1.270, 0.839],
  [-1.290, 0.839],
  [-1.310, 0.839],
  [-1.330, 0.839],
  [-1.350, 0.839],
  [-1.370, 0.839],
  [-1.390, 0.839],
  [-1.410, 0.839],
  [-1.430, 0.839],
  [-1.450, 0.840],
  [-1.470, 0.840],
  [-1.490, 0.840],
  [-1.510, 0.840],
  [-1.530, 0.840],
  [-1.550, 0.840],
  [-1.570, 0.840],
  [-1.590, 0.838],
  [-1.610, 0.839],
  [-1.630, 0.840],
  [-1.650, 0.840],
  [-1.670, 0.841],
  [-1.690, 0.839],
  [-1.710, 0.842],
  [-1.730, 0.845],
  [-1.750, 0.841],
  [-1.770, 0.838],
  [-1.790, 0.839],
  [-1.810, 0.840],
  [-1.830, 0.839],
  [-1.850, 0.838],
  [-1.870, 0.837],
  [-1.890, 0.836],
  [-1.910, 0.830],
  [-1.930, 0.829],
  [-1.950, 0.828],
  [-1.970, 0.825],
  [-1.990, 0.826],
  [-2.010, 0.829],
  [-2.030, 0.830],
  [-2.050, 0.826],
  [-2.070, 0.819],
  [-2.090, 0.817],
  [-2.110, 0.790],
  [-2.130, 0.609],
  [-2.150, 0.500],
  [-2.170, 0.501],
  [-2.190, 0.503],
  [-2.210, 0.505],
  [-2.230, 0.503],
  [-2.250, 0.490],
  [-2.260, 0.480],
];

export function section(z) {
  const bottom = lerpTable(BOTTOM, z);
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
  for (const zc of [FRONT_AXLE, REAR_AXLE]) for (let k = 0; k <= 12; k++) zs.add(+(zc - ARCH_R + (2 * ARCH_R * k) / 12).toFixed(3));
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
      const y = lerpTable(BOTTOM, z);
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
  [0.680, 0.832],
  [0.640, 0.847],
  [0.600, 0.873],
  [0.560, 0.896],
  [0.520, 0.914],
  [0.480, 0.934],
  [0.440, 0.958],
  [0.400, 0.983],
  [0.360, 1.004],
  [0.320, 1.024],
  [0.280, 1.044],
  [0.240, 1.063],
  [0.200, 1.086],
  [0.160, 1.107],
  [0.120, 1.126],
  [0.080, 1.144],
  [0.040, 1.164],
  [-0.000, 1.171],
  [-0.040, 1.179],
  [-0.080, 1.179],
  [-0.120, 1.178],
  [-0.160, 1.173],
  [-0.200, 1.183],
  [-0.240, 1.180],
  [-0.280, 1.183],
  [-0.320, 1.185],
  [-0.360, 1.178],
  [-0.400, 1.178],
  [-0.440, 1.171],
  [-0.480, 1.166],
  [-0.520, 1.162],
  [-0.560, 1.166],
  [-0.600, 1.166],
  [-0.640, 1.161],
  [-0.680, 1.157],
  [-0.720, 1.157],
  [-0.760, 1.154],
  [-0.800, 1.151],
  [-0.840, 1.147],
  [-0.880, 1.144],
  [-0.920, 1.140],
  [-0.960, 1.137],
  [-1.000, 1.131],
  [-1.040, 1.121],
  [-1.080, 1.111],
  [-1.120, 1.085],
  [-1.160, 1.059],
  [-1.200, 1.038],
  [-1.240, 1.012],
  [-1.280, 0.990],
  [-1.320, 0.970],
  [-1.360, 0.951],
  [-1.400, 0.926],
  [-1.440, 0.905],
  [-1.480, 0.859],
  [-1.520, 0.846],
  [-1.560, 0.837],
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
  build,
  section,
  nose: NOSE,
  tail: TAIL,
  plate: { y: 0.42, z: rearZ(0.42) - 0.006 }, // on the rear bumper
  pipe: [-0.5, 0.22, TAIL_FACE + 0.12],
  door: -0.15,
};
