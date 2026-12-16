<script lang="ts">
  import { onMount } from 'svelte';
  import { scheduledMeals } from '#lib/domain/meal-windows';
  import { foodLabels } from '#lib/domain/feeding';
  import type { Category, Meal } from '#lib/domain/nutrition';
  import type { SettingsEditor, SettingsProfile } from '../client/settings-editor.svelte.js';
  import ProductDetails from './ProductDetails.svelte';

  let { editor, profile, names, categories }: {
    editor: SettingsEditor;
    profile: SettingsProfile;
    names: Record<Meal, string>;
    categories: Category[];
  } = $props();

  onMount(() => editor.open(profile));
  const draft = $derived(editor.draft);
  const stale = $derived(draft?.revision !== profile.revision);
</script>

{#if draft}
  {#if stale && !editor.saving}
    <p role="status">Household settings changed on another device. Your draft is still here. Review your edits before loading the latest settings.</p>
    <button onclick={() => editor.reset(profile)}>Discard draft and load latest settings</button>
  {/if}
  <form aria-busy={editor.saving} onsubmit={e => { e.preventDefault(); void editor.save(profile.revision); }}>
    <fieldset class="editor" disabled={editor.saving}>
      <label>Pet name<input required bind:value={draft.name}/></label>
      <label>Timezone<input required bind:value={draft.zone}/></label>
      <details class="settings-block">
        <summary>Meal windows</summary>
        <fieldset>
          <legend>Meal windows</legend>
          <small>Informational only. Logging is always available.</small>
          {#each scheduledMeals as meal}
            <label>{names[meal]} start<input type="time" required bind:value={draft.mealWindows[meal].start}/></label>
            <label>{names[meal]} end<input type="time" required bind:value={draft.mealWindows[meal].end}/></label>
          {/each}
        </fieldset>
      </details>
      <details class="settings-block">
        <summary>Nutrition and planning</summary>
        <fieldset>
          <legend>Owner/veterinarian established daily energy reference</legend>
          <small>Leave blank to disable numerical planning.</small>
          <label>Minimum kcal<input type="number" min="1" step="any" value={draft.min ?? ''} oninput={e => draft.min = e.currentTarget.value === '' ? undefined : e.currentTarget.valueAsNumber}/></label>
          <label>Maximum kcal<input type="number" min="1" step="any" value={draft.max ?? ''} oninput={e => draft.max = e.currentTarget.value === '' ? undefined : e.currentTarget.valueAsNumber}/></label>
          <label>Reference source (owner or veterinarian, date and rationale)<input bind:value={draft.source} maxlength="1000"/></label>
        </fieldset>
        <fieldset>
          <legend>Planning preferences</legend>
          <small>Optional. These choices do not change the reference range. Clear preferred energy when disabling planning.</small>
          <label>Preferred daily kcal<input type="number" step="any" min={draft.min ?? 1} max={draft.max} value={draft.preference.kcal ?? ''} oninput={e => draft.preference.kcal = e.currentTarget.value === '' ? undefined : e.currentTarget.valueAsNumber}/></label>
          <label>Preferred food for moisture at equal energy
            <select bind:value={draft.preference.moistureChoice}>
              <option value={undefined}>No preference</option>
              <option value="pate">Paté</option>
              <option value="lickable">Licky</option>
            </select>
          </label>
          <small>Based on your label review. This does not estimate water intake.</small>
          <label>Daily treat planning limit<input type="number" min="2" max="50" bind:value={draft.treatLimit}/></label>
        </fieldset>
      </details>
      {#each categories as category}
        {@const food = draft.foods[category]}
        <details class="settings-block">
          <summary>{foodLabels[category]} · {food.verified ? 'Verified' : 'Review label'}</summary>
          <fieldset>
            <legend>{foodLabels[category]}</legend>
            <label>Product name<input required bind:value={food.name} oninput={() => food.verified = false}/></label>
            <label>Serving unit<input required bind:value={food.servingUnit} oninput={() => food.verified = false}/></label>
            <ProductDetails bind:food={draft.foods[category]}/>
            <label>Energy per unit (kcal)
              <input readonly={!!food.sampleCount && !!food.kcalPerKg} type="number" min="0" step="any"
                value={food.kcalPerServing ?? ''}
                oninput={e => {
                  food.kcalPerServing = e.currentTarget.value === '' ? null : Number(e.currentTarget.value);
                  food.verified = false;
                }}/>
            </label>
            <label>Adequacy
              <select bind:value={food.adequacy} onchange={() => food.verified = false}>
                <option value="unknown">Unknown</option>
                <option value="complete">Complete</option>
                <option value="supplemental">Supplemental</option>
              </select>
            </label>
            <label>Source<input bind:value={food.source} oninput={() => food.verified = false}/></label>
            <label><input type="checkbox" bind:checked={food.verified}/> Verified against label</label>
          </fieldset>
        </details>
      {/each}
      {#if editor.message}<p role="alert">{editor.message}</p>{/if}
      <button disabled={stale || editor.saving} type="submit">Save settings</button>
    </fieldset>
  </form>
{/if}

<style>
  .settings-block { border: 1px solid #667d89; border-radius: 8px; background: #24313f; padding: 0 10px; }
  .settings-block > summary { padding: 14px 0; cursor: pointer; color: #ffda9a; font-weight: 600; }
  .settings-block[open] { padding-bottom: 10px; }
  fieldset { display: grid; gap: 8px; border: 1px solid #71818d; border-radius: 8px; }
  fieldset.editor { gap: 12px; padding: 0; border: 0; }
  legend { font-family: ui-monospace, monospace; color: #ffd597; }
  label { display: grid; gap: 4px; }
  small { display: block; color: #d0dee6; font-size: .9rem; }
  button { font: inherit; color: inherit; background: #384755; border: 1px solid #70869a; border-radius: 5px; padding: 12px; min-height: 48px; cursor: pointer; box-shadow: inset 0 -3px #0003; }
  button:hover:not(:disabled) { background: #485f70; }
  button:disabled { cursor: default; color: #b8bec4; background: #303b47; }
  button:active:not(:disabled) { box-shadow: inset 0 3px #0004; }
</style>
