import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';

export const LIGHTING_PRESETS = {
  golden_hour: {
    elevation: 11.5,
    azimuth: 132,
    turbidity: 8.0,
    rayleigh: 2.2,
    mieCoefficient: 0.006,
    mieDirectionalG: 0.82,
    sunColor: 0xffc88a,
    sunIntensity: 3.1,
    hemiSky: 0xffe4c4,
    hemiGround: 0x453b31,
    hemiIntensity: 0.55,
    exposure: 0.58,
    fogColor: 0xc29e76,
    fogDensity: 0.0055,
  },
  afternoon: {
    elevation: 38.0,
    azimuth: 145,
    turbidity: 4.0,
    rayleigh: 1.4,
    mieCoefficient: 0.004,
    mieDirectionalG: 0.78,
    sunColor: 0xfff5e4,
    sunIntensity: 3.2,
    hemiSky: 0xdbeeff,
    hemiGround: 0x565047,
    hemiIntensity: 0.72,
    exposure: 0.62,
    fogColor: 0xcbd8e4,
    fogDensity: 0.0038,
  },
  twilight: {
    elevation: 3.2,
    azimuth: 122,
    turbidity: 10.0,
    rayleigh: 3.0,
    mieCoefficient: 0.008,
    mieDirectionalG: 0.86,
    sunColor: 0xff8a50,
    sunIntensity: 1.4,
    hemiSky: 0x5a7096,
    hemiGround: 0x1d1a1a,
    hemiIntensity: 0.42,
    exposure: 0.52,
    fogColor: 0x3a435a,
    fogDensity: 0.0085,
  },
};

export function createStudioScene(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = LIGHTING_PRESETS.golden_hour.exposure;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(LIGHTING_PRESETS.golden_hour.fogColor, LIGHTING_PRESETS.golden_hour.fogDensity);

  const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 450);
  camera.position.set(16, 7.5, 22);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enableRotate = true;
  controls.enableZoom = true;
  controls.enablePan = true;
  controls.rotateSpeed = 0.85;
  controls.maxPolarAngle = Math.PI * 0.62;
  controls.minDistance = 2.5;
  controls.maxDistance = 90;
  controls.target.set(0, 3.2, 0);
  controls.update();

  // Physical atmospheric sky
  const sky = new Sky();
  sky.scale.setScalar(450);
  scene.add(sky);

  // Sun key light
  const sunLight = new THREE.DirectionalLight(0xffc88a, 3.1);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 120;
  const d = 28;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.025;
  scene.add(sunLight);

  // Sky / ground bounce fill
  const hemiLight = new THREE.HemisphereLight(0xffe4c4, 0x453b31, 0.55);
  scene.add(hemiLight);

  // Large gravel courtyard ground plane
  const groundGeo = new THREE.PlaneGeometry(320, 320);
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ color: 0x443f38, roughness: 0.94 }));
  ground.rotation.x = -Math.PI * 0.5;
  ground.receiveShadow = true;
  scene.add(ground);

  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;

  const sunVec = new THREE.Vector3();
  const applyLighting = (presetName = 'golden_hour') => {
    const cfg = LIGHTING_PRESETS[presetName] || LIGHTING_PRESETS.golden_hour;
    const u = sky.material.uniforms;
    u.turbidity.value = cfg.turbidity;
    u.rayleigh.value = cfg.rayleigh;
    u.mieCoefficient.value = cfg.mieCoefficient;
    u.mieDirectionalG.value = cfg.mieDirectionalG;

    const phi = THREE.MathUtils.degToRad(90 - cfg.elevation);
    const theta = THREE.MathUtils.degToRad(cfg.azimuth);
    sunVec.setFromSphericalCoords(1, phi, theta);
    u.sunPosition.value.copy(sunVec);

    sunLight.position.copy(sunVec).multiplyScalar(48);
    sunLight.color.setHex(cfg.sunColor);
    sunLight.intensity = cfg.sunIntensity;

    hemiLight.color.setHex(cfg.hemiSky);
    hemiLight.groundColor.setHex(cfg.hemiGround);
    hemiLight.intensity = cfg.hemiIntensity;

    renderer.toneMappingExposure = cfg.exposure;
    scene.fog.color.setHex(cfg.fogColor);
    scene.fog.density = cfg.fogDensity;

    // Refresh environment reflections from sky
    const envScene = new THREE.Scene();
    const skyClone = new Sky();
    skyClone.scale.setScalar(100);
    Object.keys(sky.material.uniforms).forEach((k) => {
      skyClone.material.uniforms[k].value = sky.material.uniforms[k].value;
    });
    envScene.add(skyClone);
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(envScene, 0.02);
    scene.environment = envRT.texture;
    skyClone.geometry.dispose();
    skyClone.material.dispose();
  };

  applyLighting('golden_hour');

  // Smooth camera transition state
  let camGoal = null;
  let targetGoal = null;
  let camLerpElapsed = 0;

  const cancelCameraTransition = () => {
    camGoal = null;
    targetGoal = null;
    camLerpElapsed = 0;
  };
  controls.addEventListener('start', cancelCameraTransition);
  canvas.addEventListener('pointerdown', cancelCameraTransition);
  canvas.addEventListener('wheel', cancelCameraTransition, { passive: true });

  const setCameraPreset = (pos, target) => {
    camGoal = new THREE.Vector3(...pos);
    targetGoal = new THREE.Vector3(...target);
    camLerpElapsed = 0;
  };

  const onResize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  const update = (dt) => {
    if (camGoal && targetGoal) {
      camLerpElapsed += dt;
      const k = 1 - Math.exp(-dt * 5.0);
      camera.position.lerp(camGoal, k);
      controls.target.lerp(targetGoal, k);
      if (
        (camera.position.distanceTo(camGoal) < 0.05 && controls.target.distanceTo(targetGoal) < 0.05) ||
        camLerpElapsed > 1.2
      ) {
        cancelCameraTransition();
      }
    }
    controls.update();
    if (camera.position.y < 0.35) camera.position.y = 0.35;
    renderer.render(scene, camera);
  };

  return { renderer, scene, camera, controls, ground, applyLighting, setCameraPreset, update };
}
