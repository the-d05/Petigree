import type { Category, FoodVersion } from '../domain/nutrition';
import type { Preference } from '../domain/planner';
import type { LabelDetails } from '../domain/calibration';
import { validWindows, type MealWindows } from '../domain/meal-windows';

export type Product = FoodVersion & LabelDetails & { name: string; source: string; servingUnit: string };
export type SettingsProfile = {
  revision: number;
  preference?: Preference;
  name: string;
  zone: string;
  mealWindows: MealWindows;
  foods: Record<Category, Product>;
  target: { min: number; max: number; source?: string } | null;
  treatLimit: number;
};

function copyProfile(profile: SettingsProfile) {
  // Inputs may be Svelte proxies. Keep every nested label and window isolated.
  const copy: SettingsProfile = JSON.parse(JSON.stringify(profile));
  const { target, ...rest } = copy;
  return {
    ...rest,
    preference: copy.preference ?? {},
    min: target?.min,
    max: target?.max,
    source: target?.source ?? ''
  };
}

type Draft = ReturnType<typeof copyProfile>;

function validate(draft: Draft) {
  const { min, max, source, preference } = draft;
  if (!validWindows(draft.mealWindows)) return 'Meal windows must be ordered and cannot overlap.';
  if ((min === undefined) !== (max === undefined)) {
    return 'Enter both energy limits or clear both to disable numerical planning.';
  }
  if (min !== undefined && max !== undefined) {
    if (min > max) return 'Minimum kcal cannot exceed maximum kcal.';
    if (!source.trim()) return 'Provide the reference source for this energy range.';
  } else if (preference.kcal !== undefined) {
    return 'Clear preferred energy when disabling numerical planning.';
  }
  return '';
}

// Kept by the page so switching tabs cannot reset a failed or in-flight save.
export class SettingsEditor {
  draft = $state<Draft | null>(null);
  saving = $state(false);
  message = $state('');
  private original = '';

  constructor(
    private request: typeof fetch,
    private receive: (profile: SettingsProfile, saved: boolean) => void
  ) {}

  open(profile: SettingsProfile) {
    if (this.saving || this.message) return;
    if (!this.draft || JSON.stringify(this.draft) === this.original) this.reset(profile);
  }

  reset(profile: SettingsProfile) {
    if (this.saving) return;
    this.draft = copyProfile(profile);
    this.original = JSON.stringify(this.draft);
    this.message = '';
  }

  async save(revision: number) {
    const draft = this.draft;
    if (!draft || this.saving || draft.revision !== revision) return;
    this.message = validate(draft);
    if (this.message) return;
    this.saving = true;
    try {
      const { min, max, source, ...profile } = draft;
      const target = min !== undefined && max !== undefined ? { min, max, source } : null;
      const response = await this.request('/api/profile', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...profile, target })
      });
      if (response.status === 409) {
        // Fetch directly even if pending feedings prevent a planning refresh.
        const latest = await this.request('/api/profile');
        if (!latest.ok) throw Error('Cannot refresh profile');
        this.receive(await latest.json(), false);
        return;
      }
      if (response.status === 400) {
        this.message = 'Invalid profile or product configuration. Your draft is still here.';
        return;
      }
      if (!response.ok) throw Error('Save failed');
      const saved: SettingsProfile = await response.json();
      if (saved.revision !== revision + 1) throw Error('Unconfirmed revision');
      this.receive(saved, true);
      this.draft = null;
    } catch {
      this.message = 'Could not confirm the settings change. Your draft is still here. Reconnect and review before retrying.';
    } finally {
      this.saving = false;
    }
  }
}
