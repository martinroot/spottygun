'use strict';
const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const $ = (selector, root = document) => root.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2,'0')}`;
const id = () => crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const cover = n => `assets/cover-${n}.webp`;
const api = async (path, options = {}) => {
  const response = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    method: options.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || `HTTP ${response.status}`), { status: response.status });
  return data;
};
let sessionUser = null;
function setUser(user) {
  sessionUser = user || null;
  syncAuthUi();
}
function syncAuthUi() {
  const authButton = $('#auth-open');
  const avatar = $('#avatar');
  const menu = $('#user-menu');
  if (!authButton || !avatar || !menu) return;
  authButton.hidden = Boolean(sessionUser);
  avatar.hidden = !sessionUser;
  menu.hidden = !sessionUser;
  avatar.textContent = sessionUser ? sessionUser.email.slice(0, 2).toUpperCase() : 'SG';
}
function applyTheme(theme) {
  const value = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = value;
  localStorage.setItem('spottygun-theme', value);
  const button = $('#theme-toggle');
  if (button) {
    button.setAttribute('aria-pressed', String(value === 'light'));
    button.setAttribute('aria-label', `Switch to ${value === 'light' ? 'dark' : 'light'} theme`);
  }
}
const genres = ['Synthwave','Ambient','Techno','Lo-fi','Cinematic','House','Drum & Bass'];
const tempos = [108,72,132,84,96,124,172];
const moods = ['Energetic','Dark','Dreamy','Uplifting','Calm'];
const durations = [15,24,30,45,60,90];
const defaultForm = {prompt:'',genre:'Synthwave',mood:'Energetic',duration:24,variants:4,bpm:''};
const samples = [
  ['Neon Afterhours','Synthwave','Dreamy',24,108,1,617,'Retro neon pulse, cinematic analog keys and night drive drums'],
  ['Glass Signal','Ambient','Calm',30,72,2,247,'Glacial ambient chords, soft bell notes, no drums'],
  ['Solar Pressure','Techno','Dark',30,134,3,475,'Punchy warehouse techno, driving sub bass and metallic percussion'],
  ['Soft Reset','Lo-fi','Dreamy',24,84,4,857,'Warm late-night rhodes, relaxed beat and soft bells'],
  ['Orbital Relay','Cinematic','Dark',30,96,2,134,'Distant electronic score, dark pads and gentle bells'],
  ['Night Transit','House','Uplifting',24,122,1,204,'Bright club groove, warm bass and glassy synths'],
  ['Redshift Breaks','Drum & Bass','Energetic',24,174,3,594,'Fast, heavy broken rhythm and aggressive sub bass'],
  ['Moss Frequency','Ambient','Calm',30,68,4,287,'Soft drifting chords and faint piano, no drums']
].map(([title,genre,mood,duration,bpm,art,seed,prompt],i) => ({
  id:`demo-${i+1}`,title,genre,mood,duration,bpm,art,seed,prompt,artist:'SpottyGun Lab'
}));
const presets = [
  {title:'Night Drive',prompt:'Analog bass, dark neon arpeggios and a steady night drive beat',genre:'Synthwave',mood:'Dreamy',bpm:112},
  {title:'Focus Textures',prompt:'Soft evolving pads and distant bell notes, no drums',genre:'Ambient',mood:'Calm',bpm:72},
  {title:'Warehouse Pulse',prompt:'Heavy club drums and driving metallic bass',genre:'Techno',mood:'Dark',bpm:138},
  {title:'Late Desk Radio',prompt:'Warm rhodes, gentle bass and a soft swung beat',genre:'Lo-fi',mood:'Dreamy',bpm:82},
  {title:'Trailer Build',prompt:'Dark cinematic synth pads with an energetic rising melody',genre:'Cinematic',mood:'Dark',bpm:96},
  {title:'Golden Hour House',prompt:'Bright, warm synths, club percussion and an uplifting bassline',genre:'House',mood:'Uplifting',bpm:124}
];
const exampleJobs = [
  {id:'example-night',name:'Night Drive Sessions',tracks:[samples[0].id,samples[5].id],example:true},
  {id:'example-focus',name:'Ambient Textures',tracks:[samples[1].id,samples[7].id],example:true},
  {id:'example-club',name:'Warehouse Drums',tracks:[samples[2].id,samples[6].id],example:true}
];
const seededPlaylists = [
  {id:'pl-night',name:'Night Drive',tracks:['demo-1','demo-6','demo-3','demo-7']},
  {id:'pl-focus',name:'Low Light Radio',tracks:['demo-2','demo-8','demo-4','demo-5']}
];
const views = {studio:'Overview',batch:'Batch generator',variations:'Variations',arranger:'Track arranger',playlists:'Playlist builder',catalog:'Discover',liked:'Liked tracks',history:'Generation history',results:'Batch results',orders:'My orders',billing:'Billing'};
function restore() {
  try {
    const value = JSON.parse(localStorage.getItem('spottygun-v1'));
    if (value && ['tracks','jobs','liked','playlists'].every(key => Array.isArray(value[key]))) {
      return {...value, compositions:Array.isArray(value.compositions) ? value.compositions : []};
    }
  } catch {}
  return {tracks:[],jobs:[],liked:[],playlists:seededPlaylists,compositions:[]};
}
let db = restore();
const compositions = () => Array.isArray(db.compositions) ? db.compositions : [];
function commit(next) {
  try { localStorage.setItem('spottygun-v1',JSON.stringify(next)); }
  catch { notify('Browser storage is full or unavailable. This change is available for this session.'); }
  db = next;
}
const allTracks = () => [...db.tracks,...samples];
const getTrack = trackId => allTracks().find(track => track.id === trackId);
const current = {
  view:'studio', form:{...defaultForm}, filter:'All', activeTrack:samples[0].id, playing:false,
  queue:samples.map(track => track.id), shuffle:false, repeat:false, selection:new Set(),
  playlistName:'', playlistOrder:'Selected order', playlistEdit:null, batchId:null,
  variation:samples[0].id, variantCount:4, variantMode:'New arrangement', pending:null, csvPrompts:null, composition:null
};
const main = $('#main');
const audio = $('#audio');
const dialog = $('#dialog');
const dialogContent = $('#dialog-content');
audio.volume = Number($('#volume').value);
let toastTimer;
function notify(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'),3600);
}
const btn = (label, symbol, data, type='outline') =>
  `<button type="button" class="button ${type}" ${data}>${symbol ? icon(symbol) : ''}${esc(label)}</button>`;
const iconBtn = (label, symbol, data, extra='') =>
  `<button type="button" class="icon-btn ${extra}" aria-label="${esc(label)}" title="${esc(label)}" ${data}>${icon(symbol)}</button>`;
const pageHead = (tag,title,copy,actions='') => `<div class="page-head"><div><div class="eyebrow">${esc(tag)}</div><h1>${esc(title)}</h1><p>${esc(copy)}</p></div><div class="actions">${actions}</div></div>`;
const sectionHead = (title,copy,actions='',symbol='') => `<div class="section-head ${symbol ? 'catalog-heading' : ''}"><div><h2>${symbol ? icon(symbol) : ''}${esc(title)}</h2><p>${esc(copy)}</p></div>${actions}</div>`;
const option = (value,label,selected) => `<option value="${esc(value)}"${String(value) === String(selected) ? ' selected' : ''}>${esc(label)}</option>`;
const field = (name,label,options,selected) => `<div class="field"><label for="${name}">${label}</label><select id="${name}" name="${name}">${options.map(value => Array.isArray(value) ? option(value[0],value[1],selected) : option(value,value,selected)).join('')}</select></div>`;
const empty = text => `<div class="empty">${esc(text)}</div>`;
function batchForm() {
  const f = current.form;
  const imported = current.csvPrompts?.length;
  return `<form class="panel compose" id="batch-form">
    <div class="panel-head"><h3 class="panel-title">${icon('spark')} New batch</h3><span class="pill">MULTI-TRACK</span></div>
    <label for="prompt" class="prompt-label">Track prompt ${current.view === 'batch' ? '· one per line' : ''}</label>
    <div class="prompt-wrap"><textarea id="prompt" name="prompt" maxlength="12000" placeholder="e.g. Dark synthwave, analog bass, cinematic pads, late-night drive..."${imported ? ' readonly' : ''}>${esc(f.prompt)}</textarea><span id="char-count" class="char-count">${f.prompt.length.toLocaleString()}</span></div>
    <div class="fields">
      ${field('genre','Genre',genres,f.genre)}
      ${field('mood','Mood',moods,f.mood)}
      ${field('duration','Length',durations.map(v => [v,time(v)]),f.duration)}
      ${field('variants','Per prompt',[1,2,4,8,12,24].map(v => [v,`${v} track${v === 1 ? '' : 's'}`]),f.variants)}
    </div>
    ${current.view === 'batch' ? `<div class="fields"><div class="field"><label for="bpm">Tempo (BPM)</label><input name="bpm" id="bpm" type="number" min="55" max="190" value="${esc(f.bpm)}" placeholder="Auto"></div></div>` : ''}
    ${imported ? `<div class="form-tools tools-row"><span class="pill lime">${imported} CSV rows loaded</span>${btn('Clear CSV','close','data-action="clear-csv"','text')}</div>` : ''}
    <div class="form-foot">
      <div class="form-tools">${btn('Presets','sliders','data-action="presets"')}${btn('Import CSV','upload','data-action="csv"')}</div>
      <button class="button primary" type="submit"${current.pending ? ' disabled' : ''}>${icon('bolt')} <span id="generate-label">${current.pending ? 'Preparing batch…' : `Generate ${batchCount()} tracks`}</span></button>
    </div>
  </form>`;
}
function batchCount() {
  const promptCount = current.csvPrompts?.length || current.form.prompt.split(/\r?\n/).filter(line => line.trim()).length || 1;
  return promptCount * Number(current.form.variants);
}
function queuePanel() {
  const jobs = [...(current.pending ? [current.pending] : []),...(db.jobs.length ? db.jobs : exampleJobs)].slice(0,3);
  return `<section class="panel queue" aria-label="Generation queue"><div class="panel-head"><h3 class="panel-title">${icon('stack')} Generation queue</h3><span class="pill lime"><span class="live-dot"></span> ${current.pending ? 'ACTIVE' : 'READY'}</span></div>
    <div class="queue-list">${jobs.map((job,i) => `<button type="button" class="job" ${job.pending ? 'disabled' : `data-job="${esc(job.id)}"`}>
      <span class="job-icon ${['','teal','orange'][i]}">${icon(['wave','stack','bolt'][i])}</span><span class="job-info"><strong>${esc(job.name)}</strong><small>${job.pending ? `${job.count} tracks` : `${job.tracks.length} tracks · ${job.example ? 'Sample batch' : 'Local batch'}`}</small></span>
      <span class="job-status ${job.pending ? 'rendering' : ''}">${icon(job.pending ? 'clock' : 'check')}${job.pending ? 'Preparing' : 'Ready'}</span></button>`).join('')}</div>
    <div class="queue-footer">${btn('View history','arrow','data-go="history"','text')}<span class="engine-note">LOCAL WORKSPACE</span></div></section>`;
}
const trackButton = track => current.activeTrack === track.id && current.playing ? 'pause' : 'play';
function trackCard(track) {
  return `<article class="panel track"><div class="art-wrap"><img src="${cover(track.art)}" alt="" loading="lazy"><span class="cover-tag">${esc(track.genre)}</span><button class="cover-play" type="button" data-play="${esc(track.id)}" aria-label="${trackButton(track) === 'pause' ? 'Pause' : 'Play'} ${esc(track.title)}">${icon(trackButton(track))}</button></div>
    <div class="track-info"><div><h3>${esc(track.title)}</h3><p>${esc(track.artist)} · ${track.bpm} BPM</p></div><div class="actions">
      ${iconBtn(db.liked.includes(track.id) ? 'Unlike' : 'Like','heart',`data-like="${esc(track.id)}"`,db.liked.includes(track.id) ? 'liked' : '')}${iconBtn('Track options','more',`data-track="${esc(track.id)}"`)}</div></div></article>`;
}
function cards(tracks) {
  return tracks.length ? `<div class="catalog-grid">${tracks.map(trackCard).join('')}</div>` : empty('No tracks match this view.');
}
function trackRow(track, check=false) {
  return `<div class="track-row">
    ${check ? `<input type="checkbox" class="check" data-select="${esc(track.id)}" aria-label="Select ${esc(track.title)}"${current.selection.has(track.id) ? ' checked' : ''}>` : iconBtn('Track options','more',`data-track="${esc(track.id)}"`)}
    <img src="${cover(track.art)}" alt="" loading="lazy"><div><strong>${esc(track.title)}</strong><small>${esc(track.genre)} · ${track.bpm} BPM</small></div><span class="duration">${time(track.duration)}</span>
    ${iconBtn(trackButton(track) === 'pause' ? 'Pause' : 'Play',trackButton(track),`data-play="${esc(track.id)}"`)}
  </div>`;
}
const trackList = (tracks,check=false) => tracks.length ? `<div class="list-stack">${tracks.map(track => trackRow(track,check)).join('')}</div>` : empty('This list is empty.');
function overview() {
  return `<section class="hero">
    <div class="hero-copy">
      <div class="eyebrow"><span class="live-dot"></span> THE MUSIC PRODUCTION WORKSPACE</div>
      <h1>Make music.<span>In batches.</span></h1>
      <p>Generate track variations, build playlists and go from a prompt to a full catalog in one workspace.</p>
      <div class="actions">${btn('Start a batch','bolt','data-go="batch"','primary')}${btn('Explore catalog','disc','data-go="catalog"')}</div>
    </div>
    <div class="hero-meta">${icon('wave')} SPOTTYGUN LAB / VOL. 01</div>
  </section>
  <section class="section">${sectionHead('Production studio','Run multiple generations from a single workspace.',btn('All studio tools','up','data-go="batch"','text'))}<div class="studio-grid">${batchForm()}${queuePanel()}</div></section>
  <section class="section">${sectionHead('Discover tracks','Listen to the latest sounds from the SpottyGun Lab.',btn('Open catalog','arrow','data-go="catalog"','text'),'disc')}${cards(samples.slice(0,4))}</section>`;
}
function batchPage() {
  return `${pageHead('Studio / 01','Batch generator','Add a prompt or import a brief for each track. Create up to 96 variations per batch.')}
    <div class="studio-grid">${batchForm()}${queuePanel()}</div>
    <section class="section">${sectionHead('More production tools','Turn one track into alternate arrangements or sequence a full playlist.')}
      <div class="two-col"><div class="panel view-panel"><h2>Variations</h2><p>Keep a track’s tempo, change its energy or generate new arrangements.</p>${btn('Open variations','arrow','data-go="variations"')}</div><div class="panel view-panel"><h2>Playlist builder</h2><p>Sequence your tracks by tempo or save a custom listening queue.</p>${btn('Build a playlist','arrow','data-go="playlists"')}</div></div></section>`;
}
function variationPage() {
  const track = getTrack(current.variation) || samples[0];
  return `${pageHead('Studio / 02','Track variations','Generate new arrangements from a source track.')}
    <form id="variation-form" class="panel view-panel"><div class="field"><label for="variation-source">Source track</label><select id="variation-source">${allTracks().map(t=>option(t.id,t.title,track.id)).join('')}</select></div>
    <div class="fields">${field('variation-mode','Direction',['New arrangement','Higher energy','Softer mix'],current.variantMode)}${field('variation-count','Variations',[2,4,8,12,24],current.variantCount)}</div>
    <div class="tools-row"><button class="button primary" type="submit"${current.pending ? ' disabled' : ''}>${icon('bolt')} Generate variations</button></div></form>
    <section class="section">${sectionHead('Source preview','Play or download the current source track.')}${trackList([track])}</section>`;
}
function catalogPage(liked=false) {
  const tracks = liked ? allTracks().filter(track => db.liked.includes(track.id)) : allTracks();
  const filtered = current.filter === 'All' ? tracks : tracks.filter(track => track.genre === current.filter);
  return `${pageHead('Library',liked ? 'Liked tracks' : 'Discover',liked ? 'Your saved tracks, ready to play or add to a playlist.' : 'Explore studio originals and tracks generated in this workspace.',
    btn('Search tracks','search','data-action="search"'))}
    ${!liked ? `<div class="filters" aria-label="Filter by genre">${['All',...genres].map(genre=>`<button class="filter${genre===current.filter?' active':''}" type="button" data-filter="${esc(genre)}" aria-pressed="${genre===current.filter}">${esc(genre)}</button>`).join('')}</div>` : ''}
    ${cards(filtered)}`;
}
function playlistPage() {
  return `${pageHead('Studio / 03','Playlist builder','Curate catalog tracks or sequence the results of a batch.')}
    <div class="two-col"><section class="panel view-panel"><h2>${current.playlistEdit ? 'Edit playlist' : 'New playlist'}</h2><p>Choose tracks below and pick a sequence for playback.</p>
      <form id="playlist-form"><div class="field"><label for="playlist-name">Playlist name</label><input id="playlist-name" name="playlist-name" placeholder="e.g. Night Drive Vol. 2" maxlength="80" required value="${esc(current.playlistName)}"></div>
      <div class="fields">${field('playlist-order','Sequence',['Selected order','BPM: low to high','BPM: high to low','Shuffle'],current.playlistOrder)}</div>
      <div class="tools-row"><button type="submit" class="button primary">${icon('check')} Save playlist <span id="selection-count">(${current.selection.size})</span></button>${current.playlistEdit ? btn('Cancel','close','data-action="clear-playlist"') : ''}</div></form></section>
      <section class="panel view-panel"><h2>Saved playlists</h2><p>Play a collection or export its track list.</p>${db.playlists.length ? db.playlists.map(p=>`<div class="playlist-card"><span class="job-icon">${icon('list')}</span><div><strong>${esc(p.name)}</strong><small>${p.tracks.length} tracks</small></div>${iconBtn('Play playlist','play',`data-playlist="${esc(p.id)}"`)}${iconBtn('Edit playlist','sliders',`data-edit-playlist="${esc(p.id)}"`)}${iconBtn('Export playlist CSV','down',`data-export-playlist="${esc(p.id)}"`)}${iconBtn('Delete playlist','close',`data-remove-playlist="${esc(p.id)}"`)}</div>`).join('') : empty('Save your first playlist to see it here.')}</section></div>
    <section class="section">${sectionHead('Select tracks','Choose tracks in the order you want them to play, or sort by BPM.')}${trackList(allTracks(),true)}</section>`;
}
function findJob(jobId) { return [...db.jobs,...exampleJobs].find(job => job.id === jobId); }
function jobPage() {
  const job = findJob(current.batchId);
  if (!job) return historyPage();
  const tracks = job.tracks.map(getTrack).filter(Boolean);
  return `${pageHead(job.example ? 'Sample batch' : 'Generation history',job.name,`${tracks.length} tracks · ${job.example ? 'SpottyGun Lab' : 'Local synthesis'}`,
    btn('Play batch','play',`data-play-batch="${esc(job.id)}"`,'primary') + btn('Create playlist','list',`data-batch-playlist="${esc(job.id)}"`) + btn('Export CSV','down',`data-export-job="${esc(job.id)}"`) + btn('Download WAV ZIP','down',`data-export-audio="${esc(job.id)}"`))}
    ${trackList(tracks)}`;
}
function historyPage() {
  return `${pageHead('Library','Generation history','Open a batch to play, download or sequence its tracks.',btn('New batch','bolt','data-go="batch"','primary'))}
    <section class="panel view-panel"><h2>Your batches</h2>${db.jobs.length ? db.jobs.map(job=>`<button class="job full-row" type="button" data-job="${esc(job.id)}"><span class="job-icon">${icon('stack')}</span><span class="job-info"><strong>${esc(job.name)}</strong><small>${job.tracks.length} tracks · ${new Date(job.created).toLocaleString()}</small></span><span class="job-status">${icon('check')} Ready</span></button>`).join('') : empty('Generated batches will appear here.')}</section>
    <section class="panel view-panel"><h2>Sample batches</h2>${exampleJobs.map(job=>`<button class="job full-row" type="button" data-job="${job.id}"><span class="job-icon">${icon('wave')}</span><span class="job-info"><strong>${job.name}</strong><small>${job.tracks.length} tracks</small></span>${icon('arrow')}</button>`).join('')}</section>`;
}
async function ordersPage() {
  if (!sessionUser) return `${pageHead('Account','My orders','Sign in to track every generation as an order.')}${empty('You are not signed in.')}`;
  let orders = [];
  try { orders = (await api('/orders')).orders; }
  catch (error) { return `${pageHead('Account','My orders','Sign in to track every generation as an order.')}${empty(error.message)}`; }
  return `${pageHead('Account','My orders','Every generated batch is stored here with its payment status.',btn('New batch','bolt','data-go="batch"','primary'))}
    <section class="panel view-panel"><h2>Orders</h2>
      ${orders.length ? orders.map(order => `<div class="account-line">
        <div><strong>${esc(order.name)}</strong><br><small>${esc(order.id)} · ${new Date(order.created).toLocaleString()} · ${order.trackCount} tracks · $${(order.priceCents/100).toFixed(2)}</small></div>
        <div><span class="${order.status === 'paid' ? 'status-paid' : 'status-pending'}">${order.status === 'paid' ? 'Paid' : 'Awaiting payment'}</span>
        ${order.status === 'paid' ? '' : btn('Pay','bolt',`data-pay-order="${esc(order.id)}"`)}</div>
      </div>`).join('') : empty('No orders yet. Generate a batch to create one.')}
    </section>`;
}
async function billingPage() {
  const config = '<p>Each generated track costs $0.10. Payments are processed by OpenPay (DV-merchant) in USD; the payment form supports 22 crypto currencies.</p>';
  return `${pageHead('Account','Billing','Create an order, then pay from My orders.',btn('My orders','clock','data-go="orders"','primary'))}
    <section class="panel view-panel"><h2>How billing works</h2>${config}
      <p>Payment links are created by the server from the saved order amount — the client never sends the price.</p>
      <p>Paid status is set only by a signed OpenPay webhook; repeated webhooks do not duplicate payments.</p>
    </section>`;
}
function arranger() {
  const comp = current.composition || (current.composition = Composition.defaultComposition());
  const lanes = Composition.LANES.map(lane => `
    <div class="lane">
      <div class="lane-head"><strong>${esc(lane)}</strong>
        <button class="button outline" type="button" data-lane-random="${esc(lane)}">Randomize</button>
        <button class="button text" type="button" data-lane-clear="${esc(lane)}">Clear</button>
      </div>
      <div class="steps">${comp.lanes[lane].map((on,index) => `
        <button type="button" class="step${on ? ' on' : ''}" data-step="${esc(lane)}:${index}"
          aria-label="${esc(lane)} step ${index + 1}" aria-pressed="${on}"></button>`).join('')}</div>
    </div>`).join('');
  return `${pageHead('Studio / 04','Track arranger','Paint four procedural lanes, then render one WAV from your pattern.',
    btn('Play preview','play','data-action="arranger-preview"','primary') +
    btn('Render WAV','down','data-action="arranger-render"') +
    btn('Save composition','check','data-action="arranger-save"'))}
    <section class="panel compose">
      <div class="fields">
        ${field('arranger-genre','Genre',genres,comp.genre)}
        ${field('arranger-bars','Bars',[1,2,4,8],comp.bars)}
        <div class="field"><label for="arranger-bpm">Tempo (BPM)</label>
          <input id="arranger-bpm" type="number" min="55" max="190" value="${esc(comp.bpm)}"></div>
        <div class="field"><label for="arranger-seed">Seed</label>
          <input id="arranger-seed" type="number" min="0" value="${esc(comp.seed)}"></div>
      </div>
      <div class="lanes">${lanes}</div>
      <div class="tools-row"><span class="pill lime" id="arranger-meta">${Math.round(Composition.durationOf(comp))}s · ${comp.bars * 16} steps</span></div>
    </section>
    <section class="section">${sectionHead('Saved compositions','Reload a saved lane pattern.')}${
      compositions().length ? compositions().map(c => `
        <div class="playlist-card"><span class="job-icon">${icon('stack')}</span>
          <div><strong>${esc(c.title)}</strong><small>${esc(c.genre)} · ${c.bars} bars</small></div>
          ${iconBtn('Load','arrow',`data-load-composition="${esc(c.id)}"`)}
          ${iconBtn('Delete','close',`data-delete-composition="${esc(c.id)}"`)}</div>`).join('')
      : empty('No saved compositions yet.')}</section>`;
}

function readArrangerForm() {
  const base = current.composition || Composition.defaultComposition();
  return Composition.validateComposition({
    ...base,
    genre: $('#arranger-genre')?.value || base.genre,
    bars: Number($('#arranger-bars')?.value || base.bars),
    bpm: Number($('#arranger-bpm')?.value || base.bpm),
    seed: Number($('#arranger-seed')?.value || base.seed)
  });
}

function materializeComposition(comp) {
  const c = Composition.validateComposition(comp);
  return {
    id:id(), title:c.title, genre:c.genre, mood:'Energetic',
    prompt:`Arranger pattern · ${c.bars} bars`, bpm:c.bpm,
    duration:Math.round(Composition.durationOf(c)), art:1 + c.seed % 4, seed:c.seed,
    artist:'Your studio · arranger', kind:'composition', composition:c
  };
}

function previewComposition() {
  const track = materializeComposition(readArrangerForm());
  current.composition = track.composition;
  db = {...db, tracks:[track,...db.tracks]};
  playTrack(track.id,[track.id]);
}

function renderWavComposition() {
  const track = materializeComposition(readArrangerForm());
  current.composition = track.composition;
  const job = {id:id(), name:`Arranger · ${track.title}`, created:Date.now(), tracks:[track.id]};
  commit({...db, tracks:[track,...db.tracks], jobs:[job,...db.jobs]});
  current.batchId = job.id;
  navigate('results');
  notify('Arranger WAV is ready.');
}

function saveComposition() {
  const comp = readArrangerForm();
  comp.id = id();
  comp.saved = Date.now();
  commit({...db, compositions:[comp,...compositions()]});
  render();
  notify('Composition saved.');
}

const renderers = {studio:overview,batch:batchPage,variations:variationPage,arranger:arranger,catalog:catalogPage,liked:()=>catalogPage(true),playlists:playlistPage,history:historyPage,results:jobPage,orders:ordersPage,billing:billingPage};
let renderSeq = 0;
async function render() {
  const seq = ++renderSeq;
  const html = await renderers[current.view]();
  if (seq !== renderSeq) return;
  main.innerHTML = html;
  $('#breadcrumb').textContent = views[current.view];
  document.querySelectorAll('.nav-item').forEach(node=>{
    const active = node.dataset.go === current.view || current.view === 'results' && node.dataset.go === 'history';
    node.classList.toggle('active',active);
    if(active) node.setAttribute('aria-current','page');
    else node.removeAttribute('aria-current');
  });
  syncPlayer();
}
function navigate(view) {
  if (!renderers[view]) return;
  if (current.view !== view && (view === 'catalog' || view === 'liked')) current.filter = 'All';
  current.view = view;
  if (view === 'results') history.pushState(null,'','#results/' + encodeURIComponent(current.batchId));
  else if (location.hash !== '#' + view) history.pushState(null,'','#' + view);
  $('#sidebar').classList.remove('open');
  $('#mobile-nav').setAttribute('aria-expanded','false');
  render();
  window.scrollTo(0,0);
}
function readRoute() {
  const [view,job] = location.hash.slice(1).split('/');
  current.view = renderers[view] ? view : 'studio';
  current.filter = 'All';
  if (view === 'results' && job) {
    try { current.batchId = decodeURIComponent(job); }
    catch { current.batchId = null; }
  }
  render();
  window.scrollTo(0,0);
}
window.addEventListener('popstate',readRoute);
let worker;
let request = 0;
const audioRequests = new Map();
const audioCache = new Map();
let transportSequence = 0;
let loadedId = null;

function ensureWorker() {
  if (worker) return worker;
  worker = new Worker('audio-worker.js');
  worker.onmessage = ({data}) => {
    const handler = audioRequests.get(data.id);
    if (!handler) return;
    audioRequests.delete(data.id);
    if (data.error) handler.reject(new Error(data.error));
    else handler.resolve(URL.createObjectURL(new Blob([data.buffer],{type:'audio/wav'})));
  };
  worker.onerror = () => {
    for (const handler of audioRequests.values()) handler.reject(new Error('The audio engine stopped.'));
    audioRequests.clear();
    worker.terminate();
    worker = null;
  };
  return worker;
}

function requestAudio(payload, key) {
  if (audioCache.has(key)) return audioCache.get(key);
  const promise = new Promise((resolve,reject) => {
    const id = ++request;
    audioRequests.set(id,{resolve,reject});
    ensureWorker().postMessage({id,...payload});
  }).catch(error => {
    audioCache.delete(key);
    throw error;
  });
  audioCache.set(key,promise);
  return promise.then(url => {
    if (audioCache.size > 8) {
      const stale = [...audioCache.keys()].find(k => ![key,current.activeTrack,loadedId].includes(k));
      if (stale) {
        audioCache.get(stale).then(URL.revokeObjectURL,()=>{});
        audioCache.delete(stale);
      }
    }
    return url;
  });
}

function waveUrl(track) {
  const payload = track.kind === 'composition'
    ? {kind:'composition', composition:track.composition}
    : {track};
  return requestAudio(payload, track.id);
}
async function playTrack(trackId, queue, toggle=true) {
  const track = getTrack(trackId);
  if (!track) return;
  if (queue?.length) current.queue = queue;
  if (toggle && current.activeTrack === trackId && !audio.paused) {
    transportSequence++;
    audio.pause();
    return;
  }
  const attempt = ++transportSequence;
  if (loadedId !== trackId) {
    audio.pause();
    current.activeTrack = trackId;
    syncPlayer();
    $('#seek').value = '0';
    paintRange($('#seek'),0);
    $('#elapsed').textContent = '0:00';
    $('#now-artist').textContent = 'Rendering audio…';
  }
  try {
    if (loadedId !== trackId) {
      const url = await waveUrl(track);
      if (attempt !== transportSequence) return;
      audio.src = url;
      loadedId = trackId;
    }
    if (attempt === transportSequence) await audio.play();
  } catch {
    if (attempt === transportSequence) notify('Playback could not start. Try pressing Play again.');
  } finally {
    if (attempt === transportSequence) syncPlayer();
  }
}
function syncPlayer() {
  const track = getTrack(current.activeTrack);
  if (!track) return;
  $('#now-art').src = cover(track.art);
  $('#now-title').textContent = track.title;
  $('#now-artist').textContent = track.artist;
  $('#total').textContent = time(track.duration);
  $('#player-play').innerHTML = icon(current.playing ? 'pause' : 'play');
  $('#player-play').setAttribute('aria-label',current.playing ? 'Pause' : 'Play');
  const liked = db.liked.includes(track.id);
  $('#player-like').classList.toggle('liked',liked);
  $('#player-like').setAttribute('aria-pressed',String(liked));
  $('#player-like').setAttribute('aria-label',liked ? 'Unlike track' : 'Like track');
  document.querySelectorAll('[data-play]').forEach(button => {
    const isPlaying = button.dataset.play === track.id && current.playing;
    const label = isPlaying ? 'Pause' : 'Play';
    button.innerHTML = icon(isPlaying ? 'pause' : 'play');
    button.setAttribute('aria-label',button.classList.contains('cover-play') ? `${label} ${getTrack(button.dataset.play)?.title || ''}` : label);
    if (button.title) button.title = label;
  });
}
function advance(delta, automatic=false) {
  const queue = current.queue.filter(trackId=>getTrack(trackId));
  if (!queue.length) return;
  const index = queue.indexOf(current.activeTrack);
  if (automatic && !current.repeat && !current.shuffle && index === queue.length-1) return;
  if (delta < 0 && audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }
  const others = queue.filter(trackId => trackId !== current.activeTrack);
  const next = current.shuffle && others.length ? others[Math.floor(Math.random()*others.length)] : queue[(index + delta + queue.length) % queue.length];
  if (next === current.activeTrack && audio.ended) audio.currentTime = 0;
  playTrack(next,queue,false);
}
const paintRange = (input,fraction) => input.style.setProperty('--played',`${Math.max(0,Math.min(1,fraction))*100}%`);
audio.addEventListener('play',()=>{current.playing=true;syncPlayer();});
audio.addEventListener('pause',()=>{current.playing=false;syncPlayer();});
audio.addEventListener('ended',()=>{current.playing=false;syncPlayer();advance(1,true);});
audio.addEventListener('timeupdate',()=>{
  const fraction = audio.duration ? audio.currentTime/audio.duration : 0;
  $('#seek').value = String(fraction * 100);
  paintRange($('#seek'),fraction);
  $('#elapsed').textContent = time(audio.currentTime);
});
$('#player-play').addEventListener('click',()=>playTrack(current.activeTrack));
$('#next').addEventListener('click',()=>advance(1));
$('#previous').addEventListener('click',()=>advance(-1));
$('#shuffle').addEventListener('click',()=>{current.shuffle=!current.shuffle;$('#shuffle').setAttribute('aria-pressed',String(current.shuffle));});
$('#repeat').addEventListener('click',()=>{current.repeat=!current.repeat;$('#repeat').setAttribute('aria-pressed',String(current.repeat));});
$('#seek').addEventListener('input',event=>{
  if (Number.isFinite(audio.duration)) audio.currentTime = audio.duration * Number(event.target.value) / 100;
});
$('#volume').addEventListener('input',event=>{
  audio.volume = Number(event.target.value);
  audio.muted = false;
  $('#volume-toggle').setAttribute('aria-pressed','false');
  paintRange(event.target,audio.volume);
});
$('#volume-toggle').addEventListener('click',()=>{
  audio.muted = !audio.muted;
  $('#volume-toggle').setAttribute('aria-pressed',String(audio.muted));
  $('#volume-toggle').setAttribute('aria-label',audio.muted ? 'Unmute' : 'Mute');
  paintRange($('#volume'),audio.muted ? 0 : audio.volume);
});
paintRange($('#volume'),audio.volume);
paintRange($('#seek'),0);
function like(trackId) {
  if (!getTrack(trackId)) return;
  const exists = db.liked.includes(trackId);
  commit({...db,liked:exists ? db.liked.filter(value=>value!==trackId) : [...db.liked,trackId]});
  if (current.view === 'liked') render();
  else {
    document.querySelectorAll('[data-like]').forEach(button => {
      if (button.dataset.like !== trackId) return;
      button.classList.toggle('liked',!exists);
      button.setAttribute('aria-label',exists ? 'Like' : 'Unlike');
      button.title = exists ? 'Like' : 'Unlike';
    });
    syncPlayer();
  }
  notify(exists ? 'Removed from liked tracks.' : 'Saved to liked tracks.');
}
$('#player-like').addEventListener('click',()=>like(current.activeTrack));
$('#player-add').addEventListener('click',()=>showAdd(current.activeTrack));
function filename(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,75) || 'spottygun';
}
function download(url,name) {
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
}
async function downloadTrack(trackId) {
  const track = getTrack(trackId);
  if (!track) return;
  notify(`Rendering ${track.title}…`);
  try {
    download(await waveUrl(track),filename(track.title)+'.wav');
    notify('WAV download ready.');
  } catch { notify('WAV rendering failed. Try again.'); }
}
function csvCell(value) {
  const text = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"','""') + '"';
}
function exportCsv(collection) {
  if (!collection) return;
  const tracks = collection.tracks.map(getTrack).filter(Boolean);
  const rows = [['title','genre','mood','bpm','duration','seed','prompt'],
    ...tracks.map(t=>[t.title,t.genre,t.mood,t.bpm,t.duration,t.seed,t.prompt])];
  const url = URL.createObjectURL(new Blob([rows.map(row=>row.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  download(url,filename(collection.name)+'.csv');
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}
const crcTable = Uint32Array.from({length:256},(_,index)=>{
  let crc = index;
  for (let bit=0;bit<8;bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  return crc;
});
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}
function zipHeaders(name,bytes,offset) {
  const checksum = crc32(bytes);
  const local = new Uint8Array(30+name.length);
  const entry = new Uint8Array(46+name.length);
  const file = new DataView(local.buffer);
  const central = new DataView(entry.buffer);
  file.setUint32(0,0x04034b50,true);
  file.setUint16(4,20,true);
  file.setUint16(12,33,true);
  file.setUint32(14,checksum,true);
  file.setUint32(18,bytes.length,true);
  file.setUint32(22,bytes.length,true);
  file.setUint16(26,name.length,true);
  local.set(name,30);
  central.setUint32(0,0x02014b50,true);
  central.setUint16(4,20,true);
  central.setUint16(6,20,true);
  central.setUint16(14,33,true);
  central.setUint32(16,checksum,true);
  central.setUint32(20,bytes.length,true);
  central.setUint32(24,bytes.length,true);
  central.setUint16(28,name.length,true);
  central.setUint32(42,offset,true);
  entry.set(name,46);
  return {local,entry};
}
let exporting = false;
async function exportAudio(job) {
  if (!job || exporting) return;
  const tracks = job.tracks.map(getTrack).filter(Boolean);
  if (!tracks.length) return;
  if (tracks.reduce((sum,t)=>sum+t.duration,0) * 96000 > 150000000) {
    notify('This batch exceeds the 150 MB WAV archive limit. Export tracks individually.');
    return;
  }
  exporting = true;
  const zipButton = main.querySelector('[data-export-audio]');
  if (zipButton) zipButton.disabled = true;
  const files = [], directory = [], encoder = new TextEncoder();
  let offset = 0;
  try {
    for (const [index,track] of tracks.entries()) {
      notify(`Rendering WAV ${index+1} of ${tracks.length}…`);
      const response = await fetch(await waveUrl(track));
      if (!response.ok) throw new Error('Could not read the rendered WAV.');
      const bytes = new Uint8Array(await response.arrayBuffer());
      const name = encoder.encode(`${String(index+1).padStart(2,'0')}-${filename(track.title)}.wav`);
      const {local,entry} = zipHeaders(name,bytes,offset);
      files.push(local,bytes);
      directory.push(entry);
      offset += local.length + bytes.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true);
    end.setUint16(8,tracks.length,true);
    end.setUint16(10,tracks.length,true);
    end.setUint32(12,directory.reduce((total,item)=>total+item.length,0),true);
    end.setUint32(16,offset,true);
    const url = URL.createObjectURL(new Blob([...files,...directory,end.buffer],{type:'application/zip'}));
    download(url,filename(job.name)+'-wav.zip');
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    notify(`${tracks.length} WAV files exported.`);
  } catch { notify('Audio export failed. Try again or download individual tracks.'); }
  finally {
    exporting = false;
    if (zipButton) zipButton.disabled = false;
  }
}

function readCsv(raw) {
  const text = raw.replace(/^\uFEFF/,'');
  const rows = [];
  let cells = [], cell = '', quoted = false;
  for (let i=0;i<text.length;i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i+1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && !cell.length) quoted = true;
    else if (char === ',') { cells.push(cell.trim()); cell=''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i+1] === '\n') i++;
      cells.push(cell.trim()); rows.push(cells); cells=[]; cell='';
    } else cell += char;
  }
  if (quoted) throw new Error('A quoted field is missing its closing quote.');
  cells.push(cell.trim());
  if (cells.some(Boolean)) rows.push(cells);
  return rows.filter(row=>row.some(Boolean));
}
async function importCsv(file) {
  if (!file) return;
  if (file.size > 512000) { notify('Choose a CSV file under 500 KB.');return; }
  try {
    const [header,...rows] = readCsv(await file.text());
    const fields = header?.map(key=>key.toLowerCase()) || [];
    const promptIndex = fields.indexOf('prompt');
    if (promptIndex < 0) throw new Error('The CSV needs a prompt column.');
    const data = rows.map(row=>Object.fromEntries(fields.map((key,i)=>[key,row[i] || '']))).filter(row=>row.prompt);
    if (!data.length || data.length > 96) throw new Error('Add between 1 and 96 nonempty prompt rows.');
    current.csvPrompts = data;
    current.form.prompt = data.map(row=>row.prompt).join('\n');
    if (data.length * current.form.variants > 96) current.form.variants = 1;
    dialog.close();
    if (!['batch','studio'].includes(current.view)) navigate('batch');else render();
    notify(`${data.length} prompt rows imported.`);
  } catch (error) { notify(error.message || 'Could not open the CSV.'); }
}
function jobName(value) {
  const text = value.trim().replace(/\s+/g,' ');
  return text.length > 45 ? `${text.slice(0,42).trim()}…` : text;
}
function seedFor(value) {
  let hash = 2166136261;
  for (const char of value) hash = Math.imul(hash ^ char.codePointAt(0),16777619);
  return hash >>> 0;
}
function newTrack(spec,sequence,stamp) {
  const seed = seedFor(`${spec.prompt}/${spec.genre}/${spec.mood}/${sequence}/${stamp}`);
  const tempo = tempos[genres.indexOf(spec.genre)] || 108;
  const bpm = Number(spec.bpm) || tempo + seed % 9 - 4;
  return {
    id:id(),title:spec.title,genre:spec.genre,mood:spec.mood,prompt:spec.prompt,
    bpm,duration:Number(spec.duration),art:1+seed%4,seed,artist:'Your studio'
  };
}
async function buildJob(name,specs) {
  if (current.pending) return;
  if (!specs.length || specs.length > 96) { notify('A batch can contain up to 96 tracks. Reduce prompts or variations.');return; }
  const startedAt = Date.now();
  current.pending = {name,count:specs.length,pending:true};
  render();
  await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
  try {
    const tracks = specs.map((spec,index)=>newTrack(spec,index,startedAt));
    const job = {id:id(),name,created:startedAt,tracks:tracks.map(t=>t.id)};
    commit({...db,tracks:[...tracks,...db.tracks],jobs:[job,...db.jobs]});
    current.pending = null;
    current.batchId = job.id;
    navigate('results');
    notify(`${tracks.length} tracks ready. Play any track to render its audio.`);
  } finally { current.pending = null; }
}
async function startGeneration(name, specs) {
  if (!sessionUser) { notify('Sign in to save this batch as an order.'); showAuth('register'); return; }
  try {
    const { order } = await api('/orders', { method:'POST', body:{ name, specs } });
    current.lastOrderId = order.id;
    await buildJob(name, specs);
    if (order.status === 'pending_payment') {
      const { payUrl } = await api(`/orders/${order.id}/pay`, { method:'POST' });
      if (payUrl) showDialog('Pay for this batch',
        `<p>Order ${esc(order.id)} · $${(order.priceCents/100).toFixed(2)}</p>
         <p>Open the payment form and keep this page — the order turns Paid when the signed webhook arrives.</p>
         ${btn('Open payment form','up',`data-pay-url="${esc(payUrl)}"`,'primary')}`);
    }
  } catch (error) { notify(error.message); }
}
function generateBatch() {
  const f = current.form;
  const rows = current.csvPrompts || f.prompt.split(/\r?\n/).map(prompt=>({prompt:prompt.trim()})).filter(row=>row.prompt);
  if (!rows.length) { notify('Enter a prompt or select a preset to begin.');$('#prompt')?.focus();return; }
  if (rows.length * Number(f.variants) > 96) { notify('A batch can contain up to 96 tracks. Reduce prompts or variations.');return; }
  const specs = rows.flatMap(row => {
    const genre = genres.find(g=>g.toLowerCase()===row.genre?.toLowerCase()) || f.genre;
    const mood = moods.find(m=>m.toLowerCase()===row.mood?.toLowerCase()) || f.mood;
    const duration = durations.includes(Number(row.duration)) ? Number(row.duration) : f.duration;
    const tempo = Number(row.bpm);
    const bpm = Number.isInteger(tempo) && tempo >= 55 && tempo <= 190 ? tempo : f.bpm;
    const title = jobName(row.title || row.prompt);
    return Array.from({length:Number(f.variants)},(_,i)=>({genre,mood,duration,bpm,prompt:row.prompt.slice(0,1200),title:Number(f.variants) > 1 ? `${title} · ${String(i+1).padStart(2,'0')}` : title}));
  });
  startGeneration(rows.length > 1 ? `Batch · ${rows.length} prompts` : jobName(rows[0].title || rows[0].prompt), specs);
}
function generateVariations() {
  const track = getTrack(current.variation);
  if (!track) return;
  const direction = current.variantMode;
  const mood = direction === 'Softer mix' ? 'Calm' : direction === 'Higher energy' ? 'Energetic' : track.mood;
  const prefix = direction === 'Softer mix' ? 'Soft gentle mix, ' : direction === 'Higher energy' ? 'Punchy energetic club mix, ' : '';
  const bpm = Math.min(190,Math.max(55,track.bpm + (direction === 'Higher energy' ? 8 : direction === 'Softer mix' ? -8 : 0)));
  const specs = Array.from({length:Number(current.variantCount)},(_,i)=>({
    ...track,bpm,mood,prompt:prefix + track.prompt,title:`${jobName(track.title)} · Var ${String(i+1).padStart(2,'0')}`
  }));
  startGeneration(`${jobName(track.title)} Variations`, specs);
}
function clearPlaylist() {
  current.selection.clear();
  current.playlistName = '';
  current.playlistOrder = 'Selected order';
  current.playlistEdit = null;
}
function shuffleList(list) {
  for (let i=list.length-1;i>0;i--) {
    const j = Math.floor(Math.random()*(i+1));
    [list[i],list[j]] = [list[j],list[i]];
  }
  return list;
}
function savePlaylist() {
  const name = current.playlistName.trim();
  const tracks = [...current.selection].filter(getTrack);
  if (!name || !tracks.length) { notify('Name the playlist and select at least one track.');return; }
  if (current.playlistOrder === 'Shuffle') shuffleList(tracks);
  if (current.playlistOrder.startsWith('BPM:')) {
    const direction = current.playlistOrder === 'BPM: low to high' ? 1 : -1;
    tracks.sort((a,b)=>(getTrack(a).bpm-getTrack(b).bpm)*direction);
  }
  const playlist = {id:current.playlistEdit || id(),name,tracks};
  const playlists = current.playlistEdit ? db.playlists.map(p=>p.id===playlist.id ? playlist : p) : [playlist,...db.playlists];
  commit({...db,playlists});
  clearPlaylist();
  render();
  notify('Playlist saved.');
}
function showDialog(title,body) {
  dialogContent.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${esc(title)}</h2>${iconBtn('Close','close','data-action="close"')}</div><div class="dialog-body">${body}</div>`;
  dialog.setAttribute('aria-labelledby','dialog-title');
  if (!dialog.open) dialog.showModal();
  $('[autofocus]',dialog)?.focus();
}
const menu = (title,symbol,attribute) => `<button class="menu-option" type="button" ${attribute}>${icon(symbol)}${esc(title)}</button>`;
function showSearch() {
  showDialog('Search tracks','<input type="search" class="dialog-input" id="track-search" aria-label="Search by title, genre or mood" placeholder="Search by title, genre or mood…" autofocus><div class="dialog-results" id="search-results"></div>');
  searchResults('');
}
function searchResults(value) {
  const terms = value.toLowerCase().trim().split(/\s+/);
  const results = allTracks().filter(track=>terms.every(term=>`${track.title} ${track.genre} ${track.mood} ${track.artist}`.toLowerCase().includes(term))).slice(0,12);
  $('#search-results').innerHTML = results.length ? results.map(t=>menu(`${t.title} · ${t.genre}`,'play',`data-search-play="${esc(t.id)}"`)).join('') : empty('No matching tracks.');
}
function showTrack(trackId) {
  const track = getTrack(trackId);
  if (!track) return;
  showDialog(track.title,`<p>${esc(track.genre)} · ${track.bpm} BPM · ${time(track.duration)} · ${esc(track.mood)}</p>
    <p>${esc(track.prompt)}</p>
    ${menu('Download WAV','down',`data-download="${esc(track.id)}"`)}
    ${menu('Generate variations','sliders',`data-variation="${esc(track.id)}"`)}
    ${menu('Add to playlist','list',`data-add="${esc(track.id)}"`)}`);
}
function showAdd(trackId) {
  if (!getTrack(trackId)) return;
  showDialog('Add to playlist',db.playlists.map(playlist=>menu(playlist.name,'list',`data-add-playlist="${esc(playlist.id)}" data-adding="${esc(trackId)}"`)).join('')
    + menu('Create a new playlist','plus',`data-new-playlist="${esc(trackId)}"`));
}
function showPresets() {
  showDialog('Prompt presets',presets.map((preset,i)=>menu(`${preset.title} · ${preset.genre}`,'spark',`data-preset="${i}"`)).join(''));
}
function showImport() {
  showDialog('Import prompt CSV','<p>Include a <strong>prompt</strong> column. Optional columns are title, genre, mood, bpm and duration in seconds. Each row uses the selected number of variations.</p><input type="file" class="dialog-input" id="csv-file" accept=".csv,text/csv" aria-label="Choose a CSV file">');
}
function showAuth(mode='login') {
  const isRegister = mode === 'register';
  showDialog(isRegister ? 'Create account' : 'Sign in',
    `<form class="auth-form" id="auth-form" data-mode="${isRegister ? 'register' : 'login'}">
      <label for="auth-email">Email</label>
      <input class="dialog-input" id="auth-email" name="email" type="email" required autocomplete="email" autofocus placeholder="you@example.com">
      <label for="auth-password">Password</label>
      <input class="dialog-input" id="auth-password" name="password" type="password" required minlength="8" autocomplete="${isRegister ? 'new-password' : 'current-password'}" placeholder="8+ characters">
      <button class="button primary" type="submit">${isRegister ? 'Create account' : 'Sign in'}</button>
      <div class="auth-switch">${isRegister ? 'Already registered? <button type="button" data-action="login">Sign in</button>' : 'New here? <button type="button" data-action="register">Create account</button>'}</div>
    </form>`);
}
function showUserMenu() {
  showDialog(sessionUser ? sessionUser.email : 'Account',
    `${menu('My orders','clock','data-go="orders"')}
     ${menu('Billing','bolt','data-go="billing"')}
     ${menu('Toggle theme','sliders','data-action="theme"')}
     ${menu('Sign out','close','data-action="logout"')}`);
}
function showDelete(playlistId) {
  const playlist = db.playlists.find(p=>p.id===playlistId);
  if (!playlist) return;
  showDialog('Delete playlist',`<p>Remove ${esc(playlist.name)} from your saved playlists?</p>${btn('Delete playlist','close',`data-confirm-delete="${esc(playlistId)}"`,'primary')}`);
}
function queueForTrack(trackId) {
  const onPage = [...main.querySelectorAll('[data-play]')].map(button=>button.dataset.play);
  return onPage.includes(trackId) ? onPage : allTracks().map(track=>track.id);
}
document.addEventListener('click',event=>{
  const target = event.target.closest('button');
  if (!target) return;
  const d = target.dataset;
  if (d.go) { navigate(d.go);return; }
  if (d.payOrder) { api(`/orders/${d.payOrder}/pay`,{method:'POST'}).then(result => { if (result.payUrl) window.open(result.payUrl,'_blank','noopener'); else notify('This order is already paid.'); }).catch(error => notify(error.message)); return; }
  if (d.payUrl) { window.open(d.payUrl,'_blank','noopener'); dialog.close(); return; }
  if (d.filter) { current.filter=d.filter;render();return; }
  if (d.play) { playTrack(d.play,queueForTrack(d.play));return; }
  if (d.like) { like(d.like);return; }
  if (d.track) { showTrack(d.track);return; }
  if (d.job) { current.batchId=d.job;navigate('results');return; }
  if (d.playlist || d.playBatch) {
    const collection = d.playlist ? db.playlists.find(p=>p.id===d.playlist) : findJob(d.playBatch);
    if (collection?.tracks.length) playTrack(collection.tracks[0],collection.tracks,false);
    return;
  }
  if (d.batchPlaylist) {
    const job = findJob(d.batchPlaylist);
    if (job) {
      clearPlaylist();
      current.playlistName = job.name;
      current.selection = new Set(job.tracks);
      navigate('playlists');
    }
    return;
  }
  if (d.editPlaylist) {
    const p = db.playlists.find(p=>p.id===d.editPlaylist);
    if (p) {
      clearPlaylist();
      current.playlistEdit = p.id;
      current.playlistName = p.name;
      current.selection = new Set(p.tracks);
      render();
      window.scrollTo(0,0);
    }
    return;
  }
  if (d.exportAudio) { exportAudio(findJob(d.exportAudio));return; }
  if (d.exportJob || d.exportPlaylist) {
    exportCsv(d.exportJob ? findJob(d.exportJob) : db.playlists.find(p=>p.id===d.exportPlaylist));
    return;
  }
  if (d.removePlaylist) { showDelete(d.removePlaylist);return; }
  if (d.confirmDelete) {
    if (current.playlistEdit === d.confirmDelete) clearPlaylist();
    commit({...db,playlists:db.playlists.filter(p=>p.id!==d.confirmDelete)});
    dialog.close();render();notify('Playlist deleted.');return;
  }
  if (d.download) { dialog.close();downloadTrack(d.download);return; }
  if (d.variation) { current.variation=d.variation;dialog.close();navigate('variations');return; }
  if (d.add) { showAdd(d.add);return; }
  if (d.addPlaylist) {
    const playlist = db.playlists.find(p=>p.id===d.addPlaylist);
    if (playlist && getTrack(d.adding)) {
      const exists = playlist.tracks.includes(d.adding);
      if (!exists) commit({...db,playlists:db.playlists.map(p=>p.id===playlist.id ? {...p,tracks:[...p.tracks,d.adding]} : p)});
      dialog.close();render();notify(exists ? 'Track is already in this playlist.' : 'Track added.');
    }
    return;
  }
  if (d.newPlaylist) {
    clearPlaylist();current.selection.add(d.newPlaylist);dialog.close();navigate('playlists');$('#playlist-name').focus();return;
  }
  if (d.preset !== undefined) {
    const p = presets[Number(d.preset)];
    if (p) {
      current.csvPrompts=null;Object.assign(current.form,{prompt:p.prompt,genre:p.genre,mood:p.mood,bpm:p.bpm});
      dialog.close();render();$('#prompt')?.focus();
    }
    return;
  }
  if (d.searchPlay) {
    const queue = [...dialog.querySelectorAll('[data-search-play]')].map(button=>button.dataset.searchPlay);
    dialog.close();playTrack(d.searchPlay,queue);return;
  }
  if (d.step) {
    const [lane,index] = d.step.split(':');
    if (!current.composition) current.composition = Composition.defaultComposition();
    current.composition = Composition.toggleStep(current.composition, lane, Number(index));
    render(); return;
  }
  if (d.laneRandom || d.laneClear) {
    const lane = d.laneRandom || d.laneClear;
    const pattern = d.laneRandom
      ? Composition.randomize(Composition.defaultComposition(), Date.now() >>> 0).lanes[lane]
      : Array(16).fill(0);
    current.composition = Composition.setLane(current.composition || Composition.defaultComposition(), lane, pattern);
    render(); return;
  }
  if (d.loadComposition) {
    const c = compositions().find(item => item.id === d.loadComposition);
    if (c) { current.composition = JSON.parse(JSON.stringify(c)); render(); }
    return;
  }
  if (d.deleteComposition) {
    commit({...db, compositions:compositions().filter(item => item.id !== d.deleteComposition)});
    render(); notify('Composition deleted.'); return;
  }
  if (d.action === 'arranger-preview') { previewComposition(); return; }
  if (d.action === 'arranger-render') { renderWavComposition(); return; }
  if (d.action === 'arranger-save') { saveComposition(); return; }
  if (d.action === 'auth') { showAuth('login'); return; }
  if (d.action === 'register') { showAuth('register'); return; }
  if (d.action === 'login') { showAuth('login'); return; }
  if (d.action === 'user-menu') { showUserMenu(); return; }
  if (d.action === 'theme') { applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'); dialog.close(); return; }
  if (d.action === 'logout') { api('/auth/logout',{method:'POST'}).finally(() => { setUser(null);dialog.close();navigate('studio');notify('Signed out.'); }); return; }
  if (d.action === 'search') showSearch();
  if (d.action === 'presets') showPresets();
  if (d.action === 'csv') showImport();
  if (d.action === 'close') dialog.close();
  if (d.action === 'clear-csv') { current.csvPrompts=null;current.form.prompt='';render();$('#prompt').focus(); }
  if (d.action === 'clear-playlist') { clearPlaylist();render(); }
});
$('#open-search').addEventListener('click',showSearch);
$('#mobile-nav').addEventListener('click',()=>{
  const open = $('#sidebar').classList.toggle('open');
  $('#mobile-nav').setAttribute('aria-expanded',String(open));
});
dialog.addEventListener('click',event=>{if(event.target===dialog) dialog.close();});
document.addEventListener('keydown',event=>{
  if (event.key === '/' && !dialog.open && !event.target.matches('input,textarea,select,[contenteditable]')) {
    event.preventDefault();showSearch();
  }
});
document.addEventListener('input',event=>{
  const t=event.target;
  if (t.id === 'track-search') searchResults(t.value);
  if (t.id === 'playlist-name') current.playlistName=t.value;
  if (t.id === 'bpm') current.form.bpm=t.value;
  if (t.id === 'prompt') {
    current.form.prompt=t.value;
    $('#char-count').textContent=t.value.length.toLocaleString();
    $('#generate-label').textContent=`Generate ${batchCount()} tracks`;
  }
});
document.addEventListener('change',event=>{
  const t=event.target;
  if (t.id === 'csv-file') importCsv(t.files[0]);
  if (['genre','mood','duration','variants'].includes(t.id)) {
    current.form[t.id]=t.value;
    $('#generate-label').textContent=`Generate ${batchCount()} tracks`;
  }
  if (t.id === 'variation-source') { current.variation=t.value;render();$('#variation-source').focus(); }
  if (t.id === 'variation-mode') current.variantMode=t.value;
  if (t.id === 'variation-count') current.variantCount=t.value;
  if (t.id === 'playlist-order') current.playlistOrder=t.value;
  if (t.dataset.select) {
    if(t.checked) current.selection.add(t.dataset.select);
    else current.selection.delete(t.dataset.select);
    $('#selection-count').textContent=`(${current.selection.size})`;
  }
  if (['arranger-genre','arranger-bars','arranger-bpm','arranger-seed'].includes(t.id)) {
    const fieldName = {'arranger-genre':'genre','arranger-bars':'bars','arranger-bpm':'bpm','arranger-seed':'seed'}[t.id];
    current.composition = Composition.validateComposition({...(current.composition || Composition.defaultComposition()),[fieldName]:t.value});
    const meta = $('#arranger-meta');
    if (meta) meta.textContent = `${Math.round(Composition.durationOf(current.composition))}s · ${current.composition.bars * 16} steps`;
  }
});
document.addEventListener('submit',async event=>{
  if (!['batch-form','playlist-form','variation-form','auth-form'].includes(event.target.id)) return;
  event.preventDefault();
  if (event.target.id === 'auth-form') {
    const mode = event.target.dataset.mode;
    try {
      const result = await api(`/auth/${mode}`, { method:'POST', body:{ email:event.target.email.value, password:event.target.password.value } });
      setUser(result.user);dialog.close();render();notify(mode === 'register' ? 'Account created.' : 'Signed in.');
    } catch (error) { notify(error.message); }
    return;
  }
  if(event.target.id==='batch-form') generateBatch();
  if(event.target.id==='playlist-form') savePlaylist();
  if(event.target.id==='variation-form') generateVariations();
});
$('#theme-toggle').addEventListener('click',()=>applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'));
(async () => {
  try { setUser((await api('/me')).user); } catch { setUser(null); }
  applyTheme(localStorage.getItem('spottygun-theme') || 'dark');
  readRoute();
})();
