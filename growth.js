const Growth = (() => {
  async function request(body,session) {
    const headers = {'Content-Type':'application/json'}
    if (session) headers.Authorization = 'Bearer '+session.access_token
    const res = await fetch('/api/growth',{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(15000)})
    if (!res.ok) throw Error(res.status)
    return res.json()
  }
  let transfer
  async function unlock(inputs,result,equipment) {
    const guide = !inputs
    const session = await getSession()
    const show = message=>{
      const panel = document.getElementById(guide?'book':'results')
      panel.hidden = false
      panel.style.display='block'
      document.getElementById('delivery').textContent = message
      if (!guide) {
        document.getElementById('signup').hidden = !!session
        document.getElementById('formSection').style.display='none'
        transfer = {age:inputs.age,gender:inputs.gender,height_cm:inputs.heightCm,weight_lbs:inputs.weight,
          body_fat_pct:inputs.bodyfat,training_days:inputs.training,workout_minutes:inputs.duration,
          activity_level:inputs.stepMult,intensity:inputs.intensity,goal:inputs.goal,
          gym_access:({fullgym:'full_gym',dumbbells:'home_basic',bodyweight:'bodyweight'})[equipment]}
      }
      window.scrollTo(0,0)
    }
    if (session) return show('')
    if (guide && location.hash.startsWith('#read=')) {
      try {
        await request({action:'read',ticket:location.hash.slice(6)})
        return show('')
      } catch {} // Expired link. Offer a new copy.
    }
    const dialog = document.getElementById('capture')
    const form = dialog.querySelector('form')
    const submit = form.querySelector('[type=submit]')
    form.reset()
    form.querySelector('[role=status]').textContent = ''
    dialog.oncancel = event=>{if (submit.disabled) event.preventDefault()}
    const back = form.querySelector('[type=button]')
    form.onsubmit = async event=>{
      event.preventDefault()
      const data = new FormData(form)
      const status = form.querySelector('[role=status]')
      back.disabled = submit.disabled = true
      status.textContent = 'Saving…'
      try {
        const response = await request({source:guide?'guide':'calculator',version:1,email:data.get('email'),
          phone:data.get('phone'),mail:data.has('mail'),sms:data.has('sms')})
        form.reset()
        dialog.close()
        show(response.sent?(guide?'A copy is on its way to your inbox.':'Check your inbox for a calculator link. Your estimates stay here.'):'Your request was saved. Email delivery is unavailable right now.')
      } catch(e) {
        status.textContent = e.message==='400'?'Check your email and phone. Text updates require a phone number.':
          e.message==='429'?'Too many requests. Please try again in an hour.':'Couldn’t save your request. Please retry.'
      } finally { back.disabled = submit.disabled = false }
    }
    dialog.showModal()
  }
  function continuePlan() {
    if (OnboardingDraft.pendingConfirmation(Date.now())) return alert('Finish your pending signup first.')
    if (OnboardingDraft.loadDraft(Date.now()) && !confirm('Replace your unfinished plan with these answers?')) return
    if (!OnboardingDraft.saveDraft(transfer,3,Date.now())) return alert('Enable browser storage to continue with your answers.')
    location.href='onboarding.html'
  }
  return {request,unlock,continuePlan}
})()
