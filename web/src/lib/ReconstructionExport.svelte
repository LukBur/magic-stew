<script lang="ts">
  import {segmentCfop,reconstructionText,reconstructionUrl} from './cfop';
  let {scramble,moves,seconds}:{scramble:string;moves:string[];seconds?:number}=$props();
  // Confirmed slices, kept only for the solve they were chosen on.
  const solveKey=$derived(`${scramble}|${moves.join(' ')}`);
  let chosen=$state<{key:string;at:number[]}>({key:'',at:[]});
  const slices=$derived(new Set(chosen.key===solveKey?chosen.at:[]));
  const result=$derived.by(()=>{
    try{return segmentCfop(scramble,moves,slices);}catch{return undefined;}
  });
  function toggle(at:number){
    const next=new Set(slices);
    if(!next.delete(at))next.add(at);
    chosen={key:solveKey,at:[...next]};
  }
  // Accepting one slice can reveal the next, so repeat until the step has no open questions.
  function propose(index:number){
    const next=new Set(slices);
    let steps=segmentCfop(scramble,moves,next).steps;
    for(let open=steps[index]?.choices.filter(c=>!c.accepted);open?.length;open=steps[index]?.choices.filter(c=>!c.accepted)){
      next.add(open[0].at);
      steps=segmentCfop(scramble,moves,next).steps;
    }
    return {at:[...next],text:steps[index]?.moves.join(' ')??''};
  }
  function undo(ats:number[]){chosen={key:solveKey,at:[...slices].filter(at=>!ats.includes(at))};}
  let copied=$state(false);
  async function copy(text:string){await navigator.clipboard.writeText(text);copied=true;setTimeout(()=>copied=false,1500);}
</script>

{#if result && moves.length}
  <section aria-label="CFOP reconstruction">
    <h3>CFOP reconstruction{result.solved?'':' (partial)'}</h3>
    <p><strong>Scramble:</strong> {scramble}</p>
    {#each result.steps as step,index}
      <p><code>{step.moves.join(' ')}</code> // {step.label}</p>
      {#if step.choices.length}
        {@const open=step.choices.some(c=>!c.accepted)}
        {@const done=step.choices.filter(c=>c.accepted).map(c=>c.at)}
        <div class="slices">
          {#if open}
            {@const proposal=propose(index)}
            <span>Ze slice'ami: <code>{proposal.text}</code></span>
            <button class="small" onclick={()=>chosen={key:solveKey,at:proposal.at}}>Zamień</button>
          {/if}
          {#if done.length}<button class="small" onclick={()=>undo(done)}>Cofnij zamianę</button>{/if}
          <details>
            <summary>Wybierz pojedynczo</summary>
            {#each step.choices as choice,n}
              <label><input type="checkbox" checked={choice.accepted} onchange={()=>toggle(choice.at)} /> {n+1}. {choice.faces} → {choice.slice}</label>
            {/each}
          </details>
        </div>
      {/if}
    {/each}
    <button class="small" onclick={()=>copy(reconstructionText(result.steps))}>{copied?'Copied':'Copy with step names'}</button>
    <a href={reconstructionUrl(scramble,result.steps,seconds)} target="_blank" rel="noreferrer">Open in Reconstructions</a>
  </section>
{/if}

<style>
  .slices{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;margin:-.5rem 0 1rem;font-size:.85rem;opacity:.85}
  details{flex-basis:100%}
  label{display:block}
</style>
