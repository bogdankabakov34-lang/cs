import { describe, it, expect } from 'vitest';
import { validateProject, validateFileName } from '../src/validate.js';
import { defaultProject } from '../src/types.js';

describe('validate', () => {
  it('valid project passes', () => { expect(validateProject(defaultProject()).ok).toBe(true); });
  it('invalid project fails', () => { expect(validateProject({ version: 99 }).ok).toBe(false); });
  it('filename check', () => {
    expect(validateFileName('a.glb', ['glb', 'obj'])).toBe(true);
    expect(validateFileName('a.exe', ['glb', 'obj'])).toBe(false);
  });
});
