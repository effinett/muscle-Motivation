// Compare four completed weeks. Never adjust a member's profile automatically.
function trendReview(days, weights, food, profile) {
  if (!profile || profile.age < 18 || !Number.isFinite(profile.age) ||
      !Number.isFinite(profile.target_calories) || profile.target_calories <= 0 ||
      !['fatloss','muscle','recomp'].includes(profile.goal) ||
      days.length!==28 || new Set(days).size!==28 || food.length>=1000) return null
  const weeks = [[],[],[],[]]
  let total = 0
  for (const [i,date] of days.entries()) {
    const entries = food.filter(row=>row.date===date)
    if (!entries.length || entries.some(row=>row.calories==null || !Number.isFinite(+row.calories) || +row.calories<0)) return null
    const intake = entries.reduce((n,row)=>n+Number(row.calories),0)
    if (!intake) return null
    total+=intake
    const logged = weights.filter(row=>row.logged_on===date)
    if (logged.length!==1) continue
    const w = Number(logged[0].weight_lbs)
    if (w>=80 && w<=600) weeks[Math.floor(i/7)].push(w)
  }
  if (weeks.some(w=>w.length<4)) return null
  const mean = a=>a.reduce((x,y)=>x+y,0)/a.length
  const averages = weeks.map(mean)
  const delta = (averages[3]-averages[0])/3
  const intake = Math.round(total/28)
  const adherent = Math.abs(intake-profile.target_calories)<=.05*profile.target_calories
  const stable = Math.max(...averages)-Math.min(...averages)<.005*mean(averages)
  const message = !adherent ? 'Review your logs and how manageable your target feels before changing it.' :
    stable && profile.goal!=='recomp' ? 'Weight was steady near your target intake. Review your calorie goal with your coach.' :
    'Review your strength and measurements alongside this trend. Your calorie target is unchanged.'
  return {intake,delta,maintenance:stable?Math.round(intake/50)*50:null,message}
}
if (typeof module!=='undefined') module.exports=trendReview
