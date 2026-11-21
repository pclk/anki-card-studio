/* ====================================================================== MAC BRIDGE */
/* "▶ Run on Mac": a prompt and its files become a job on the server (lib/bridge.ts). The bridge on the user's Mac
   (bridge/acs-bridge.mjs, paired with a device token from Settings → Mac bridge) runs it with Claude Code or Codex and
   uploads anki_bundle.json / anki_revision.json, which this window imports by itself - once, even with several
   windows open. Online version only: the local companion (acs.py) has no jobs. */
const BR = {devices: null, jobs: [], timer: null, logs: new Map(), open: new Set(), importing: new Set(), tries: new Map(), retryMs: 15000, claimed: new Set()};
/** a result that couldn't be fetched is tried again by itself this many times (then from Jobs → Import) */
const IMPORT_TRIES = 3;
const JOB_OPEN = ['uploading', 'queued', 'running'];
// A heartbeat is evidence of recent contact, not a promise that a job starts immediately.
const BR_RECENT_MS = 2 * 60 * 1000;
function bridgeReadiness(now = Date.now()){
  const agent = SET.bridgeAgent || 'claude', name = agentName(agent), devices = BR.devices || [];
  if (!Store.hosted) return {state: 'local', canRun: false, text: 'Run on Mac is available in the hosted Studio.'};
  if (!devices.length) return {state: 'unpaired', canRun: false, text: 'No Mac paired. Set up a device in Settings → Mac bridge.'};
  const known = d => Array.isArray(d.info?.agents);
  const compatible = devices.filter(d => known(d) && d.info.agents.includes(agent));
  const unknown = devices.filter(d => !known(d));
  if (!compatible.length && !unknown.length) return {state: 'unsupported', canRun: false, text: `No paired Mac reports ${name} support. Select another agent or install and sign in to ${name} on your Mac, then restart the bridge.`};
  if (compatible.some(d => { const seen = Date.parse(d.lastSeen); return Number.isFinite(seen) && now - seen >= 0 && now - seen <= BR_RECENT_MS; }))
    return {state: 'recent', canRun: true, text: `${name} · Mac seen recently. Jobs queue until a compatible Mac picks them up.`};
  if (!compatible.length) return {state: 'paired', canRun: true, text: `Mac paired; ${name} support has not been reported yet. You can queue a job while setup finishes.`};
  return {state: 'stale', canRun: true, text: `${name} · compatible Mac has not been seen recently. You can still queue; open your Mac and check that the bridge is running.`};
}
function bridgeReady(){ return bridgeReadiness().canRun; }
/** the JSON answer of a bridge request, or an Error carrying the server's message */
async function brCall(method, path, body){
  const r = await fetch(`${Store.base}/api/${path}`, {method, cache: 'no-store', body: body === undefined ? undefined : JSON.stringify(body), headers: body === undefined ? {} : {'Content-Type': 'application/json'}});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}
async function loadDevices(){
  if (!Store.hosted){ BR.devices = []; renderBridgeButtons(); return; }
  try { BR.devices = await brCall('GET', 'devices'); } catch { BR.devices = BR.devices || []; }
  renderBridgeButtons(); renderBridgeSettings();
}
function renderBridgeButtons(){
  const ready = bridgeReadiness();
  $$('.brRun').forEach(b => {
    b.hidden = !Store.hosted || !(BR.devices || []).length;
    b.disabled = !!b._brSubmitting || !ready.canRun;
    b.title = ready.text;
    let note = b._brReadinessNote;
    if (!note || !note.isConnected){
      note = document.createElement('span'); note.setAttribute('data-br-readiness', '');
      note.className = 'small muted'; note.setAttribute('role', 'status'); b.after(note);
      b._brReadinessNote = note;
    }
    note.hidden = !Store.hosted;
    note.textContent = ready.text;
  });
  applyCopyButtons();   // preserve the manual-transfer setting's bridgeReady() integration
  if (typeof renderBatch === 'function' && $('#batchOut') && !$('#batchOut').hidden) renderBatch();
}
const agentName = a => a === 'codex' ? 'Codex' : 'Claude Code';
const BR_MODELS = {claude: ['fable', 'opus', 'sonnet', 'haiku', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'], codex: ['gpt-6-astra']};
const brOpts = agent => cleanBridgeOpts(agent, (SET.bridgeOpts || {})[agent]);
const brOptsText = (o, agent) => [o.model, o.effort && o.effort + ' effort', o.maxMinutes && `≤ ${o.maxMinutes} min`, o.maxBudgetUsd && `≤ $${o.maxBudgetUsd}`].filter(Boolean).join(' · ');
function renderBridgeOpts(){
  const agent = SET.bridgeAgent || 'claude', o = (SET.bridgeOpts || {})[agent] || {};
  $('#brModels').innerHTML = BR_MODELS[agent].map(m => `<option value="${esc(m)}">`).join('');
  $('#brOpts').innerHTML = BR_OPTS.filter(d => d.agents.includes(agent)).map(d => `<label class="f">${esc(d.label)}${d.kind === 'effort'
      ? `<select data-bro="${d.key}"><option value="">Default</option>${BR_EFFORTS[agent].map(v => `<option ${o[d.key] === v ? 'selected' : ''}>${v}</option>`).join('')}</select>`
      : `<input data-bro="${d.key}" ${d.kind === 'num' ? `type="number" min="0" max="${d.max}" step="${d.step}"` : 'type="text" list="brModels" spellcheck="false" autocomplete="off"'} value="${esc(o[d.key] ?? '')}" placeholder="${d.kind === 'num' ? 'no limit' : 'default'}">`}${d.hint ? `<span class="hint">${esc(d.hint)}</span>` : ''}</label>`).join('');
}
$('#brOpts').addEventListener('change', e => {
  const el = e.target.closest('[data-bro]'); if (!el) return;
  const agent = SET.bridgeAgent || 'claude', d = BR_OPTS.find(x => x.key === el.dataset.bro), v = el.value.trim();
  if (!brOptOk(agent, d, v)){ el.classList.add('bad'); return toast(`${d.label}: ${d.kind === 'model' ? 'letters, digits and . _ : / @ [ ] - only' : `up to ${d.max}`}`); }
  el.classList.remove('bad');
  const cur = {...((SET.bridgeOpts || {})[agent] || {})};
  if (v === '' || (d.kind === 'num' && +v === 0)) delete cur[d.key]; else cur[d.key] = d.kind === 'num' ? +v : v;
  SET.bridgeOpts = {claude: {}, codex: {}, ...(SET.bridgeOpts || {}), [agent]: cur}; saveSettings();
});

/* ---- Settings → Mac bridge: devices (a token is shown once), which agent, the script */
function renderBridgeSettings(){
  const sec = $('#brSec'); if (!sec) return;
  sec.hidden = !Store.hosted;
  if (!Store.hosted) return;
  $('#brAgent').value = SET.bridgeAgent || 'claude';
  if (!$('#brOpts').contains(document.activeElement)) renderBridgeOpts();
  const list = BR.devices || [];
  let status = $('#brReadiness');
  if (!status){ status = document.createElement('div'); status.id = 'brReadiness'; status.className = 'small'; status.setAttribute('role', 'status'); $('#brDevices').before(status); }
  status.textContent = bridgeReadiness().text + ' Troubleshooting: check the selected CLI is installed and signed in, then restart the bridge. Use the setup command below to pair a new Mac.';
  $('#brDevices').innerHTML = list.length ? list.map(d => `<div class="dev"><span>🖥</span><div class="dm"><b>${esc(d.name)}</b> <span class="muted small">· token …${esc(d.hint)}</span>
      <div class="small muted">added ${esc(ago(d.created))} · last seen ${esc(ago(d.lastSeen))}${d.info && d.info.agents ? ` · runs ${esc(d.info.agents.map(agentName).join(' + ') || 'nothing yet')}` : ''}</div></div>
      <button class="btn sm bad" data-rm="${esc(d.id)}" title="Remove: its token stops working at once">Remove</button></div>`).join('')
    : '<div class="small muted">No device yet.</div>';
  renderPush();
}

/* ---- notifications on this device when a job ends (Web Push, lib/push.ts). An iPhone shows them only for the app on
   the home screen (iOS 16.4+), and subscribing has to happen in the tap itself, so the registration is looked up first. */
const PUSH = {key: undefined, reg: null};
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const b64urlBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
async function renderPush(){
  const box = $('#brPush'); if (!box || !Store.hosted) return;
  const say = t => { box.innerHTML = `<span class="small muted">🔔 ${t}</span>`; };
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    return say(isIOS() && !standalone() ? 'To be notified when a job ends, add the Studio to your home screen (Share → Add to Home Screen) and open it from there.' : 'This browser can\'t show notifications.');
  try {
    PUSH.reg = PUSH.reg || await navigator.serviceWorker.getRegistration('/') || null;
    const sub = PUSH.reg && await PUSH.reg.pushManager.getSubscription();
    const r = await brCall('GET', 'push' + (sub ? '?endpoint=' + encodeURIComponent(sub.endpoint) : ''));
    PUSH.key = r.publicKey;
    if (!PUSH.key) return say('Notifications when a job ends aren\'t set up on this server (ACS_VAPID_PUBLIC_KEY / ACS_VAPID_PRIVATE_KEY).');
    if (!PUSH.reg) return say('Notifications need the app\'s offline support, which hasn\'t started yet - reload the page.');
    if (Notification.permission === 'denied') return say('Notifications are blocked for this site - allow them in the browser\'s (or iOS\'s) settings.');
    box.innerHTML = `<label class="check small"><input type="checkbox" id="brPushOn"${sub && r.subscribed ? ' checked' : ''}> 🔔 Notify this device when a job ends (finished or failed), even with the Studio closed</label>`;
    $('#brPushOn').onchange = e => setPush(e.target.checked);
  } catch (e) { say(`Notifications: ${esc(e.message)}`); }
}
async function setPush(on){
  try {
    if (on){
      // first, in the tap: Safari asks for permission only from a user gesture
      const sub = await PUSH.reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64urlBytes(PUSH.key)});
      await brCall('POST', 'push', {subscription: sub.toJSON()});
      toast('This device will be notified when a job ends');
    } else await pushOff();
  } catch (e) { toast(Notification.permission === 'denied' ? 'Notifications are blocked for this site' : `Notifications: ${e.message}`, 4000); }
  renderPush();
}
/** this browser stops getting notifications (also when signing out) */
async function pushOff(){
  const reg = PUSH.reg || ('serviceWorker' in navigator && await navigator.serviceWorker.getRegistration('/'));
  const sub = reg && reg.pushManager && await reg.pushManager.getSubscription();
  if (!sub) return;
  await brCall('DELETE', 'push', {endpoint: sub.endpoint}).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}
$('#brDevices').addEventListener('click', async e => {
  const b = e.target.closest('[data-rm]'); if (!b) return;
  const d = (BR.devices || []).find(x => x.id === b.dataset.rm);
  if (!d || !confirm(`Remove "${d.name}"? Its token stops working at once (a job it is running fails).`)) return;
  try { await brCall('DELETE', `devices/${d.id}`); toast(`Removed ${d.name}`); } catch (er) { toast(er.message); }
  loadDevices();
});
$('#brAdd').onclick = async () => {
  try {
    const d = await brCall('POST', 'devices', {name: $('#brName').value.trim()});
    $('#brName').value = '';
    const box = $('#brNew'); box.hidden = false;
    const cmd = brSetupCommand();
    box.innerHTML = `<b>Device "${esc(d.name)}" added. Set up the Mac now: its token is shown only this once.</b>
      <ol class="small stack" style="margin:0;padding-left:18px;gap:6px">
        <li>Download <b>acs-bridge.mjs</b> (⬇ below) to Downloads. It needs Node 20+ and <code>claude</code> and/or <code>codex</code>.</li>
        <li>Copy this command and paste it into Terminal - <b>don't press Enter yet</b>:
          <code class="br-cmd" id="brCmd">${esc(cmd)}</code>
          <button class="btn sm" id="brCmdCopy" style="margin-top:4px">📋 Copy command</button></li>
        <li>Copy the device token, then press <b>Enter</b> in Terminal. It pairs, and keeps the bridge running in the background (it starts at login too).
          <div class="row" style="gap:6px;margin-top:4px"><input type="text" readonly id="brTok" value="${esc(d.token)}" style="flex:1;font-family:ui-monospace,monospace;font-size:12px"><button class="btn sm primary" id="brTokCopy">📋 Copy token</button></div></li></ol>
      <span class="small muted">The command reads the token from the clipboard (<code>pbpaste</code>), so it never lands in your shell history. If the browser saved the script under another name, change the path. Anyone with the token can pick up your jobs - keep it to yourself, and remove the device here if it leaks.</span>`;
    $('#brCmdCopy').onclick = () => copyText(cmd);
    $('#brTokCopy').onclick = () => copyText(d.token);
  } catch (er) { toast(er.message); }
  loadDevices();
};
$('#brAgent').onchange = e => { SET.bridgeAgent = e.target.value; saveSettings(); renderBridgeOpts(); renderBridgeButtons(); renderBridgeSettings(); };
/** pair (the token comes from the clipboard) and install as a background LaunchAgent, in one line to paste */
const brSetupCommand = () => `pbpaste | node ~/Downloads/acs-bridge.mjs setup --server ${location.origin} && node ~/Downloads/acs-bridge.mjs install`;
$('#brScript').onclick = () => download(new Blob([$('#bridgeSrc').textContent.replace(/^\n/, '')], {type: 'text/javascript'}), 'acs-bridge.mjs');
$('#brJobsOpen').onclick = () => { $('#setDlg').close(); openJobs(); };

/* ---- making a job: the prompt, its attachments and this Studio's own copy of the skill, as files */
/** hex SHA-256 of a blob, or undefined where the browser has no crypto.subtle (plain http): the bridge then just downloads it */
async function blobSha256(blob){
  try { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map(x => x.toString(16).padStart(2, '0')).join(''); }
  catch { return undefined; }
}
// Keep in sync with lib/bridge.ts MAX_JOB_FILES. Five slots are the prompt and support files.
const BR_MAX_FILES = 24;
const BR_MAX_CHUNKS = 4096; // lib/store.ts writeChunkInner
function validateBridgeSizes(files){
  const chunk = Store.CHUNK || 3 * 1024 * 1024;
  for (const f of files) if (Math.ceil(f.blob.size / chunk) > BR_MAX_CHUNKS)
    throw new Error(`${f.name} exceeds the upload limit of ${brBytes(chunk * BR_MAX_CHUNKS)} per file. Select fewer PDF pages or split the source file.`);
}
const brBytes = n => n == null ? 'size pending' : `${n.toLocaleString()} bytes`;
function bridgeManifest(title, files, kind, origin){
  const box = document.createElement('details');
  box.className = 'small'; box.open = true;
  const anchor = origin || $(kind === 'revision' ? '#runRevision' : kind === 'format' ? '#runFmt' : kind === 'ask' ? '#askRun' : '#runPrompt');
  (anchor || $('#brPill')).insertAdjacentElement('afterend', box);
  let phase = 'Preparing files';
  const support = files.filter(f => !f.attachment).length;
  const render = () => {
    box.innerHTML = `<summary>${esc(title || 'Mac job')} · ${esc(phase)} · ${files.length}/${BR_MAX_FILES} files · ${esc(brBytes(files.reduce((n, f) => n + (f.blob?.size || 0), 0)))}${files.some(f => !f.blob) ? ' prepared so far' : ' total'}</summary>
      <div role="status" aria-live="polite">${esc(phase)}</div>
      <progress max="${files.length}" value="${files.filter(f => f.state === 'Uploaded').length}" aria-label="Files uploaded"></progress>
      <div>${support} support files · ${files.length - support}/${BR_MAX_FILES - support} source attachments</div>
      <ul>${files.map(f => `<li><b>${esc(f.name)}</b>${f.source ? ` · ${esc(f.source)}` : ''} · ${esc(brBytes(f.blob?.size))} · ${esc(f.state)}</li>`).join('')}</ul>`;
  };
  render();
  return (text) => { if (text) phase = text; render(); };
}
function validateBridgeFiles(files){
  const support = files.filter(f => !f.attachment).length;
  if (files.length > BR_MAX_FILES) throw new Error(`${files.length} files exceeds the ${BR_MAX_FILES}-file limit (${support} support files + at most ${BR_MAX_FILES - support} attachments). Split the prompt into smaller batches or select fewer sources.`);
  const names = new Set();
  for (const f of files){
    if (!FILE_NAME_RE.test(f.name) || f.name.includes('..')) throw new Error(`Invalid attachment name: ${f.name}. Rename the source and try again.`);
    const key = f.name.toLowerCase();
    if (names.has(key)) throw new Error(`Duplicate attachment name: ${f.name}. Rename one source and try again.`);
    names.add(key);
  }
}
async function runOnMac({kind, title, prompt, atts = [], meta = {}, origin, extra = []}){
  if (!bridgeReady()) return toast('Add a device in Settings → Mac bridge first'), null;
  if (!prompt) return toast('Nothing to run'), null;
  prompt = forMac(prompt);   // the job brings the skill files: no download steps
  const files = [{name: 'anki_prompt.txt', blob: new Blob([prompt], {type: 'text/plain'})},
    {name: 'SKILL.md', blob: new Blob([skillSource()], {type: 'text/markdown'})},
    {name: 'anki_helper.py', blob: new Blob([helperSource()], {type: 'text/x-python'})},
    {name: 'extract.py', blob: new Blob([$('#extractSrc').textContent.replace(/^\n/, '')], {type: 'text/x-python'})},
    {name: 'make_prompts.py', blob: new Blob([$('#promptsSrc').textContent.replace(/^\n/, '')], {type: 'text/x-python'})}, ...extra];   // extra: more support files (an Assistant job's project files)
  files.forEach(f => { f.state = 'Ready'; });
  for (const a of atts) files.push({name: a.name, attachment: a, source: `${a.src?.name || a.name} · ${a.pages?.length ? `pages ${fmtPages(a.pages)}${a.cut ? ' (PDF excerpt)' : ' (whole file sent)'}` : 'all pages'}`, state: 'Waiting to prepare'});
  const update = bridgeManifest(title, files, kind, origin);
  let job = null;
  try {
    validateBridgeFiles(files);
    let preparationFailed = false;
    for (const f of files.filter(f => f.attachment)){
      f.state = f.attachment.cut ? 'Preparing PDF excerpt' : 'Loading original'; update();
      try {
        f.blob = await attachmentBlob(f.attachment);
        if (!f.blob) throw new Error('Original file missing. Add it again on Sources.');
        f.state = 'Ready';
      } catch (er) { f.state = `Preparation failed: ${er.message}. Check Sources and add the original file again if missing.`; preparationFailed = true; }
      update();
    }
    if (preparationFailed) throw new Error('Some attachments could not be prepared. Check the file list, fix the sources, then run again.');
    validateBridgeSizes(files);
    update('Checking file hashes');
    const agent = SET.bridgeAgent || 'claude';
    // each file's sha256: the bridge keeps files by content, so the skill and the same slides are downloaded once
    job = await brCall('POST', 'jobs', {project: curProject, kind, agent, options: brOpts(agent), title: String(title).slice(0, 200), meta,
      files: await Promise.all(files.map(async f => ({name: f.name, size: f.blob.size, sha256: await blobSha256(f.blob)})))});
    for (const f of files){
      f.state = 'Uploading'; update(`Uploading ${files.indexOf(f) + 1}/${files.length}: ${f.name}`);
      try { await Store.putBlob(`jobs/${job.id}/in/${encodeURIComponent(f.name)}`, f.blob, f.blob.type || 'application/octet-stream'); }
      catch (er) { f.state = `Upload failed: ${er.message}`; throw er; }
      f.state = 'Uploaded'; update();
    }
    update('All files uploaded · queueing on Mac');
    const queued = await brCall('POST', `jobs/${job.id}/queue`);
    BR.jobs = [queued, ...BR.jobs.filter(j => j.id !== queued.id)];
    update('Queued on Mac');
    renderJobs(); pollJobsSoon(500);
    return queued;
  } catch (er) {
    // a half-sent job would wait "sending" for nothing: remove it (the server also gives up on it after an hour)
    if (job) await brCall('DELETE', `jobs/${job.id}`).catch(() => {});
    update(`Could not send: ${er.message} Fix the issue and run again.`);
    toast('Could not send it to your Mac: ' + er.message, 5000); return null;
  }
}

/* ---- following the jobs: poll while any is open; import finished ones */
function pollJobsSoon(ms = 3000){ clearTimeout(BR.timer); BR.timer = setTimeout(pollJobs, ms); }
async function pollJobs(){
  if (!Store.hosted || !curProject) return;
  const pid = curProject;
  let list;
  try { list = await brCall('GET', `jobs?project=${encodeURIComponent(pid)}`); } catch { return pid === curProject ? pollJobsSoon(15000) : undefined; }
  if (pid !== curProject) return;   // a late answer for the project that was open before: the new one's poll has it
  BR.jobs = list;
  // an Assistant job's answer is shown on its tab, and its changes wait for Apply there
  if (typeof renderAsk === 'function') renderAsk();
  for (const j of BR.jobs) if (j.kind !== 'ask' && j.status === 'done' && (!j.importedAt || BR.claimed.has(j.id)) && !BR.importing.has(j.id) && (BR.tries.get(j.id) || 0) < IMPORT_TRIES) await importJob(j);
  requeueFailed();
  if ($('#jobsDlg').open) await refreshLogs();
  renderJobs();
  if (BR.jobs.some(j => JOB_OPEN.includes(j.status))) pollJobsSoon(3000);
  else if (BR.jobs.some(j => j.kind !== 'ask' && j.status === 'done' && (!j.importedAt || BR.claimed.has(j.id)) && (BR.tries.get(j.id) || 0) < IMPORT_TRIES)) pollJobsSoon(BR.retryMs);
}
/** a Mac job that failed or was cancelled gives its prompt back: the batch item or checker-fix prompt it
    took is "to do" again, so "Run all on Mac" sends it again. Only while that job is still the one that took it (it.macJob,
    c.fmtJob): it happens once, and never undoes a copy the user made by hand since. */
function requeueFailed(){
  let n = 0;
  for (const j of BR.jobs){
    if (j.status !== 'failed' && j.status !== 'cancelled') continue;
    const m = j.meta || {}, it = m.batchItem && S.batch && S.batch.items.find(x => x.id === m.batchItem && x.macJob === j.id);
    if (it){ delete it.macJob; if (it.status === 'copied'){ it.status = 'todo'; n++; } }
    if (m.fmt){
      let back = false;
      for (const c of S.cards) if (c.fmtJob === j.id){ delete c.fmtJob; if (c.fmt === m.fmt && c.fmtSt === 'copied'){ c.fmtSt = 'todo'; back = true; } }
      if (back) n++;
    }
  }
  if (!n) return;
  save(); if (typeof renderBatch === 'function') renderBatch(); renderFmtPass();
  toast(`🖥 ${n} prompt(s) that didn't finish on your Mac are back to “to do”`, 4500);
}
const resultName = j => j.kind === 'cards' ? 'anki_bundle.json' : 'anki_revision.json';
async function importJob(j, again = false){
  BR.importing.add(j.id);
  try {
    // fetch first, then claim it: a failed download leaves it for the next try instead of using the one import up
    const blob = await Store.getBlob(`jobs/${j.id}/out/${resultName(j)}`);
    if (!blob) throw new Error(`${resultName(j)} is missing`);
    if (j.project !== curProject) return;   // the user switched projects meanwhile: it is imported when this one is open
    // another window has it - unless it is this one, which claimed it and then the project was switched (BR.claimed)
    if (!again && !BR.claimed.has(j.id) && !(await brCall('POST', `jobs/${j.id}/imported`)).first) return;
    BR.claimed.add(j.id);
    if (j.project !== curProject) return;   // switched while claiming: this window applies it when the project is open again
    const files = [new File([blob], resultName(j), {type: 'application/json'})];
    if (j.kind === 'cards'){
      const r = await importFiles(files, 'merge'), s = summarize(r);
      await afterImport();
      const it = j.meta && j.meta.batchItem && S.batch && S.batch.items.find(x => x.id === j.meta.batchItem);
      if (it && s.ok && it.status !== 'done'){ it.status = 'done'; save(); }
      if (typeof renderBatch === 'function') renderBatch();
      toast(s.ok ? `🖥 ${j.title}: ${r.sums.reduce((a, x) => a + x.added, 0)} new card(s) imported - review them` : `🖥 ${j.title}: nothing imported`, 4500);
    } else if (j.kind === 'revision') await applyRevisionResult(await importFiles(files, 'merge', {revision: true}));
    else await fqApplied(await importFiles(files, 'merge', {revision: true, queueOnly: true}));
    j.importedAt = new Date().toISOString(); BR.claimed.delete(j.id);
  } catch (er) {
    // a network blip: the next poll tries again by itself, so only the last automatic try (or a manual one) says so
    const n = (BR.tries.get(j.id) || 0) + 1; BR.tries.set(j.id, n);
    if (again || n >= IMPORT_TRIES) toast(`🖥 ${j.title}: could not import (${er.message}) - try again from Jobs`, 6000);
  }
  finally { BR.importing.delete(j.id); }
}

/* ---- the jobs dialog and the pill that opens it */
function renderJobs(){
  const open = BR.jobs.filter(j => JOB_OPEN.includes(j.status)), run = open.filter(j => j.status === 'running').length;
  const pill = $('#brPill');
  pill.hidden = !Store.hosted || !BR.jobs.length;
  pill.textContent = open.length ? `🖥 Mac: ${run ? `${run} running` : ''}${run && open.length > run ? ' · ' : ''}${open.length > run ? `${open.length - run} waiting` : ''}` : '🖥 Mac jobs';
  if ($('#jobsDlg').open) renderJobsList();
  if (typeof renderBatch === 'function' && $('#batchOut') && !$('#batchOut').hidden && open.length) renderBatchJobs();
}
const JOB_LABEL = {uploading: 'sending', queued: 'waiting for your Mac', running: 'running', done: 'done', failed: 'failed', cancelled: 'cancelled'};
function renderJobsList(){
  const devs = BR.devices || [];
  $('#jobsInfo').textContent = devs.length ? `· ${devs.map(d => `${d.name} (seen ${ago(d.lastSeen)})`).join(', ')}` : '· no device - add one in Settings → Mac bridge';
  $('#jobsList').innerHTML = BR.jobs.length ? BR.jobs.map(j => {
    const log = BR.logs.get(j.id), shown = BR.open.has(j.id);
    return `<div class="job" data-job="${esc(j.id)}"><div class="jt"><b title="${esc(j.title)}">${esc(j.title)}</b>
      <span class="pill ${j.status === 'done' ? 'ok' : j.status === 'failed' ? 'bad' : j.status === 'running' ? 'warn' : ''}">${JOB_LABEL[j.status] || j.status}</span>
      <span class="small muted">${esc(agentName(j.agent))}${j.options && Object.keys(j.options).length ? ` (${esc(brOptsText(j.options, j.agent))})` : ''} · ${esc(ago(j.created))}${j.importedAt ? ' · imported' : ''}</span>
      <button class="btn sm" data-ja="log">${shown ? 'Hide log' : 'Log'}</button>
      ${JOB_OPEN.includes(j.status) ? '<button class="btn sm bad" data-ja="cancel">Cancel</button>' : ''}
      ${j.status === 'done' && j.kind !== 'ask' ? `<button class="btn sm" data-ja="import" title="Import its result again">Import</button>` : ''}
      ${(j.outputs || []).includes('anki_explanations.md') ? '<button class="btn sm" data-ja="expl">⬇ Explanations</button>' : ''}
      ${!JOB_OPEN.includes(j.status) || j.status === 'uploading' ? '<button class="btn sm" data-ja="del" title="Delete the job and its files">🗑</button>' : ''}</div>
      ${j.error && j.status !== 'cancelled' ? `<div class="small" style="color:var(--bad);margin-top:4px">${esc(j.error)}</div>` : ''}
      ${shown ? `<pre class="jlog">${log && log.items.length ? log.items.map(e => `<span class="t-${esc(e.type)}">${esc(e.type === 'tool' ? '· ' + e.text : e.text)}</span>`).join('\n') : 'No output yet.'}</pre>` : ''}</div>`;
  }).join('') : '<div class="small muted">No jobs for this project yet. Use ▶ Run on Mac next to a prompt.</div>';
  const pre = $('#jobsList pre.jlog'); if (pre) pre.scrollTop = pre.scrollHeight;
}
async function refreshLogs(){
  for (const id of BR.open){
    let log = BR.logs.get(id); if (!log) BR.logs.set(id, log = {after: 0, items: []});
    // two refreshes can overlap (the poll, a click on Log): only lines newer than the last one shown are added
    try { const ev = (await brCall('GET', `jobs/${id}/events?after=${log.after}`)).filter(e => e.seq > log.after); log.items.push(...ev); if (ev.length) log.after = ev[ev.length - 1].seq; } catch {}
  }
}
async function openJobs(){ $('#jobsDlg').showModal(); renderJobsList(); await pollJobs(); }
$('#brPill').onclick = openJobs;
$('#jobsClose').onclick = () => $('#jobsDlg').close();
$('#jobsList').addEventListener('click', async e => {
  const b = e.target.closest('[data-ja]'); if (!b) return;
  const j = BR.jobs.find(x => x.id === b.closest('[data-job]').dataset.job); if (!j) return;
  const a = b.dataset.ja;
  try {
    if (a === 'log'){ if (BR.open.has(j.id)) BR.open.delete(j.id); else { BR.open.add(j.id); await refreshLogs(); } }
    if (a === 'cancel') await brCall('POST', `jobs/${j.id}/cancel`);
    if (a === 'import') await importJob(j, true);
    if (a === 'expl'){ const bl = await Store.getBlob(`jobs/${j.id}/out/anki_explanations.md`); if (bl) download(bl, 'anki_explanations.md'); }
    if (a === 'del'){ if (!confirm('Delete this job and its files?')) return; await brCall('DELETE', `jobs/${j.id}`); BR.logs.delete(j.id); BR.open.delete(j.id); }
  } catch (er) { toast(er.message); }
  await pollJobs(); renderJobsList();
});

/* ---- the ▶ Run on Mac buttons */
const onMacToast = (j, what) => j && toast(`🖥 ${what} sent to your Mac - it is imported here when it is done`, 4000);
$('#runPrompt').onclick = async () => {
  buildPrompt();
  const p = scopedPrompt(readPrompt()), atts = useStoredSources(p) ? planAttachments(singleSourceList()) : [];
  onMacToast(await runOnMac({origin: $('#runPrompt'), kind: 'cards', title: p.pDeck || S.deck || 'Cards', prompt: await fullSinglePrompt(), atts}), 'The prompt');
};
$('#runQueue').onclick = async () => {
  if (!S.batch) return;
  const busy = new Set(BR.jobs.filter(j => JOB_OPEN.includes(j.status)).map(j => j.meta && j.meta.batchItem));
  const todo = S.batch.items.filter(it => it.status === 'todo' && !busy.has(it.id)), n = S.batch.items.length;
  if (!todo.length) return toast('Every prompt is already copied, sent or imported');
  if (!confirm(`Send ${todo.length} prompt(s) to your Mac? They run one after another (each uses your ${agentName(SET.bridgeAgent)} plan).`)) return;
  let sent = 0;
  for (const it of todo){
    const j = await runOnMac({origin: $('#runQueue'), kind: 'cards', title: it.title || it.id, prompt: await itemPromptFull(it, S.batch.items.indexOf(it), n), atts: itemAttachments(it), meta: {batchItem: it.id}});
    if (!j) break;
    it.status = 'copied'; it.copiedAt = Date.now(); it.macJob = j.id; sent++;
  }
  save(); renderBatch();
  if (sent) toast(`🖥 ${sent} prompt(s) sent to your Mac`, 4000);
};
function renderBatchJobs(){
  for (const j of BR.jobs){
    const id = j.meta && j.meta.batchItem; if (!id || !JOB_OPEN.includes(j.status)) continue;
    const row = $(`#qList .qi [data-id="${CSS.escape(id)}"]`); const pill = row && row.closest('.qi').querySelector('.pill');
    if (pill) pill.textContent = `Mac: ${JOB_LABEL[j.status]}`;
  }
}
$('#runRevision').onclick = async () => {
  if (!$('#rvOut').value) $('#btnMakeRevision').click();
  const prompt = $('#rvOut').value; if (!prompt) return;
  // a new session has none of the material: send the pages the cards come from
  const atts = planAttachments(refSourceList(S.cards.filter(c => c.status === 'change')));
  onMacToast(await runOnMac({origin: $('#runRevision'), kind: 'revision', title: 'Revision', prompt: prompt + (atts.length ? `\n\n${await materialSection(atts, [])}` : ''), atts}), 'The revision');
};
$('#runImageFix').onclick = async () => {
  const prompt = await imageFixPrompt(); if (!prompt) return;
  onMacToast(await runOnMac({origin: $('#runImageFix'), kind: 'revision', title: 'Image fix', prompt, atts: imageFixAttachments()}), 'The image fix');
};
$('#runFmt').onclick = async () => {
  const todo = fmtItems().filter(i => i.status === 'todo'); if (!todo.length) return toast('No global-revision prompt is still to do');
  let sent = 0;
  for (const it of todo){
    // a new session has none of the material: content changes (the hidden notes, source references, an instruction that may
    // rewrite content) come from it, formatting doesn't need it
    const rules = itemRules(it.cards), task = itemTask(it.cards), prompt = fixPrompt(it.cards, rules, task);
    const atts = formattingOnly(rules) && !(task && task.mode === 'content') ? [] : planAttachments(refSourceList(it.cards));
    const j = await runOnMac({origin: $('#runFmt'), kind: 'format', title: `${itemName(it.cards, rules, task)} ${it.cards[0].id} … ${it.cards[it.cards.length - 1].id}`, prompt: prompt + (atts.length ? `\n\n${await materialSection(atts, [])}` : ''), atts, meta: {fmt: it.id}});
    if (!j) break;
    it.cards.forEach(c => { if (c.fmt){ c.fmtSt = 'copied'; c.fmtJob = j.id; } }); sent++;
  }
  save(); renderFmtPass();
  if (sent) toast(`🖥 ${sent} global-revision prompt(s) sent to your Mac`, 4000);
};
// Lock before prompt preparation too, so repeated clicks cannot reserve the same batch twice.
for (const id of ['runPrompt', 'runQueue', 'runRevision', 'runImageFix', 'runFmt']){
  const button = $('#' + id), submit = button.onclick;
  button.onclick = async () => {
    if (button._brSubmitting) return;
    button._brSubmitting = true; button.disabled = true;
    try { return await submit(); }
    finally { button._brSubmitting = false; button.disabled = !bridgeReady(); }
  };
}
// start: once the storage is known (Store.hosted), and again whenever a project opens
setTimeout(function startBridge(){ if (Store.status === 'detecting' || (Store.on && !curProject)) return setTimeout(startBridge, 500); loadDevices(); pollJobs(); }, 300);
