import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { disposeObject3D } from '../utils/threeLifecycle';

describe('threeLifecycle', () => {
  it('disposeObject3D disposes child geometries, materials, and textures while preserving skipGeometries', () => {
    const sharedGeom = new THREE.BoxGeometry(10, 10, 10);
    const ownedGeom = new THREE.BoxGeometry(5, 5, 5);
    const tex = new THREE.Texture();
    const matA = new THREE.MeshStandardMaterial({ map: tex });
    const matB = new THREE.MeshBasicMaterial();

    const sharedSpy = vi.spyOn(sharedGeom, 'dispose');
    const ownedSpy = vi.spyOn(ownedGeom, 'dispose');
    const texSpy = vi.spyOn(tex, 'dispose');
    const matASpy = vi.spyOn(matA, 'dispose');
    const matBSpy = vi.spyOn(matB, 'dispose');

    const group = new THREE.Group();
    group.add(new THREE.Mesh(sharedGeom, matA));
    group.add(new THREE.Mesh(ownedGeom, [matB]));

    disposeObject3D(group, new Set([sharedGeom]));

    expect(sharedSpy).not.toHaveBeenCalled();
    expect(ownedSpy).toHaveBeenCalledTimes(1);
    expect(texSpy).toHaveBeenCalledTimes(1);
    expect(matASpy).toHaveBeenCalledTimes(1);
    expect(matBSpy).toHaveBeenCalledTimes(1);

    sharedGeom.dispose();
  });
});
