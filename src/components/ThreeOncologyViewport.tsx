import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Layers3,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from "lucide-react";

export type ThreeScenePreset =
  | "tumor-spheroid"
  | "receptor-dimer"
  | "membrane-lysis";

interface InspectedPart {
  name: string;
  classification: string;
  biophysics: string;
}

interface ThreeOncologyViewportProps {
  onSendSnapshotToVideo?: (dataUrl: string, suggestedPrompt: string) => void;
}

const PRESET_META: Record<
  ThreeScenePreset,
  { label: string; subtitle: string; camera: [number, number, number] }
> = {
  "tumor-spheroid": {
    label: "Tumor Spheroid & Microvessel",
    subtitle:
      "3D vascularized spheroid with erythrocytes, infiltrating T-cells, and hypoxic core",
    camera: [9.5, 6.2, 11.2],
  },
  "receptor-dimer": {
    label: "EGFR/HER2 Dimer & Payload",
    subtitle:
      "Transmembrane receptor tyrosine kinase dimer docked with cleavable cytotoxic construct",
    camera: [7.6, 4.8, 8.8],
  },
  "membrane-lysis": {
    label: "Ferroptosis & Pore Lysis",
    subtitle:
      "Lipid bilayer destabilization and perforin pore assembly under drug stress",
    camera: [8.4, 5.4, 9.4],
  },
};

function createCellCluster(
  radius: number,
  membraneColor: number,
  nucleusColor: number,
  emissiveColor: number,
  label: string,
  classification: string,
  biophysics: string
): THREE.Group {
  const group = new THREE.Group();

  const outerGeo = new THREE.IcosahedronGeometry(radius, 3);
  const pos = outerGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const wave =
      1 +
      0.08 * Math.sin(x * 4.1 + y * 3.2) +
      0.06 * Math.cos(z * 4.6 - x * 2.5);
    pos.setXYZ(i, x * wave, y * wave, z * wave);
  }
  outerGeo.computeVertexNormals();

  const outerMat = new THREE.MeshPhysicalMaterial({
    color: membraneColor,
    roughness: 0.28,
    metalness: 0.04,
    clearcoat: 0.75,
    clearcoatRoughness: 0.18,
    transparent: true,
    opacity: 0.78,
  });
  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  outerMesh.castShadow = true;
  outerMesh.receiveShadow = true;
  outerMesh.userData.inspect = { name: label, classification, biophysics };
  group.add(outerMesh);

  const nucGeo = new THREE.DodecahedronGeometry(radius * 0.44, 1);
  const nucMat = new THREE.MeshStandardMaterial({
    color: nucleusColor,
    roughness: 0.35,
    metalness: 0.1,
    emissive: emissiveColor,
    emissiveIntensity: 0.35,
  });
  const nucleus = new THREE.Mesh(nucGeo, nucMat);
  nucleus.userData.inspect = {
    name: `${label} — Chromatin Nucleus`,
    classification: "DAPI+ Nuclear Core",
    biophysics: "Replication fork stress target · Ki-67 proliferation axis",
  };
  group.add(nucleus);

  for (let b = 0; b < 4; b++) {
    const angle = (b / 4) * Math.PI * 2;
    const bleb = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.18, 12, 12),
      new THREE.MeshStandardMaterial({
        color: membraneColor,
        roughness: 0.35,
        emissive: emissiveColor,
        emissiveIntensity: 0.2,
      })
    );
    bleb.position.set(
      Math.cos(angle) * radius * 0.88,
      Math.sin(angle * 1.3) * radius * 0.45,
      Math.sin(angle) * radius * 0.88
    );
    bleb.userData.inspect = { name: label, classification, biophysics };
    group.add(bleb);
  }

  return group;
}

function createErythrocyteGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = (i / 16) * Math.PI;
    const r = Math.sin(t) * 0.46;
    const pinch = 0.08 + 0.16 * Math.pow(Math.sin(t), 2);
    const y = Math.cos(t) * pinch;
    pts.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.computeVertexNormals();
  return geo;
}

function disposeGroup(group: THREE.Group) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

export function ThreeOncologyViewport({
  onSendSnapshotToVideo,
}: ThreeOncologyViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  const [preset, setPreset] = useState<ThreeScenePreset>("tumor-spheroid");
  const [agentDose, setAgentDose] = useState<number>(42);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [dockExpanded, setDockExpanded] = useState<boolean>(true);
  const [inspected, setInspected] = useState<InspectedPart>({
    name: "Carcinoma Spheroid Core",
    classification: "3D WebGL Structural Assembly",
    biophysics: "Click any 3D cellular structure or receptor complex to inspect",
  });

  const agentDoseRef = useRef(agentDose);
  const autoRotateRef = useRef(autoRotate);
  const presetRef = useRef(preset);

  useEffect(() => {
    agentDoseRef.current = agentDose;
  }, [agentDose]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    presetRef.current = preset;
  }, [preset]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 460;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
    });
    rendererRef.current = renderer;

    const gl = renderer.getContext();
    const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
    const glRenderer = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || "")
      : "";
    const isSoftwareGl =
      /SwiftShader|llvmpipe|Microsoft Basic Render Driver/i.test(glRenderer);

    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0e0d);
    scene.fog = new THREE.FogExp2(0x0b0e0d, 0.026);
    sceneRef.current = scene;

    let envTarget: THREE.WebGLRenderTarget | null = null;
    if (!isSoftwareGl) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      roomEnv.dispose();
      pmrem.dispose();
    }

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 120);
    const camPos = PRESET_META[presetRef.current].camera;
    camera.position.set(camPos[0], camPos[1], camPos[2]);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4.2;
    controls.maxDistance = 24;
    controls.maxPolarAngle = Math.PI * 0.72;
    controlsRef.current = controls;

    // Warm Key + Cool Hemisphere Fill
    const hemi = new THREE.HemisphereLight(0x7a9cff, 0x101715, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
    keyLight.position.set(7, 11, 8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0004;
    }
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0x5cf08a, 4.5, 22, 1.5);
    rimLight.position.set(-5, 3.2, -4);
    scene.add(rimLight);

    // Optical Stage Ring Floor
    const stageGroup = new THREE.Group();
    const dishMat = new THREE.MeshStandardMaterial({
      color: 0x141918,
      roughness: 0.72,
      metalness: 0.2,
    });
    const dish = new THREE.Mesh(
      new THREE.CylinderGeometry(8.2, 8.4, 0.18, 48),
      dishMat
    );
    dish.position.y = -2.6;
    dish.receiveShadow = true;
    stageGroup.add(dish);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(7.9, 8.05, 64),
      new THREE.MeshBasicMaterial({
        color: 0x5cf08a,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -2.5;
    stageGroup.add(ring);
    scene.add(stageGroup);

    // Dynamic Scene Root Group
    const activeAssembly = new THREE.Group();
    scene.add(activeAssembly);

    const rbcGeo = createErythrocyteGeometry();
    const rbcCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-6.2, -0.9, -2.5),
      new THREE.Vector3(-2.6, -0.3, -1.2),
      new THREE.Vector3(1.2, -0.5, 1.4),
      new THREE.Vector3(4.5, -0.1, 2.8),
      new THREE.Vector3(6.8, -0.8, 1.6),
    ]);

    const animatedCells: Array<{
      mesh: THREE.Object3D;
      basePos: THREE.Vector3;
      phase: number;
      kind: "rbc" | "tcell" | "tumor" | "payload" | "pore";
      tOffset?: number;
    }> = [];

    const buildPreset = (selected: ThreeScenePreset) => {
      while (activeAssembly.children.length > 0) {
        const child = activeAssembly.children[0];
        activeAssembly.remove(child);
        if (child instanceof THREE.Group) disposeGroup(child);
      }
      animatedCells.length = 0;

      const targetCam = PRESET_META[selected].camera;
      camera.position.set(targetCam[0], targetCam[1], targetCam[2]);
      controls.target.set(0, 0, 0);
      controls.update();

      if (selected === "tumor-spheroid") {
        // Spheroid core cluster
        const coreLight = new THREE.PointLight(0xff5fae, 6, 12, 1.6);
        coreLight.position.set(0, 0.5, 0);
        activeAssembly.add(coreLight);

        const coords: Array<[number, number, number, number]> = [
          [0, 0.55, 0, 1.35],
          [1.45, 0.85, 0.7, 0.96],
          [-1.35, 0.4, 0.85, 1.02],
          [0.5, 1.75, -0.85, 0.88],
          [-0.95, 1.4, -1.05, 0.92],
          [0.85, -0.55, -1.15, 0.95],
          [-0.75, -0.45, 1.35, 0.84],
        ];
        coords.forEach(([x, y, z, r], idx) => {
          const cell = createCellCluster(
            r,
            idx === 0 ? 0xff5fae : 0xd94b8c,
            0x7a9cff,
            0x7a1c47,
            idx === 0 ? "Hypoxic Spheroid Core Cell" : `Malignant Subclone #${idx}`,
            "EGFR/KRAS+ Carcinoma",
            "Hyper-proliferative cluster protected by dense ECM and acidic boundary"
          );
          cell.position.set(x, y, z);
          activeAssembly.add(cell);
          animatedCells.push({
            mesh: cell,
            basePos: cell.position.clone(),
            phase: idx * 0.9,
            kind: "tumor",
          });
        });

        // Perfused Angiogenic Capillary Vessel
        const vesselMat = new THREE.MeshPhysicalMaterial({
          color: 0xff7a59,
          roughness: 0.3,
          metalness: 0.05,
          transparent: true,
          opacity: 0.34,
          side: THREE.DoubleSide,
        });
        const vessel = new THREE.Mesh(
          new THREE.TubeGeometry(rbcCurve, 64, 0.72, 20, false),
          vesselMat
        );
        vessel.userData.inspect = {
          name: "Tumor-Associated Capillary",
          classification: "VEGF-Driven Angiogenic Vessel",
          biophysics: "Delivers systemic therapeutics & circulating CD8+ leukocytes",
        };
        activeAssembly.add(vessel);

        // Erythrocytes flowing inside vessel
        for (let i = 0; i < 6; i++) {
          const rbc = new THREE.Mesh(
            rbcGeo,
            new THREE.MeshStandardMaterial({
              color: 0xff5e4d,
              roughness: 0.32,
              metalness: 0.08,
            })
          );
          rbc.userData.inspect = {
            name: `Erythrocyte (RBC #${i + 1})`,
            classification: "Biconcave Hemoglobin Carrier",
            biophysics: "Monitors hemolysis index and microvascular oxygen transport",
          };
          activeAssembly.add(rbc);
          animatedCells.push({
            mesh: rbc,
            basePos: new THREE.Vector3(),
            phase: i,
            kind: "rbc",
            tOffset: i / 6,
          });
        }

        // Infiltrating CD8+ T-Cells
        for (let k = 0; k < 5; k++) {
          const angle = (k / 5) * Math.PI * 2;
          const tcell = createCellCluster(
            0.46,
            0x5cf08a,
            0xc1f5e8,
            0x1d703b,
            `CD8+ Cytotoxic T-Cell #${k + 1}`,
            "GFP+ Effector Leukocyte",
            "Perforin/granzyme chemotactic attack activated by checkpoint blockade"
          );
          tcell.position.set(
            Math.cos(angle) * 3.4,
            0.5 + Math.sin(angle * 2) * 0.7,
            Math.sin(angle) * 3.4
          );
          activeAssembly.add(tcell);
          animatedCells.push({
            mesh: tcell,
            basePos: tcell.position.clone(),
            phase: k * 1.2,
            kind: "tcell",
          });
        }
      } else if (selected === "receptor-dimer") {
        // Phospholipid bilayer slab + headgroups
        const bilayerCore = new THREE.Mesh(
          new THREE.BoxGeometry(9.6, 0.9, 6.2),
          new THREE.MeshStandardMaterial({
            color: 0x263230,
            roughness: 0.55,
            metalness: 0.1,
            transparent: true,
            opacity: 0.85,
          })
        );
        bilayerCore.position.y = -0.3;
        bilayerCore.userData.inspect = {
          name: "Tumor Plasma Membrane Bilayer",
          classification: "Phospholipid Hydrophobic Core",
          biophysics: "Permeability barrier governed by lipophilicity & efflux pumps",
        };
        activeAssembly.add(bilayerCore);

        const headGeo = new THREE.SphereGeometry(0.19, 10, 10);
        const headMat = new THREE.MeshStandardMaterial({
          color: 0x7a9cff,
          roughness: 0.25,
          metalness: 0.15,
        });
        const heads = new THREE.InstancedMesh(headGeo, headMat, 128);
        const dummy = new THREE.Object3D();
        let idx = 0;
        for (let gx = -3.8; gx <= 3.8 && idx < 128; gx += 1.05) {
          for (let gz = -2.4; gz <= 2.4 && idx < 128; gz += 0.8) {
            dummy.position.set(gx, 0.2, gz);
            dummy.updateMatrix();
            heads.setMatrixAt(idx++, dummy.matrix);
            if (idx < 128) {
              dummy.position.set(gx, -0.8, gz);
              dummy.updateMatrix();
              heads.setMatrixAt(idx++, dummy.matrix);
            }
          }
        }
        heads.instanceMatrix.needsUpdate = true;
        activeAssembly.add(heads);

        // Paired Receptor Chains (Left EGFR / Right HER2)
        const buildMonomer = (xSide: number, colorHex: number, name: string) => {
          const mGroup = new THREE.Group();
          const stalk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.28, 0.28, 2.2, 20),
            new THREE.MeshStandardMaterial({
              color: colorHex,
              roughness: 0.3,
              metalness: 0.25,
            })
          );
          stalk.position.set(xSide, -0.25, 0);
          mGroup.add(stalk);

          const ectoCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(xSide, 0.8, 0),
            new THREE.Vector3(xSide * 1.45, 1.8, 0.35),
            new THREE.Vector3(xSide * 0.55, 2.85, -0.2),
            new THREE.Vector3(xSide * 0.22, 3.25, 0.1),
          ]);
          const ecto = new THREE.Mesh(
            new THREE.TubeGeometry(ectoCurve, 32, 0.24, 14, false),
            new THREE.MeshPhysicalMaterial({
              color: colorHex,
              roughness: 0.22,
              metalness: 0.2,
              clearcoat: 0.85,
            })
          );
          ecto.userData.inspect = {
            name,
            classification: "RTK Ectodomain Heterodimer",
            biophysics: "Allosteric dimerization activates downstream RAS/PI3K flux",
          };
          mGroup.add(ecto);

          const kinase = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.68, 1),
            new THREE.MeshStandardMaterial({
              color: 0xffb347,
              roughness: 0.35,
              metalness: 0.3,
            })
          );
          kinase.position.set(xSide * 1.15, -1.55, 0);
          kinase.userData.inspect = {
            name: `${name} — Intracellular Kinase Lobe`,
            classification: "Catalytic ATP Cleft",
            biophysics: "Phosphorylates Tyr-1068 / AKT cascade unless allosterically clamped",
          };
          mGroup.add(kinase);
          return mGroup;
        };

        activeAssembly.add(buildMonomer(-1.05, 0x5cf08a, "ERBB2 (HER2) Chain"));
        activeAssembly.add(buildMonomer(1.05, 0x7a9cff, "EGFR (ERBB1) Chain"));

        // Therapeutic ADC / Clamp Construct
        const payloadGroup = new THREE.Group();
        const coreClamp = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.55, 1),
          new THREE.MeshPhysicalMaterial({
            color: 0xff5fae,
            emissive: 0x6b163e,
            emissiveIntensity: 0.45,
            roughness: 0.18,
            metalness: 0.35,
            clearcoat: 0.9,
          })
        );
        coreClamp.userData.inspect = {
          name: "Docked Bispecific Clamp + ADC Payload",
          classification: "Orthogonal Therapeutic Construct",
          biophysics: "Blocks receptor dimerization hinge & releases cytotoxic payload post-endocytosis",
        };
        payloadGroup.add(coreClamp);

        const linkerRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.82, 0.08, 12, 32),
          new THREE.MeshStandardMaterial({
            color: 0x5cf08a,
            metalness: 0.6,
            roughness: 0.25,
          })
        );
        linkerRing.rotation.x = Math.PI / 2;
        payloadGroup.add(linkerRing);
        payloadGroup.position.set(0, 2.75, 0.15);
        activeAssembly.add(payloadGroup);

        animatedCells.push({
          mesh: payloadGroup,
          basePos: payloadGroup.position.clone(),
          phase: 0,
          kind: "payload",
        });
      } else {
        // Ferroptosis & Perforin Pore Lysis Assembly
        const membraneDome = createCellCluster(
          2.6,
          0xd94b8c,
          0x7a9cff,
          0x631538,
          "Stressed Tumor Cell Membrane",
          "Annexin-V+ Lipid Peroxidation Field",
          "Sustained GPX4 inhibition drives ferroptotic lipid bilayer rupture"
        );
        membraneDome.position.set(0, 0.3, 0);
        activeAssembly.add(membraneDome);
        animatedCells.push({
          mesh: membraneDome,
          basePos: membraneDome.position.clone(),
          phase: 0,
          kind: "tumor",
        });

        for (let p = 0; p < 8; p++) {
          const phi = (p / 8) * Math.PI * 2;
          const poreGroup = new THREE.Group();
          const poreRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.36, 0.11, 12, 24),
            new THREE.MeshStandardMaterial({
              color: 0x5cf08a,
              emissive: 0x165e30,
              emissiveIntensity: 0.4,
              metalness: 0.35,
              roughness: 0.28,
            })
          );
          poreRing.userData.inspect = {
            name: `Perforin / ROS Pore #${p + 1}`,
            classification: "Transmembrane Osmotic Breach",
            biophysics: "Triggers Ca2+ influx, phosphatidylserine externalization, and lysis",
          };
          poreGroup.add(poreRing);

          const posVec = new THREE.Vector3(
            Math.cos(phi) * 2.55,
            0.3 + Math.sin(phi * 2) * 0.85,
            Math.sin(phi) * 2.55
          );
          poreGroup.position.copy(posVec);
          poreGroup.lookAt(0, 0.3, 0);
          activeAssembly.add(poreGroup);
          animatedCells.push({
            mesh: poreGroup,
            basePos: posVec.clone(),
            phase: p * 0.7,
            kind: "pore",
          });
        }
      }
    };

    buildPreset(presetRef.current);

    // Raycasting on pointer tap
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handlePointerDown = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(activeAssembly.children, true);
      for (const hit of hits) {
        const info = hit.object.userData?.inspect as InspectedPart | undefined;
        if (info) {
          setInspected(info);
          break;
        }
      }
    };
    renderer.domElement.addEventListener("pointerdown", handlePointerDown);

    // Track preset changes cleanly
    let activePresetLocal = presetRef.current;

    const clock = new THREE.Clock();
    let rafId = 0;
    let yieldTimer: number | null = null;
    let disposed = false;

    const renderFrame = () => {
      if (disposed) return;

      if (presetRef.current !== activePresetLocal) {
        activePresetLocal = presetRef.current;
        buildPreset(activePresetLocal);
      }

      const elapsed = clock.getElapsedTime();
      const doseFactor = agentDoseRef.current / 100;

      for (const item of animatedCells) {
        if (item.kind === "rbc" && item.tOffset !== undefined) {
          const u = (item.tOffset + elapsed * 0.085) % 1;
          const pt = rbcCurve.getPointAt(u);
          const tan = rbcCurve.getTangentAt(u);
          item.mesh.position.copy(pt);
          item.mesh.lookAt(pt.clone().add(tan));
          item.mesh.rotateX(Math.PI / 2);
        } else if (item.kind === "tcell") {
          const radiusScale = 1 - doseFactor * 0.35;
          item.mesh.position.set(
            item.basePos.x * radiusScale + Math.sin(elapsed * 1.4 + item.phase) * 0.25,
            item.basePos.y + Math.cos(elapsed * 1.8 + item.phase) * 0.22,
            item.basePos.z * radiusScale + Math.cos(elapsed * 1.3 + item.phase) * 0.25
          );
          item.mesh.rotation.y += 0.015;
        } else if (item.kind === "tumor") {
          const stressShrink = Math.max(0.68, 1 - doseFactor * 0.22);
          const pulse = 1 + Math.sin(elapsed * 2.1 + item.phase) * 0.03 * (1 + doseFactor);
          item.mesh.scale.setScalar(stressShrink * pulse);
          item.mesh.rotation.y = elapsed * 0.14 + item.phase;
        } else if (item.kind === "payload") {
          item.mesh.position.y =
            item.basePos.y - doseFactor * 0.45 + Math.sin(elapsed * 2.4) * 0.08;
          item.mesh.rotation.y = elapsed * 0.85;
        } else if (item.kind === "pore") {
          const poreScale = 0.45 + doseFactor * 0.95;
          item.mesh.scale.setScalar(poreScale);
        }
      }

      controls.autoRotate = autoRotateRef.current;
      controls.autoRotateSpeed = 0.75;
      controls.update();

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        yieldTimer = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(renderFrame);
        }, 48);
      } else {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 460;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (yieldTimer !== null) clearTimeout(yieldTimer);
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      controls.dispose();
      disposeGroup(activeAssembly);
      disposeGroup(stageGroup);
      rbcGeo.dispose();
      if (envTarget) envTarget.dispose();
      renderer.dispose();
    };
  }, []);

  const handleResetView = () => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const [x, y, z] = PRESET_META[preset].camera;
    cam.position.set(x, y, z);
    ctrl.target.set(0, 0, 0);
    ctrl.update();
  };

  const handleCaptureSnapshot = () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera || !onSendSnapshotToVideo) return;
    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL("image/png");
    onSendSnapshotToVideo(
      dataUrl,
      `Smooth scientific 3D microscopy animation starting from this ${PRESET_META[preset].label.toLowerCase()} state with targeted drug perfusion and active immune signaling.`
    );
  };

  return (
    <section id="spatial-3d" className="space-y-4 scroll-mt-20">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-600">
            <Layers3 size={15} /> Real-Time Three.js WebGL Structural Viewport
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">
            3D Molecular Binding & Tumor Microenvironment Explorer
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Orbit, zoom, and inspect composite 3D cellular assemblies, receptor heterodimers, and vascular perfusion. Adjust cytolytic perturbation or capture any camera angle into the AI Video Animator.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(PRESET_META) as ThreeScenePreset[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setPreset(key)}
              className={
                "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors " +
                (preset === key
                  ? "bg-sky-700 border-sky-500 text-white"
                  : "bg-white border-slate-200 text-slate-700 hover:border-sky-500")
              }
            >
              {PRESET_META[key].label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-[#0b0e0d]">
        {/* Isolated WebGL mount container with zero React child DOM interference */}
        <div
          ref={mountRef}
          className="w-full h-[460px] cursor-grab active:cursor-grabbing"
        />

        {/* Quiet solid-surface inspector readout (no backdrop-filter over WebGL) */}
        <div className="absolute top-3 left-3 max-w-sm rounded-lg border border-slate-300 bg-[#141918] px-3 py-2 text-xs shadow-sm pointer-events-none">
          <div className="font-semibold text-sky-600 flex items-center gap-1.5">
            <Sparkles size={12} /> {inspected.name}
          </div>
          <div className="font-mono text-[11px] text-cyan-600 mt-0.5">
            {inspected.classification}
          </div>
          <p className="text-slate-600 mt-0.5 leading-snug">
            {inspected.biophysics}
          </p>
        </div>

        {/* Collapsible bottom control dock */}
        <div className="border-t border-slate-200 bg-[#141918] px-4 py-2.5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-600 truncate">
              {PRESET_META[preset].subtitle}
            </span>
            <button
              type="button"
              onClick={() => setDockExpanded((v) => !v)}
              className="text-xs font-medium text-slate-700 hover:text-sky-600 flex items-center gap-1 shrink-0"
            >
              {dockExpanded ? "Hide controls" : "Show controls"}
              {dockExpanded ? (
                <ChevronDown size={14} />
              ) : (
                <ChevronUp size={14} />
              )}
            </button>
          </div>

          {dockExpanded && (
            <div className="mt-2.5 pt-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <label className="flex items-center gap-3 text-xs text-slate-700 flex-1 min-w-[240px]">
                <span className="font-medium whitespace-nowrap">
                  Agent Perturbation ({agentDose}%)
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={agentDose}
                  onChange={(e) => setAgentDose(Number(e.target.value))}
                  className="w-full max-w-xs"
                />
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAutoRotate((v) => !v)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 hover:border-sky-500 flex items-center gap-1.5"
                >
                  {autoRotate ? <Pause size={13} /> : <Play size={13} />}
                  {autoRotate ? "Pause Orbit" : "Auto Orbit"}
                </button>
                <button
                  type="button"
                  onClick={handleResetView}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 hover:border-sky-500 flex items-center gap-1.5"
                >
                  <RotateCcw size={13} /> Reset Camera
                </button>
                {onSendSnapshotToVideo && (
                  <button
                    type="button"
                    onClick={handleCaptureSnapshot}
                    className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-xs font-semibold text-white flex items-center gap-1.5"
                  >
                    <Camera size={13} /> Animate Frame with Omni
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
