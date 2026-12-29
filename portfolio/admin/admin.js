/* Panel admin. Keamanan sebenarnya ada di Supabase (login + aturan database),
   bukan di file ini. No password is stored here. */
(function(){
'use strict';
const cfg = window.CMS_CONFIG || {}, DEF = window.CMS_DEFAULT;
const BASE = String(cfg.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const KEY = String(cfg.SUPABASE_KEY || '').trim();
const BUCKET = 'media';
const SKEY = 'cms_session:' + BASE;
const $ = s => document.querySelector(s);
const clone = o => JSON.parse(JSON.stringify(o));
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

let session = null, data = null, saved = '', loadedAt = null, tab = 'projects', editLang = 'en';
const openItems = new WeakSet();

/* ================= helper DOM ================= */
function h(tag, attrs, ...kids){
  const el = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([k, v]) => {
    if (v === false || v == null) return;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = v;
    else el.setAttribute(k, v === true ? '' : v);
  });
  kids.flat().forEach(c => { if (c != null && c !== false) el.append(c); });
  return el;
}
const btn = (label, onclick, cls = '') => h('button', { type: 'button', class: 'btn ' + cls, onclick }, label);
let toastTimer;
function toast(msg, bad){
  const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.className = 'toast', bad ? 6000 : 2800);
}

/* ================= komunikasi dengan Supabase ================= */
/* Login disimpan di perangkat ini (localStorage) kalau "Keep me signed in" dicentang,
   kalau tidak hanya selama tab terbuka (sessionStorage). Yang disimpan hanya token, bukan password. */
let persist = false;
const PREF = 'cms_admin_pref';
const readPref = () => { try { return JSON.parse(localStorage.getItem(PREF)) || {}; } catch (e) { return {}; } };
const writePref = o => { try { localStorage.setItem(PREF, JSON.stringify(Object.assign(readPref(), o))); } catch (e) {} };
function storeSession(s){
  session = s;
  try {
    localStorage.removeItem(SKEY); sessionStorage.removeItem(SKEY);
    if (s) (persist ? localStorage : sessionStorage).setItem(SKEY, JSON.stringify(s));
  } catch (e) {}
}
async function raw(path, opt = {}){
  const headers = Object.assign({ apikey: KEY }, opt.headers);
  if (opt.token) headers.Authorization = 'Bearer ' + opt.token;
  else if (KEY.startsWith('eyJ')) headers.Authorization = 'Bearer ' + KEY;
  let body = opt.body;
  if (opt.json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opt.json); }
  let r;
  try { r = await fetch(BASE + path, { method: opt.method || 'GET', headers, body, cache: 'no-store' }); }
  catch (e) { throw new Error('Could not connect to Supabase. Check your internet, the URL in config.js, or whether the project is paused.'); }
  const text = await r.text();
  let json = null; try { json = text ? JSON.parse(text) : null; } catch (e) {}
  if (!r.ok) {
    const err = new Error((json && (json.msg || json.message || json.error_description || json.error)) || 'Failed (HTTP ' + r.status + ')');
    err.status = Number(json && json.statusCode) || r.status;
    err.code = json && (json.error_code || json.code || json.error);
    throw err;
  }
  return json;
}
const toSession = j => ({ access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000 });
let refreshing = null;
function refresh(){
  if (!refreshing) refreshing = raw('/auth/v1/token?grant_type=refresh_token', { method: 'POST', json: { refresh_token: session.refresh } })
    .then(j => storeSession(toSession(j)))
    .finally(() => refreshing = null);
  return refreshing;
}
function expired(){
  storeSession(null);
  showLogin('Your session has expired. Please log in again. Unsaved changes are kept as long as this page stays open.');
  return new Error('Your session has expired.');
}
/* permintaan yang butuh login */
async function api(path, opt = {}){
  if (!session) throw expired();
  const tryRefresh = async () => {
    try { await refresh(); }
    catch (e) { if (e.status >= 400 && e.status < 500) throw expired(); throw e; }
  };
  if (Date.now() > session.exp - 60000) await tryRefresh();
  try { return await raw(path, Object.assign({}, opt, { token: session.access })); }
  catch (e) {
    if (e.status !== 401 && !/jwt expired/i.test(e.message)) throw e;
    await tryRefresh();
    return raw(path, Object.assign({}, opt, { token: session.access }));
  }
}

/* ================= login ================= */
function showLogin(msg){
  $('#app').hidden = true; $('#login').hidden = false; $('#picker').close();
  $('#loginMsg').textContent = msg || '';
  if (!BASE || !KEY) {
    $('#loginMsg').textContent = 'The panel is not connected yet. Fill in SUPABASE_URL and SUPABASE_KEY in config.js (see PANDUAN.md).';
    $('#loginForm button').disabled = true;
  }
}
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const b = $('#loginForm button'); b.disabled = true; $('#loginMsg').textContent = 'Checking…';
  const u = $('#user').value.trim().toLowerCase();
  persist = $('#keep').checked;
  writePref({ keep: persist, user: $('#remUser').checked ? $('#user').value.trim() : '' });
  const email = u.includes('@') ? u : u + '@' + cfg.USERNAME_DOMAIN;
  try {
    const j = await raw('/auth/v1/token?grant_type=password', { method: 'POST', json: { email, password: $('#pass').value } });
    storeSession(toSession(j));
    await enter();
    $('#pass').value = '';
  } catch (err) {
    storeSession(null);
    $('#loginMsg').textContent = /invalid login|invalid_grant|invalid_credentials/i.test(err.message + ' ' + err.code) ? 'Wrong username or password.' : err.message;
  } finally { b.disabled = false; }
});

async function enter(){
  const ok = await api('/rest/v1/rpc/is_cms_admin', { method: 'POST', json: {} })
    .catch(e => { if (e.status === 404) throw new Error('The database is not set up yet. Run supabase/setup.sql in Supabase.'); throw e; });
  if (ok !== true) throw new Error('This account is not registered as an admin. Run supabase/setup.sql again.');
  if (!data || !isDirty()) await loadContent();   // jangan timpa perubahan yang belum disimpan
  $('#login').hidden = true; $('#app').hidden = false;
  render();
}

/* ================= konten ================= */
/* lengkapi data lama dengan isian baru, dan jaga tipe datanya */
function merge(def, val){
  if (val === undefined || val === null) return clone(def);
  if (Array.isArray(def)) return Array.isArray(val) ? val : clone(def);
  if (isObj(def)) {
    if (!isObj(val)) return clone(def);
    const out = Object.assign({}, val);
    Object.keys(def).forEach(k => out[k] = merge(def[k], val[k]));
    return out;
  }
  return typeof val === typeof def ? val : def;
}
const fetchRow = async cols => (await api('/rest/v1/site_content?id=eq.main&select=' + cols))[0];
async function loadContent(){
  const row = await fetchRow('data,updated_at');
  data = merge(DEF, row && row.data);
  loadedAt = row ? row.updated_at : null;
  saved = JSON.stringify(data);
}
const isDirty = () => !!data && JSON.stringify(data) !== saved;
function mark(){
  const s = $('#status'), d = isDirty();
  s.textContent = d ? 'Unsaved changes' : loadedAt ? 'Saved ' + new Date(loadedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : 'Never saved';
  s.className = 'status' + (d ? ' dirty' : '');
}
let saving = false;
async function save(){
  if (saving) return;
  saving = true; $('#btnSave').disabled = true;
  try {
    const row = await fetchRow('updated_at');
    if (row && row.updated_at !== loadedAt && !confirm('The content was changed from another device or tab after this page was opened.\n\nOverwrite it with the version on this screen?')) return;
    const snapshot = JSON.stringify(data);
    const res = await api('/rest/v1/site_content?on_conflict=id', {
      method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      json: [{ id: 'main', data: JSON.parse(snapshot), updated_at: new Date().toISOString() }]
    });
    if (!res || !res[0]) throw new Error('The database did not confirm the save.');
    loadedAt = res[0].updated_at; saved = snapshot; mark();
    toast('Saved. The website is updated (reload the website to see it).');
  } catch (e) { toast('Could not save: ' + e.message, true); }
  finally { saving = false; $('#btnSave').disabled = false; }
}

/* ================= media ================= */
const publicUrl = name => BASE + '/storage/v1/object/public/' + BUCKET + '/' + encodeURIComponent(name);
const isImage = u => /\.(jpe?g|png|gif|webp|svg|avif)(\?.*)?$/i.test(u);
const IMG_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'];

async function upload(original){
  if (![...IMG_TYPES, 'application/pdf'].includes(original.type)) throw new Error('Unsupported file type: ' + original.name + ' (use JPG, PNG, GIF, WebP, SVG or PDF).');
  const file = original; /* diunggah apa adanya, tanpa kompresi */
  if (file.size > 20 * 1024 * 1024) throw new Error(original.name + ' is larger than 20 MB.');
  const ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'application/pdf': 'pdf' })[file.type];
  const stem = file.name.replace(/\.\w+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'file';
  const name = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6) + '-' + stem + '.' + ext;
  await api('/storage/v1/object/' + BUCKET + '/' + name, { method: 'POST', body: file, headers: { 'Content-Type': file.type, 'cache-control': 'max-age=31536000' } });
  return publicUrl(name);
}
async function listMedia(offset = 0){
  const list = await api('/storage/v1/object/list/' + BUCKET, { method: 'POST', json: { prefix: '', limit: 60, offset, sortBy: { column: 'created_at', order: 'desc' } } });
  return { items: list.filter(f => f.id), more: list.length === 60 };
}
function chooseFile(accept, multiple){
  return new Promise(resolve => {
    const i = h('input', { type: 'file', accept, multiple, hidden: true });
    i.addEventListener('change', () => { resolve([...i.files]); i.remove(); });
    i.addEventListener('cancel', () => { resolve([]); i.remove(); });
    document.body.append(i); i.click();
  });
}
function mediaCard(f, actions){
  const url = publicUrl(f.name), kb = f.metadata && f.metadata.size ? Math.max(1, Math.round(f.metadata.size / 1024)) + ' KB' : '';
  return h('div', { class: 'media' },
    h('div', { class: 'pv' }, isImage(f.name) ? h('img', { src: url, alt: '', loading: 'lazy' }) : 'PDF'),
    h('div', { class: 'nm', title: f.name }, f.name.replace(/^[a-z0-9]+-[a-z0-9]{1,4}-/, '')),
    h('div', { class: 'hint' }, kb),
    actions(url, f));
}
function mediaGrid(box, filter, actions){
  const grid = h('div', { class: 'grid' }), msg = h('p', { class: 'muted' }, 'Loading…'), more = btn('Load more', () => load());
  let offset = 0; more.hidden = true;
  async function load(){
    more.disabled = true;
    try {
      const r = await listMedia(offset); offset += 60;
      r.items.filter(f => filter(f.name)).forEach(f => grid.append(mediaCard(f, actions)));
      more.hidden = !r.more;
      msg.textContent = grid.children.length ? '' : 'No files have been uploaded through the panel yet.';
    } catch (e) { msg.textContent = 'Could not load media: ' + e.message; }
    more.disabled = false;
  }
  box.replaceChildren(msg, grid, h('div', { class: 'acts' }, more));
  load();
}
function pick(filter){
  return new Promise(resolve => {
    const dlg = $('#picker'); let result = null;
    mediaGrid($('#pickerBody'), filter, url => btn('Use this', () => { result = url; dlg.close(); }, 'primary'));
    dlg.addEventListener('close', () => resolve(result), { once: true });
    dlg.showModal();
  });
}
$('#pickerClose').onclick = () => $('#picker').close();

/* kosongkan semua pemakaian sebuah file di konten */
function forEachString(o, fn){
  Object.keys(o).forEach(k => { if (typeof o[k] === 'string') fn(o, k); else if (o[k] && typeof o[k] === 'object') forEachString(o[k], fn); });
}
async function deleteMedia(url, f, card){
  let used = 0; forEachString(data, (o, k) => { if (o[k] === url) used++; });
  const live = saved.includes(url);
  let q = 'Delete this file permanently?';
  if (used || live) q = 'This file is used on the website. If you delete it, the image will disappear. After deleting, click "Save & publish".\n\nDelete anyway?';
  if (!confirm(q)) return;
  try {
    const res = await api('/storage/v1/object/' + BUCKET, { method: 'DELETE', json: { prefixes: [f.name] } });
    if (Array.isArray(res) && !res.length) throw new Error('The file was not deleted (check account permissions).');
    forEachString(data, (o, k) => { if (o[k] === url) o[k] = ''; });
    card.remove(); mark(); toast('File deleted.');
  } catch (e) { toast('Could not delete: ' + e.message, true); }
}

/* ================= struktur formulir ================= */
const f = (key, label, type = 'text', extra = {}) => Object.assign({ key, label, type }, extra);
const STAR = 'Wrap a word in *asterisks* to give it the accent color.';
const LINK = [f('label', 'Text'), f('url', 'Link (URL)', 'url')];
const journeyItem = [
  f('period', 'Period', 'text', { hint: 'Example: Jan 2026 – Present' }), f('role', 'Role / major'), f('org', 'Organization / campus', 'text', { notr: true }),
  f('logo', 'Logo', 'image'), f('points', 'Bullet points (optional)', 'lines', { hint: 'One point per line.' }),
  f('ph', 'Mark as placeholder (dashed frame)', 'bool')
];
const BLOCK_TYPES = [['text', 'Text (heading + paragraphs)'], ['full', '1 full-width photo'], ['two', '2 photos side by side'], ['three', '3 photos side by side'], ['big-left', 'Big photo on the left + small on the right'], ['big-right', 'Small photo on the left + big on the right']];
const caseFields = [
  f('slug', 'Page address', 'text', { hint: 'Example: bubble → /work/bubble. Empty = generated from the title.', notr: true }),
  f('case.enabled', 'Enable case study page (Project page only; Home and Journey keep the pop-up)', 'bool'),
  f('case.hero', 'Main image at the top (empty = cover photo)', 'image'),
  f('case.intro', 'Short intro under the title', 'textarea', { hint: 'Separate paragraphs with one blank line.' }),
  f('case.testimonial.quote', 'Testimonial: quote (leave empty to hide the testimonial)', 'textarea'),
  f('case.testimonial.name', 'Testimonial: name', 'text', { notr: true }),
  f('case.testimonial.title', 'Testimonial: job title / company'),
  f('case.testimonial.photo', 'Testimonial: photo', 'image', { hint: 'Optional. If empty, a person icon is shown.' }),
  f('case.blocks', 'Page content: text and photos, from top to bottom', 'sublist', { add: 'Add block', itemLabel: 'Block',
    itemTitle: it => (BLOCK_TYPES.find(b => b[0] === it.type) || [0, 'Block'])[1] + (it.heading ? ' · ' + it.heading : ''),
    make: () => ({ type: 'full', heading: '', body: [], img1: '', img2: '', img3: '' }),
    hint: 'The text and details layout is the same for every project. You arrange the photos freely, block by block.',
    fields: [f('type', 'Block type', 'select', { options: BLOCK_TYPES }), f('heading', 'Heading (text blocks only)'), f('body', 'Paragraphs (text blocks only)', 'paragraphs'),
      f('img1', 'Photo 1', 'image'), f('img2', 'Photo 2 (2- or 3-photo block)', 'image'), f('img3', 'Photo 3 (3-photo block)', 'image')] }),
  f('case.info', 'Details at the bottom (e.g. The work, Design notes, Client, Scope)', 'sublist', { add: 'Add detail', itemLabel: 'Detail',
    itemTitle: it => it.label || 'Detail', make: () => ({ label: '', text: '' }),
    fields: [f('label', 'Small label (e.g. Scope)'), f('text', 'Content', 'textarea')] })
];
const newJourney = () => ({ period: '', role: 'New entry', org: '', logo: '', points: [], ph: false });

const TABS = [
  { id: 'projects', label: 'Project', groups: [
    { title: 'Portfolio projects', list: 'projects', add: 'Add project', top: true, titleKey: 'title', thumb: 'cover',
      hint: 'The order here is the order on the website.',
      make: () => ({ title: 'New project', tags: 'Branding, Logo Design', cover: '', gif: '', link: '', desc: '', showProject: true, showHome: false, showJourney: false, slug: '', case: { enabled: false, hero: '', intro: '', testimonial: { quote: '', name: '', title: '', photo: '' }, blocks: [], info: [] } }),
      fields: [f('title', 'Title', 'text', { notr: true }), f('tags', 'Category', 'text', { hint: 'Separate with commas. Used for the filter buttons.', notr: true }),
        f('cover', 'Cover photo', 'image'), f('gif', 'GIF on hover (optional)', 'image'),
        f('link', 'Detail link (Behance, etc.)', 'url'), f('desc', 'Description in the pop-up', 'textarea'),
        f('showProject', 'Show on the Project page', 'bool'), f('showHome', 'Show in the Home slider', 'bool'), f('showJourney', 'Show on the Journey page', 'bool'), ...caseFields] },
    { title: 'Project page texts', fields: [f('projectPage.label', 'Small label'), f('projectPage.title', 'Big title', 'text', { hint: STAR }), f('projectPage.intro', 'Intro', 'textarea'),
      f('projectPage.more.label', 'Behance button text'), f('projectPage.more.url', 'Behance button link', 'url'), f('projectPage.startLabel', 'Contact button text'), f('projectPage.buttonLabel', 'Button text in the pop-up')] }
  ] },
  { id: 'journey', label: 'Journey', groups: [
    { title: 'Work experience', list: 'journey.experience', add: 'Add experience', top: true, titleKey: 'role', subKey: 'org', thumb: 'logo', make: newJourney, fields: journeyItem },
    { title: 'Education & training', list: 'journey.education', add: 'Add education', top: true, titleKey: 'role', subKey: 'org', thumb: 'logo', make: newJourney, fields: journeyItem },
    { title: 'Profile, skills and CV', fields: [f('journey.profile', 'Profile', 'paragraphs'), f('journey.skills', 'Tools & Skills', 'lines', { notr: true }), f('journey.expertise', 'Expertise', 'lines'),
      f('journey.cv', 'CV file (PDF)', 'file'), f('journey.cvLabel', 'Download button text')] },
    { title: 'Contacts on the Journey page', list: 'journey.contacts', add: 'Add contact', titleKey: 'label', make: () => ({ label: 'New contact', url: '' }), fields: LINK },
    { title: 'Page titles', fields: [f('journey.label', 'Small label'), f('journey.title', 'Big name', 'text', { hint: STAR, notr: true }), f('journey.role', 'Line under the name'), f('journey.hireLabel', 'Hire button text'),
      f('journey.expTitle', 'Experience section title', 'text', { hint: STAR }), f('journey.eduTitle', 'Education section title'), f('journey.projectsTitle', 'Projects section title')] }
  ] },
  { id: 'home', label: 'Home', groups: [
    { title: 'Hero section', fields: [f('home.eyebrow', 'Small text above the name'), f('home.name1', 'Name line 1', 'text', { notr: true }), f('home.name2', 'Name line 2', 'text', { hint: STAR, notr: true }), f('home.intro', 'Introduction', 'textarea'),
      f('home.badge', 'Rotating circle text', 'text', { hint: 'Keep it short.' }), f('home.btn1.label', 'Button 1 text'), f('home.btn1.url', 'Button 1 link', 'url'), f('home.btn2Label', 'Journey button text')] },
    { title: 'About me', fields: [f('home.aboutTitle', 'Title', 'text', { hint: STAR }), f('home.photo', 'Your photo', 'image'), f('home.photoTag', 'Label on the photo', 'text', { notr: true }),
      f('home.lead', 'Lead sentence', 'textarea', { hint: 'Wrap text in **double asterisks** for bold.' }), f('home.paragraphs', 'Paragraphs', 'paragraphs'),
      f('home.skills', 'Skills (small boxes)', 'lines', { notr: true }), f('home.skillsMore', 'Last box ("and more")'), f('home.aboutBtn', 'Button text')] },
    { title: 'Statistics', list: 'home.stats', add: 'Add number', titleKey: 'label', make: () => ({ number: '1', suffix: '+', label: 'Label' }), fields: [f('number', 'Number', 'text', { notr: true }), f('suffix', 'Suffix (e.g. +)', 'text', { notr: true }), f('label', 'Caption')] },
    { title: 'Scrolling text', fields: [f('home.marquee', 'Words', 'lines', { notr: true }), f('home.separatorLogo', 'Separator logo (optional)', 'image', { hint: 'If empty, assets/logo is used.' })] },
    { title: 'Services (What I do)', list: 'home.services', add: 'Add service', titleKey: 'title', make: () => ({ title: 'New service', desc: '' }), fields: [f('title', 'Service name'), f('desc', 'Description', 'textarea')] },
    { title: 'Client logos (Trusted by)', notr: true, list: 'home.clients', add: 'Add client', titleKey: 'name', thumb: 'logo', make: () => ({ name: 'New client', logo: '' }), fields: [f('name', 'Name'), f('logo', 'Logo', 'image', { hint: 'Best as PNG/SVG with a transparent background.' })] },
    { title: 'Other section titles', fields: [f('home.servicesTitle', 'Services title', 'text', { hint: STAR }), f('home.worksTitle', 'Works title'), f('home.worksMore.label', 'Button text under the slider'), f('home.worksMore.url', 'Its link', 'url'), f('home.clientsTitle', 'Clients title'), f('home.clientsNote', 'Clients note')] }
  ] },
  { id: 'site', label: 'Contact & Footer', groups: [
    { title: 'General', fields: [f('site.email', 'Email', 'text', { notr: true }), f('site.ccEmail', 'CC email (every email sent from the website is copied here)', 'text', { notr: true }), f('site.footerWord', 'Big word in the footer'), f('site.copyright', 'Copyright text'), f('site.logo', 'Logo in the top-left corner', 'image')] },
    { title: 'Social media links (footer)', notr: true, list: 'site.socials', add: 'Add link', titleKey: 'label', make: () => ({ label: 'New link', url: 'https://' }), fields: LINK }
  ] },
  { id: 'bio', label: 'Bio Link', groups: [
    { title: 'Link-in-bio page (/bio)', hint: 'This page is not in the menu. Share its address: your-domain/bio', fields: [
      f('bio.photo', 'Top photo', 'image', { hint: 'Portrait or half-body photo works best.' }), f('bio.name', 'Name', 'text', { notr: true }), f('bio.role', 'Line under the name'),
      f('bio.tagline', 'Short description (optional)', 'textarea'), f('bio.back', 'Text of the link back to the portfolio (empty = hide)')] },
    { title: 'Social icons', notr: true, list: 'bio.socials', add: 'Add icon', titleKey: 'label', make: () => ({ label: 'New link', url: 'https://' }), fields: LINK,
      hint: 'The icon is chosen automatically from the address (Instagram, Behance, LinkedIn, WhatsApp, TikTok, YouTube, X, Facebook, GitHub, email).' },
    { title: 'Featured card (big card)', hint: 'Leave the link or the title empty to hide it.', fields: [f('bio.featured.label', 'Small heading'), f('bio.featured.title', 'Title'), f('bio.featured.image', 'Image', 'image'), f('bio.featured.button', 'Button text'), f('bio.featured.url', 'Link (URL)', 'url')] },
    { title: 'Link buttons', list: 'bio.links', add: 'Add button', titleKey: 'label', subKey: 'desc', thumb: 'image', make: () => ({ label: 'New link', desc: '', url: 'https://', image: '' }),
      hint: 'Drag the ⋮⋮ handle to reorder. Use https://… for websites, mailto:you@email.com for email, or /journey for pages on this website.',
      fields: [f('label', 'Button text'), f('desc', 'Small text under it (optional)'), f('url', 'Link (URL)', 'url'), f('image', 'Small picture (optional, empty = automatic icon)', 'image')] },
    { title: 'Section title', fields: [f('bio.linksTitle', 'Title above the link buttons (empty = hide)')] },
    { title: 'Mailing list', hint: 'Emails are collected in the Subscribers tab.', fields: [f('bio.mail.enabled', 'Show the mailing list box', 'bool'), f('bio.mail.title', 'Title'), f('bio.mail.text', 'Text', 'textarea'),
      f('bio.mail.placeholder', 'Placeholder in the email box', 'text', { notr: true }), f('bio.mail.button', 'Button text'), f('bio.mail.success', 'Message after subscribing')] }
  ] },
  { id: 'seo', label: 'SEO', groups: [
    { title: 'General SEO settings', fields: [
      f('seo.siteUrl', 'Website address', 'url', { hint: 'Main address without a trailing slash, e.g. https://www.yourname.com', notr: true }),
      f('seo.siteName', 'Site name / your name', 'text', { notr: true }), f('seo.author', 'Author', 'text', { notr: true }),
      f('seo.keywords', 'Keywords', 'textarea', { hint: 'Separate with commas. The effect is small, but it does no harm.' }),
      f('seo.ogImage', 'Preview image when the link is shared', 'image', { hint: 'Ideal size 1200×630 px.' }),
      f('seo.verification', 'Google Search Console verification code (optional)', 'text', { hint: 'Paste the content="…" part of the verification meta tag.', notr: true }),
      f('seo.defaultLang', 'Default visitor language', 'select', { options: [['en', 'English'], ['id', 'Indonesian']], hint: 'Visitors can still switch language with the ID/EN button.', notr: true }),
      f('seo.noindex', 'Hide from Google (noindex)', 'bool')] },
    { title: 'Home page', seoPage: 'home', fields: [f('seo.home.title', 'Title on Google', 'text', { max: 60 }), f('seo.home.description', 'Description on Google', 'textarea', { max: 160 })] },
    { title: 'Project page', seoPage: 'project', fields: [f('seo.project.title', 'Title on Google', 'text', { max: 60 }), f('seo.project.description', 'Description on Google', 'textarea', { max: 160 })] },
    { title: 'Journey page', seoPage: 'journey', fields: [f('seo.journey.title', 'Title on Google', 'text', { max: 60 }), f('seo.journey.description', 'Description on Google', 'textarea', { max: 160 })] },
    { title: 'Bio Link page (/bio)', seoPage: 'bio', fields: [f('seo.bio.title', 'Title on Google', 'text', { max: 60 }), f('seo.bio.description', 'Description on Google', 'textarea', { max: 160 })] },
    { title: 'Data for Google (person profile)', fields: [f('seo.jobTitle', 'Job title'), f('seo.city', 'City', 'text', { notr: true }), f('seo.country', 'Country code', 'text', { hint: 'Two letters, e.g. ID.', notr: true })] }
  ] },
  { id: 'subs', label: 'Subscribers', render: renderSubs },
  { id: 'ui', label: 'Fixed texts', render: renderUi },
  { id: 'media', label: 'Media', render: renderMedia },
  { id: 'settings', label: 'Settings', render: renderSettings }
];

const getAt = (o, path) => path.split('.').reduce((a, k) => a[k], o);
/* baca tanpa error bila jalurnya belum ada; tulis sambil membuat jalurnya (dipakai untuk terjemahan) */
const readAt = (o, path) => path.split('.').reduce((a, k) => a == null ? a : a[k], o);
function writeAt(o, path, v){
  const parts = path.split('.'), last = parts.pop();
  const t = parts.reduce((a, k, i) => {
    if (a[k] == null || typeof a[k] !== 'object') a[k] = /^\d+$/.test(parts[i + 1] !== undefined ? parts[i + 1] : last) ? [] : {};
    return a[k];
  }, o);
  t[last] = v;
}
function ref(obj, path){
  const parts = path.split('.'), last = parts.pop();
  return [parts.reduce((a, k) => a[k], obj), last];
}
/* alamat gambar untuk pratinjau di panel */
const abs = u => !u ? '' : /^(https?:|data:|blob:|\/)/i.test(u) ? u : '/' + u;
function previewImg(url, cls){
  const img = h('img', { alt: '', class: cls });
  const list = !url ? [] : /\.(svg|png|jpe?g|gif|webp|avif)(\?.*)?$/i.test(url) ? [abs(url)] : [abs(url) + '.svg', abs(url) + '.png'];
  let k = 0;
  img.addEventListener('error', () => { k++; if (k < list.length) img.src = list[k]; else if (cls) img.removeAttribute('src'); else img.replaceWith('Image not found'); });
  if (list.length) img.src = list[0];
  return img;
}

function field(def, obj, onChange, base){
  const cur = () => readAt(obj, def.key);
  const ph = base ? readAt(base, def.key) : null;   // teks Inggris, jadi petunjuk di mode terjemahan
  const set = v => { writeAt(obj, def.key, v); mark(); onChange && onChange(def.key); };
  const hint = def.hint && h('span', { class: 'hint' }, def.hint);

  if (def.type === 'sublist') {
    const rd = () => cur() || [];
    const arr = () => { let a = cur(); if (!Array.isArray(a)) { a = []; writeAt(obj, def.key, a); } return a; };
    const box = h('div', { class: 'sublist' });
    const act = (txt, name, fn, cls) => h('button', { type: 'button', class: 'btn icon ' + (cls || ''), title: name, 'aria-label': name, onclick: fn }, txt);
    const draw = () => box.replaceChildren(...rd().map((it, i) => h('div', { class: 'subitem' },
      h('div', { class: 'acts' }, h('strong', {}, (i + 1) + '. ' + def.itemTitle(it)),
        act('↑', 'Move up', () => { const a = arr(), j = i - 1; if (j < 0) return; [a[i], a[j]] = [a[j], a[i]]; if (def.abs) mirror(def.abs, 'swap', i, j); mark(); draw(); }),
        act('↓', 'Move down', () => { const a = arr(), j = i + 1; if (j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; if (def.abs) mirror(def.abs, 'swap', i, j); mark(); draw(); }),
        act('Delete', 'Delete', () => { if (!confirm('Delete ' + def.itemLabel.toLowerCase() + '?')) return; arr().splice(i, 1); if (def.abs) mirror(def.abs, 'del', i); mark(); draw(); }, 'danger')),
      ...def.fields.map(d => field(d, it, () => { mark(); })))));
    draw();
    return h('div', { class: 'field' }, h('span', { class: 'lbl' }, def.label), hint, box, btn('+ ' + def.add, () => { arr().push(def.make()); mark(); draw(); }, 'primary'));
  }

  if (def.type === 'bool')
    return h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!cur(), onchange: e => set(e.target.checked) }), def.label);

  if (def.type === 'image' || def.type === 'file') {
    const isImg = def.type === 'image';
    const thumb = h('div', { class: 'thumb' });
    const input = h('input', { value: cur() || '', placeholder: 'No file yet', 'aria-label': def.label + ' (file address)', oninput: e => { set(e.target.value.trim()); draw(); } });
    const draw = () => thumb.replaceChildren(!cur() ? 'Empty' : isImg ? previewImg(cur()) : h('a', { href: abs(cur()), target: '_blank' }, 'Open file'));
    const put = v => { input.value = v; set(v); draw(); };
    const up = btn('Upload new', async () => {
      const [file] = await chooseFile(isImg ? IMG_TYPES.join(',') : 'application/pdf');
      if (!file) return;
      up.disabled = true; up.textContent = 'Uploading…';
      try {
        if (!isImg && file.type !== 'application/pdf') throw new Error('Choose a PDF file.');
        put(await upload(file)); toast('Uploaded. Do not forget to click "Save & publish".');
      } catch (e) { toast(e.message, true); }
      up.disabled = false; up.textContent = 'Upload new';
    }, 'primary');
    draw();
    return h('div', { class: 'field' }, h('span', { class: 'lbl' }, def.label), hint,
      h('div', { class: 'img-row' }, thumb, h('div', { class: 'img-ctl' }, input, h('div', { class: 'acts' }, up,
        btn('Choose from Media', async () => { const u = await pick(n => isImg ? isImage(n) : /\.pdf$/i.test(n)); if (u) put(u); }),
        btn('Clear', () => put(''), 'danger')))));
  }

  let control, auto = def.hint;
  if (def.type === 'select') {
    control = h('select', { onchange: e => set(e.target.value) }, def.options.map(([v, l]) => h('option', { value: v, selected: (cur() || def.options[0][0]) === v }, l)));
  }
  else if (def.type === 'textarea') control = h('textarea', { value: cur() || '', placeholder: ph || null, oninput: e => set(e.target.value) });
  else if (def.type === 'lines' || def.type === 'paragraphs') {
    const para = def.type === 'paragraphs', sep = para ? /\n\s*\n/ : /\n/;
    auto = def.hint || (para ? 'Separate paragraphs with one blank line.' : 'One item per line.');
    const phl = Array.isArray(ph) ? ph.join(para ? '\n\n' : '\n') : null;
    control = h('textarea', { value: (cur() || []).join(para ? '\n\n' : '\n'), placeholder: phl, rows: para ? 8 : Math.min(14, (Array.isArray(ph) ? ph : cur() || []).length + 2),
      oninput: e => set(e.target.value.split(sep).map(s => s.trim()).filter(Boolean)) });
  }
  else control = h('input', { value: cur() || '', type: 'text', placeholder: ph || null, inputmode: def.type === 'url' ? 'url' : null, oninput: e => set(e.target.value) });
  let count = null;
  if (def.max) {
    count = h('span', { class: 'hint count' });
    const upd = () => { const n = String(cur() || '').length; count.textContent = n + ' / ' + def.max + ' characters' + (n > def.max ? ' (too long, may be cut off on Google)' : ''); count.style.color = n > def.max ? '#c0392b' : ''; };
    control.addEventListener('input', upd); upd();
  }
  return h('label', { class: 'field' }, h('span', { class: 'lbl' }, def.label), auto && h('span', { class: 'hint' }, auto), control, count);
}

/* terjemahan daftar ikut bergeser saat item English ditambah, dihapus, atau ditukar, supaya tetap cocok */
function mirror(list, op, i, j){
  const a = readAt(data.id, list);
  if (!Array.isArray(a)) return;
  const pad = n => { while (a.length < n) a.push(null); };
  if (op === 'swap') { pad(Math.max(i, j) + 1); [a[i], a[j]] = [a[j], a[i]]; }
  else if (op === 'move') { pad(Math.max(i, j) + 1); a.splice(j, 0, a.splice(i, 1)[0]); }
  else if (op === 'del') { if (i < a.length) a.splice(i, 1); }
  else if (op === 'add') { if (i === 0) a.unshift(null); else if (i < a.length) a.splice(i, 0, null); }
}
function listGroup(g){
  const box = h('div', { class: 'list' });
  const arr = () => getAt(data, g.list);
  const redraw = () => { box.replaceChildren(...arr().map(row)); mark(); };
  function move(i, d){ const a = arr(), j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; mirror(g.list, 'swap', i, j); redraw(); }
  function moveTo(i, j){ const a = arr(); if (i === j || j < 0 || j >= a.length) return; a.splice(j, 0, a.splice(i, 1)[0]); mirror(g.list, 'move', i, j); redraw(); }
  /* drag-and-drop: tarik pegangan ⋮⋮ (mouse, sentuh, pena) */
  function startDrag(e, i){
    if (e.button > 0) return; e.preventDefault();
    const rows = [...box.children], src = rows[i]; let to = i, moved = false;
    const mark2 = t => { rows.forEach((r, k) => r.classList.toggle('drop-before', k === t && t <= i && t !== i)); rows.forEach((r, k) => r.classList.toggle('drop-after', k === t && t > i)); };
    const mv = ev => {
      moved = true; src.classList.add('dragging'); document.body.classList.add('dnd');
      const y = ev.clientY; let t = rows.length - 1;
      for (let k = 0; k < rows.length; k++) { const r = rows[k].getBoundingClientRect(); if (y < r.top + r.height / 2) { t = k; break; } }
      to = t; mark2(t);
      const bt = box.getBoundingClientRect(); if (ev.clientY < 70) scrollBy(0, -14); else if (ev.clientY > innerHeight - 70) scrollBy(0, 14);
    };
    const up = () => {
      removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      document.body.classList.remove('dnd'); rows.forEach(r => r.classList.remove('dragging', 'drop-before', 'drop-after'));
      if (moved) moveTo(i, to);
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  function row(item, i){
    const grip = h('span', { class: 'grip', title: 'Drag to reorder', 'aria-hidden': 'true', onpointerdown: e => startDrag(e, i), onclick: e => e.preventDefault() }, '⋮⋮');
    const title = h('span', { class: 'item-title' }), pic = h('span', {});
    const label = () => {
      title.textContent = (item[g.titleKey] || '(untitled)') + (g.subKey && item[g.subKey] ? ' · ' + item[g.subKey] : '');
      if (g.thumb) pic.replaceChildren(previewImg(item[g.thumb], 'mini'));
    };
    label();
    const act = (txt, name, fn, cls) => h('button', { type: 'button', class: 'btn icon ' + (cls || ''), title: name, 'aria-label': name, onclick: e => { e.preventDefault(); fn(); } }, txt);
    const body = h('div', { class: 'item-body' });
    const fill = () => { if (!body.children.length) body.append(...g.fields.map(d => field(d.type === 'sublist' ? Object.assign({}, d, { abs: g.list + '.' + i + '.' + d.key }) : d, item, key => { if (key === g.titleKey || key === g.subKey || key === g.thumb) label(); }))); };
    const el = h('details', { class: 'item', open: openItems.has(item), ontoggle: () => { if (el.open) { openItems.add(item); fill(); } else openItems.delete(item); } },
      h('summary', {}, grip, g.thumb && pic, title,
        act('↑', 'Move up', () => move(i, -1)), act('↓', 'Move down', () => move(i, 1)),
        act('Delete', 'Delete', () => { if (confirm('Delete "' + (item[g.titleKey] || 'this item') + '"?')) { arr().splice(i, 1); mirror(g.list, 'del', i); redraw(); } }, 'danger')),
      body);
    if (openItems.has(item)) fill();
    return el;
  }
  box.replaceChildren(...arr().map(row));
  const add = btn('+ ' + g.add, () => {
    const item = g.make(); openItems.add(item);
    if (g.top) { arr().unshift(item); mirror(g.list, 'add', 0); } else arr().push(item);
    redraw();
    box.children[g.top ? 0 : box.children.length - 1].scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 'primary');
  return h('section', { class: 'card' }, h('h2', {}, g.title), g.hint && h('p', { class: 'hint' }, g.hint), add, box);
}

/* ================= tab Media & Pengaturan ================= */
/* ================= daftar email mailing list ================= */
function renderSubs(main){
  const box = h('div', {}), card = h('section', { class: 'card' }, h('h2', {}, 'Mailing list subscribers'), box);
  let rows = [];
  const csv = () => 'email,language,date\n' + rows.map(r => [r.email, r.lang || '', r.created_at || ''].join(',')).join('\n');
  const draw = () => {
    if (!rows.length) { box.replaceChildren(h('p', { class: 'hint' }, 'No subscribers yet. Emails from the box on /bio appear here.')); return; }
    box.replaceChildren(
      h('p', {}, h('strong', {}, rows.length + ' subscriber' + (rows.length > 1 ? 's' : ''))),
      h('div', { class: 'acts' },
        btn('Copy all emails', () => navigator.clipboard.writeText(rows.map(r => r.email).join(', ')).then(() => toast('Emails copied.')).catch(() => prompt('Copy:', rows.map(r => r.email).join(', ')))),
        btn('Download CSV', () => { const a = h('a', { href: URL.createObjectURL(new Blob([csv()], { type: 'text/csv' })), download: 'subscribers.csv' }); document.body.append(a); a.click(); a.remove(); })),
      h('div', { class: 'list' }, ...rows.map(r => h('div', { class: 'item' }, h('div', { class: 'acts', style: 'padding:10px 14px;align-items:center' },
        h('span', { class: 'item-title' }, r.email), h('span', { class: 'hint' }, (r.lang || '').toUpperCase() + ' · ' + String(r.created_at || '').slice(0, 10)),
        btn('Delete', async () => { if (!confirm('Delete ' + r.email + '?')) return; try { await api('/rest/v1/subscribers?id=eq.' + r.id, { method: 'DELETE' }); rows = rows.filter(x => x !== r); draw(); } catch (e) { toast('Failed: ' + e.message, true); } }, 'danger'))))));
  };
  main.append(card);
  box.append(h('p', { class: 'hint' }, 'Loading…'));
  api('/rest/v1/subscribers?select=id,email,lang,created_at&order=created_at.desc&limit=5000').then(r => { rows = r || []; draw(); })
    .catch(e => box.replaceChildren(h('p', { class: 'hint' }, e.status === 404 || /relation|schema cache/i.test(e.message)
      ? 'The subscribers table is not set up yet. Open Supabase → SQL Editor and run the file supabase/mailing-list.sql from the project, then reload this tab.'
      : 'Could not load: ' + e.message)));
}

function renderMedia(main){
  const grid = h('div', {});
  const show = () => mediaGrid(grid, () => true, (url, file) => h('div', { class: 'acts' },
    btn('Copy link', () => navigator.clipboard.writeText(url).then(() => toast('Link copied.')).catch(() => prompt('Copy this link:', url))),
    btn('Delete', e => deleteMedia(url, file, e.target.closest('.media')), 'danger')));
  async function send(files){
    if (!files.length) return;
    let ok = 0;
    for (const file of files) {
      toast('Uploading ' + file.name + '…');
      try { await upload(file); ok++; } catch (e) { toast(e.message, true); await new Promise(r => setTimeout(r, 1500)); }
    }
    if (ok) toast(ok + ' file(s) uploaded.');
    show();
  }
  const drop = h('div', { class: 'drop' }, h('strong', {}, 'Drag photos here'),
    h('span', { class: 'hint' }, 'JPG, PNG, GIF, WebP, SVG or PDF. Max 20 MB. Files are uploaded at original size and quality.'),
    btn('Choose file', async () => send(await chooseFile([...IMG_TYPES, 'application/pdf'].join(','), true)), 'primary'));
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); send([...e.dataTransfer.files]); });
  main.append(h('section', { class: 'card' }, h('h2', {}, 'Media'), drop,
    h('p', { class: 'hint' }, 'This list only shows files uploaded through the panel. Older images in the assets/ folder do not appear here.'), grid));
  show();
}

function renderUi(main){
  const rows = Object.keys(data.ui.en).map(k => h('div', { class: 'field' }, h('span', { class: 'lbl' }, k),
    h('div', { class: 'acts' },
      h('input', { value: data.ui.en[k] || '', 'aria-label': k + ' English', placeholder: 'English', oninput: e => { data.ui.en[k] = e.target.value; mark(); } }),
      h('input', { value: (data.ui.id || {})[k] || '', 'aria-label': k + ' Indonesia', placeholder: 'Indonesian', oninput: e => { data.ui.id = data.ui.id || {}; data.ui.id[k] = e.target.value; mark(); } }))));
  main.append(h('section', { class: 'card fields' }, h('h2', {}, 'Fixed texts on the website'),
    h('p', { class: 'hint' }, 'Menu words, buttons, accessibility labels and the 404 page. Left column English, right column Indonesian. If the Indonesian one is empty, English is used. You may use <em> and <br> tags.'), rows));
}

function renderSettings(main){
  const p1 = h('input', { type: 'password', autocomplete: 'new-password' }), p2 = h('input', { type: 'password', autocomplete: 'new-password' });
  const change = btn('Change password', async () => {
    if (p1.value.length < 8) return toast('The password must be at least 8 characters.', true);
    if (p1.value !== p2.value) return toast('The two passwords do not match.', true);
    try { await api('/auth/v1/user', { method: 'PUT', json: { password: p1.value } }); p1.value = p2.value = ''; toast('Password changed.'); }
    catch (e) { toast('Failed: ' + e.message, true); }
  }, 'primary');

  const download = btn('Download backup', () => {
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })), download: 'cadangan-website-' + new Date().toISOString().slice(0, 10) + '.json' });
    document.body.append(a); a.click(); a.remove();
  });
  const restore = btn('Restore from backup', async () => {
    const [file] = await chooseFile('.json,application/json');
    if (!file) return;
    try {
      const j = JSON.parse(await file.text());
      if (!isObj(j) || !isObj(j.home) || !isObj(j.journey) || !Array.isArray(j.projects)) throw new Error('This is not a backup file of this website.');
      if (!confirm('Replace everything in the panel with the backup?')) return;
      data = merge(DEF, j); mark(); toast('Backup loaded. Click "Save & publish" to apply it.');
    } catch (e) { toast('Could not load: ' + e.message, true); }
  });
  const reset = btn('Reset to defaults', () => {
    if (!confirm('All texts and lists go back to the website defaults. Continue?')) return;
    data = clone(DEF); mark(); toast('Defaults loaded. Click "Save & publish" to apply them.');
  }, 'danger');

  main.append(
    h('section', { class: 'card fields' }, h('h2', {}, 'This device'),
      h('p', { class: 'muted' }, persist ? 'You stay signed in on this device. Only a login token is stored, never your password.' : 'You are signed in for this tab only. You will be asked to log in again after closing it.'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: persist, onchange: e => { persist = e.target.checked; writePref({ keep: persist }); storeSession(session); toast(persist ? 'This device will stay signed in.' : 'This device will not stay signed in.'); } }), 'Keep me signed in on this device'),
      h('div', {}, btn('Sign out everywhere else', async () => { try { await api('/auth/v1/logout?scope=others', { method: 'POST' }); toast('Other devices were signed out.'); } catch (e) { toast('Failed: ' + e.message, true); } }))),
    h('section', { class: 'card fields' }, h('h2', {}, 'Change password'), h('label', {}, 'New password', p1), h('label', {}, 'Repeat new password', p2), h('div', {}, change)),
    h('section', { class: 'card fields' }, h('h2', {}, 'Backup'), h('p', { class: 'muted' }, 'Download a backup before making big changes. A backup contains texts and image addresses, not the image files themselves.'), h('div', { class: 'acts' }, download, restore, reset)));
}

/* ================= terjemahan (mode Indonesia) ================= */
const TRANS = ['text', 'textarea', 'lines', 'paragraphs'];
const transFields = fields => fields.filter(d => TRANS.includes(d.type) && !d.notr);
const trDef = (d, prefix) => Object.assign({}, d, { key: (prefix ? prefix + '.' : '') + d.key });
function idGroup(g){
  const fields = transFields(g.fields), subs = g.fields.filter(d => d.type === 'sublist');
  if (g.notr || (!fields.length && !subs.length)) return null;
  const root = data.id;
  if (!g.list)
    return h('section', { class: 'card fields' }, h('h2', {}, g.title), fields.map(d => field(trDef(d), root, null, data)));
  const box = h('div', { class: 'list' });
  getAt(data, g.list).forEach((item, i) => {
    const title = (item[g.titleKey] || '(untitled)') + (g.subKey && item[g.subKey] ? ' · ' + item[g.subKey] : '');
    const body = h('div', { class: 'item-body' });
    const fill = () => {
      body.append(...fields.map(d => field(trDef(d, g.list + '.' + i), root, null, data)));
      subs.forEach(sd => (readAt(data, g.list + '.' + i + '.' + sd.key) || []).forEach((it, j) => {
        const sf = transFields(sd.fields);
        if (sf.length) body.append(h('div', { class: 'subitem' }, h('strong', {}, sd.label.split(' (')[0] + ' ' + (j + 1) + ': ' + sd.itemTitle(it)),
          ...sf.map(d => field(trDef(d, g.list + '.' + i + '.' + sd.key + '.' + j), root, null, data))));
      }));
    };
    const el = h('details', { class: 'item', ontoggle: () => { if (el.open && !body.children.length) fill(); } },
      h('summary', {}, h('span', { class: 'item-title' }, title)), body);
    box.append(el);
  });
  return h('section', { class: 'card' }, h('h2', {}, g.title), box);
}
function langBar(){
  const b = (l, label) => h('button', { type: 'button', class: 'btn' + (editLang === l ? ' primary' : ''), onclick: () => { editLang = l; render(); } }, label);
  return h('div', { class: 'card' }, h('div', { class: 'acts' }, h('strong', {}, 'Language being edited:'), b('en', 'English (main)'), b('id', 'Indonesian')),
    editLang === 'id' && h('p', { class: 'hint' }, 'Translation mode: only translatable text is shown. Empty field = the website uses the English text. Translations of lists (services, experience, etc.) are matched by position and follow items you add, delete or move in the English version.'));
}
/* contoh tampilan hasil pencarian Google */
function snippet(g){
  const box = h('div', { class: 'serp' });
  const draw = () => {
    const S = data.seo[g.seoPage];
    const path = g.seoPage === 'home' ? '' : ' › ' + g.seoPage;
    box.replaceChildren(h('div', { class: 'u' }, String(data.seo.siteUrl || '').replace(/^https?:\/\//, '') + path), h('div', { class: 't' }, S.title), h('div', { class: 'd' }, S.description));
  };
  draw(); box.dataset.seo = g.seoPage; box._draw = draw; return box;
}

/* ================= tampilan ================= */
const ICONS = {
  projects: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  journey: 'M5 4v16M5 6h11l-2 3 2 3H5',
  home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  site: 'M4 5h16v11H8l-4 4zM8 9h8M8 12h5',
  seo: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',
  bio: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  subs: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.3 2.9-5.5 6.5-5.5s6.5 2.2 6.5 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .6 3.5 2.2 3.5 5.2',
  ui: 'M5 7V5h14v2M12 5v14M9 19h6',
  media: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4M9 9.5h.01',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12l2-1-2-4-2 .5-1.5-1L15 4h-4l-.5 2.5-1.5 1L7 7 5 11l2 1v0l-2 1 2 4 2-.5 1.5 1L11 20h4l.5-2.5 1.5-1 2 .5 2-4z'
};
function icon(id){
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', ICONS[id] || ICONS.ui); s.append(p); return s;
}
function render(){
  $('#tabs').replaceChildren(...TABS.map(t => h('button', { type: 'button', class: t.id === tab ? 'on' : null, 'aria-current': t.id === tab ? 'page' : null, onclick: () => { tab = t.id; render(); scrollTo(0, 0); } }, icon(t.id), h('span', {}, t.label))));
  const main = $('#main'), t = TABS.find(x => x.id === tab);
  main.replaceChildren();
  if (!loadedAt) main.append(h('div', { class: 'banner' }, 'This is your website as it is now. Nothing has been saved to the database yet.'));
  if (t.render) t.render(main);
  else {
    main.append(langBar());
    if (editLang === 'id') t.groups.forEach(g => { const el = idGroup(g); if (el) main.append(el); });
    else t.groups.forEach(g => {
      if (g.list) return main.append(listGroup(g));
      const card = h('section', { class: 'card fields' }, h('h2', {}, g.title), g.seoPage && snippet(g), g.fields.map(d => field(d, data, () => card.querySelectorAll('.serp').forEach(x => x._draw()))));
      main.append(card);
    });
  }
  mark();
}

$('#btnSave').onclick = save;
$('#btnPreview').onclick = () => {
  try { localStorage.setItem('cms_preview', JSON.stringify(data)); } catch (e) { return toast('The browser refused to store the preview.', true); }
  const page = { journey: 'journey.html', projects: 'project.html' }[tab] || 'index.html';
  window.open('/' + page + '?preview=1&lang=' + editLang, '_blank');
};
$('#btnLogout').onclick = async () => {
  if (isDirty() && !confirm('You have unsaved changes. Log out anyway?')) return;
  try { await api('/auth/v1/logout?scope=local', { method: 'POST' }); } catch (e) {}
  storeSession(null); data = null; persist = false;
  try { localStorage.removeItem('cms_preview'); } catch (e) {}
  showLogin();
};
addEventListener('beforeunload', e => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } });
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && !$('#app').hidden) { e.preventDefault(); save(); } });
/* file yang meleset dari kotak unggah jangan membuat browser pindah halaman */
['dragover', 'drop'].forEach(n => addEventListener(n, e => e.preventDefault()));

/* ================= mulai ================= */
(function(){
  const pref = readPref();
  $('#keep').checked = pref.keep !== false; $('#remUser').checked = !!pref.user; if (pref.user) $('#user').value = pref.user;
  try { const l = localStorage.getItem(SKEY); if (l) { session = JSON.parse(l); persist = true; } else session = JSON.parse(sessionStorage.getItem(SKEY)); } catch (e) {}
})();
$('#showPass').onclick = () => { const p = $('#pass'), on = p.type === 'password'; p.type = on ? 'text' : 'password'; $('#showPass').textContent = on ? 'Hide' : 'Show'; $('#showPass').setAttribute('aria-pressed', on); };
if (session && BASE && KEY) enter().catch(e => showLogin(e.message));
else showLogin();
})();
