/* Shared behaviour for every page */
(function(){
  const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
  window.$=$; window.$$=$$;
  const EMAIL='luthfinabilramadhan@gmail.com';

  /* theme */
  const root=document.documentElement;
  try{const t=localStorage.getItem('theme');if(t)root.dataset.theme=t;else if(matchMedia('(prefers-color-scheme: dark)').matches)root.dataset.theme='dark'}catch(e){}
  const tb=$('#theme');
  if(tb)tb.onclick=()=>{const n=root.dataset.theme==='dark'?'light':'dark';root.dataset.theme=n;try{localStorage.setItem('theme',n)}catch(e){}};

  /* mobile nav */
  const nav=$('#nav'),bg=$('#burger');
  if(bg)bg.onclick=()=>nav.classList.toggle('open');
  $$('#nav ul a').forEach(a=>a.addEventListener('click',()=>nav.classList.remove('open')));

  /* reveal */
  /* Scroll-driven animation (satu gaya untuk semua halaman):
     muncul naik dan memudar masuk mengikuti posisi scroll. Scroll turun = muncul, scroll naik = kembali.
     .rv = satu elemen, .rvg = grup (anak-anaknya menyusul satu per satu). */
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sd=[];let sdRaf=0;
  const ease=t=>1-Math.pow(1-t,3);
  /* satu model gerak per jenis elemen (x, y = jarak awal dalam px, s = skala awal) */
  const TYPES={
    title :{x:-80,y:0, s:1  },   /* judul: masuk dari kiri */
    label :{x:50, y:0, s:1  },   /* label kecil: masuk dari kanan */
    text  :{x:0,  y:36,s:1  },   /* paragraf: naik pelan */
    media :{x:0,  y:28,s:.88},   /* foto/kartu: membesar sambil naik */
    item  :{x:0,  y:64,s:.97},   /* baris layanan, statistik, timeline: naik lebih jauh */
    pop   :{x:0,  y:0, s:.8 }    /* tombol & chip: muncul membesar */
  };
  function sdUpdate(){
    sdRaf=0;
    const vh=innerHeight;
    sd.forEach(o=>{
      const r=o.el.getBoundingClientRect();
      if(!r.width&&!r.height)return;                    /* tersembunyi (mis. disaring) */
      const top=r.top-o.ty-(1-o.sc)*(r.height/o.sc)/2;  /* posisi tanpa efek */
      if(top>vh+160&&o.p===0)return;                    /* jauh di bawah, belum perlu dihitung */
      const p=ease(Math.min(1,Math.max(0,(vh*.97-top-o.i*16)/(vh*.28))));
      if(p===o.p)return;
      o.p=p;
      const t=o.t,k=1-p;
      o.ty=t.y*k;o.sc=1-(1-t.s)*k;
      o.el.style.opacity=p.toFixed(3);
      if(p>=1){o.el.style.translate='';o.el.style.scale='';o.ty=0;o.sc=1}
      else{o.el.style.translate=(t.x*k).toFixed(1)+'px '+o.ty.toFixed(1)+'px';o.el.style.scale=o.sc.toFixed(3)}
    });
  }
  function sdKick(){if(!sdRaf)sdRaf=requestAnimationFrame(sdUpdate)}
  window.observeReveal=(scope=document)=>{
    if(calm)return;
    root.classList.add('sd');
    const add=(el,i,type)=>{if(!el||el._sd)return;el._sd=1;el.style.opacity='0';sd.push({el,i,t:TYPES[type],p:-1,ty:0,sc:1})};
    $$('.rv',scope).forEach(el=>{
      if(el.matches('.marquee,.cl-mask'))return;        /* teks/logo yang berjalan tidak diberi efek scroll */
      if(el.matches('.sec-head')){add(el.querySelector('h2'),0,'title');add(el.querySelector('.mono'),1,'label');el.classList.remove('rv');return}
      const type=el.matches('.portrait,.wcard,.fan')?'media'
        :el.matches('.svc,.tl-item')?'item'
        :el.matches('.more,.about-cta')?'pop':'text';
      add(el,0,type);
    });
    $$('.rvg',scope).forEach(g=>[...g.children].forEach((c,i)=>add(c,Math.min(i,10),g.matches('.skills')?'pop':'item')));
    sdKick();
  };
  if(!calm){
    addEventListener('scroll',sdKick,{passive:true});addEventListener('resize',sdKick);addEventListener('load',sdKick);
    document.addEventListener('click',()=>setTimeout(sdKick,60));
  }
  observeReveal();

  /* progress bar */
  const pr=$('#progress');
  function prog(){const h=document.documentElement,max=h.scrollHeight-h.clientHeight;if(pr)pr.style.width=(max>0?h.scrollTop/max*100:0)+'%'}
  addEventListener('scroll',prog,{passive:true});prog();

  /* toast */
  const toast=$('#toast');let tt;
  window.say=m=>{if(!toast)return;toast.textContent=m;toast.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>toast.classList.remove('show'),2200)};

  /* cursor (fine pointers only) */
  if(matchMedia('(hover:hover) and (pointer:fine)').matches){
    const cur=$('#cur');
    if(cur){
      let x=0,y=0,cx=0,cy=0;
      addEventListener('mousemove',e=>{x=e.clientX;y=e.clientY;cur.style.opacity=1});
      (function loop(){cx+=(x-cx)*.22;cy+=(y-cy)*.22;cur.style.transform=`translate(${cx-6}px,${cy-6}px)`;requestAnimationFrame(loop)})();
      document.addEventListener('mouseover',e=>{cur.classList.toggle('big',!!e.target.closest('a,button,.chip,.svc,.slide,.logo-box,.pj-row'))});
    }
  }

  /* modal helpers */
  let lastFocus=null,openModalEl=null;
  window.openModal=id=>{
    const m=document.getElementById(id);if(!m)return;
    lastFocus=document.activeElement;openModalEl=m;
    m.classList.add('open');m.setAttribute('aria-hidden','false');document.body.classList.add('lock');
    setTimeout(()=>{const f=$('.x',m);f&&f.focus()},60);
  };
  window.closeModal=()=>{
    if(!openModalEl)return;
    openModalEl.classList.remove('open');openModalEl.setAttribute('aria-hidden','true');
    document.body.classList.remove('lock');openModalEl=null;
    if(lastFocus&&lastFocus.focus)lastFocus.focus();
  };
  document.addEventListener('click',e=>{
    const o=e.target.closest('[data-open]');
    if(o){e.preventDefault();openModal(o.dataset.open);return}
    if(e.target.closest('[data-close]'))closeModal();
  });
  addEventListener('keydown',e=>{if(e.key==='Escape')closeModal()});

  /* copy email */
  $$('[data-copy]').forEach(b=>b.addEventListener('click',()=>{
    (navigator.clipboard?navigator.clipboard.writeText(EMAIL):Promise.reject()).then(()=>say('Email copied ✓')).catch(()=>{location.href='mailto:'+EMAIL});
  }));

  /* contact form -> mailto */
  const f=$('#form');
  if(f)f.addEventListener('submit',e=>{
    e.preventDefault();
    const n=$('#fn').value.trim(),m=$('#fe').value.trim(),b=$('#fm').value.trim();
    location.href=`mailto:${EMAIL}?subject=${encodeURIComponent('Project inquiry from '+n)}&body=${encodeURIComponent(b+'\n\n— '+n+' ('+m+')')}`;
    say('Opening your email app…');closeModal();
  });

  $$('[data-year]').forEach(el=>el.textContent=new Date().getFullYear());
})();

/* Connect footer: the word fits the width, then its height is tied to the scroll position.
   p = 0 when the footer starts to appear, p = 1 at the very bottom of the page.
   Scrolling down stretches it taller, scrolling up squeezes it flat again. */
(function(){
  const box=document.getElementById('connWord'),t=document.getElementById('connText'),sec=document.getElementById('connect');
  if(!box||!t||!sec)return;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MIN=0.16;let max=1.6;
  function fit(){
    t.style.transform='none';t.style.fontSize='100px';
    const cs=getComputedStyle(box),target=box.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
    const w=t.getBoundingClientRect().width;
    if(w>0)t.style.fontSize=(100*target/w)+'px';
    const h0=t.offsetHeight||1;
    max=Math.min(3.2,Math.max(1.3,innerHeight*0.62/h0));
    box.style.height=Math.ceil(h0*max*1.05)+'px';
  }
  function stretch(){
    const r=sec.getBoundingClientRect();
    const p=Math.min(1,Math.max(0,(innerHeight-r.top)/r.height));
    t.style.transform='scaleY('+(reduce?1:(MIN+(max-MIN)*p).toFixed(4))+')';
  }
  let busy=false;
  function onScroll(){if(busy)return;busy=true;requestAnimationFrame(function(){busy=false;stretch()})}
  function all(){fit();stretch()}
  all();
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(all);
  addEventListener('load',all);
  addEventListener('resize',all);
  addEventListener('scroll',onScroll,{passive:true});
})();

/* Baris berjalan (skills & Trusted by). Di HP, animasi yang dimulai saat gambar dan font
   belum selesai dimuat bisa membuat barisnya kosong. Jadi: tunggu siap, baru jalankan. */
(function(){
  ['marq','cl'].forEach(function(id){
    const track=document.getElementById(id);if(!track)return;
    let timer,round=0;

    /* buang salinan logo yang berlebih supaya ringan untuk HP */
    function trim(){
      const items=[...track.children],n=items.length;
      const keys=items.map(el=>el.getAttribute('title'));
      let p=1;while(p<n&&!(n%p===0&&keys.every((k,i)=>k===keys[i%p])))p++;
      if(p>=n)return;
      const width=items[p].offsetLeft-items[0].offsetLeft;if(width<=0)return;
      const widest=Math.max(innerWidth,screen.width,screen.height);
      const keep=Math.max(1,Math.ceil(widest*1.1/width))*2*p;
      items.slice(keep).forEach(el=>el.remove());
    }

    function start(){
      if(!track.children.length)return;
      if(id==='cl'){trim();mo.takeRecords()}
      const mine=++round,t0=Date.now();
      (function wait(){
        if(mine!==round)return;
        const ready=[...track.querySelectorAll('img')].every(im=>im.complete);
        if(!ready&&Date.now()-t0<3000){setTimeout(wait,120);return}
        restart();
      })();
    }
    function restart(){
      track.classList.remove('run');
      void track.offsetWidth; /* paksa browser menggambar ulang */
      requestAnimationFrame(()=>track.classList.add('run'));
    }
    function later(){clearTimeout(timer);timer=setTimeout(start,150)}

    const mo=new MutationObserver(later);
    mo.observe(track,{childList:true,subtree:true});
    later();
    addEventListener('load',later);
    addEventListener('pageshow',e=>{if(e.persisted)later()}); /* kembali lewat tombol back */
    if(document.fonts&&document.fonts.ready)document.fonts.ready.then(later);
  });
})();

/* Scroll halus: putaran roda mouse / trackpad tidak langsung melompat, tapi meluncur lalu melambat.
   Hanya untuk perangkat dengan mouse. Di HP, scroll bawaan sudah punya momentum jadi dibiarkan.
   Mati otomatis kalau pengunjung memilih "kurangi gerakan" di perangkatnya. */
(function(){
  const HALUS=7; /* makin KECIL makin panjang luncurannya (disarankan 5 - 12) */
  if(!matchMedia('(hover:hover) and (pointer:fine)').matches)return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;

  const root=document.documentElement;
  root.style.scrollBehavior='auto'; /* supaya tidak bentrok dengan scroll-behavior:smooth di style.css */
  let pos=0,target=0,seen=0,raf=0,last=0;
  const max=()=>root.scrollHeight-root.clientHeight;
  const clamp=v=>Math.min(max(),Math.max(0,v));
  const stop=()=>{cancelAnimationFrame(raf);raf=0};

  function frame(now){
    /* berhenti kalau pop-up terbuka, atau posisi diubah hal lain (menarik scrollbar, dsb.) */
    if(document.body.classList.contains('lock')||Math.abs(scrollY-seen)>2){raf=0;return}
    const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;
    target=clamp(target);
    pos+=(target-pos)*(1-Math.exp(-HALUS*dt));
    const done=Math.abs(target-pos)<.5;
    if(done)pos=target;
    scrollTo(0,pos);seen=scrollY;
    raf=done?0:requestAnimationFrame(frame);
  }
  function glide(to){
    if(!raf){pos=seen=scrollY;last=performance.now();raf=requestAnimationFrame(frame)}
    target=clamp(to);
  }
  /* area yang punya scroll sendiri (kotak teks, pop-up) tetap digulir seperti biasa */
  function ownScroll(el){
    for(;el&&el!==document.body&&el!==root;el=el.parentElement){
      if(el.scrollHeight>el.clientHeight+1&&/auto|scroll/.test(getComputedStyle(el).overflowY))return true;
    }
    return false;
  }

  addEventListener('wheel',e=>{
    if(e.defaultPrevented||!e.cancelable||e.ctrlKey||e.shiftKey)return; /* zoom & geser samping */
    if(!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
    if(document.body.classList.contains('lock')||ownScroll(e.target))return;
    e.preventDefault();
    const unit=e.deltaMode===1?40:e.deltaMode===2?innerHeight:1;
    glide((raf?target:scrollY)+e.deltaY*unit);
  },{passive:false});

  /* tombol keyboard, klik, dan sentuhan mengambil alih */
  addEventListener('keydown',stop);
  addEventListener('mousedown',stop);
  addEventListener('touchstart',stop,{passive:true});

  /* link menu ke bagian di halaman yang sama (Home, Connect!) ikut meluncur */
  document.addEventListener('click',e=>{
    if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||!e.detail)return;
    const a=e.target.closest('a[href^="#"]');if(!a)return;
    const hash=a.getAttribute('href'),el=hash.length>1&&document.getElementById(hash.slice(1));
    if(!el)return;
    e.preventDefault();
    if(location.hash!==hash)history.pushState(null,'',hash);
    stop();
    glide(el.getBoundingClientRect().top+scrollY-(parseFloat(getComputedStyle(el).scrollMarginTop)||0));
  });
})();

