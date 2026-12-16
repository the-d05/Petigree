<script lang="ts">
 import {careWindow,type CareReading,type Period} from '#lib/domain/journal';
 let {care,zone,day,offline}:{care:readonly CareReading[];zone:string;day:string;offline:boolean}=$props();
 let days=$state<Period>(7);
 let summary=$derived(day&&!offline?careWindow(care,zone,day,days):null);
 const names={appetite:'Appetite',preference:'Food preference',participation:'Meal participation',enrichment:'Enrichment'};
</script>
<section aria-label="Care trends">
 <h2>Care trends</h2>
 {#if offline}
  <p>Reconnect to review care trends. Offline feeding records do not include care history.</p>
 {:else if summary}
  <label>Care summary period
   <select bind:value={days}>
    {#each [7,30,90,365] as value}<option {value}>{value} days</option>{/each}
   </select>
  </label>
  <small>{summary.start} through {day} · {zone}. Today is still in progress. Missing days have no recorded value.</small>
  <p>Weight · {summary.weightDays} of {days} days
   {#if summary.latest}
    <small>{summary.first.date} · {summary.first.weightKg} kg</small>
    {#if summary.first!==summary.latest}<small>{summary.latest.date} · {summary.latest.weightKg} kg</small>{/if}
   {:else}<small>No measurements</small>{/if}
  </p>
  {#each summary.categories as category}
   <p>{names[category.key]} · {category.days} of {days} days
    <small>{category.counts.map(c=>c.value+' × '+c.count).join(' · ')||'No observations'}</small>
   </p>
  {/each}
  <p>Estimated food moisture · {summary.moistureDays} of {days} days
   <small>{summary.moistureMl===null?'No estimates':summary.moistureMl.toFixed(1)+' mL across recorded entries'} · Excludes drinking water</small>
  </p>
 {/if}
</section>
<style>
 section{background:#273746;border:1px solid #455769;border-radius:5px;padding:14px;margin:10px 0}
 h2{font:700 1.1rem ui-monospace,monospace;color:#ffd597;margin:0 0 12px}
 label,small{display:block}
 select{display:block;width:100%;margin:6px 0 10px}
 small{color:#c2d6e3;line-height:1.45}
 p{margin:12px 0 0}
</style>
