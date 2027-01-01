const { allowRoute } = require('./_environment');
const { allows } = require('./_environment');
const {createHash} = require('node:crypto')
const {createHmac} = require('node:crypto')
function ticket(expires) {
  return expires+'.'+createHmac('sha256',env.MM_RATE_SECRET).update('guide:'+expires).digest('hex')
}
const site = 'https://musclemotivation.fit'
const env = process.env

async function db(path, body, method = 'POST') {
  const key = env.SUPABASE_SERVICE_ROLE_KEY
  const r = await fetch(env.SUPABASE_URL+'/rest/v1/'+path,{
    method, headers:{apikey:key, Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(4500)
  })
  if (!r.ok) throw Error('storage')
  return r.status === 204 ? null : r.json()
}

function parse(b) {
  const addr = typeof b.email === 'string' ? b.email.trim().toLowerCase() : ''
  const mobile = typeof b.phone === 'string' ? b.phone.replace(/[ ().-]/g,'') || null : null
  if (addr.length>254 || !/^[a-z0-9_+.-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(addr) ||
      (mobile && !/^\+?[1-9]\d{9,14}$/.test(mobile)) || (b.sms && !mobile) ||
      !['guide','calculator'].includes(b.source) || b.version !== 1) return null
  const first_name = typeof b.name === 'string' ? b.name.trim().slice(0,80) : null
  const input = {first_name,addr,mobile,source_name:b.source,mail:b.mail===true,sms:b.sms===true,requested_goal:null}
  if (b.source==='calculator' && (b.results !== undefined || b.goal !== undefined)) {
    const numbers = b.results
    if (!Array.isArray(numbers) || numbers.length!==4 ||
        !numbers.every(n=>Number.isInteger(n) && n>=0 && n<=12000) ||
        !['fatloss','recomp','muscle'].includes(b.goal)) return null
    const [c,p,f,h] = numbers
    if (c<1350 || Math.abs(c-p*4-f*9-h*4)>2) return null
    // Validate older clients without persisting their goal.
  }
  return input
}

async function send(to,subject,text,id,retryResource=false) {
  if (!allows('external',env).ok || env.MM_GROWTH_MAIL !== 'enabled' || !env.RESEND_API_KEY || !env.MM_FROM) return false
  const body = JSON.stringify({from:env.MM_FROM,to:[to],subject,text})
  const headers = {Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':id}
  // Keep both attempts inside one deadline. Marketing requires a fresh eligibility check.
  const signal = AbortSignal.timeout(5000)
  const attempt = () => fetch('https://api.resend.com/emails',{method:'POST',headers,body,signal})
  let response
  try { response = await attempt() }
  catch (err) {
    if (err.name !== 'TypeError' || signal.aborted) throw err
  }
  if (response?.ok) return true
  if (!retryResource || (response && (![500,502,503,504].includes(response.status) ||
      response.headers?.has('retry-after')))) return false
  await new Promise(resolve=>setTimeout(resolve,300))
  return !signal.aborted && (await attempt()).ok
}

async function member(req) {
  const token = req.headers.authorization || ''
  if (!/^Bearer [\w.-]+$/.test(token)) return null
  const response = await fetch(env.SUPABASE_URL+'/auth/v1/user',{
    headers:{Authorization:token,apikey:env.SUPABASE_ANON_KEY},signal:AbortSignal.timeout(3500)
  })
  if (!response.ok) return null
  const user = await response.json()
  const claims = JSON.parse(Buffer.from(token.split('.')[1],'base64url'))
  return claims.sub === user.id ? {...user,aal:claims.aal} : null
}

module.exports = async function handler(req, res) {
  if (!allowRoute(res, 'database')) return;
  if (!allows('external',env).ok && (env.RESEND_API_KEY || env.MM_GROWTH_MAIL)) return res.status(503).json({error:'Invalid QA configuration'})
  res.setHeader('Cache-Control','private, no-store')
  const fail = code=>res.status(code).json({error:'Request unavailable'})
  if (req.method!=='POST') return fail(405)
  if (!/^application\/json\b/i.test(req.headers['content-type']||'')) return fail(415)
  const b = req.body || {}
  if (JSON.stringify(b).length>2000) return fail(413)
  try {
    if (b.action==='read') {
      const time = Number(String(b.ticket).split('.')[0])
      return time>Date.now() && b.ticket===ticket(time) ? res.json({ok:true}) : fail(403)
    }
    if (b.action==='follow') {
      if (!env.MM_FOLLOW_SECRET || req.headers.authorization!=='Bearer '+env.MM_FOLLOW_SECRET ||
          !env.MM_POSTAL_ADDRESS || !allows('external',env).ok || env.MM_GROWTH_MAIL!=='enabled') return fail(403)
      const before = new Date(Date.now()-86400000).toISOString()
      const after = new Date(Date.now()-7*86400000).toISOString()
      const pending = 'unsubscribed=is.null&followed_at=is.null&email_requested=not.is.null&confirmed=lt.'+before+'&confirmed=gt.'+after
      const rows = await db('leads?select=email,stop_key&'+pending+'&order=confirmed&limit=1',undefined,'GET')
      if (!rows.length) return res.json({sent:false})
      const {email,stop_key} = rows[0]
      // Recheck eligibility after selection, including a concurrent withdrawal.
      const eligible = await db('leads?select=email&stop_key=eq.'+stop_key+'&'+pending,undefined,'GET')
      if (eligible?.length!==1 || eligible[0].email!==email) return res.json({sent:false})
      const text = 'What is one workout you can put on your calendar this week? Pick a time and start there. Build a plan at '+site+
        '/onboarding.html\n\nMuscle Motivation · '+env.MM_POSTAL_ADDRESS+'\nUnsubscribe: '+site+'/get-fit-guide.html#stop='+stop_key
      const sent = await send(email,'Choose your next training day',text,'welcome-'+stop_key)
      if (sent) await db('leads?stop_key=eq.'+stop_key,{followed_at:new Date().toISOString()},'PATCH')
      return res.json({sent})
    }
    if (b.action==='confirm' && /^[a-f0-9-]{36}$/.test(b.key)) {
      await db('leads?stop_key=eq.'+b.key+'&email_requested=not.is.null&confirmed=is.null&unsubscribed=is.null',
        {confirmed:new Date().toISOString()},'PATCH')
      return res.json({ok:true})
    }
    if (b.action==='stop' && /^[a-f0-9-]{36}$/.test(b.key)) {
      await db('leads?stop_key=eq.'+b.key,{unsubscribed:new Date().toISOString()},'PATCH')
      return res.json({ok:true})
    }
    if (b.action==='list' || b.action==='link') {
      const user = await member(req)
      if (!user?.email_confirmed_at) return fail(403)
      if (b.action==='link') {
        if (/^[a-z0-9_+.-]+@[a-z0-9.-]+$/i.test(user.email))
          await db('leads?account_id=is.null&email=eq.'+encodeURIComponent(user.email.toLowerCase()),{account_id:user.id},'PATCH')
        return res.json({ok:true})
      }
      if (user.aal!=='aal2' || !(env.MM_LEAD_ADMINS||'').split(',').includes(user.id)) return fail(403)
      const offset = Number.isSafeInteger(b.offset) && b.offset>=0 ? b.offset : 0
      const rows = await db('rpc/mm_lead_page',{page_offset:offset})
      return res.json(rows)
    }
    if (b.action !== undefined) return fail(400)
    const input = parse(b)
    if (!input) return fail(400)
    const ip = req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress
    if (!ip || !env.MM_RATE_SECRET) return fail(503)
    input.ip_bucket = createHash('sha256').update(env.MM_RATE_SECRET+ip).digest('hex')
    const key = await db('rpc/mm_capture',input)
    if (!key) return fail(429)
    // Identical retries in the same minute must produce the same link AND provider key.
    const minute = Math.floor(Date.now()/60000)
    const pass = input.source_name==='guide' ? ticket(minute*60000+7*86400000) : undefined
    let sent = false
    try {
      const guide = input.source_name==='guide'
      const text = guide ? 'Read your Getting Fit Guide at '+site+'/get-fit-guide.html#read='+pass :
        'Open the free calculator at '+site+'/calculator.html. Your personal estimates stay on the results screen.'
      const consent = input.mail ? '\n\nConfirm email tips and offers: '+site+'/get-fit-guide.html#confirm='+key : ''
      sent = await send(input.addr,guide?'Your Getting Fit Guide':'Your calculator link',text+consent,
        createHash('sha256').update(key+text+consent+minute).digest('hex'),true)
      if (sent) await db('leads?stop_key=eq.'+key,{delivered_at:new Date().toISOString()},'PATCH')
    } catch {} // A captured request still unlocks the resource when mail is down.
    return res.json({sent,pass})
  } catch { return fail(503) }
}
module.exports.parse = parse
