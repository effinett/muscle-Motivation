// Only anonymous, unbound answers can be resumed by a visitor on this device.
// A member's offline copy is keyed by account and never enters the signup claim.
const SetupProgress = (() => {
  const key = user => 'mm.setup.1.' + (user?.id || 'visitor')
  let timer, done = false
  function clear(user) {
    try { localStorage.removeItem(key(user)) } catch {}
  }
  function local(user) {
    try {
      const raw = localStorage.getItem(key(user))
      const data = JSON.parse(raw)
      if (!data || data.updatedAt > Date.now() || Date.now()-data.updatedAt > 7*86400000) {
        clear(user)
        return null
      }
      if (!Number.isFinite(data.updatedAt)) return null
      return OnboardingDraft.readDraft(raw, data.updatedAt)
    } catch { return null }
  }
  function finish(user) {
    done = true
    clearTimeout(timer)
    clear(user)
    clear(null)
    OnboardingDraft.clearDraft()
  }
  async function sync(user) {
    const draft = local(user)
    if (!user || !draft || done) return
    try {
      await supabaseClient.rpc('mm_save_setup',{owner_id:user.id, payload:draft})
    } catch {} // Retry on reconnect. Never replace local data with a failed write.
  }
  function save(user, answers, step) {
    if (done || (!user && OnboardingDraft.pendingConfirmation(Date.now()))) return
    try {
      localStorage.setItem(key(user),OnboardingDraft.serializeDraft(answers,step,Date.now()))
    } catch { return }
    clearTimeout(timer)
    if (user) timer = setTimeout(()=>sync(user),450)
  }
  async function restore(user) {
    let draft = local(user)
    if (!user) return draft
    try {
      const {data} = await supabaseClient.from('mm_setup').select('payload')
        .eq('owner_id', user.id).abortSignal(AbortSignal.timeout(3000)).maybeSingle()
      const remote = data?.payload
      if (remote && remote.updatedAt > (draft?.updatedAt || 0) && remote.updatedAt <= Date.now()+60000 &&
          Date.now()-remote.updatedAt < 7*86400000) {
        const restored = OnboardingDraft.readDraft(JSON.stringify(remote),remote.updatedAt)
        if (!restored) return draft
        try { localStorage.setItem(key(user),JSON.stringify(restored)) } catch {}
        return restored
      }
      if (draft) sync(user)
    } catch {}
    return draft
  }
  return {save,restore,finish,clear,sync}
})()
