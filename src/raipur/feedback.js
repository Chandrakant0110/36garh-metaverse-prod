import { apiHost, device } from './live.js';

const prompts = {
  bug: ['What happened?', 'Where were you? What did you do just before the problem?'],
  feature: ['What would you like to do in the game?', 'Describe your idea and how it would work.'],
  place: ['Which place in Raipur should we add?', 'Name the place, a nearby landmark and what you’d like to see there.']
};

function browser() {
  const ua = navigator.userAgent;
  if (/Edg(?:A|iOS)?\//.test(ua)) return 'Edge';
  if (/SamsungBrowser\//.test(ua)) return 'Samsung Internet';
  if (/OPR\//.test(ua)) return 'Opera';
  if (/Firefox|FxiOS/.test(ua)) return 'Firefox';
  if (/Chrome|CriOS/.test(ua)) return 'Chrome';
  return /Safari/.test(ua) ? 'Safari' : 'Other';
}

export function setupFeedback(form) {
  const { category, message, device: include } = form.elements;
  const fields = form.querySelector('fieldset'), status = form.querySelector('[role=status]');
  const send = form.querySelector('button'), drafts = {};
  let current;
  function update() {
    form.querySelector('small').textContent = message.value.length + ' / ' + message.maxLength;
    send.disabled = !message.value.trim();
    status.textContent = '';
  }
  function select() {
    current = drafts[category.value] ||= { text: '' };
    const [label, hint] = prompts[category.value];
    form.querySelector('[for=feedbackText]').textContent = label;
    message.placeholder = hint;
    message.value = current.text;
    include.parentElement.hidden = category.value !== 'bug';
    update();
  }
  // Keep spaces, arrows and Tab inside the form. Escape still closes the menu panel.
  form.onkeydown = e => { if (e.key !== 'Escape') e.stopPropagation(); };
  form.onchange = e => {
    if (e.target.name === 'category') select();
    if (e.target === include) current.token = null;
  };
  message.oninput = () => { current.text = message.value; current.token = null; update(); };
  select();

  form.onsubmit = async e => {
    e.preventDefault();
    if (fields.disabled || !message.value.trim()) return;
    fields.disabled = true;
    status.textContent = 'Sending…';
    try {
      const report = { token: current.token ||= crypto.randomUUID(), category: category.value, message: message.value.trim() };
      if (report.category === 'bug' && include.checked) {
        report.model = await device();
        report.browser = browser();
      }
      const host = apiHost();
      if (!host) throw Error();
      const res = await fetch(`https://${host}/feedback`, {
        method: 'POST', body: JSON.stringify(report), credentials: 'omit', referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(12000)
      });
      if (res.status === 429) { status.textContent = 'Too many reports. Try again in a minute.'; return; }
      if (res.status !== 204) throw Error();
      delete drafts[report.category];
      select();
      status.textContent = 'Thanks! Your feedback was sent.';
    } catch {
      status.textContent = 'Could not send. Your message is still here. Please try again.';
    } finally {
      fields.disabled = false;
      if (status.offsetParent) status.scrollIntoView({block:'nearest'});
    }
  };
}
