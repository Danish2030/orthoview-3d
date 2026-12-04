import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Box } from 'lucide-react';
import { ProRoom } from '../../types/pro';

export interface FloorPlan3DCanvasProps {
  rooms: ProRoom[];
  floorHeightMm: number;
  isDark: boolean;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  showWalls: boolean;
  isSplit: boolean;
}

export const FloorPlan3DCanvas: React.FC<FloorPlan3DCanvasProps> = ({
  rooms,
  floorHeightMm,
  isDark,
  minX,
  maxX,
  minY,
  maxY,
  showWalls,
  isSplit,
}) => {
  const canvas3dRef = useRef<HTMLCanvasElement | null>(null);
  const container3dRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvas3dRef.current;
    const container = container3dRef.current;
    if (!canvas || !container) return;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? 0x09090b : 0xf8fafc);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    canvas.addEventListener('webglcontextlost', handleContextLost, false);

    const spanMax = Math.max(4000, maxX - minX, maxY - minY);
    const camera = new THREE.PerspectiveCamera(
      40,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      50,
      80000
    );
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    camera.position.set(centerX + spanMax * 0.95, spanMax * 1.1, centerY + spanMax * 1.25);
    camera.lookAt(centerX, 0, centerY);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.target.set(centerX, 0, centerY);

    const ambientLight = new THREE.AmbientLight(0xffffff, isDark ? 0.9 : 1.2);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xfffaed, isDark ? 1.6 : 1.4);
    dirLight.position.set(centerX + 6000, 12000, centerY + 8000);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    scene.add(dirLight);

    const groundGrid = new THREE.GridHelper(
      30000,
      30,
      isDark ? 0x27272a : 0xc7d2fe,
      isDark ? 0x18181b : 0xe2e8f0
    );
    groundGrid.position.set(centerX, -10, centerY);
    scene.add(groundGrid);

    const wallMaterial = new THREE.MeshStandardMaterial({
      color: isDark ? 0x27272a : 0xf1f5f9,
      roughness: 0.35,
      metalness: 0.1,
    });
    const floorMaterial = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1e293b : 0xe2e8f0,
      roughness: 0.6,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

    const wallHeight = floorHeightMm || 3000;
    const geomsToDispose: THREE.BufferGeometry[] = [];

    rooms.forEach((r) => {
      const floorGeom = new THREE.BoxGeometry(r.width, 100, r.depth);
      geomsToDispose.push(floorGeom);
      const floorMesh = new THREE.Mesh(floorGeom, floorMaterial);
      floorMesh.position.set(r.x + r.width / 2, 50, r.y + r.depth / 2);
      floorMesh.receiveShadow = true;
      scene.add(floorMesh);

      if (!showWalls) return;
      const t = r.wallExtMm;

      const nGeom = new THREE.BoxGeometry(r.width, wallHeight, t);
      geomsToDispose.push(nGeom);
      const nMesh = new THREE.Mesh(nGeom, wallMaterial);
      nMesh.position.set(r.x + r.width / 2, 100 + wallHeight / 2, r.y + r.depth - t / 2);
      nMesh.castShadow = true;
      nMesh.receiveShadow = true;
      scene.add(nMesh);

      const sGeom = new THREE.BoxGeometry(r.width, wallHeight, t);
      geomsToDispose.push(sGeom);
      const sMesh = new THREE.Mesh(sGeom, wallMaterial);
      sMesh.position.set(r.x + r.width / 2, 100 + wallHeight / 2, r.y + t / 2);
      sMesh.castShadow = true;
      sMesh.receiveShadow = true;
      scene.add(sMesh);

      const wGeom = new THREE.BoxGeometry(t, wallHeight, Math.max(0, r.depth - 2 * t));
      geomsToDispose.push(wGeom);
      const wMesh = new THREE.Mesh(wGeom, wallMaterial);
      wMesh.position.set(r.x + t / 2, 100 + wallHeight / 2, r.y + r.depth / 2);
      wMesh.castShadow = true;
      wMesh.receiveShadow = true;
      scene.add(wMesh);

      const eGeom = new THREE.BoxGeometry(t, wallHeight, Math.max(0, r.depth - 2 * t));
      geomsToDispose.push(eGeom);
      const eMesh = new THREE.Mesh(eGeom, wallMaterial);
      eMesh.position.set(r.x + r.width - t / 2, 100 + wallHeight / 2, r.y + r.depth / 2);
      eMesh.castShadow = true;
      eMesh.receiveShadow = true;
      scene.add(eMesh);
    });

    let animId: number;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const observer = new ResizeObserver(handleResize);
    observer.observe(container);

    return () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      observer.disconnect();
      cancelAnimationFrame(animId);
      controls.dispose();
      renderer.dispose();
      gridHelperDispose(groundGrid);
      wallMaterial.dispose();
      floorMaterial.dispose();
      geomsToDispose.forEach((g) => g.dispose());
    };
  }, [rooms, floorHeightMm, isDark, minX, maxX, minY, maxY, showWalls]);

  return (
    <div
      ref={container3dRef}
      className={`relative min-h-0 overflow-hidden ${
        isSplit ? 'w-full lg:w-1/2 h-1/2 lg:h-full' : 'w-full h-full'
      }`}
    >
      <canvas ref={canvas3dRef} className="w-full h-full block cursor-grab active:cursor-grabbing" />
      <div className="absolute top-3 right-3 z-10 px-3 py-1.5 rounded-full glass-pill text-[11px] flex items-center gap-2">
        <Box className="w-3.5 h-3.5 opacity-75" />
        <span>Extruded 3D Orbit View</span>
      </div>
    </div>
  );
};

function gridHelperDispose(grid: THREE.GridHelper): void {
  grid.geometry.dispose();
  if (Array.isArray(grid.material)) {
    grid.material.forEach((m) => m.dispose());
  } else {
    grid.material.dispose();
  }
}
