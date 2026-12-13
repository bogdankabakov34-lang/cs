import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Onboarding from './Onboarding.js';

describe('онбординг', () => {
  it('проходит 5 шагов и завершается', async () => {
    const done = vi.fn();
    const user = userEvent.setup();
    render(<Onboarding lang="ru" onDone={done} />);
    expect(screen.getByText('Создайте объект')).toBeInTheDocument();
    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: 'Далее' }));
    expect(screen.getByText('Подключите MCP')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Начать работу' }));
    expect(done).toHaveBeenCalled();
  });

  it('можно пропустить и вернуться назад', async () => {
    const done = vi.fn();
    const user = userEvent.setup();
    render(<Onboarding lang="ru" onDone={done} />);
    await user.click(screen.getByRole('button', { name: 'Далее' }));
    await user.click(screen.getByRole('button', { name: 'Назад' }));
    expect(screen.getByText('Создайте объект')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Пропустить' }));
    expect(done).toHaveBeenCalled();
  });
});
