import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import * as THREE from 'three';
import * as exporters from '@mcp3d/exporters';
import { defaultProject, useEditorStore } from '@mcp3d/editor-core';
import Viewport from './Viewport.js';

afterEach(() => vi.restoreAllMocks());

describe('обновление геометрии вьюпорта', () => {
  it('сохраняет узел, материал, иерархию и gizmo; освобождает старую геометрию и обновляет статистику', () => {
    const st = () => useEditorStore.getState();
    st().setProject(defaultProject());
    const parent = st().addPrimitive('box');
    const child = st().addPrimitive('sphere');
    st().setParent(child.id, parent.id);
    st().select(parent.id);
    const build = vi.spyOn(exporters, 'buildThreeObject');
    const { unmount } = render(<Viewport lang="ru" />);
    const node = build.mock.results.find(r => (r.value as THREE.Object3D).userData.editorId === parent.id)!.value as THREE.Mesh;
    const childNode = node.children[0];
    const geometry = node.geometry;
    const dispose = vi.spyOn(geometry, 'dispose');
    const material = node.material;
    const statsBefore = screen.getByText(/вершин$/).textContent;
    act(() => st().setGeometryParams(parent.id, { width: 3, heightSegments: 8 }));
    expect(dispose).toHaveBeenCalledOnce();
    expect(node.geometry).not.toBe(geometry);
    expect(node.geometry.boundingBox!.max.x).toBe(1.5);
    expect(node.material).toBe(material);
    expect(node.children[0]).toBe(childNode);
    expect(childNode.parent).toBe(node);
    expect(build).toHaveBeenCalledTimes(2); // no rebuilt mesh/gizmo target
    expect(screen.getByText(/вершин$/).textContent).not.toBe(statsBefore);
    act(() => st().undo());
    expect(node.geometry.boundingBox!.max.x).toBe(0.5);
    const finalDispose = vi.spyOn(node.geometry, 'dispose');
    unmount();
    expect(finalDispose).toHaveBeenCalledOnce();
  });
});
