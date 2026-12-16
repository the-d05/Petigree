<script lang="ts">
  import type { CareJournal } from '../client/care-journal.svelte.js';
  import { keys, options, observationLines } from '#lib/domain/observation';

  let { journal, zone }: { journal: CareJournal; zone: string } = $props();
  const records = $derived(journal.records);
  const upcoming = $derived(records.filter(r => r.dueAt && !records.some(n =>
    n.id !== r.id && n.kind === r.kind && n.title === r.title && Date.parse(n.at) > Date.parse(r.at)
  )).sort((a, b) => (a.dueAt ?? '').localeCompare(b.dueAt ?? '')));
  const history = $derived([...records].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)));
</script>

<section>
  <h2>Upcoming care</h2>
  {#each upcoming as r}
    <p>
      <strong>{r.title}</strong>
      <small>{r.dueAt && Date.parse(r.dueAt) < Date.now() ? 'Overdue' : 'Due'} · {r.dueAt ? new Date(r.dueAt).toLocaleString(undefined, {timeZone: zone}) : ''}</small>
      {#if r.repeatDays}
        <small>Repeats every {r.repeatDays} days</small>
        <button onclick={() => journal.completeRecurring(r, zone)}>Prepare next completed occurrence</button>
      {/if}
    </p>
  {:else}
    <p>No scheduled care entries.</p>
  {/each}
</section>

<section>
  <h2>Care history</h2>
  {#each history as r}
    <p>
      <strong>{r.title}</strong>
      <small>{new Date(r.at).toLocaleString(undefined, {timeZone: zone})} · {r.kind}{r.weightKg ? ' · ' + r.weightKg + ' kg' : ''}{r.bcs ? ' · BCS ' + r.bcs + '/9' : ''}</small>
      {r.notes}{#each observationLines(r.observation) as detail}<small>{detail}</small>{/each}
      {#if r.correctionReason}<small>Corrected: {r.correctionReason}</small>{/if}
      <button onclick={() => journal.edit(r, zone)}>Correct record</button>
      {#if r.dueAt}<small>Due {new Date(r.dueAt).toLocaleString()}</small>{/if}
    </p>
  {/each}
</section>

<section>
  <h2>Private care documents</h2>
  {#each journal.attachments as a}
    <p>
      <a href={'/api/attachments/' + a.id}>{a.name}</a>
      <small>{records.find(r => r.id === a.careId)?.title ?? 'Historical care record'} · {Math.ceil(a.size / 1024)} KiB</small>
      <button onclick={() => { journal.deleting = a.id; journal.deleteReason = ''; }}>Delete document</button>
      {#if journal.deleting === a.id}
        <label>Deletion reason<input bind:value={journal.deleteReason} maxlength="1000"/></label>
        <small>Removes the active copy. Existing backups may retain it.</small>
        <button disabled={!journal.deleteReason.trim()} onclick={() => void journal.removeDocument(a.id)}>Confirm deletion</button>
        <button onclick={() => { journal.deleting = null; }}>Cancel</button>
      {/if}
    </p>
  {:else}
    <p>No documents attached.</p>
  {/each}
  <form onsubmit={e => { e.preventDefault(); void journal.uploadAttachment(); }}>
    <label>Care record
      <select required bind:value={journal.attachmentCare}>
        <option value="">Choose record</option>
        {#each records as r}<option value={r.id}>{r.title} · {new Date(r.at).toLocaleDateString()}</option>{/each}
      </select>
    </label>
    <label>Document (PDF, PNG, JPEG; up to 5 MiB)<input type="file" accept=".pdf,.png,.jpg,.jpeg" bind:files={journal.attachmentFiles} required/></label>
    <button type="submit" disabled={journal.uploading || !journal.attachmentCare || !journal.attachmentFiles?.length}>Upload document</button>
  </form>
</section>

<section>
  <h2>{journal.correction ? 'Correct care record' : 'Record care'}</h2>
  {#if journal.kind === 'medication'}
    <p>Record only an actual administration. Use the prescribed instructions for reminders. Review the next due date before saving. Corrections change the log only.</p>
  {/if}
  <form onsubmit={e => { e.preventDefault(); void journal.save(zone); }}>
    <label>Type
      <select bind:value={journal.kind} disabled={journal.correction !== null}>
        {#each ['grooming','weight','bcs','medication','vaccination','vet','observation'] as kind}
          <option value={kind}>{kind}</option>
        {/each}
      </select>
    </label>
    <label>Title<input required bind:value={journal.title}/></label>
    {#if journal.kind === 'weight' || journal.kind === 'bcs'}
      <label>{journal.kind === 'weight' ? 'Weight (kg)' : 'Body condition (1–9)'}<input required inputmode="decimal" bind:value={journal.value}/></label>
    {/if}
    {#if journal.kind === 'observation'}
      <fieldset>
        <legend>Optional observations</legend>
        {#each keys as key}
          <label>{key === 'participation' ? 'Meal participation' : key[0].toUpperCase() + key.slice(1)}
            <select bind:value={journal.observation[key]}>
              <option value={undefined}>Not recorded</option>
              {#each options[key] as choice}<option value={choice}>{choice}</option>{/each}
            </select>
          </label>
        {/each}
        <label>Estimated moisture from food (mL, excludes drinking water)<input type="number" min="0" step="any" bind:value={journal.observation.foodWaterMl}/></label>
      </fieldset>
    {/if}
    <label>Notes<textarea bind:value={journal.notes}></textarea></label>
    <label>Next due in {zone} (optional)<input type="datetime-local" bind:value={journal.due}/></label>
    <label>Repeat interval in days (optional)<input type="number" min="1" max="3650" step="1" bind:value={journal.repeatDays}/></label>
    {#if journal.correction}
      <label>Correction reason<input required bind:value={journal.correctionReason}/></label>
      <button type="button" onclick={() => journal.clearDraft()}>Cancel correction</button>
    {/if}
    {#if journal.staleCorrection}
      <p role="alert">This record was corrected or removed on another device. Cancel this correction and review the latest care history.</p>
    {/if}
    <button type="submit" disabled={journal.saving || journal.staleCorrection}>{journal.correction ? 'Save correction' : 'Record'}</button>
  </form>
</section>

<style>
  section { padding: 14px; border: 1px solid #415361; border-top: 3px solid #516574; box-shadow: 0 4px #101a24; background: #263747; margin: 14px 0; border-radius: 5px; }
  p { margin: .65em 0; }
  h2, legend { font-family: ui-monospace, monospace; color: #ffd597; }
  h2 { font-size: 1.1rem; margin: 0 0 10px; letter-spacing: .015em; }
  strong { display: block; font-size: 1.6rem; }
  small { display: block; color: #d0dee6; font-size: .9rem; }
  a { color: #b4d4eb; }
  button { font: inherit; color: inherit; background: #384755; border: 1px solid #70869a; border-radius: 5px; padding: 12px; min-height: 48px; cursor: pointer; box-shadow: inset 0 -3px #0003; }
  button:hover:not(:disabled) { background: #485f70; }
  button:disabled { cursor: default; color: #b8bec4; background: #303b47; }
  button:active:not(:disabled) { box-shadow: inset 0 3px #0004; }
  form { display: grid; gap: 12px; }
  label { display: grid; gap: 4px; }
  fieldset { display: grid; gap: 8px; border: 1px solid #71818d; border-radius: 8px; }
  @media (max-width: 460px) {
    section { padding: 10px; }
  }
</style>
