import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { defaultProject, useEditorStore } from '@mcp3d/editor-core';
import Inspector from './Inspector.js';

const st = () => useEditorStore.getState();
const current = () => st().project.objects[0];
beforeEach(() => st().setProject(defaultProject()));
function setup(lang: 'ru' | 'en' = 'ru') {
  st().addPrimitive('box');
  render(<Inspector lang={lang} onDelete={vi.fn()} />);
}
function change(label: string, value: string) {
  const input = screen.getByRole('spinbutton', { name: label });
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
  return input;
}

describe('гибкое редактирование формы', () => {
  it('применяет ввод один раз по Enter, а не на каждый символ; undo/redo обновляет поле', async () => {
    const user = userEvent.setup();
    setup();
    const input = screen.getByRole('spinbutton', { name: 'Ширина' });
    const count = st().history.length;
    await user.clear(input);
    await user.type(input, '2.75');
    expect(current().geometryParams).toBeUndefined();
    await user.keyboard('{Enter}');
    expect(current().geometryParams?.width).toBe(2.75);
    expect(st().history).toHaveLength(count + 1);
    act(() => st().undo());
    expect(input).toHaveValue(1);
    act(() => st().redo());
    expect(input).toHaveValue(2.75);
  });

  it('не превращает пустое поле в нулевой размер, ограничивает диапазон и округляет сегменты', () => {
    setup();
    expect(change('Ширина', '')).toHaveValue(1);
    expect(change('Ширина', '-5')).toHaveValue(0.01);
    expect(change('Сегменты Y', '100000')).toHaveValue(64);
    expect(change('Сегменты Y', '7.4')).toHaveValue(7);
  });

  it('Escape отменяет незавершённый ввод', async () => {
    const user = userEvent.setup();
    setup();
    const input = screen.getByRole('spinbutton', { name: 'Высота' });
    await user.clear(input);
    await user.type(input, '7');
    await user.keyboard('{Escape}');
    await user.tab();
    expect(input).toHaveValue(1);
    expect(current().geometryParams).toBeUndefined();
  });

  it('сброс требует подтверждения, отменяется и сохраняет материал', async () => {
    const user = userEvent.setup();
    setup();
    change('Ширина', '3');
    await user.click(screen.getByText('Деформация по оси Y'));
    change('Скручивание, °', '90');
    await user.click(screen.getByRole('button', { name: 'Сбросить форму' }));
    let dialog = screen.getByRole('dialog', { name: 'Сбросить форму?' });
    await user.click(within(dialog).getByRole('button', { name: 'Отмена' }));
    expect(current().geometryParams?.width).toBe(3);
    await user.click(screen.getByRole('button', { name: 'Сбросить форму' }));
    dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Сбросить форму' }));
    expect(current().geometryParams).toBeUndefined();
    expect(current().deformation).toBeUndefined();
    expect(current().material.color).toBe('#4f8ff7');
  });

  it('у импортированной сетки доступны только деформации', () => {
    st().addImportedObject({ id: 'mesh', name: 'Импорт', kind: 'mesh', position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, visible: true,
      material: { color: '#ffffff', metalness: 0, roughness: 1, opacity: 1, transparent: false },
      meshData: { positions: [0, 0, 0, 1, 1, 0, 0, 1, 1], indices: [0, 1, 2] } });
    render(<Inspector lang="ru" onDelete={vi.fn()} />);
    expect(screen.queryByRole('spinbutton', { name: 'Ширина' })).not.toBeInTheDocument();
    expect(screen.getByText(/Размеры импортированной сетки/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Деформация по оси Y'));
    change('Скручивание, °', '45');
    expect(current().deformation?.twist).toBe(45);
  });

  it('скрывает форму у света', () => {
    st().addLight('point');
    render(<Inspector lang="ru" onDelete={vi.fn()} />);
    expect(screen.queryByText('Форма и детализация')).not.toBeInTheDocument();
  });

  it('показывает английские подписи', () => {
    setup('en');
    expect(screen.getByRole('spinbutton', { name: 'Width' })).toHaveValue(1);
    expect(screen.getByText('Deformation along Y')).toBeInTheDocument();
  });
});
