import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrivacySwitch } from './PrivacySwitch';

describe('PrivacySwitch', () => {
  let container: HTMLDivElement;
  let root: Root;

  const render = (props: Partial<Parameters<typeof PrivacySwitch>[0]> = {}) =>
    act(() => root.render(<PrivacySwitch privacy="public" onChange={() => {}} {...props} />));
  const option = (label: string) =>
    [...container.querySelectorAll('button')].find((b) => b.textContent === label) as HTMLButtonElement;
  const checked = () =>
    [...container.querySelectorAll('button')]
      .filter((b) => b.getAttribute('aria-checked') === 'true')
      .map((b) => b.textContent);
  const help = () => container.querySelector('.privacy-help')?.textContent;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('offers Public and Private', () => {
    render();

    expect([...container.querySelectorAll('button')].map((b) => b.textContent)).toStrictEqual([
      'Public',
      'Private',
    ]);
  });

  it('shows the current setting as the selected option', () => {
    render({ privacy: 'public' });
    expect(checked()).toStrictEqual(['Public']);

    render({ privacy: 'private' });
    expect(checked()).toStrictEqual(['Private']);
  });

  it('explains what the current setting means', () => {
    render({ privacy: 'public' });
    expect(help()).toContain('Everyone can see your whole profile');

    render({ privacy: 'private' });
    expect(help()).toContain('Others only see your name');
    expect(help()).toContain('hidden');
  });

  it('reports the option that was clicked', () => {
    const onChange = vi.fn();
    render({ privacy: 'public', onChange });

    act(() => option('Private').click());

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('private');
  });

  it('does not change by itself, it follows what it is given', () => {
    render({ privacy: 'public' });

    act(() => option('Private').click());

    expect(checked()).toStrictEqual(['Public']);
  });

  it('cannot be clicked while a change is being saved', () => {
    const onChange = vi.fn();
    render({ saving: true, onChange });

    expect(option('Public').disabled).toBe(true);
    expect(option('Private').disabled).toBe(true);

    act(() => option('Private').click());
    expect(onChange).not.toHaveBeenCalled();
  });

  it('shows an error message only when there is one', () => {
    render();
    expect(container.querySelector('.privacy-error')).toBeNull();

    render({ error: "Couldn't save your privacy setting. Please try again." });
    expect(container.querySelector('.privacy-error')?.textContent).toContain("Couldn't save");
  });

  it('is a radio group labelled by its heading, for screen readers', () => {
    render();

    const group = container.querySelector('[role="radiogroup"]');
    const labelId = group?.getAttribute('aria-labelledby');

    expect(labelId).toBeTruthy();
    expect(container.querySelector(`#${labelId}`)?.textContent).toBe('Who can see your profile');
  });
});
