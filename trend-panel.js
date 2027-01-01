document.getElementById('chartWrap').insertAdjacentHTML('afterend',`    <details class="card"><summary style="padding:14px">Review my last four weeks</summary>
      <label><input id="completeLogs" type="checkbox"> I logged all meals for the last 28 completed days.</label>
      <button id="reviewTrend" style="min-height:44px;background:#b1121b;color:white;border:0;border-radius:10px;padding:12px">Review trend</button>
      <p id="reviewSummary" role="status"></p></details>`)
document.getElementById('reviewTrend').onclick = async function () {
  const label = document.getElementById('reviewSummary')
  label.textContent = ''
  if (!document.getElementById('completeLogs').checked) {
    label.textContent='Confirm your logs are complete before reviewing your trend.'
    return
  }
  const days = Array.from({length:28},(_,i)=>{
    const date = new Date()
    date.setDate(date.getDate()-28+i)
    return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
  })
  this.disabled=true
  try {
    const {data,error,count} = await supabaseClient.from('food_logs').select('date,calories',{count:'exact'})
      .eq('user_id',currentUserId).gte('date',days[0]).lte('date',days[27])
    if (error || count!==data.length) throw Error()
    const review = trendReview(days,currentLogs,data,currentProfile)
    label.textContent = review ? 'Average intake '+review.intake+' kcal/day · '+review.delta.toFixed(1)+' lb/week. '+
      (review.maintenance?'Rough maintenance estimate from stable weight and logged intake: '+review.maintenance+' kcal/day. ':'')+
      review.message : 'We need 28 complete days of meals and at least four weigh-ins each week for an adult trend review.'
  } catch { label.textContent='Trend unavailable. Try again when connected.' }
  finally { this.disabled=false }
}
