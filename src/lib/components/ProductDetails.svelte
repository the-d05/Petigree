<script lang="ts">
 import {estimateUnit,labelFields,type LabelDetails} from '$lib/domain/calibration';
 import type {FoodVersion} from '$lib/domain/nutrition';
 let {food=$bindable()} : {food:FoodVersion & LabelDetails}=$props();
 const fields=Object.keys(labelFields) as (keyof typeof labelFields)[];
 let measured=$derived(food.sampleCount!==undefined||food.sampleGrams!==undefined);
 let estimate=$derived(estimateUnit(food));
 function update(){
  food.verified=false;
  if(measured){
   food.servingGrams=estimate?.grams;
   food.kcalPerServing=estimate?.energy??null;
  }
 }
</script>

<details>
 <summary>Label and measurement details</summary>
 {#each fields as field}
  <label>{labelFields[field]}
   <input type={field.endsWith('On')?'date':'text'} maxlength="1000"
    required={field==='analysisBasis'&&!!food.nutrients?.trim()}
    value={food[field]??''} oninput={e=>{food[field]=e.currentTarget.value;food.verified=false;}}/>
  </label>
 {/each}
 <label>Daily planning limit (whole units)<input type="number" min="0" step="1" bind:value={food.dailyLimit} onchange={()=>food.verified=false}/></label>
 <label>Energy (kcal/kg)<input type="number" min="0.000001" step="any" bind:value={food.kcalPerKg} onchange={update}/></label>
 <label>Unit weight (g)<input type="number" min="0.000001" step="any" readonly={measured} bind:value={food.servingGrams} onchange={()=>food.verified=false}/></label>
 <p>To estimate one unit, weigh several pieces or scoops together. Enter kcal/kg to estimate energy. Leave both sample fields blank for manual entry.</p>
 <label>Sample weight (g)<input type="number" min="0.000001" step="any" required={measured} bind:value={food.sampleGrams} onchange={update}/></label>
 <label>Units weighed<input type="number" min="1" step="1" required={measured} bind:value={food.sampleCount} onchange={update}/></label>
 {#if estimate}
  <p>Estimated {estimate.grams.toPrecision(5)} g per unit. {estimate.energy===null?'Enter label energy manually if known.':estimate.energy.toPrecision(5)+' kcal per unit.'}</p>
  <button type="button" onclick={()=>{food.sampleCount=food.sampleGrams=food.servingGrams=undefined;food.kcalPerServing=null;food.verified=false;}}>Clear calibration and energy</button>
 {/if}
</details>
<style>
 label{display:grid;gap:.25rem;margin-block:.5rem} input{min-width:0;padding:.6rem} summary{padding-block:.75rem;cursor:pointer}
</style>
