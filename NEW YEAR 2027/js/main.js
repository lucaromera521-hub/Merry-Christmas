import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase-config.js';
import { startCountdown } from './countdown.js';
import { runWinnerReveal } from './animations.js';
import { SupernovaScene } from './scene.js';

const $ = (selector) => document.querySelector(selector);
const scenes = [...document.querySelectorAll('.scene')];

function showScene(id) {
  scenes.forEach((scene) => scene.classList.toggle('is-active', scene.id === id));
  window.scrollTo({ top: 0, behavior: 'instant' });
}

async function initialize() {
  showScene('loading');
  await new Promise((resolve) => setTimeout(resolve, 750));

  if (!sessionStorage.getItem('supernova-intro-seen')) {
    showScene('intro');
    if (window.gsap) {
      window.gsap.from('.intro-copy > *', { y: 18, opacity: 0, duration: 1, stagger: .16, ease: 'power3.out' });
    }
  } else {
    showScene('tree');
  }
}

function enterTree() {
  sessionStorage.setItem('supernova-intro-seen', '1');
  if (window.gsap) {
    window.gsap.timeline({ onComplete: () => showScene('tree') })
      .to('#intro', { opacity: 0, duration: .55, ease: 'power2.inOut' })
      .set('#intro', { visibility: 'hidden' });
  } else {
    showScene('tree');
  }
}

$('#enter-experience').addEventListener('click', enterTree);
$('#skip-intro').addEventListener('click', enterTree);
$('#privacy-open').addEventListener('click', () => $('#privacy-dialog').showModal());
$('#privacy-close').addEventListener('click', () => $('#privacy-dialog').close());
$('#privacy-confirm').addEventListener('click', () => $('#privacy-dialog').close());

let scene;
try {
  const quality = window.innerWidth < 600 ? 'low' : window.innerWidth < 1200 ? 'medium' : 'high';
  scene = new SupernovaScene($('#scene-canvas'), quality);
  window.addEventListener('resize', () => scene.resize());
  document.addEventListener('visibilitychange', () => { scene.hidden = document.hidden; });
} catch (error) {
  console.error('WebGL initialization failed', error);
  $('#scene-canvas').hidden = true;
  $('#tree-fallback').hidden = false;
}

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  realtime: { params: { eventsPerSecond: 5 } },
});
const receiptKey = 'supernova-local-receipt';
const participantsKey = 'supernova-local-participants';
let sharedParticipants = [];

function getParticipants() {
  try { return JSON.parse(localStorage.getItem(participantsKey) || '[]'); } catch { return []; }
}

function saveParticipant(name, batch, message) {
  const participants = getParticipants();
  const normalized = name.normalize('NFKC').trim().replace(/\s+/g, ' ');
  const normalizedMessage = message.normalize('NFKC').trim().replace(/\s+/g, ' ');
  const id = `${hashText(normalized)}-${batch}`;
  if (!participants.some((participant) => participant.id === id)) {
    participants.push({ id, name: normalized, batch, message: normalizedMessage, createdAt: new Date().toISOString() });
    localStorage.setItem(participantsKey, JSON.stringify(participants));
  }
  return id;
}

function hashText(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36);
}
function showSuccess(name, batch) {
  $('#participant-form').hidden = true;
  $('#success-state').hidden = false;
  $('#success-name').textContent = name;
  $('#success-batch').textContent = batch === 'batch_1' ? 'الدفعة الأولى' : 'الدفعة الثانية';
}

try {
  const receipt = JSON.parse(localStorage.getItem(receiptKey));
  if (receipt?.name && receipt?.batch) showSuccess(receipt.name, receipt.batch);
} catch {}

async function loadStaticParticipants() {
  try {
    const response = await fetch('assets/participants.json', { cache: 'no-store' });
    if (!response.ok) return;
    const participants = await response.json();
    if (!Array.isArray(participants)) return;
    for (const participant of participants) {
      if (!participant?.id || !participant?.name) continue;
      const batchLabel = participant.batch === 'batch_1' ? 'الدفعة الأولى' : participant.batch === 'batch_2' ? 'الدفعة الثانية' : String(participant.batch || '');
      scene?.addNameOrnament(String(participant.name), batchLabel, String(participant.id));
    }
  } catch {}
}

if (scene) {
  for (const participant of getParticipants()) {
    const batchLabel = participant.batch === 'batch_1' ? 'الدفعة الأولى' : 'الدفعة الثانية';
    scene.addNameOrnament(participant.name, batchLabel, participant.id);
  }
}

async function reconcileParticipants() {
  try {
    const { data, error } = await supabase
      .from('participants')
      .select('id,display_name,batch,message,ornament_slot,ornament_color,created_at')
      .order('created_at', { ascending: true });
    if (error) throw error;
    sharedParticipants = data || [];
    localStorage.setItem(participantsKey, JSON.stringify(sharedParticipants.map((participant) => ({
      id: participant.id,
      name: participant.display_name,
      batch: participant.batch,
      message: participant.message,
      ornamentSlot: participant.ornament_slot,
      ornamentColor: participant.ornament_color,
      createdAt: participant.created_at,
    }))));
    for (const participant of sharedParticipants) {
      const batchLabel = participant.batch === 'batch_1' ? 'الدفعة الأولى' : 'الدفعة الثانية';
      scene?.addNameOrnament(participant.display_name, batchLabel, participant.id, participant.ornament_slot, participant.ornament_color);
    }
    renderParticipantResults($('#participant-search').value);
  } catch (error) {
    console.warn('Could not load shared participants', error);
  }
}

function getRequestKey() {
  let key = localStorage.getItem('supernova-request-key');
  if (!key) {
    key = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem('supernova-request-key', key);
  }
  return key;
}

$('#participant-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = $('#participant-name').value.normalize('NFKC').trim().replace(/\s+/g, ' ');
  const batch = $('#participant-batch').value;
  const message = $('#participant-message').value;
  $('#name-error').textContent = '';
  $('#message-error').textContent = '';
  $('#batch-error').textContent = '';

  if (!name) {
    $('#name-error').textContent = 'اكتب اسمك الأول.';
    return;
  }
  if (name.length > 60 || /[<>]/.test(name)) {
    $('#name-error').textContent = 'راجع الاسم وجرب تاني.';
    return;
  }
  if (message.trim().length > 180) {
    $('#message-error').textContent = 'خلي الرسالة 180 حرف أو أقل.';
    return;
  }
  if (!batch) {
    $('#batch-error').textContent = 'اختار دفعتك.';
    return;
  }

  const normalizedMessage = message.normalize('NFKC').trim().replace(/\s+/g, ' ');
  const submitButton = $('#submit-button');
  submitButton.disabled = true;
  try {
    const { data, error } = await supabase.rpc('submit_participant', {
      p_display_name: name,
      p_batch: batch,
      p_message: normalizedMessage,
      p_request_key: getRequestKey(),
    });
    if (error) throw error;
    const participant = Array.isArray(data) ? data[0] : data;
    if (!participant) throw new Error('Participant was not returned');

    const receipt = {
      name: participant.display_name,
      batch: participant.batch,
      message: participant.message,
      createdAt: participant.created_at,
      participantId: participant.id,
      ornamentSlot: participant.ornament_slot,
    };
    localStorage.setItem(receiptKey, JSON.stringify(receipt));
    saveParticipant(receipt.name, receipt.batch, receipt.message);
    showSuccess(receipt.name, receipt.batch);
  if (scene) {
    scene.setLightingState('registrationReaction');
    const batchLabel = batch === 'batch_1' ? 'الدفعة الأولى' : 'الدفعة الثانية';
    const result = scene.addNameOrnament(receipt.name, batchLabel, participant.id, participant.ornament_slot, participant.ornament_color);
    if (result) {
      if (window.gsap) {
        window.gsap.timeline()
          .to(scene.camera.position, { x: result.anchor.x * 0.42, y: 4.8, z: 8.2, duration: 1.25, ease: 'power3.inOut' })
          .to(scene.cameraTarget, { x: result.anchor.x * 0.5, y: 4.2, z: result.anchor.z * 0.5, duration: 1.25, ease: 'power3.inOut' }, '<')
          .fromTo(result.group.scale, { x: 0.1, y: 0.1, z: 0.1 }, { x: 0.75, y: 0.75, z: 0.75, duration: 1.1, ease: 'back.out(1.5)' }, '-=.2')
          .call(() => {
        scene.enterHero();
        window.setTimeout(() => scene.setLightingState('ambientGold'), 5200);
      });
      }
    }
  }
  } catch (error) {
    $('#name-error').textContent = error.message === 'registration_closed'
      ? 'التسجيل اتقفل للحظة النهائية.'
      : 'تعذر حفظ المشاركة. حاول مرة تانية.';
  } finally {
    submitButton.disabled = false;
  }
});

let eventRevealTarget = Date.UTC(2026, 11, 31, 22, 0, 0);
startCountdown((countdown) => {
  $('#count-days').textContent = String(countdown.days).padStart(3, '0');
  $('#count-hours').textContent = String(countdown.hours).padStart(2, '0');
  $('#count-minutes').textContent = String(countdown.minutes).padStart(2, '0');
  $('#count-seconds').textContent = String(countdown.seconds).padStart(2, '0');
  if (scene && countdown.days === 0 && countdown.hours < 1) scene.setLightingState('countdownBuild');
}, eventRevealTarget);

async function share(text) {
  const url = window.location.href;
  if (navigator.share) {
    await navigator.share({ title: 'SUPERNOVA 2027', text, url });
  } else if (navigator.clipboard) {
    await navigator.clipboard.writeText(`${text} ${url}`);
  }
}

$('#share-button').addEventListener('click', () => share('أنا بقيت جزء من شجرة Supernova ✨ تعال نور الشجرة باسمك.').catch(() => {}));

function focusMyOrnament() {
  try {
    const receipt = JSON.parse(localStorage.getItem(receiptKey));
    if (receipt?.participantId) scene?.findOrnament(receipt.participantId);
  } catch {}
}

$('#reset-camera').addEventListener('click', () => scene?.resetCamera());
$('#find-ornament').addEventListener('click', focusMyOrnament);
$('#view-ornament-success').addEventListener('click', focusMyOrnament);

$('#explore-toggle').addEventListener('click', () => {
  const explorer = $('#participant-explorer');
  const isOpen = !explorer.hidden;
  explorer.hidden = isOpen;
  $('#explore-toggle').setAttribute('aria-expanded', String(!isOpen));
  if (!isOpen) $('#participant-search').focus();
});

function renderParticipantResults(query = '') {
  const container = $('#participant-results');
  container.replaceChildren();
  const normalizedQuery = query.trim().toLowerCase();
  const matches = sharedParticipants.length
    ? sharedParticipants.filter((participant) => participant.display_name.toLowerCase().includes(normalizedQuery)).slice(0, 20)
    : getParticipants().filter((participant) => participant.name.toLowerCase().includes(normalizedQuery)).slice(0, 20);
  if (!matches.length) {
    const empty = document.createElement('p');
    empty.textContent = 'لا توجد زينة مطابقة على هذا الجهاز.';
    container.append(empty);
    return;
  }
  for (const participant of matches) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'participant-result';
    button.textContent = participant.display_name || participant.name;
    if (participant.message) {
      const message = document.createElement('small');
      message.textContent = participant.message;
      message.style.display = 'block';
      button.append(document.createElement('br'), message);
    }
    button.addEventListener('click', () => scene?.findOrnament(participant.id));
    container.append(button);
  }
}

$('#participant-search').addEventListener('input', (event) => renderParticipantResults(event.target.value));
renderParticipantResults();
$('#winner-share').addEventListener('click', () => share('Supernova New Year 2027 ✨ شوف كشف النتيجة التجريبي.').catch(() => {}));

$('#replay-reveal').addEventListener('click', () => {
  const name = $('#winner-name').textContent;
  const batch = $('#winner-batch').textContent.replace(/\s*—\s*DEMO\s*$/u, '');
  if (name) runWinnerReveal({ name, batch });
});

const musicAudio = new Audio('assets/audio/christmas-background.mp3');
musicAudio.loop = true;
musicAudio.preload = 'auto';
musicAudio.volume = 0;
let musicEnabled = localStorage.getItem('supernova-music') === 'on';
let musicFade = null;

function fadeMusic(target) {
  clearInterval(musicFade);
  const start = musicAudio.volume;
  const started = performance.now();
  const duration = 900;
  musicFade = setInterval(() => {
    const progress = Math.min(1, (performance.now() - started) / duration);
    musicAudio.volume = start + (target - start) * progress;
    if (progress >= 1) {
      clearInterval(musicFade);
      if (target === 0) musicAudio.pause();
    }
  }, 30);
}

async function setMusic(enabled) {
  musicEnabled = enabled;
  localStorage.setItem('supernova-music', enabled ? 'on' : 'off');
  $('#sound-toggle').classList.toggle('is-on', enabled);
  $('#sound-label').textContent = enabled ? 'الموسيقى شغالة' : 'الموسيقى مكتومة';
  $('#sound-toggle').setAttribute('aria-label', enabled ? 'إيقاف الموسيقى' : 'تشغيل الموسيقى');

  if (!enabled) {
    fadeMusic(0);
    return;
  }

  try {
    await musicAudio.play();
    fadeMusic(0.28);
  } catch (error) {
    musicEnabled = false;
    localStorage.setItem('supernova-music', 'off');
    $('#sound-toggle').classList.remove('is-on');
    $('#sound-label').textContent = 'الموسيقى غير متاحة';
  }
}

musicAudio.addEventListener('error', () => {
  $('#sound-label').textContent = 'الموسيقى غير متاحة';
  $('#sound-toggle').classList.remove('is-on');
});

$('#sound-toggle').classList.toggle('is-on', musicEnabled);
$('#sound-label').textContent = musicEnabled ? 'الموسيقى شغالة' : 'الموسيقى مكتومة';
$('#sound-toggle').addEventListener('click', () => setMusic(!musicEnabled));

async function loadEventSettings() {
  try {
    const { data, error } = await supabase
      .from('event_settings')
      .select('reveal_at,registration_closes_at,registration_enabled')
      .eq('id', 1)
      .maybeSingle();
    if (error) throw error;
    if (data?.reveal_at) {
      eventRevealTarget = new Date(data.reveal_at).getTime();
    }
  } catch (error) {
    console.warn('Could not load event settings', error);
  }
}

async function checkPublishedResult() {
  try {
    const { data, error } = await supabase.rpc('get_public_result');
    if (error) throw error;
    const result = Array.isArray(data) ? data[0] : data;
    if (result?.name) {
      showScene('reveal');
      if (scene) scene.setLightingState('winnerReveal');
      runWinnerReveal({ name: result.name, batch: result.batch || '' });
    }
  } catch (error) {
    console.warn('Could not load public result', error);
  }
}

initialize();
loadEventSettings();
checkPublishedResult();
reconcileParticipants();
loadStaticParticipants();
window.setInterval(checkPublishedResult, 30000);
window.setInterval(reconcileParticipants, 30000);

const participantChannel = supabase
  .channel('supernova-participants')
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'participants' }, () => reconcileParticipants())
  .subscribe();
window.addEventListener('beforeunload', () => {
  supabase.removeChannel(participantChannel);
});

