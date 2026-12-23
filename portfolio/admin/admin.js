/* Panel admin. Keamanan sebenarnya ada di Supabase (login + aturan database),
   bukan di file ini. Tidak ada password yang disimpan di sini. */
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
function storeSession(s){
  session = s;
  try { s ? sessionStorage.setItem(SKEY, JSON.stringify(s)) : sessionStorage.removeItem(SKEY); } catch (e) {}
}
async function raw(path, opt = {}){
  const headers = Object.assign({ apikey: KEY }, opt.headers);
  if (opt.token) headers.Authorization = 'Bearer ' + opt.token;
  else if (KEY.startsWith('eyJ')) headers.Authorization = 'Bearer ' + KEY;
  let body = opt.body;
  if (opt.json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opt.json); }
  let r;
  try { r = await fetch(BASE + path, { method: opt.method || 'GET', headers, body, cache: 'no-store' }); }
  catch (e) { throw new Error('Tidak bisa terhubung ke Supabase. Cek internet, URL di config.js, atau apakah project sedang dijeda (paused).'); }
  const text = await r.text();
  let json = null; try { json = text ? JSON.parse(text) : null; } catch (e) {}
  if (!r.ok) {
    const err = new Error((json && (json.msg || json.message || json.error_description || json.error)) || 'Gagal (HTTP ' + r.status + ')');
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
  showLogin('Sesi login habis. Silakan masuk lagi. Perubahan yang belum disimpan tetap ada selama halaman ini tidak ditutup.');
  return new Error('Sesi login habis.');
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
    $('#loginMsg').textContent = 'Panel belum disambungkan. Isi SUPABASE_URL dan SUPABASE_KEY di file config.js (lihat PANDUAN.md).';
    $('#loginForm button').disabled = true;
  }
}
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const b = $('#loginForm button'); b.disabled = true; $('#loginMsg').textContent = 'Memeriksa…';
  const u = $('#user').value.trim().toLowerCase();
  const email = u.includes('@') ? u : u + '@' + cfg.USERNAME_DOMAIN;
  try {
    const j = await raw('/auth/v1/token?grant_type=password', { method: 'POST', json: { email, password: $('#pass').value } });
    storeSession(toSession(j));
    await enter();
    $('#pass').value = '';
  } catch (err) {
    storeSession(null);
    $('#loginMsg').textContent = /invalid login|invalid_grant|invalid_credentials/i.test(err.message + ' ' + err.code) ? 'Username atau password salah.' : err.message;
  } finally { b.disabled = false; }
});

async function enter(){
  const ok = await api('/rest/v1/rpc/is_cms_admin', { method: 'POST', json: {} })
    .catch(e => { if (e.status === 404) throw new Error('Database belum disiapkan. Jalankan supabase/setup.sql di Supabase.'); throw e; });
  if (ok !== true) throw new Error('Akun ini belum terdaftar sebagai admin. Jalankan lagi supabase/setup.sql.');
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
  s.textContent = d ? 'Ada perubahan belum disimpan' : loadedAt ? 'Tersimpan ' + new Date(loadedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : 'Belum pernah disimpan';
  s.className = 'status' + (d ? ' dirty' : '');
}
let saving = false;
async function save(){
  if (saving) return;
  saving = true; $('#btnSave').disabled = true;
  try {
    const row = await fetchRow('updated_at');
    if (row && row.updated_at !== loadedAt && !confirm('Konten sudah diubah dari perangkat atau tab lain setelah halaman ini dibuka.\n\nTimpa dengan versi di layar ini?')) return;
    const snapshot = JSON.stringify(data);
    const res = await api('/rest/v1/site_content?on_conflict=id', {
      method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      json: [{ id: 'main', data: JSON.parse(snapshot), updated_at: new Date().toISOString() }]
    });
    if (!res || !res[0]) throw new Error('Database tidak mengonfirmasi penyimpanan.');
    loadedAt = res[0].updated_at; saved = snapshot; mark();
    toast('Tersimpan. Website sudah diperbarui (muat ulang halaman website untuk melihatnya).');
  } catch (e) { toast('Gagal menyimpan: ' + e.message, true); }
  finally { saving = false; $('#btnSave').disabled = false; }
}

/* ================= media ================= */
const publicUrl = name => BASE + '/storage/v1/object/public/' + BUCKET + '/' + encodeURIComponent(name);
const isImage = u => /\.(jpe?g|png|gif|webp|svg|avif)(\?.*)?$/i.test(u);
const IMG_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'];

/* foto besar diperkecil (maks. 2000px, WebP) agar website cepat; GIF/SVG/PDF dibiarkan */
async function shrink(file){
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 600 * 1024) return file;
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.86));
    if (!blob || blob.type !== 'image/webp' || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.webp', { type: 'image/webp' });
  } catch (e) { return file; }
}
async function upload(original){
  if (![...IMG_TYPES, 'application/pdf'].includes(original.type)) throw new Error('Jenis file tidak didukung: ' + original.name + ' (pakai JPG, PNG, GIF, WebP, SVG, atau PDF).');
  const file = await shrink(original);
  if (file.size > 20 * 1024 * 1024) throw new Error(original.name + ' lebih dari 20 MB.');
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
  const grid = h('div', { class: 'grid' }), msg = h('p', { class: 'muted' }, 'Memuat…'), more = btn('Muat lebih banyak', () => load());
  let offset = 0; more.hidden = true;
  async function load(){
    more.disabled = true;
    try {
      const r = await listMedia(offset); offset += 60;
      r.items.filter(f => filter(f.name)).forEach(f => grid.append(mediaCard(f, actions)));
      more.hidden = !r.more;
      msg.textContent = grid.children.length ? '' : 'Belum ada file yang diunggah lewat panel.';
    } catch (e) { msg.textContent = 'Gagal memuat media: ' + e.message; }
    more.disabled = false;
  }
  box.replaceChildren(msg, grid, h('div', { class: 'acts' }, more));
  load();
}
function pick(filter){
  return new Promise(resolve => {
    const dlg = $('#picker'); let result = null;
    mediaGrid($('#pickerBody'), filter, url => btn('Pakai ini', () => { result = url; dlg.close(); }, 'primary'));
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
  let q = 'Hapus file ini secara permanen?';
  if (used || live) q = 'File ini sedang dipakai di website. Kalau dihapus, gambarnya akan hilang. Setelah menghapus, klik "Simpan & publikasikan".\n\nTetap hapus?';
  if (!confirm(q)) return;
  try {
    const res = await api('/storage/v1/object/' + BUCKET, { method: 'DELETE', json: { prefixes: [f.name] } });
    if (Array.isArray(res) && !res.length) throw new Error('File tidak terhapus (cek izin akun).');
    forEachString(data, (o, k) => { if (o[k] === url) o[k] = ''; });
    card.remove(); mark(); toast('File dihapus.');
  } catch (e) { toast('Gagal menghapus: ' + e.message, true); }
}

/* ================= struktur formulir ================= */
const f = (key, label, type = 'text', extra = {}) => Object.assign({ key, label, type }, extra);
const STAR = 'Apit kata dengan *bintang* untuk memberi warna aksen.';
const LINK = [f('label', 'Teks'), f('url', 'Tautan (URL)', 'url')];
const journeyItem = [
  f('period', 'Periode', 'text', { hint: 'Contoh: Jan 2026 – Present' }), f('role', 'Posisi / jurusan'), f('org', 'Organisasi / kampus', 'text', { notr: true }),
  f('logo', 'Logo', 'image'), f('points', 'Poin keterangan (opsional)', 'lines', { hint: 'Satu poin per baris.' }),
  f('ph', 'Tandai sebagai placeholder (bingkai putus-putus)', 'bool')
];
const BLOCK_TYPES = [['text', 'Teks (judul + paragraf)'], ['full', '1 foto lebar penuh'], ['two', '2 foto sejajar'], ['three', '3 foto sejajar'], ['big-left', 'Foto besar di kiri + kecil di kanan'], ['big-right', 'Foto kecil di kiri + besar di kanan']];
const caseFields = [
  f('slug', 'Alamat halaman', 'text', { hint: 'Contoh: bubble → /work/bubble. Kosong = dibuat dari judul.', notr: true }),
  f('case.enabled', 'Aktifkan halaman studi kasus (hanya di halaman Project; Beranda dan Journey tetap pop-up)', 'bool'),
  f('case.hero', 'Gambar utama di atas (kosong = foto sampul)', 'image'),
  f('case.intro', 'Pengantar singkat di bawah judul', 'textarea', { hint: 'Pisahkan paragraf dengan satu baris kosong.' }),
  f('case.blocks', 'Isi halaman: teks dan foto, urut dari atas', 'sublist', { add: 'Tambah blok', itemLabel: 'Blok',
    itemTitle: it => (BLOCK_TYPES.find(b => b[0] === it.type) || [0, 'Blok'])[1] + (it.heading ? ' · ' + it.heading : ''),
    make: () => ({ type: 'full', heading: '', body: [], img1: '', img2: '', img3: '' }),
    hint: 'Layout teks dan rincian sama untuk semua project. Susunan foto bebas kamu atur per blok.',
    fields: [f('type', 'Jenis blok', 'select', { options: BLOCK_TYPES }), f('heading', 'Judul (khusus blok teks)'), f('body', 'Paragraf (khusus blok teks)', 'paragraphs'),
      f('img1', 'Foto 1', 'image'), f('img2', 'Foto 2 (blok 2 atau 3 foto)', 'image'), f('img3', 'Foto 3 (blok 3 foto)', 'image')] }),
  f('case.info', 'Rincian di bagian bawah (mis. The work, Design notes, Client, Scope)', 'sublist', { add: 'Tambah rincian', itemLabel: 'Rincian',
    itemTitle: it => it.label || 'Rincian', make: () => ({ label: '', text: '' }),
    fields: [f('label', 'Judul kecil (mis. Scope)'), f('text', 'Isi', 'textarea')] })
];
const newJourney = () => ({ period: '', role: 'Entri baru', org: '', logo: '', points: [], ph: false });

const TABS = [
  { id: 'projects', label: 'Project', groups: [
    { title: 'Project portofolio', list: 'projects', add: 'Tambah project', top: true, titleKey: 'title', thumb: 'cover',
      hint: 'Urutan di sini = urutan di website.',
      make: () => ({ title: 'Project baru', tags: 'Branding, Logo Design', cover: '', gif: '', link: '', desc: '', showProject: true, showHome: false, showJourney: false, slug: '', case: { enabled: false, hero: '', intro: '', blocks: [], info: [] } }),
      fields: [f('title', 'Judul', 'text', { notr: true }), f('tags', 'Kategori', 'text', { hint: 'Pisahkan dengan koma. Dipakai untuk tombol filter.', notr: true }),
        f('cover', 'Foto sampul', 'image'), f('gif', 'GIF saat kursor di atas (opsional)', 'image'),
        f('link', 'Tautan detail (Behance, dll.)', 'url'), f('desc', 'Deskripsi di pop-up', 'textarea'),
        f('showProject', 'Tampilkan di halaman Project', 'bool'), f('showHome', 'Tampilkan di slider Beranda', 'bool'), f('showJourney', 'Tampilkan di halaman Journey', 'bool'), ...caseFields] },
    { title: 'Teks halaman Project', fields: [f('projectPage.label', 'Label kecil'), f('projectPage.title', 'Judul besar', 'text', { hint: STAR }), f('projectPage.intro', 'Pengantar', 'textarea'),
      f('projectPage.more.label', 'Teks tombol Behance'), f('projectPage.more.url', 'Tautan tombol Behance', 'url'), f('projectPage.startLabel', 'Teks tombol kontak'), f('projectPage.buttonLabel', 'Teks tombol di pop-up')] }
  ] },
  { id: 'journey', label: 'Journey', groups: [
    { title: 'Pengalaman kerja', list: 'journey.experience', add: 'Tambah pengalaman', top: true, titleKey: 'role', subKey: 'org', thumb: 'logo', make: newJourney, fields: journeyItem },
    { title: 'Pendidikan & pelatihan', list: 'journey.education', add: 'Tambah pendidikan', top: true, titleKey: 'role', subKey: 'org', thumb: 'logo', make: newJourney, fields: journeyItem },
    { title: 'Profil, skill, dan CV', fields: [f('journey.profile', 'Profil', 'paragraphs'), f('journey.skills', 'Tools & Skills', 'lines', { notr: true }), f('journey.expertise', 'Expertise', 'lines'),
      f('journey.cv', 'File CV (PDF)', 'file'), f('journey.cvLabel', 'Teks tombol download')] },
    { title: 'Kontak di halaman Journey', list: 'journey.contacts', add: 'Tambah kontak', titleKey: 'label', make: () => ({ label: 'Kontak baru', url: '' }), fields: LINK },
    { title: 'Judul-judul halaman', fields: [f('journey.label', 'Label kecil'), f('journey.title', 'Nama besar', 'text', { hint: STAR, notr: true }), f('journey.role', 'Keterangan di bawah nama'), f('journey.hireLabel', 'Teks tombol Hire'),
      f('journey.expTitle', 'Judul bagian pengalaman', 'text', { hint: STAR }), f('journey.eduTitle', 'Judul bagian pendidikan'), f('journey.projectsTitle', 'Judul bagian project')] }
  ] },
  { id: 'home', label: 'Beranda', groups: [
    { title: 'Bagian pembuka', fields: [f('home.eyebrow', 'Teks kecil di atas nama'), f('home.name1', 'Nama baris 1', 'text', { notr: true }), f('home.name2', 'Nama baris 2', 'text', { hint: STAR, notr: true }), f('home.intro', 'Perkenalan', 'textarea'),
      f('home.badge', 'Teks lingkaran berputar', 'text', { hint: 'Usahakan pendek.' }), f('home.btn1.label', 'Teks tombol 1'), f('home.btn1.url', 'Tautan tombol 1', 'url'), f('home.btn2Label', 'Teks tombol Journey')] },
    { title: 'About me', fields: [f('home.aboutTitle', 'Judul', 'text', { hint: STAR }), f('home.photo', 'Foto diri', 'image'), f('home.photoTag', 'Label pada foto', 'text', { notr: true }),
      f('home.lead', 'Kalimat utama', 'textarea', { hint: 'Apit dengan **dua bintang** untuk huruf tebal.' }), f('home.paragraphs', 'Paragraf', 'paragraphs'),
      f('home.skills', 'Skill (kotak kecil)', 'lines', { notr: true }), f('home.skillsMore', 'Kotak terakhir ("and more")'), f('home.aboutBtn', 'Teks tombol')] },
    { title: 'Angka statistik', list: 'home.stats', add: 'Tambah angka', titleKey: 'label', make: () => ({ number: '1', suffix: '+', label: 'Label' }), fields: [f('number', 'Angka', 'text', { notr: true }), f('suffix', 'Akhiran (mis. +)', 'text', { notr: true }), f('label', 'Keterangan')] },
    { title: 'Teks berjalan', fields: [f('home.marquee', 'Kata-kata', 'lines', { notr: true }), f('home.separatorLogo', 'Logo pemisah (opsional)', 'image', { hint: 'Kalau kosong, dipakai assets/logo.' })] },
    { title: 'Layanan (What I do)', list: 'home.services', add: 'Tambah layanan', titleKey: 'title', make: () => ({ title: 'Layanan baru', desc: '' }), fields: [f('title', 'Nama layanan'), f('desc', 'Penjelasan', 'textarea')] },
    { title: 'Logo klien (Trusted by)', notr: true, list: 'home.clients', add: 'Tambah klien', titleKey: 'name', thumb: 'logo', make: () => ({ name: 'Klien baru', logo: '' }), fields: [f('name', 'Nama'), f('logo', 'Logo', 'image', { hint: 'Paling bagus PNG/SVG berlatar transparan.' })] },
    { title: 'Judul bagian lain', fields: [f('home.servicesTitle', 'Judul layanan', 'text', { hint: STAR }), f('home.worksTitle', 'Judul karya'), f('home.worksMore.label', 'Teks tombol di bawah slider'), f('home.worksMore.url', 'Tautannya', 'url'), f('home.clientsTitle', 'Judul klien'), f('home.clientsNote', 'Keterangan klien')] }
  ] },
  { id: 'site', label: 'Kontak & Footer', groups: [
    { title: 'Umum', fields: [f('site.email', 'Email', 'text', { notr: true }), f('site.footerWord', 'Kata besar di footer'), f('site.copyright', 'Teks hak cipta'), f('site.logo', 'Logo di pojok kiri atas', 'image')] },
    { title: 'Tautan media sosial (footer)', notr: true, list: 'site.socials', add: 'Tambah tautan', titleKey: 'label', make: () => ({ label: 'Tautan baru', url: 'https://' }), fields: LINK }
  ] },
  { id: 'seo', label: 'SEO', groups: [
    { title: 'Pengaturan umum SEO', fields: [
      f('seo.siteUrl', 'Alamat website', 'url', { hint: 'Alamat utama tanpa garis miring di akhir, mis. https://www.namamu.my.id', notr: true }),
      f('seo.siteName', 'Nama situs / nama kamu', 'text', { notr: true }), f('seo.author', 'Penulis', 'text', { notr: true }),
      f('seo.keywords', 'Kata kunci', 'textarea', { hint: 'Pisahkan dengan koma. Pengaruhnya kecil, tapi tidak ada salahnya.' }),
      f('seo.ogImage', 'Gambar pratinjau saat tautan dibagikan', 'image', { hint: 'Ukuran ideal 1200×630 px.' }),
      f('seo.verification', 'Kode verifikasi Google Search Console (opsional)', 'text', { hint: 'Isi bagian content="…" dari meta tag verifikasi.', notr: true }),
      f('seo.defaultLang', 'Bahasa awal pengunjung', 'select', { options: [['auto', 'Otomatis (ikuti bahasa browser)'], ['en', 'Selalu English'], ['id', 'Selalu Indonesia']], hint: 'Pengunjung tetap bisa mengganti bahasa lewat tombol ID/EN.', notr: true }),
      f('seo.noindex', 'Sembunyikan dari Google (noindex)', 'bool')] },
    { title: 'Halaman Beranda', seoPage: 'home', fields: [f('seo.home.title', 'Judul di Google', 'text', { max: 60 }), f('seo.home.description', 'Deskripsi di Google', 'textarea', { max: 160 })] },
    { title: 'Halaman Project', seoPage: 'project', fields: [f('seo.project.title', 'Judul di Google', 'text', { max: 60 }), f('seo.project.description', 'Deskripsi di Google', 'textarea', { max: 160 })] },
    { title: 'Halaman Journey', seoPage: 'journey', fields: [f('seo.journey.title', 'Judul di Google', 'text', { max: 60 }), f('seo.journey.description', 'Deskripsi di Google', 'textarea', { max: 160 })] },
    { title: 'Data untuk Google (profil orang)', fields: [f('seo.jobTitle', 'Profesi'), f('seo.city', 'Kota', 'text', { notr: true }), f('seo.country', 'Kode negara', 'text', { hint: 'Dua huruf, mis. ID.', notr: true })] }
  ] },
  { id: 'ui', label: 'Teks tetap', render: renderUi },
  { id: 'media', label: 'Media', render: renderMedia },
  { id: 'settings', label: 'Pengaturan', render: renderSettings }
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
  img.addEventListener('error', () => { k++; if (k < list.length) img.src = list[k]; else if (cls) img.removeAttribute('src'); else img.replaceWith('Gambar tidak ditemukan'); });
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
        act('↑', 'Naikkan', () => { const a = arr(), j = i - 1; if (j < 0) return; [a[i], a[j]] = [a[j], a[i]]; if (def.abs) mirror(def.abs, 'swap', i, j); mark(); draw(); }),
        act('↓', 'Turunkan', () => { const a = arr(), j = i + 1; if (j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; if (def.abs) mirror(def.abs, 'swap', i, j); mark(); draw(); }),
        act('Hapus', 'Hapus', () => { if (!confirm('Hapus ' + def.itemLabel.toLowerCase() + ' ini?')) return; arr().splice(i, 1); if (def.abs) mirror(def.abs, 'del', i); mark(); draw(); }, 'danger')),
      ...def.fields.map(d => field(d, it, () => { mark(); })))));
    draw();
    return h('div', { class: 'field' }, h('span', { class: 'lbl' }, def.label), hint, box, btn('+ ' + def.add, () => { arr().push(def.make()); mark(); draw(); }, 'primary'));
  }

  if (def.type === 'bool')
    return h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!cur(), onchange: e => set(e.target.checked) }), def.label);

  if (def.type === 'image' || def.type === 'file') {
    const isImg = def.type === 'image';
    const thumb = h('div', { class: 'thumb' });
    const input = h('input', { value: cur() || '', placeholder: 'Belum ada file', 'aria-label': def.label + ' (alamat file)', oninput: e => { set(e.target.value.trim()); draw(); } });
    const draw = () => thumb.replaceChildren(!cur() ? 'Kosong' : isImg ? previewImg(cur()) : h('a', { href: abs(cur()), target: '_blank' }, 'Buka file'));
    const put = v => { input.value = v; set(v); draw(); };
    const up = btn('Unggah baru', async () => {
      const [file] = await chooseFile(isImg ? IMG_TYPES.join(',') : 'application/pdf');
      if (!file) return;
      up.disabled = true; up.textContent = 'Mengunggah…';
      try {
        if (!isImg && file.type !== 'application/pdf') throw new Error('Pilih file PDF.');
        put(await upload(file)); toast('Terunggah. Jangan lupa klik "Simpan & publikasikan".');
      } catch (e) { toast(e.message, true); }
      up.disabled = false; up.textContent = 'Unggah baru';
    }, 'primary');
    draw();
    return h('div', { class: 'field' }, h('span', { class: 'lbl' }, def.label), hint,
      h('div', { class: 'img-row' }, thumb, h('div', { class: 'img-ctl' }, input, h('div', { class: 'acts' }, up,
        btn('Pilih dari Media', async () => { const u = await pick(n => isImg ? isImage(n) : /\.pdf$/i.test(n)); if (u) put(u); }),
        btn('Kosongkan', () => put(''), 'danger')))));
  }

  let control, auto = def.hint;
  if (def.type === 'select') {
    control = h('select', { onchange: e => set(e.target.value) }, def.options.map(([v, l]) => h('option', { value: v, selected: (cur() || def.options[0][0]) === v }, l)));
  }
  else if (def.type === 'textarea') control = h('textarea', { value: cur() || '', placeholder: ph || null, oninput: e => set(e.target.value) });
  else if (def.type === 'lines' || def.type === 'paragraphs') {
    const para = def.type === 'paragraphs', sep = para ? /\n\s*\n/ : /\n/;
    auto = def.hint || (para ? 'Pisahkan paragraf dengan satu baris kosong.' : 'Satu item per baris.');
    const phl = Array.isArray(ph) ? ph.join(para ? '\n\n' : '\n') : null;
    control = h('textarea', { value: (cur() || []).join(para ? '\n\n' : '\n'), placeholder: phl, rows: para ? 8 : Math.min(14, (Array.isArray(ph) ? ph : cur() || []).length + 2),
      oninput: e => set(e.target.value.split(sep).map(s => s.trim()).filter(Boolean)) });
  }
  else control = h('input', { value: cur() || '', type: 'text', placeholder: ph || null, inputmode: def.type === 'url' ? 'url' : null, oninput: e => set(e.target.value) });
  let count = null;
  if (def.max) {
    count = h('span', { class: 'hint count' });
    const upd = () => { const n = String(cur() || '').length; count.textContent = n + ' / ' + def.max + ' karakter' + (n > def.max ? ' (kepanjangan, bisa terpotong di Google)' : ''); count.style.color = n > def.max ? '#c0392b' : ''; };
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
  else if (op === 'del') { if (i < a.length) a.splice(i, 1); }
  else if (op === 'add') { if (i === 0) a.unshift(null); else if (i < a.length) a.splice(i, 0, null); }
}
function listGroup(g){
  const box = h('div', { class: 'list' });
  const arr = () => getAt(data, g.list);
  const redraw = () => { box.replaceChildren(...arr().map(row)); mark(); };
  function move(i, d){ const a = arr(), j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; mirror(g.list, 'swap', i, j); redraw(); }
  function row(item, i){
    const title = h('span', { class: 'item-title' }), pic = h('span', {});
    const label = () => {
      title.textContent = (item[g.titleKey] || '(tanpa judul)') + (g.subKey && item[g.subKey] ? ' · ' + item[g.subKey] : '');
      if (g.thumb) pic.replaceChildren(previewImg(item[g.thumb], 'mini'));
    };
    label();
    const act = (txt, name, fn, cls) => h('button', { type: 'button', class: 'btn icon ' + (cls || ''), title: name, 'aria-label': name, onclick: e => { e.preventDefault(); fn(); } }, txt);
    const body = h('div', { class: 'item-body' });
    const fill = () => { if (!body.children.length) body.append(...g.fields.map(d => field(d.type === 'sublist' ? Object.assign({}, d, { abs: g.list + '.' + i + '.' + d.key }) : d, item, key => { if (key === g.titleKey || key === g.subKey || key === g.thumb) label(); }))); };
    const el = h('details', { class: 'item', open: openItems.has(item), ontoggle: () => { if (el.open) { openItems.add(item); fill(); } else openItems.delete(item); } },
      h('summary', {}, g.thumb && pic, title,
        act('↑', 'Naikkan', () => move(i, -1)), act('↓', 'Turunkan', () => move(i, 1)),
        act('Hapus', 'Hapus', () => { if (confirm('Hapus "' + (item[g.titleKey] || 'item ini') + '"?')) { arr().splice(i, 1); mirror(g.list, 'del', i); redraw(); } }, 'danger')),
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
function renderMedia(main){
  const grid = h('div', {});
  const show = () => mediaGrid(grid, () => true, (url, file) => h('div', { class: 'acts' },
    btn('Salin tautan', () => navigator.clipboard.writeText(url).then(() => toast('Tautan disalin.')).catch(() => prompt('Salin tautan ini:', url))),
    btn('Hapus', e => deleteMedia(url, file, e.target.closest('.media')), 'danger')));
  async function send(files){
    if (!files.length) return;
    let ok = 0;
    for (const file of files) {
      toast('Mengunggah ' + file.name + '…');
      try { await upload(file); ok++; } catch (e) { toast(e.message, true); await new Promise(r => setTimeout(r, 1500)); }
    }
    if (ok) toast(ok + ' file terunggah.');
    show();
  }
  const drop = h('div', { class: 'drop' }, h('strong', {}, 'Tarik foto ke sini'),
    h('span', { class: 'hint' }, 'JPG, PNG, GIF, WebP, SVG, atau PDF. Maksimal 20 MB. Foto besar otomatis diperkecil.'),
    btn('Pilih file', async () => send(await chooseFile([...IMG_TYPES, 'application/pdf'].join(','), true)), 'primary'));
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); send([...e.dataTransfer.files]); });
  main.append(h('section', { class: 'card' }, h('h2', {}, 'Media'), drop,
    h('p', { class: 'hint' }, 'Daftar ini hanya berisi file yang diunggah lewat panel. Gambar lama di folder assets/ tidak muncul di sini.'), grid));
  show();
}

function renderUi(main){
  const rows = Object.keys(data.ui.en).map(k => h('div', { class: 'field' }, h('span', { class: 'lbl' }, k),
    h('div', { class: 'acts' },
      h('input', { value: data.ui.en[k] || '', 'aria-label': k + ' English', placeholder: 'English', oninput: e => { data.ui.en[k] = e.target.value; mark(); } }),
      h('input', { value: (data.ui.id || {})[k] || '', 'aria-label': k + ' Indonesia', placeholder: 'Indonesia', oninput: e => { data.ui.id = data.ui.id || {}; data.ui.id[k] = e.target.value; mark(); } }))));
  main.append(h('section', { class: 'card fields' }, h('h2', {}, 'Teks tetap di website'),
    h('p', { class: 'hint' }, 'Kata-kata menu, tombol, label aksesibilitas, dan halaman 404. Kolom kiri English, kolom kanan Indonesia. Kalau Indonesia kosong, dipakai English. Boleh memakai tag <em> dan <br>.'), rows));
}

function renderSettings(main){
  const p1 = h('input', { type: 'password', autocomplete: 'new-password' }), p2 = h('input', { type: 'password', autocomplete: 'new-password' });
  const change = btn('Ganti password', async () => {
    if (p1.value.length < 8) return toast('Password minimal 8 karakter.', true);
    if (p1.value !== p2.value) return toast('Kedua password tidak sama.', true);
    try { await api('/auth/v1/user', { method: 'PUT', json: { password: p1.value } }); p1.value = p2.value = ''; toast('Password diganti.'); }
    catch (e) { toast('Gagal: ' + e.message, true); }
  }, 'primary');

  const download = btn('Unduh cadangan', () => {
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })), download: 'cadangan-website-' + new Date().toISOString().slice(0, 10) + '.json' });
    document.body.append(a); a.click(); a.remove();
  });
  const restore = btn('Pulihkan dari cadangan', async () => {
    const [file] = await chooseFile('.json,application/json');
    if (!file) return;
    try {
      const j = JSON.parse(await file.text());
      if (!isObj(j) || !isObj(j.home) || !isObj(j.journey) || !Array.isArray(j.projects)) throw new Error('Bukan file cadangan website ini.');
      if (!confirm('Ganti semua isi di panel dengan isi cadangan?')) return;
      data = merge(DEF, j); mark(); toast('Cadangan dimuat. Klik "Simpan & publikasikan" untuk menerapkan.');
    } catch (e) { toast('Gagal memuat: ' + e.message, true); }
  });
  const reset = btn('Kembalikan ke isi awal', () => {
    if (!confirm('Semua teks dan daftar kembali ke isi awal website. Lanjutkan?')) return;
    data = clone(DEF); mark(); toast('Isi awal dimuat. Klik "Simpan & publikasikan" untuk menerapkan.');
  }, 'danger');

  main.append(
    h('section', { class: 'card fields' }, h('h2', {}, 'Ganti password'), h('label', {}, 'Password baru', p1), h('label', {}, 'Ulangi password baru', p2), h('div', {}, change)),
    h('section', { class: 'card fields' }, h('h2', {}, 'Cadangan'), h('p', { class: 'muted' }, 'Unduh cadangan sebelum melakukan perubahan besar. Cadangan berisi teks dan alamat gambar, bukan file gambarnya.'), h('div', { class: 'acts' }, download, restore, reset)));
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
    const title = (item[g.titleKey] || '(tanpa judul)') + (g.subKey && item[g.subKey] ? ' · ' + item[g.subKey] : '');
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
  return h('div', { class: 'card' }, h('div', { class: 'acts' }, h('strong', {}, 'Bahasa yang diedit:'), b('en', 'English (utama)'), b('id', 'Indonesia')),
    editLang === 'id' && h('p', { class: 'hint' }, 'Mode terjemahan: hanya teks yang bisa diterjemahkan yang tampil. Kolom kosong = website memakai teks English. Terjemahan daftar (layanan, pengalaman, dll.) dicocokkan berdasarkan urutan, jadi kalau kamu menambah, menghapus, atau menukar urutan item di versi English, periksa lagi terjemahannya.'));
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
function render(){
  $('#tabs').replaceChildren(...TABS.map(t => h('button', { type: 'button', class: t.id === tab ? 'on' : null, onclick: () => { tab = t.id; render(); scrollTo(0, 0); } }, t.label)));
  const main = $('#main'), t = TABS.find(x => x.id === tab);
  main.replaceChildren();
  if (!loadedAt) main.append(h('div', { class: 'banner' }, 'Ini isi website Anda saat ini. Belum ada yang tersimpan di database.'));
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
  try { localStorage.setItem('cms_preview', JSON.stringify(data)); } catch (e) { return toast('Browser menolak menyimpan pratinjau.', true); }
  const page = { journey: 'journey.html', projects: 'project.html' }[tab] || 'index.html';
  window.open('/' + page + '?preview=1&lang=' + editLang, '_blank');
};
$('#btnLogout').onclick = async () => {
  if (isDirty() && !confirm('Ada perubahan yang belum disimpan. Tetap keluar?')) return;
  try { await api('/auth/v1/logout?scope=local', { method: 'POST' }); } catch (e) {}
  storeSession(null); data = null;
  try { localStorage.removeItem('cms_preview'); } catch (e) {}
  showLogin();
};
addEventListener('beforeunload', e => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } });
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && !$('#app').hidden) { e.preventDefault(); save(); } });
/* file yang meleset dari kotak unggah jangan membuat browser pindah halaman */
['dragover', 'drop'].forEach(n => addEventListener(n, e => e.preventDefault()));

/* ================= mulai ================= */
try { session = JSON.parse(sessionStorage.getItem(SKEY)); } catch (e) {}
if (session && BASE && KEY) enter().catch(e => showLogin(e.message));
else showLogin();
})();
