type Privacy = 'public' | 'private';

interface PrivacySwitchProps {
  /** The account's current setting */
  privacy: Privacy;
  /** Called with the option that was clicked */
  onChange: (privacy: Privacy) => void;
  /** True while a change is being saved, which turns the switch off for a moment */
  saving?: boolean;
  /** Shown under the switch when saving failed */
  error?: string;
}

const OPTIONS: { value: Privacy; label: string }[] = [
  { value: 'public', label: 'Public' },
  { value: 'private', label: 'Private' },
];

const HELP: Record<Privacy, string> = {
  public: 'Everyone can see your whole profile.',
  private:
    'Others only see your name and the top of your profile. Your contact info, skills, gallery and projects are hidden.',
};

/**
 * The Public / Private switch in the settings page's Privacy section. It only shows the
 * current setting and reports clicks. The page saves the change.
 *
 * @param privacy - the current setting
 * @param onChange - called with the option that was clicked
 * @param saving - true while saving, which disables the switch
 * @param error - a message to show when saving failed
 * @returns the switch with a line explaining the current setting
 */
export const PrivacySwitch = ({ privacy, onChange, saving = false, error }: PrivacySwitchProps) => (
  <div className="subsection">
    <label id="privacy-label">Who can see your profile</label>
    <div className="privacy-switch" role="radiogroup" aria-labelledby="privacy-label">
      {OPTIONS.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={privacy === value}
          className="privacy-option"
          disabled={saving}
          onClick={() => onChange(value)}
        >
          {label}
        </button>
      ))}
    </div>
    <p className="privacy-help">{HELP[privacy]}</p>
    {error && <p className="error privacy-error">{error}</p>}
  </div>
);
