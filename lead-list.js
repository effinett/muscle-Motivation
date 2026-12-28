;(() => {
  const panel = document.querySelector('#leads')
  const list = document.querySelector('#contacts')
  const filter = document.querySelector('#leadFilter')
  let offset = 0, rows = []
  function render() {
    list.replaceChildren()
    for (const row of rows) {
      const label = [row.email,row.phone,row.sources.join(' + '),row.goal,row.registered?'Registered':'Prospect',
        row.unsubscribed?'Unsubscribed':[row.email_requested?'Email requested':'',row.sms_requested?'SMS requested':''].join(' '),
        row.delivered_at?'Sent':'Delivery unconfirmed'].filter(Boolean).join(' · ')
      if (!label.toLowerCase().includes(filter.value.trim().toLowerCase())) continue
      const item = document.createElement('p')
      item.textContent = label
      list.append(item)
    }
    if (!list.children.length) list.textContent = 'No matching leads.'
  }
  async function load() {
    rows = []
    list.replaceChildren()
    if (!panel.open) return
    try {
      rows = await Growth.request({action:'list',offset},await getSession())
      if (!panel.open) { rows=[]; return }
      render()
    } catch { list.textContent = 'Lead access unavailable. Check permissions and two-step verification.' }
    document.querySelector('#prevLeads').disabled = !offset
    document.querySelector('#nextLeads').disabled = rows.length<50
  }
  panel.ontoggle = load
  filter.oninput = render
  document.querySelector('#prevLeads').onclick = ()=>{offset=Math.max(0,offset-50);load()}
  document.querySelector('#nextLeads').onclick = ()=>{offset+=50;load()}
  window.addEventListener('pagehide',()=>{ panel.open=false;rows=[];list.replaceChildren() })
})()
