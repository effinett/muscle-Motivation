;(() => {
  const panel = document.querySelector('#leads')
  const list = document.querySelector('#contacts')
  const filter = document.querySelector('#leadFilter')
  let offset = 0, rows = [], revision = 0
  function render() {
    list.replaceChildren()
    for (const row of rows) {
      const conversion = row.checkout_at ?
        'Checkout '+row.checkout_at.slice(0,10)+' · '+row.product+' ('+row.checkout_status+')' : ''
      const label = [row.name,row.email,row.phone,row.sources.join(' + '),row.goal,row.registered?'Registered':'Prospect',conversion,
        row.unsubscribed?'Unsubscribed':[row.confirmed?'Email confirmed':row.email_requested?'Email requested':'',row.sms_requested?'SMS requested':''].join(' '),
        row.delivered_at?'Accepted by mail provider':'Delivery unconfirmed'].filter(Boolean).join(' · ')
      if (!label.toLowerCase().includes(filter.value.trim().toLowerCase())) continue
      const item = document.createElement('p')
      item.textContent = label
      list.append(item)
    }
    if (!list.children.length) list.textContent = 'No matching leads.'
  }
  async function load() {
    const current = ++revision
    rows = []
    list.replaceChildren()
    if (!panel.open) return
    try {
      const page = await Growth.request({action:'list',offset},await getSession())
      if (current!==revision || !panel.open) return
      rows = page
      render()
    } catch { if(current!==revision) return; list.textContent = 'Lead access unavailable. Check permissions and two-step verification.' }
    document.querySelector('#prevLeads').disabled = !offset
    document.querySelector('#nextLeads').disabled = rows.length<50
  }
  panel.ontoggle = load
  filter.oninput = render
  document.querySelector('#prevLeads').onclick = ()=>{offset=Math.max(0,offset-50);load()}
  document.querySelector('#nextLeads').onclick = ()=>{offset+=50;load()}
  window.addEventListener('pagehide',()=>{ revision++;panel.open=false;rows=[];list.replaceChildren() })
})()
