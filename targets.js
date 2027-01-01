// Shared initial estimates. Inputs use the same units as the member profile.
function estimateTargets({age, gender, weight, heightCm, bodyfat, training, duration, intensity, stepMult, goal}) {
  if (!Number.isInteger(age) || age < 18 || age > 99)
    throw Error('These estimates are for adults aged 18–99. For younger people, ask a healthcare professional.')
  if (!['male','female'].includes(gender) || !Number.isFinite(weight) || weight < 80 || weight > 600 ||
      !Number.isFinite(heightCm) || heightCm < 91.4 || heightCm > 244 ||
      ![0,2,3,4,5,6].includes(training) || ![30,45,60,90].includes(duration) ||
      !['low','moderate','high'].includes(intensity) || ![1.2,1.35,1.45,1.55,1.7].includes(stepMult) ||
      !['fatloss','muscle','recomp'].includes(goal))
    throw Error('Check your measurements, training and activity settings.')
  if (bodyfat != null && (!Number.isFinite(bodyfat) || bodyfat < 5 || bodyfat > 55))
    throw Error('Enter body fat between 5 and 55% or leave it blank if unsure.')
  const kg = weight * 0.453592
  const bmr = bodyfat == null
    ? 10 * kg + 6.25 * heightCm - 5 * age + (gender === 'male' ? 5 : -161)
    : 370 + 21.6 * (kg * (1 - bodyfat / 100))
  const factor = {low:4, moderate:6, high:8}[intensity]
  const tdee = Math.round(bmr * stepMult + training * (duration / 60) * factor * (bmr / 24) / 7)
  const floor = gender === 'female' ? 1350 : 1600
  // Conservative draft starting point. A noisy body-fat reading should never
  // switch the requested muscle-gain goal into an energy deficit.
  const ratio = goal === 'fatloss' ? .80 : goal === 'recomp' ? .88 : training ? 1.05 : 1
  const targetCals = Math.max(floor, Math.round(tdee * ratio))
  const byWeight = Math.round(weight * ({fatloss:.9, recomp:1, muscle:.95}[goal]))
  // Use the upper end of the dietary reference range as a product guard,
  // not as a prescription or a toxicity threshold.
  const proteinG = Math.min(byWeight, Math.floor(targetCals * (age===18 ? .30 : .35) / 4))
  const fatG = Math.round(Math.round(targetCals * .25) / 9)
  const remaining = targetCals - proteinG * 4 - fatG * 9
  if (remaining <= 0 || tdee < floor || (ratio < 1 && (targetCals >= tdee || kg / (heightCm / 100)**2 < 18.5)))
    throw Error('We can’t give a suitable estimate from these details. Check the values or ask a registered dietitian.')
  const difference = targetCals - tdee
  const subLabel = difference === 0 ? 'At maintenance' :
    Math.abs(difference) + ' calorie ' + (difference < 0 ? 'deficit' : 'surplus') + ' from estimated maintenance'
  return {tdee, targetCals, subLabel, macros:{proteinG, fatG, carbG:Math.round(remaining / 4)}}
}
if (typeof module !== 'undefined') module.exports = estimateTargets
