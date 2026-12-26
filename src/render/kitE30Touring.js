// The E30 Touring's own extras, from the same build: the roof rack, the upper spoiler (off the back of
// the roof), the lower one (under the tailgate glass), and the sunroof, modelled popped up.
export const E30_TOURING = {
  roofRack: [{"type":"box","p":[-0.627,1.305,-0.68],"s":[0.06,0.033,1.505],"r":[0,0,0],"mat":"black","mirror":true},{"type":"box","p":[-0.627,1.282,0.018],"s":[0.06,0.033,0.11],"r":[0,0,0],"mat":"black","mirror":true},{"type":"box","p":[-0.627,1.282,-1.342],"s":[0.06,0.033,0.11],"r":[0,0,0],"mat":"black","mirror":true},{"type":"box","p":[-0.627,1.282,-0.622],"s":[0.06,0.033,0.11],"r":[0,0,0],"mat":"black","mirror":true}],
  roof: [{"type":"box","p":[-0.197,1.246,-1.473],"s":[0.995,0.041,0.31],"r":[0,0,0],"mat":"paint","mirror":true},{"type":"box","p":[-0.197,1.224,-1.559],"s":[0.995,0.037,0.133],"r":[15,0,0],"mat":"paint","mirror":true}],
  lowSpoiler: [{"type":"box","p":[-0.25,0.803,-2.017],"s":[1.1,0.022,0.133],"r":[15,0,0],"mat":"paint","mirror":true},{"type":"box","p":[0.052,0.82,-2.005],"s":[1.492,0.02,0.144],"r":[0,0,0],"mat":"paint","mirror":true}],
  // The sunroof's lid turns about its front edge: down it lies flush in the roof (see CarModel).
  stockLights: [{"type":"box","p":[0.036,1.255,-0.181],"s":[0.972,0.072,0.434],"r":[10,0,0],"mat":"black","mirror":true},{"type":"box","p":[-0.049,1.285,-0.133],"s":[0.971,0.032,0.568],"r":[10,0,0],"mat":"paint","mirror":true}],
  hinge: { y: 1.236, z: 0.147, angle: -0.1745, drop: -0.017, sunroof: true },
};
